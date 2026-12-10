-- Family tree: optional links between members.
-- parent_id  = "child of" (one parent is enough; that parent's partner is the other parent).
-- partner_id = spouse/partner. Kept mutual: linking A to B also links B to A.
-- When a link is empty the app infers it from the member's relation (Son, Spouse, Mother…).

alter table public.family_members
  add column parent_id  uuid references public.family_members(id) on delete set null,
  add column partner_id uuid references public.family_members(id) on delete set null;

create or replace function public.check_member_links() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  cur uuid;
  hops int := 0;
begin
  if new.parent_id is not null then
    if new.parent_id = new.id then raise exception 'A person cannot be their own parent'; end if;
    if not exists (select 1 from family_members where id = new.parent_id and family_id = new.family_id) then
      raise exception 'Parent must be in the same family';
    end if;
    -- No loops: walk up from the new parent; we must never reach this member.
    cur := new.parent_id;
    while cur is not null and hops < 100 loop
      if cur = new.id then raise exception 'That would make someone their own ancestor'; end if;
      select parent_id into cur from family_members where id = cur;
      hops := hops + 1;
    end loop;
  end if;
  if new.partner_id is not null then
    if new.partner_id = new.id then raise exception 'A person cannot be their own partner'; end if;
    if not exists (select 1 from family_members where id = new.partner_id and family_id = new.family_id) then
      raise exception 'Partner must be in the same family';
    end if;
    if new.partner_id = new.parent_id then raise exception 'A parent cannot also be the partner'; end if;
  end if;
  return new;
end $$;

create trigger check_member_links before insert or update of parent_id, partner_id on public.family_members
  for each row execute function public.check_member_links();

-- Keep partner links mutual. Runs as definer so it can fix the other row too.
create or replace function public.sync_partner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if pg_trigger_depth() > 1 then return null; end if;
  if tg_op = 'UPDATE' and new.partner_id is not distinct from old.partner_id then return null; end if;
  -- Unlink whoever pointed at this member before, and whoever the new partner was with.
  update family_members set partner_id = null
    where partner_id = new.id and id is distinct from new.partner_id;
  if new.partner_id is not null then
    update family_members set partner_id = null
      where partner_id = new.partner_id and id <> new.id;
    update family_members set partner_id = new.id where id = new.partner_id;
  end if;
  return null;
end $$;

create trigger sync_partner after insert or update of partner_id on public.family_members
  for each row execute function public.sync_partner();
