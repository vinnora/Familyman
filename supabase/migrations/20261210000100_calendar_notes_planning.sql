-- FamilyMan: family calendar, celebration wishes, @mention sticky notes,
-- and time-limited secret planning chats.

-- ---------------------------------------------------------------------------
-- Calendar events
-- ---------------------------------------------------------------------------

create table public.events (
  id                  uuid primary key default gen_random_uuid(),
  family_id           uuid not null references public.families(id) on delete cascade,
  kind                text not null default 'other'
                        check (kind in ('birthday', 'anniversary', 'relative', 'festival', 'other')),
  title               text not null,
  event_date          date not null,            -- the original date (birth date, wedding date, ...)
  recurs_yearly       boolean not null default true,
  honoree_member_ids  uuid[] not null default '{}', -- whose day it is (hidden from planning chats)
  relative_name       text,                     -- for relatives' events outside the app family
  location            text,
  note                text,
  source_member_id    uuid unique references public.family_members(id) on delete cascade, -- auto birthday
  source_pet_id       uuid unique references public.pets(id) on delete cascade,           -- auto pet birthday
  created_by          uuid references auth.users(id) default auth.uid(),
  created_at          timestamptz not null default now()
);
create index events_family on public.events(family_id);

-- Keep a birthday event in sync with each member's / pet's date of birth.
create or replace function public.sync_member_birthday() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.dob is null then
    delete from events where source_member_id = new.id;
  else
    insert into events (family_id, kind, title, event_date, recurs_yearly, honoree_member_ids, source_member_id, created_by)
    values (new.family_id, 'birthday', new.name || '''s birthday', new.dob, true, array[new.id], new.id, null)
    on conflict (source_member_id) do update
      set title = excluded.title, event_date = excluded.event_date;
  end if;
  return new;
end $$;
create trigger member_birthday after insert or update of dob, name on public.family_members
  for each row execute function public.sync_member_birthday();

create or replace function public.sync_pet_birthday() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.dob is null then
    delete from events where source_pet_id = new.id;
  else
    insert into events (family_id, kind, title, event_date, recurs_yearly, source_pet_id, created_by)
    values (new.family_id, 'birthday', new.name || '''s birthday 🐾', new.dob, true, new.id, null)
    on conflict (source_pet_id) do update
      set title = excluded.title, event_date = excluded.event_date;
  end if;
  return new;
end $$;
create trigger pet_birthday after insert or update of dob, name on public.pets
  for each row execute function public.sync_pet_birthday();

-- Wishes posted on the home screen on the day of an event.
create table public.wishes (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families(id) on delete cascade,
  event_id    uuid not null references public.events(id) on delete cascade,
  occurs_on   date not null,          -- which year's occurrence
  author_id   uuid references auth.users(id) on delete set null default auth.uid(),
  body        text not null check (length(body) between 1 and 500),
  created_at  timestamptz not null default now()
);
create index wishes_event on public.wishes(event_id, occurs_on);

-- ---------------------------------------------------------------------------
-- Sticky notes with @mentions
-- ---------------------------------------------------------------------------

create table public.notes (
  id                  uuid primary key default gen_random_uuid(),
  family_id           uuid not null references public.families(id) on delete cascade,
  author_id           uuid references auth.users(id) on delete set null default auth.uid(),
  body                text not null check (length(body) between 1 and 500),
  mention_member_ids  uuid[] not null default '{}',
  seen_by_member_ids  uuid[] not null default '{}', -- mentioned people who tapped "Got it"
  color               text not null default 'yellow',
  expires_at          timestamptz not null default now() + interval '3 days',
  created_at          timestamptz not null default now()
);
create index notes_family on public.notes(family_id, created_at desc);

-- "Got it" on a note that mentions me.
create or replace function public.ack_note(p_note uuid) returns void
language plpgsql security definer set search_path = public as $$
declare mid uuid;
begin
  select m.id into mid from notes n join family_members m on m.family_id = n.family_id and m.user_id = auth.uid()
  where n.id = p_note;
  if mid is null then raise exception 'Note not found'; end if;
  update notes set seen_by_member_ids = array(select distinct unnest(seen_by_member_ids || mid))
  where id = p_note;
end $$;

-- ---------------------------------------------------------------------------
-- Secret planning chats (e.g. surprise birthday planning)
--
-- Rules:
--   * Must have an end date: never later than 90 days ahead (and, when tied to an event,
--     never after that event's next occurrence). The chat is readable/writable only up to
--     and including that date, in the family's timezone, then it is deleted.
--   * The honorees ("hero/heroine") can never be added or see that the chat exists.
-- ---------------------------------------------------------------------------

create table public.planning_rooms (
  id                  uuid primary key default gen_random_uuid(),
  family_id           uuid not null references public.families(id) on delete cascade,
  event_id            uuid references public.events(id) on delete cascade,
  title               text not null,
  ends_on             date not null,
  honoree_member_ids  uuid[] not null default '{}',
  created_by          uuid references auth.users(id) on delete set null default auth.uid(),
  created_at          timestamptz not null default now()
);

create table public.planning_room_members (
  room_id   uuid not null references public.planning_rooms(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  added_at  timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table public.planning_messages (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.planning_rooms(id) on delete cascade,
  sender_id   uuid references auth.users(id) on delete set null default auth.uid(),
  body        text not null,
  is_system   boolean not null default false,
  created_at  timestamptz not null default now()
);
create index planning_messages_room on public.planning_messages(room_id, created_at desc);

create or replace function public.family_today(fid uuid) returns date
language sql stable security definer set search_path = public as $$
  select (now() at time zone coalesce((select timezone from families where id = fid), 'Asia/Kolkata'))::date;
$$;

-- True when the caller is in the room and the room has not expired.
create or replace function public.can_use_room(rid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from planning_rooms r join planning_room_members pm on pm.room_id = r.id
    where r.id = rid and pm.user_id = auth.uid() and r.ends_on >= family_today(r.family_id)
  );
$$;

-- Next date (on/after `from_date`) an event happens; Feb 29 falls back to Feb 28.
create or replace function public.next_occurrence(e events, from_date date) returns date
language plpgsql immutable as $$
declare
  y int := extract(year from from_date);
  d date;
begin
  if not e.recurs_yearly then return e.event_date; end if;
  for i in 0..1 loop
    d := make_date(y + i, extract(month from e.event_date)::int,
                   least(extract(day from e.event_date)::int,
                         extract(day from (make_date(y + i, extract(month from e.event_date)::int, 1) + interval '1 month - 1 day'))::int));
    if d >= from_date then return d; end if;
  end loop;
  return d;
end $$;

-- p_members: family_member ids of the people to invite (app users only).
create or replace function public.create_planning_room(
  p_title text, p_ends_on date, p_event uuid default null,
  p_honorees uuid[] default '{}', p_members uuid[] default '{}'
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  me       family_members;
  ev       events;
  today    date;
  honorees uuid[];
  rid      uuid;
  creator  text;
begin
  select * into me from family_members where user_id = auth.uid();
  if me.id is null then raise exception 'Join a family first'; end if;
  today := family_today(me.family_id);

  honorees := coalesce(p_honorees, '{}');
  if p_event is not null then
    select * into ev from events where id = p_event and family_id = me.family_id;
    if ev.id is null then raise exception 'Event not found'; end if;
    honorees := array(select distinct unnest(honorees || ev.honoree_member_ids));
    if p_ends_on > next_occurrence(ev, today) then
      raise exception 'A planning chat must end on or before the event date (%)', next_occurrence(ev, today);
    end if;
  end if;

  if p_ends_on is null or p_ends_on < today then raise exception 'Pick an end date from today onwards'; end if;
  if p_ends_on > today + 90 then raise exception 'Planning chats can last at most 90 days'; end if;
  if me.id = any(honorees) then raise exception 'You cannot plan a surprise for yourself'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'Give the plan a name'; end if;

  insert into planning_rooms (family_id, event_id, title, ends_on, honoree_member_ids)
  values (me.family_id, p_event, trim(p_title), p_ends_on, honorees) returning id into rid;

  insert into planning_room_members (room_id, user_id) values (rid, auth.uid());
  insert into planning_room_members (room_id, user_id)
  select rid, m.user_id from family_members m
  where m.id = any(coalesce(p_members, '{}')) and m.family_id = me.family_id
    and m.user_id is not null and m.user_id <> auth.uid() and not (m.id = any(honorees))
  on conflict do nothing;

  creator := me.name;
  insert into planning_messages (room_id, sender_id, body, is_system)
  values (rid, null, format('%s started this secret plan. It closes automatically after %s.', creator, to_char(p_ends_on, 'DD Mon YYYY')), true);
  return rid;
end $$;

-- Any participant can add more (non-honoree) family members while the room is open.
create or replace function public.add_planning_members(p_room uuid, p_members uuid[])
returns void language plpgsql security definer set search_path = public as $$
declare r planning_rooms;
begin
  if not can_use_room(p_room) then raise exception 'This planning chat is closed'; end if;
  select * into r from planning_rooms where id = p_room;
  insert into planning_room_members (room_id, user_id)
  select r.id, m.user_id from family_members m
  where m.id = any(p_members) and m.family_id = r.family_id
    and m.user_id is not null and not (m.id = any(r.honoree_member_ids))
  on conflict do nothing;
end $$;

-- Block any other path that would add an honoree.
create or replace function public.guard_room_member() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from planning_rooms r join family_members m on m.family_id = r.family_id
             where r.id = new.room_id and m.user_id = new.user_id and m.id = any(r.honoree_member_ids)) then
    raise exception 'The person being celebrated cannot be added to their own surprise plan';
  end if;
  return new;
end $$;
create trigger guard_room_member before insert on public.planning_room_members
  for each row execute function public.guard_room_member();

-- Rooms past their end date are deleted (with their messages).
create or replace function public.purge_expired_planning_rooms() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from planning_rooms r where r.ends_on < family_today(r.family_id);
  get diagnostics n = row_count;
  return n;
end $$;

-- Run the purge daily if pg_cron is available (enable it under Database → Extensions).
do $$
begin
  perform cron.schedule('purge-expired-planning-rooms', '15 0 * * *', 'select public.purge_expired_planning_rooms()');
exception when others then
  raise notice 'pg_cron not available; expired planning chats are hidden by RLS and purged when someone opens chats.';
end $$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.events                 enable row level security;
alter table public.wishes                 enable row level security;
alter table public.notes                  enable row level security;
alter table public.planning_rooms         enable row level security;
alter table public.planning_room_members  enable row level security;
alter table public.planning_messages      enable row level security;

create policy "members select" on public.events for select using (is_member(family_id));
create policy "members insert" on public.events for insert
  with check (is_member(family_id) and source_member_id is null and source_pet_id is null);
create policy "members update" on public.events for update
  using (is_member(family_id) and source_member_id is null and source_pet_id is null)
  with check (is_member(family_id));
create policy "members delete" on public.events for delete
  using (is_member(family_id) and source_member_id is null and source_pet_id is null);

create policy "members read wishes" on public.wishes for select using (is_member(family_id));
create policy "post own wish" on public.wishes for insert with check (is_member(family_id) and author_id = auth.uid());
create policy "delete own wish" on public.wishes for delete using (author_id = auth.uid());

create policy "members read notes" on public.notes for select using (is_member(family_id));
create policy "post own note" on public.notes for insert with check (is_member(family_id) and author_id = auth.uid());
create policy "edit own note" on public.notes for update using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "delete own note" on public.notes for delete using (author_id = auth.uid() or is_admin(family_id));

-- Planning rooms: invisible to anyone not in them, and to everyone once expired.
create policy "participants read rooms" on public.planning_rooms for select using (can_use_room(id));
create policy "participants read members" on public.planning_room_members for select using (can_use_room(room_id));
create policy "leave room" on public.planning_room_members for delete using (user_id = auth.uid());
create policy "participants read messages" on public.planning_messages for select using (can_use_room(room_id));
create policy "participants post" on public.planning_messages for insert
  with check (can_use_room(room_id) and sender_id = auth.uid() and not is_system);
-- (Rooms and members are created only through the functions above.)

alter publication supabase_realtime add table public.planning_messages;
alter publication supabase_realtime add table public.wishes;
alter publication supabase_realtime add table public.notes;
