-- After posting, someone opens the post on every platform and ticks that it is
-- live and looks right. A card cannot finish until every platform is ticked.
begin;

alter table public.content_links
  add column checked_at timestamptz,
  add column checked_by uuid references public.profiles(id);

-- A changed link is a different post, so it has to be checked again.
create function private.reset_post_check()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  new.checked_at := null;
  new.checked_by := null;
  return new;
end;
$$;
revoke all on function private.reset_post_check() from public, anon, authenticated;
create trigger content_links_reset_post_check
  before update of url on public.content_links
  for each row when (new.url is distinct from old.url)
  execute function private.reset_post_check();

create function public.set_post_checked(p_item_id uuid, p_platform text, p_checked boolean)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  item public.content_items;
  actor uuid := (select private.current_profile_id());
begin
  if actor is null or not (select private.current_user_active()) then
    raise exception 'Authentication required';
  end if;
  if p_checked is null then raise exception 'Choose ticked or not ticked'; end if;
  select * into item from public.content_items where id = p_item_id for update;
  if item.id is null then raise exception 'Content item not found'; end if;
  if not (
    (select private.has_role('admin')) or (select private.is_assigned(item.id))
  ) then raise exception 'Only people on this card can tick its posts'; end if;
  if item.lifecycle <> 'active' then
    raise exception 'This card is no longer active';
  end if;
  if item.current_stage not in ('upload', 'post_upload_metrics') then
    raise exception 'Posts can be checked from the Upload stage onwards';
  end if;

  update public.content_links set
    checked_at = case when p_checked then now() end,
    checked_by = case when p_checked then actor end
  where content_item_id = item.id and kind = 'published_post'
    and platform = p_platform;
  if not found then
    raise exception 'Add the % post link first', p_platform;
  end if;

  insert into public.stage_history (
    content_item_id, from_stage, to_stage, action, actor_id, note
  ) values (
    item.id, item.current_stage, item.current_stage, 'edited', actor,
    p_platform || case when p_checked
      then ' post checked: live and looks right'
      else ' post check removed' end
  );
end;
$$;
revoke all on function public.set_post_checked(uuid, text, boolean) from public, anon;
grant execute on function public.set_post_checked(uuid, text, boolean) to authenticated;

create or replace function private.require_post_links()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  missing text;
  finishing boolean := new.stage_status is distinct from old.stage_status
    and new.stage_status in ('pending_approval', 'approved');
begin
  if new.current_stage = 'post_upload_metrics' and (
    finishing
    or (new.workflow_step is distinct from old.workflow_step
      and new.workflow_step in ('Live link captured', 'Learning note'))
  ) then
    select string_agg(wanted.platform, ', ' order by wanted.position) into missing
    from unnest(private.item_platforms(new)) with ordinality wanted(platform, position)
    where not exists (
      select 1 from public.content_links l
      where l.content_item_id = new.id and l.kind = 'published_post'
        and l.platform = wanted.platform
    );
    if missing is not null then
      raise exception 'Add the post link first: %', missing;
    end if;
  end if;
  if new.current_stage = 'post_upload_metrics' and finishing then
    select string_agg(wanted.platform, ', ' order by wanted.position) into missing
    from unnest(private.item_platforms(new)) with ordinality wanted(platform, position)
    where not exists (
      select 1 from public.content_links l
      where l.content_item_id = new.id and l.kind = 'published_post'
        and l.platform = wanted.platform and l.checked_at is not null
    );
    if missing is not null then
      raise exception 'Open the post and tick that it looks right first: %', missing;
    end if;
  end if;
  return new;
end;
$$;

notify pgrst, 'reload schema';
commit;
