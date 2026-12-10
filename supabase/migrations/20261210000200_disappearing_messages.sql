-- FamilyMan: disappearing messages in secret planning chats.
-- Any participant can set a timer (1 hour, 24 hours or 7 days, or off). Messages older
-- than the timer become unreadable immediately (RLS) and are deleted by the purge job.

alter table public.planning_rooms
  add column message_ttl_minutes integer
  check (message_ttl_minutes is null or message_ttl_minutes in (60, 1440, 10080));

drop policy "participants read messages" on public.planning_messages;
create policy "participants read messages" on public.planning_messages for select using (
  can_use_room(room_id)
  and (
    is_system
    or not exists (
      select 1 from planning_rooms r
      where r.id = room_id and r.message_ttl_minutes is not null
        and planning_messages.created_at < now() - make_interval(mins => r.message_ttl_minutes)
    )
  )
);

create or replace function public.set_room_disappearing(p_room uuid, p_minutes integer)
returns void language plpgsql security definer set search_path = public as $$
declare who text;
begin
  if not can_use_room(p_room) then raise exception 'This planning chat is closed'; end if;
  if p_minutes is not null and p_minutes not in (60, 1440, 10080) then raise exception 'Choose 1 hour, 24 hours or 7 days'; end if;
  update planning_rooms set message_ttl_minutes = p_minutes where id = p_room;
  select m.name into who from planning_rooms r join family_members m on m.family_id = r.family_id and m.user_id = auth.uid() where r.id = p_room;
  insert into planning_messages (room_id, sender_id, body, is_system)
  values (p_room, null,
          case when p_minutes is null then format('%s turned off disappearing messages', who)
               else format('%s turned on disappearing messages: new and old messages vanish after %s', who,
                           case p_minutes when 60 then '1 hour' when 1440 then '24 hours' else '7 days' end) end,
          true);
end $$;

-- Purge now also removes messages past their room's timer.
create or replace function public.purge_expired_planning_rooms() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from planning_rooms r where r.ends_on < family_today(r.family_id);
  get diagnostics n = row_count;
  delete from planning_messages m using planning_rooms r
  where m.room_id = r.id and not m.is_system and r.message_ttl_minutes is not null
    and m.created_at < now() - make_interval(mins => r.message_ttl_minutes);
  return n;
end $$;

-- Run the purge hourly (instead of daily) when pg_cron is available, so timers are honoured promptly.
do $$
begin
  perform cron.unschedule('purge-expired-planning-rooms');
  perform cron.schedule('purge-expired-planning-rooms', '5 * * * *', 'select public.purge_expired_planning_rooms()');
exception when others then
  raise notice 'pg_cron not available; expired messages are still hidden by RLS.';
end $$;
