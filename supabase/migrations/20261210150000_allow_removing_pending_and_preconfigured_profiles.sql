create or replace function public.remove_profile_from_workspace(p_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.profiles%rowtype;
  actor uuid := (select private.current_profile_id());
  is_primary boolean := (select private.is_primary_owner());
begin
  if actor is null or not (
    is_primary
    or (
      (select private.current_user_active())
      and ((select private.is_owner()) or (select private.has_role('admin')))
    )
  ) then
    raise exception 'Only an active Owner or Admin can remove a person';
  end if;

  select * into target from public.profiles where id = p_profile_id for update;
  if target.id is null then raise exception 'Profile not found'; end if;
  if exists (select 1 from public.workspace_owners where profile_id = p_profile_id) then
    raise exception 'Owner accounts are protected and cannot be removed';
  end if;
  if target.id = actor then raise exception 'You cannot remove your own account'; end if;
  if not is_primary and exists (
    select 1 from public.user_roles where profile_id = p_profile_id and role = 'admin'
  ) then
    raise exception 'Only Aditi can remove another Admin';
  end if;
  if target.access_status = 'rejected' then
    raise exception 'This person is already removed or rejected';
  end if;

  update public.profiles
  set is_active = false, access_status = 'rejected'
  where id = p_profile_id;

  delete from public.user_roles where profile_id = p_profile_id;

  insert into public.user_access_history (
    actor_id, target_profile_id, target_active, target_roles
  ) values (actor, p_profile_id, false, '{}'::public.app_role[]);
end;
$$;

revoke all on function public.remove_profile_from_workspace(uuid) from public, anon;
grant execute on function public.remove_profile_from_workspace(uuid) to authenticated;
