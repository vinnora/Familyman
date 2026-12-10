-- FamilyMan: initial schema
-- Run with `supabase db push` or paste into the Supabase SQL editor.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '',
  phone       text,
  avatar_url  text,
  created_at  timestamptz not null default now()
);

create table public.families (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  currency     text not null default 'INR',
  timezone     text not null default 'Asia/Kolkata', -- used for date-based rules (e.g. planning chats closing)
  invite_code  text not null unique,
  created_by   uuid not null references auth.users(id),
  created_at   timestamptz not null default now()
);

-- A family member is either an app user (user_id set) or someone tracked
-- without the app (kids, elders). Invited people can "claim" an unlinked row.
create table public.family_members (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families(id) on delete cascade,
  user_id     uuid references auth.users(id) on delete set null,
  name        text not null,
  relation    text,
  dob         date,
  avatar_url  text,
  role        text not null default 'member' check (role in ('head', 'admin', 'member')),
  created_at  timestamptz not null default now(),
  unique (family_id, user_id)
);
create unique index one_head_per_family on public.family_members(family_id) where role = 'head';

create table public.pets (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families(id) on delete cascade,
  name        text not null,
  species     text not null default 'Dog',
  breed       text,
  dob         date,
  avatar_url  text,
  created_at  timestamptz not null default now()
);

create table public.vehicles (
  id               uuid primary key default gen_random_uuid(),
  family_id        uuid not null references public.families(id) on delete cascade,
  name             text not null,
  kind             text not null check (kind in ('two_wheeler', 'car')),
  make             text,
  model            text,
  reg_number       text,
  fuel_type        text not null default 'Petrol',
  owner_member_id  uuid references public.family_members(id) on delete set null,
  photo_url        text,
  insurance_due    date,
  service_due      date,
  created_at       timestamptz not null default now()
);

create table public.bills (
  id                  uuid primary key default gen_random_uuid(),
  family_id           uuid not null references public.families(id) on delete cascade,
  name                text not null,
  category            text not null default 'Other',
  provider            text,
  account_ref         text,
  amount              numeric(12,2) not null default 0,
  frequency           text not null default 'monthly'
                        check (frequency in ('monthly', 'bimonthly', 'quarterly', 'half_yearly', 'yearly', 'once')),
  next_due_date       date not null,
  assigned_member_id  uuid references public.family_members(id) on delete set null,
  active              boolean not null default true,
  created_by          uuid references auth.users(id) default auth.uid(),
  created_at          timestamptz not null default now()
);

-- scope 'family' is visible to all members; 'personal' only to its creator.
create table public.expenses (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families(id) on delete cascade,
  scope       text not null default 'family' check (scope in ('family', 'personal')),
  amount      numeric(12,2) not null check (amount > 0),
  category    text not null default 'Other',
  note        text,
  spent_on    date not null default current_date,
  member_id   uuid references public.family_members(id) on delete set null, -- who it was for / paid by
  vehicle_id  uuid references public.vehicles(id) on delete set null,
  pet_id      uuid references public.pets(id) on delete set null,
  bill_id     uuid references public.bills(id) on delete set null,
  litres      numeric(8,2),   -- fuel fills
  odometer    integer,        -- fuel / service
  created_by  uuid not null references auth.users(id) default auth.uid(),
  created_at  timestamptz not null default now()
);
create index expenses_family_date on public.expenses(family_id, spent_on desc);

create table public.bill_payments (
  id          uuid primary key default gen_random_uuid(),
  bill_id     uuid not null references public.bills(id) on delete cascade,
  family_id   uuid not null references public.families(id) on delete cascade,
  amount      numeric(12,2) not null,
  paid_on     date not null default current_date,
  due_date    date not null,
  expense_id  uuid references public.expenses(id) on delete set null,
  paid_by     uuid references auth.users(id) default auth.uid(),
  created_at  timestamptz not null default now()
);

-- category null = overall budget; month null = yearly budget.
create table public.budgets (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families(id) on delete cascade,
  scope       text not null default 'family' check (scope in ('family', 'personal')),
  year        integer not null,
  month       integer check (month between 1 and 12),
  category    text,
  amount      numeric(12,2) not null check (amount >= 0),
  created_by  uuid not null references auth.users(id) default auth.uid(),
  created_at  timestamptz not null default now()
);
create unique index budgets_unique on public.budgets
  (family_id, scope, year, coalesce(month, 0), coalesce(category, ''), (case when scope = 'personal' then created_by end));

