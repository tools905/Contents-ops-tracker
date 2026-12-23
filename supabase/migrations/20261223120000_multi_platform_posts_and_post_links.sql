-- Promotional posts can go to several platforms on one card, each with its own
-- content type. Every published post needs its link before the card can pass
-- "Live link captured".
begin;

create function private.valid_platform_targets(p_targets jsonb)
returns boolean
language sql
immutable
set search_path to ''
as $$
  select case
    when jsonb_typeof(p_targets) is distinct from 'array' then false
    else jsonb_array_length(p_targets) >= 2
      and (
        select count(distinct target ->> 'platform') = count(*)
          and bool_and(coalesce(case target ->> 'platform'
            when 'Instagram' then target ->> 'content_type' in ('Reel', 'Post', 'Carousel')
            when 'YouTube' then target ->> 'content_type' in ('Short', 'Video')
            when 'LinkedIn' then target ->> 'content_type' in ('Post', 'Carousel')
            when 'Facebook' then target ->> 'content_type' in ('Post', 'Carousel')
            when 'X' then target ->> 'content_type' = 'Post'
            else false end, false))
        from jsonb_array_elements(p_targets) target
      )
  end;
$$;
revoke all on function private.valid_platform_targets(jsonb) from public, anon;

-- Null means the card has one platform, held in platform and content_type.
-- When set, the first entry always matches platform and content_type.
alter table public.content_items add column platform_targets jsonb;
alter table public.content_items add constraint content_items_platform_targets_check check (
  platform_targets is null or (
    content_pillar = 'promotional'
    and private.valid_platform_targets(platform_targets)
    and platform_targets -> 0 ->> 'platform' = platform
    and platform_targets -> 0 ->> 'content_type' = content_type
  )
);

alter table public.content_links add column platform text;
create unique index content_links_one_post_per_platform_idx
  on public.content_links (content_item_id, platform)
  where kind = 'published_post';

-- Links are saved only through save_post_link, so its checks always apply.
revoke insert, update, delete on public.content_links from authenticated;

create function private.item_platforms(p_item public.content_items)
returns text[]
language sql
immutable
set search_path to ''
as $$
  select case when p_item.platform_targets is null then array[p_item.platform]
  else array(
    select target ->> 'platform'
    from jsonb_array_elements(p_item.platform_targets) with ordinality t(target, position)
    order by position
  ) end;
$$;
revoke all on function private.item_platforms(public.content_items) from public, anon;

