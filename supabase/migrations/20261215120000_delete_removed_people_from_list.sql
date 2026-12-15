-- Let Owners and Admins delete removed or rejected people from the People &
-- Access list. Nothing is erased: the profile is marked 'deleted', so past
-- cards, comments, stage history and the access history keep the person's
-- name. A person who is still a default owner in Settings → Workflow ownership
-- must be replaced there first, so new content is never assigned to them.
begin;

alter table public.profiles
  drop constraint if exists profiles_access_status_check;
alter table public.profiles
  add constraint profiles_access_status_check
  check (
    access_status in (
      'preconfigured', 'pending', 'active', 'paused', 'rejected', 'deleted'
    )
  );

create or replace function public.delete_profile_from_list(p_profile_id uuid)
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
    raise exception 'Only an active Owner or Admin can delete a person from the list';
  end if;

  select * into target from public.profiles where id = p_profile_id for update;
  if target.id is null then raise exception 'Profile not found'; end if;
  if exists (select 1 from public.workspace_owners where profile_id = p_profile_id) then
    raise exception 'Owner accounts are protected and cannot be deleted';
  end if;
  if target.id = actor then raise exception 'You cannot delete your own account'; end if;
  if not is_primary and exists (
    select 1 from public.user_roles where profile_id = p_profile_id and role = 'admin'
  ) then
    raise exception 'Only Aditi can delete an Admin';
  end if;
  if target.access_status <> 'rejected' then
    raise exception 'Only removed or rejected people can be deleted from the list';
  end if;
  if exists (
    select 1 from public.workflow_raci_defaults where profile_id = p_profile_id
  ) then
    raise exception '% is still a default owner in Settings → Workflow ownership. Replace them there first.',
      coalesce(nullif(target.full_name, ''), 'This person');
  end if;

  update public.profiles
  set is_active = false, access_status = 'deleted'
  where id = p_profile_id;

  delete from public.user_roles where profile_id = p_profile_id;

  insert into public.user_access_history (
    actor_id, target_profile_id, target_active, target_roles
  ) values (actor, p_profile_id, false, '{}'::public.app_role[]);
end;
$$;

revoke all on function public.delete_profile_from_list(uuid) from public, anon;
grant execute on function public.delete_profile_from_list(uuid) to authenticated;

commit;
