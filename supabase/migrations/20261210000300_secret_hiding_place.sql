-- FamilyMan: the creator (or any participant) chooses where in the app a secret plan's
-- entry point is hidden. Only participants ever see it there (rooms are invisible to everyone else).

alter table public.planning_rooms
  add column hide_in text not null default 'calendar'
  check (hide_in in ('calendar', 'chat', 'more', 'budget', 'savings', 'vehicles'));

create or replace function public.set_room_place(p_room uuid, p_place text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not can_use_room(p_room) then raise exception 'This planning chat is closed'; end if;
  if p_place not in ('calendar', 'chat', 'more', 'budget', 'savings', 'vehicles') then
    raise exception 'Unknown place';
  end if;
  update planning_rooms set hide_in = p_place where id = p_room;
end $$;