create table public.savings_goals (
  id             uuid primary key default gen_random_uuid(),
  family_id      uuid not null references public.families(id) on delete cascade,
  name           text not null,
  target_amount  numeric(12,2) not null check (target_amount > 0),
  target_date    date,
  member_id      uuid references public.family_members(id) on delete set null, -- null = whole family
  created_by     uuid references auth.users(id) default auth.uid(),
  created_at     timestamptz not null default now()
);

-- goal_id null = the family wallet; otherwise money moved into/out of a goal.
create table public.wallet_transactions (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families(id) on delete cascade,
  goal_id     uuid references public.savings_goals(id) on delete cascade,
  kind        text not null check (kind in ('deposit', 'withdraw')),
  amount      numeric(12,2) not null check (amount > 0),
  note        text,
  txn_date    date not null default current_date,
  member_id   uuid references public.family_members(id) on delete set null,
  created_by  uuid references auth.users(id) default auth.uid(),
  created_at  timestamptz not null default now()
);

create table public.messages (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families(id) on delete cascade,
  sender_id   uuid references auth.users(id) on delete set null default auth.uid(),
  body        text not null,
  is_system   boolean not null default false,
  created_at  timestamptz not null default now()
);
create index messages_family_time on public.messages(family_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.is_member(fid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from family_members where family_id = fid and user_id = auth.uid());
$$;

create or replace function public.is_admin(fid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from family_members
                 where family_id = fid and user_id = auth.uid() and role in ('head', 'admin'));
$$;

create or replace function public.new_invite_code() returns text
language sql volatile as $$
  select upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
$$;

-- Create a profile row on sign-up.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name, phone)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), new.raw_user_meta_data->>'phone');
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

-- Creates the family (which is also its chat group). Caller becomes head/admin.
-- members: [{ "name": "...", "relation": "...", "dob": "YYYY-MM-DD" }]
create or replace function public.create_family(p_name text, p_members jsonb default '[]', p_timezone text default 'Asia/Kolkata')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  fid uuid;
  me  profiles;
  m   jsonb;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if exists (select 1 from family_members where user_id = auth.uid()) then
    raise exception 'You already belong to a family';
  end if;
  select * into me from profiles where id = auth.uid();

  insert into families (name, invite_code, created_by, timezone)
  values (p_name, new_invite_code(), auth.uid(),
          case when p_timezone in (select name from pg_timezone_names) then p_timezone else 'Asia/Kolkata' end)
  returning id into fid;

  insert into family_members (family_id, user_id, name, relation, role, avatar_url)
  values (fid, auth.uid(), coalesce(nullif(me.full_name, ''), 'Me'), 'Self', 'head', me.avatar_url);

  for m in select * from jsonb_array_elements(coalesce(p_members, '[]')) loop
    if coalesce(m->>'name', '') <> '' then
      insert into family_members (family_id, name, relation, dob)
      values (fid, m->>'name', m->>'relation', nullif(m->>'dob', '')::date);
    end if;
  end loop;

  insert into messages (family_id, sender_id, body, is_system)
  values (fid, null, format('%s family group created by %s', p_name, coalesce(nullif(me.full_name, ''), 'the head')), true);

  return fid;
end $$;

