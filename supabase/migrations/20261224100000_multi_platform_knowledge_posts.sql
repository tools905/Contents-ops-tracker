-- Knowledge posts can go to several platforms too, like promotional posts.
begin;

alter table public.content_items drop constraint content_items_platform_targets_check;
alter table public.content_items add constraint content_items_platform_targets_check check (
  platform_targets is null or (
    content_pillar in ('promotional', 'knowledge')
    and private.valid_platform_targets(platform_targets)
    and platform_targets -> 0 ->> 'platform' = platform
    and platform_targets -> 0 ->> 'content_type' = content_type
  )
);

create or replace function public.create_content_item(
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
    if p_pillar not in ('promotional', 'knowledge') then
      raise exception 'Only promotional and knowledge posts can go to several platforms';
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
commit;