create function private.require_post_links()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare missing text;
begin
  if new.current_stage = 'post_upload_metrics' and (
    (new.workflow_step is distinct from old.workflow_step
      and new.workflow_step in ('Live link captured', 'Learning note'))
    or (new.stage_status is distinct from old.stage_status
      and new.stage_status in ('pending_approval', 'approved'))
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
  return new;
end;
$$;
revoke all on function private.require_post_links() from public, anon, authenticated;

create trigger content_items_require_post_links
  before update on public.content_items
  for each row execute function private.require_post_links();

create function public.save_post_link(p_item_id uuid, p_platform text, p_url text)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  item public.content_items;
  actor uuid := (select private.current_profile_id());
  new_url text := trim(coalesce(p_url, ''));
begin
  if actor is null or not (select private.current_user_active()) then
    raise exception 'Authentication required';
  end if;
  select * into item from public.content_items where id = p_item_id for update;
  if item.id is null then raise exception 'Content item not found'; end if;
  if not (
    (select private.has_role('admin')) or (select private.is_assigned(item.id))
  ) then raise exception 'Only people on this card can add its post link'; end if;
  if item.lifecycle = 'archived' then
    raise exception 'Restore this card before changing its links';
  end if;
  if item.current_stage not in ('upload', 'post_upload_metrics') then
    raise exception 'Post links can be added from the Upload stage onwards';
  end if;
  if not (coalesce(p_platform, '') = any(private.item_platforms(item))) then
    raise exception 'This card is not published on that platform';
  end if;
  if new_url !~* '^https?://[^[:space:]/]+\.[^[:space:]]+$' then
    raise exception 'Paste the full post link, starting with https://';
  end if;

  insert into public.content_links (
    content_item_id, kind, label, url, platform, created_by
  ) values (
    item.id, 'published_post', p_platform || ' post', new_url, p_platform, actor
  )
  on conflict (content_item_id, platform) where kind = 'published_post'
  do update set url = excluded.url, created_by = excluded.created_by;

  insert into public.stage_history (
    content_item_id, from_stage, to_stage, action, actor_id, note
  ) values (
    item.id, item.current_stage, item.current_stage, 'edited', actor,
    p_platform || ' post link saved: ' || new_url
  );
end;
$$;
revoke all on function public.save_post_link(uuid, text, text) from public, anon;
grant execute on function public.save_post_link(uuid, text, text) to authenticated;

-- Replaced rather than overloaded, so calls without the new argument still work.
drop function public.create_content_item(
  text, text, text, public.content_pillar, timestamptz, text, uuid[]
);
create function public.create_content_item(
  p_title text,
  p_content_type text,
  p_platform text,
  p_pillar public.content_pillar,
  p_due_at timestamptz,
  p_workflow_route text,
  p_accountable_ids uuid[] default '{}'::uuid[],
  p_platform_targets jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $$
declare
  item_id uuid;
  initial_stage public.pipeline_stage;
  actor uuid := (select private.current_profile_id());
begin
  if actor is null or not (
    (select private.has_role('admin')) or (select private.has_role('content_producer'))
  ) then raise exception 'This login cannot create content'; end if;
  if p_workflow_route not in ('full', 'design', 'ad_hoc') then
    raise exception 'Choose a valid workflow route';
  end if;
  if exists (
    select 1 from unnest(coalesce(p_accountable_ids, '{}')) assigned(profile_id)
    where not exists (select 1 from public.profiles p where p.id = assigned.profile_id)
  ) then raise exception 'Choose accountable people from the team directory'; end if;
  if p_platform_targets is not null then
    if p_pillar <> 'promotional' then
      raise exception 'Only promotional posts can go to several platforms';
    end if;
    if not private.valid_platform_targets(p_platform_targets) then
      raise exception 'Choose at least two platforms, each with a valid content type';
    end if;
  end if;

  initial_stage := case when p_workflow_route = 'ad_hoc'
    then 'production'::public.pipeline_stage else 'idea'::public.pipeline_stage end;

  insert into public.content_items (
    title, content_type, platform, platform_targets, content_pillar, due_at,
    workflow_route, workflow_step, current_stage, created_by
  ) values (
    trim(p_title),
    coalesce(p_platform_targets -> 0 ->> 'content_type', p_content_type),
    coalesce(p_platform_targets -> 0 ->> 'platform', p_platform),
    p_platform_targets, p_pillar, p_due_at, p_workflow_route,
    case when p_workflow_route = 'ad_hoc' then 'Ad hoc publish check' else 'Topic research' end,
    initial_stage, actor
  ) returning id into item_id;

  perform private.assign_default_raci(item_id);
  if coalesce(cardinality(p_accountable_ids), 0) > 0 then
    delete from public.item_stage_assignments
    where content_item_id = item_id and stage = initial_stage
      and assignment_type = 'accountable';
    insert into public.item_stage_assignments (
      content_item_id, stage, profile_id, assignment_type
    ) select item_id, initial_stage, unnest(p_accountable_ids), 'accountable';
  end if;

  insert into public.stage_history (
    content_item_id, to_stage, action, actor_id, note, metadata
  ) values (
    item_id, initial_stage, 'created', actor,
    case when p_workflow_route = 'ad_hoc'
      then 'Ad hoc item entered at the publish-readiness checkpoint'
      else 'Content item created' end,
    jsonb_build_object('workflow_route', p_workflow_route)
  );
  return item_id;
end;
$$;
revoke all on function public.create_content_item(
  text, text, text, public.content_pillar, timestamptz, text, uuid[], jsonb
) from public, anon;
grant execute on function public.create_content_item(
  text, text, text, public.content_pillar, timestamptz, text, uuid[], jsonb
) to authenticated;

notify pgrst, 'reload schema';
commit;