-- Join a family with an invite code; optionally claim an existing (unlinked) member row.
create or replace function public.join_family(p_code text, p_claim_member uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  fid uuid;
  me  profiles;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if exists (select 1 from family_members where user_id = auth.uid()) then
    raise exception 'You already belong to a family';
  end if;
  select id into fid from families where invite_code = upper(trim(p_code));
  if fid is null then raise exception 'Invalid invite code'; end if;
  select * into me from profiles where id = auth.uid();

  if p_claim_member is not null then
    update family_members set user_id = auth.uid(), avatar_url = coalesce(avatar_url, me.avatar_url)
    where id = p_claim_member and family_id = fid and user_id is null;
    if not found then raise exception 'That member is already linked to someone'; end if;
  else
    insert into family_members (family_id, user_id, name, avatar_url)
    values (fid, auth.uid(), coalesce(nullif(me.full_name, ''), 'New member'), me.avatar_url);
  end if;

  insert into messages (family_id, sender_id, body, is_system)
  values (fid, null, format('%s joined the family', coalesce(nullif(me.full_name, ''), 'A new member')), true);
  return fid;
end $$;

-- Lets an invitee see which member rows they could claim (before joining).
create or replace function public.preview_invite(p_code text)
returns table (family_id uuid, family_name text, member_id uuid, member_name text, relation text)
language sql stable security definer set search_path = public as $$
  select f.id, f.name, m.id, m.name, m.relation
  from families f left join family_members m on m.family_id = f.id and m.user_id is null
  where f.invite_code = upper(trim(p_code));
$$;

-- Hand the head role to another app-user member (admin only). Old head stays admin.
create or replace function public.set_family_head(p_member uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  fid uuid;
  target_user uuid;
begin
  select family_id, user_id into fid, target_user from family_members where id = p_member;
  if fid is null or not is_admin(fid) then raise exception 'Only a family admin can change the head'; end if;
  if target_user is null then raise exception 'The new head must have joined the app'; end if;
  update family_members set role = 'admin' where family_id = fid and role = 'head';
  update family_members set role = 'head' where id = p_member;
  insert into messages (family_id, sender_id, body, is_system)
  select fid, null, format('%s is now the head of the family', name), true from family_members where id = p_member;
end $$;

create or replace function public.regenerate_invite_code(p_family uuid)
returns text language plpgsql security definer set search_path = public as $$
declare code text;
begin
  if not is_admin(p_family) then raise exception 'Only admins can do this'; end if;
  code := new_invite_code();
  update families set invite_code = code where id = p_family;
  return code;
end $$;

-- Pay a bill: logs the payment, records a family expense and moves the due date forward.
create or replace function public.pay_bill(p_bill uuid, p_amount numeric default null, p_paid_on date default current_date)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  b   bills;
  eid uuid;
  amt numeric;
begin
  select * into b from bills where id = p_bill;
  if b.id is null or not is_member(b.family_id) then raise exception 'Bill not found'; end if;
  amt := coalesce(p_amount, b.amount);
  if amt <= 0 then raise exception 'Amount must be more than zero'; end if;

  insert into expenses (family_id, scope, amount, category, note, spent_on, bill_id, member_id, created_by)
  values (b.family_id, 'family', amt, 'Bills & Utilities', b.name, p_paid_on, b.id, b.assigned_member_id, auth.uid())
  returning id into eid;

  insert into bill_payments (bill_id, family_id, amount, paid_on, due_date, expense_id, paid_by)
  values (b.id, b.family_id, amt, p_paid_on, b.next_due_date, eid, auth.uid());

  update bills set
    next_due_date = case frequency
      when 'monthly'     then next_due_date + interval '1 month'
      when 'bimonthly'   then next_due_date + interval '2 months'
      when 'quarterly'   then next_due_date + interval '3 months'
      when 'half_yearly' then next_due_date + interval '6 months'
      when 'yearly'      then next_due_date + interval '1 year'
      else next_due_date end,
    active = (frequency <> 'once')
  where id = b.id;
  return eid;
end $$;

-- Leave the family (the head must hand over first unless they are the last app user).
create or replace function public.leave_family()
returns void language plpgsql security definer set search_path = public as $$
declare r family_members;
begin
  select * into r from family_members where user_id = auth.uid();
  if r.id is null then return; end if;
  if r.role = 'head' and exists (select 1 from family_members
       where family_id = r.family_id and user_id is not null and id <> r.id) then
    raise exception 'Choose a new head before leaving';
  end if;
  update family_members set user_id = null, role = 'member' where id = r.id;
end $$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.profiles             enable row level security;
alter table public.families             enable row level security;
alter table public.family_members       enable row level security;
alter table public.pets                 enable row level security;
alter table public.vehicles             enable row level security;
alter table public.bills                enable row level security;
alter table public.expenses             enable row level security;
alter table public.bill_payments        enable row level security;
alter table public.budgets              enable row level security;
alter table public.savings_goals        enable row level security;
alter table public.wallet_transactions  enable row level security;
alter table public.messages             enable row level security;

create policy "own profile" on public.profiles for all
  using (id = auth.uid()) with check (id = auth.uid());
create policy "family profiles" on public.profiles for select
  using (exists (select 1 from family_members a join family_members b on a.family_id = b.family_id
                 where a.user_id = auth.uid() and b.user_id = profiles.id));

create policy "members read family" on public.families for select using (is_member(id));
create policy "admins update family" on public.families for update using (is_admin(id)) with check (is_admin(id));

-- Members: anyone in the family can view/add/edit; only admins can remove.
-- Role changes go through set_family_head (a trigger below blocks direct role edits).
create policy "read members"   on public.family_members for select using (is_member(family_id));
create policy "add members"    on public.family_members for insert
  with check (is_member(family_id) and user_id is null and role = 'member');
create policy "edit members"   on public.family_members for update using (is_member(family_id)) with check (is_member(family_id));
create policy "remove members" on public.family_members for delete using (is_admin(family_id) and role <> 'head');

create or replace function public.guard_member_update() returns trigger
language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.user_id is distinct from old.user_id or new.family_id <> old.family_id then
      raise exception 'Not allowed';
    end if;
    if new.role <> old.role and not (public.is_admin(old.family_id) and old.role <> 'head' and new.role <> 'head') then
      raise exception 'Only admins can change roles; use "Make head" to change the head';
    end if;
  end if;
  return new;
end $$;
create trigger guard_member_update before update on public.family_members
  for each row execute function public.guard_member_update();

-- Shared family data: full access for members.
do $$
declare t text;
begin
  foreach t in array array['pets', 'vehicles', 'bills', 'bill_payments', 'savings_goals', 'wallet_transactions', 'messages'] loop
    execute format('create policy "members select" on public.%I for select using (is_member(family_id))', t);
    execute format('create policy "members insert" on public.%I for insert with check (is_member(family_id))', t);
    execute format('create policy "members update" on public.%I for update using (is_member(family_id)) with check (is_member(family_id))', t);
    execute format('create policy "members delete" on public.%I for delete using (is_member(family_id))', t);
  end loop;
end $$;

-- Chat: you can only post as yourself, and only edit/delete your own messages.
drop policy "members insert" on public.messages;
drop policy "members update" on public.messages;
drop policy "members delete" on public.messages;
create policy "post as self" on public.messages for insert
  with check (is_member(family_id) and sender_id = auth.uid() and not is_system);
create policy "delete own" on public.messages for delete using (sender_id = auth.uid());

-- Expenses & budgets: family scope shared; personal scope private to creator.
create policy "read expenses" on public.expenses for select
  using (is_member(family_id) and (scope = 'family' or created_by = auth.uid()));
create policy "add expenses" on public.expenses for insert
  with check (is_member(family_id) and created_by = auth.uid());
create policy "edit expenses" on public.expenses for update
  using (is_member(family_id) and (created_by = auth.uid() or (scope = 'family' and is_admin(family_id))))
  with check (is_member(family_id));
create policy "delete expenses" on public.expenses for delete
  using (is_member(family_id) and (created_by = auth.uid() or (scope = 'family' and is_admin(family_id))));

create policy "read budgets" on public.budgets for select
  using (is_member(family_id) and (scope = 'family' or created_by = auth.uid()));
create policy "write family budgets" on public.budgets for all
  using (is_member(family_id) and ((scope = 'family' and is_admin(family_id)) or (scope = 'personal' and created_by = auth.uid())))
  with check (is_member(family_id) and ((scope = 'family' and is_admin(family_id)) or (scope = 'personal' and created_by = auth.uid())));

-- ---------------------------------------------------------------------------
-- Realtime (chat) and storage (profile photos)
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table public.messages;

insert into storage.buckets (id, name, public) values ('photos', 'photos', true)
on conflict (id) do nothing;

-- Paths: <family_id>/<anything> or users/<user_id>/<anything>
create policy "upload photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (
    ((storage.foldername(name))[1] = 'users' and (storage.foldername(name))[2] = auth.uid()::text)
    or (storage.foldername(name))[1] in (select family_id::text from public.family_members where user_id = auth.uid())));
create policy "replace photos" on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (
    ((storage.foldername(name))[1] = 'users' and (storage.foldername(name))[2] = auth.uid()::text)
    or (storage.foldername(name))[1] in (select family_id::text from public.family_members where user_id = auth.uid())));
