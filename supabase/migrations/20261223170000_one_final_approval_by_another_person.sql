-- Final approval happens once, at the end of Production.
-- * Script and Production: one approval from the Accountable person or any
--   Content Approver, as long as they did not submit that stage themselves.
-- * Upload: no approval. Submitting it moves the card to Post-Upload.
-- * Every other stage: the Accountable person approves, as before.
-- Also fixes the Owner override, which failed on an untyped notification kind.
begin;

-- Who asked for the approval the card is waiting on.
create function private.stage_submitter(p_item_id uuid, p_stage public.pipeline_stage)
returns uuid
language sql
stable
security definer
set search_path to ''
as $$
  select h.actor_id from public.stage_history h
  where h.content_item_id = p_item_id and h.action = 'submitted'
    and h.from_stage = p_stage
  order by h.created_at desc, h.id desc
  limit 1;
$$;
revoke all on function private.stage_submitter(uuid, public.pipeline_stage)
from public, anon, authenticated;

-- Everyone who may approve the given stage of a card right now.
create function private.stage_approvers(p_item_id uuid, p_stage public.pipeline_stage)
returns setof uuid
language sql
stable
security definer
set search_path to ''
as $$
  select p.id from public.profiles p
  where p.is_active
    and (
      exists (
        select 1 from public.item_stage_assignments a
        where a.content_item_id = p_item_id and a.stage = p_stage
          and a.assignment_type = 'accountable' and a.profile_id = p.id
      )
      or (p_stage in ('script', 'production') and exists (
        select 1 from public.user_roles r
        where r.profile_id = p.id and r.role = 'content_approver'
      ))
    )
    and (
      p_stage not in ('script', 'production')
      or p.id is distinct from private.stage_submitter(p_item_id, p_stage)
    );
$$;
revoke all on function private.stage_approvers(uuid, public.pipeline_stage)
from public, anon, authenticated;

create or replace function public.submit_current_stage(p_item_id uuid)
returns public.content_items
language plpgsql
security definer
set search_path to ''
as $$
declare
  item public.content_items;
  actor uuid := (select private.current_profile_id());
  actor_name text;
begin
  if actor is null then raise exception 'Authentication required'; end if;
  select * into item from public.content_items where id = p_item_id for update;
  if item.id is null then raise exception 'Content item not found'; end if;
  if item.lifecycle <> 'active' then raise exception 'Only active items can be submitted'; end if;
  if item.stage_status not in ('in_progress', 'changes_requested') then
    raise exception 'This stage is already awaiting approval';
  end if;
  if not (
    (select private.has_role('admin'))
    or (select private.is_assigned(item.id, 'responsible', item.current_stage))
    or (select private.is_assigned(item.id, 'accountable', item.current_stage))
  ) then raise exception 'You are not assigned to submit this stage'; end if;

  if item.current_stage = 'upload' then
    update public.content_items set
      current_stage = 'post_upload_metrics',
      stage_status = 'in_progress',
      workflow_step = 'Publish confirmation',
      due_at = null,
      published_at = coalesce(published_at, now())
    where id = item.id returning * into item;
    insert into public.stage_history (
      content_item_id, from_stage, to_stage, action, actor_id, note
    ) values (
      item.id, 'upload', 'post_upload_metrics', 'submitted', actor,
      'Posted. Final approval was given in Production.'
    );
    return item;
  end if;

  update public.content_items set stage_status = 'pending_approval'
  where id = item.id returning * into item;
  insert into public.stage_history (
    content_item_id, from_stage, to_stage, action, actor_id
  ) values (item.id, item.current_stage, item.current_stage, 'submitted', actor);
  select full_name into actor_name from public.profiles where id = actor;
  insert into public.notifications (
    recipient_id, content_item_id, kind, title, body, dedupe_key
  )
  select approver, item.id, 'approval_needed', 'Approval needed: ' || item.title,
    coalesce(actor_name, 'A teammate') || ' is asking for your approval of the '
      || replace(item.current_stage::text, '_', ' ') || ' stage.',
    'approval:' || item.id::text || ':' || item.current_stage::text || ':' || approver::text
  from private.stage_approvers(item.id, item.current_stage) approver
  on conflict (dedupe_key) do update
    set created_at = now(), read_at = null, body = excluded.body;
  return item;
end;
$$;

create or replace function public.advance_content_item(
  p_item_id uuid,
  p_next_due_at timestamptz default null,
  p_override_reason text default null
)
returns public.content_items
language plpgsql
security definer
set search_path to ''
as $$
declare
  item public.content_items;
  previous_stage public.pipeline_stage;
  next_stage public.pipeline_stage;
  is_approver boolean := false;
  submitter uuid;
  approver_names text;
  history_kind public.history_action := 'approved';
  actor uuid := (select private.current_profile_id());
  skipped text[] := '{}';
begin
  if actor is null then raise exception 'Authentication required'; end if;
  select * into item from public.content_items where id = p_item_id for update;
  if item.id is null then raise exception 'Content item not found'; end if;
  previous_stage := item.current_stage;
  if item.lifecycle <> 'active' or item.stage_status <> 'pending_approval' then
    raise exception 'Stage is not awaiting approval';
  end if;

  submitter := private.stage_submitter(item.id, item.current_stage);
  is_approver := (select private.current_user_active()) and exists (
    select 1 from private.stage_approvers(item.id, item.current_stage) approver
    where approver = actor
  );
  if not is_approver then
    if not (select private.is_owner()) then
      select string_agg(p.full_name, ', ' order by p.full_name) into approver_names
      from private.stage_approvers(item.id, item.current_stage) approver
      join public.profiles p on p.id = approver;
      if submitter = actor and item.current_stage in ('script', 'production') then
        raise exception 'You asked for this approval, so someone else must give it: %',
          coalesce(approver_names, 'the Owner');
      end if;
      raise exception 'This approval can be given by: %', coalesce(approver_names, 'the Owner');
    end if;
    if char_length(trim(coalesce(p_override_reason, ''))) < 6 then
      raise exception 'An Owner override reason is required';
    end if;
    history_kind := 'override_advanced';
  end if;

  next_stage := case item.workflow_route
    when 'design' then case item.current_stage
      when 'idea' then 'production'::public.pipeline_stage
      when 'production' then 'upload'::public.pipeline_stage
      when 'upload' then 'post_upload_metrics'::public.pipeline_stage
      else null end
    when 'ad_hoc' then case item.current_stage
      when 'production' then 'upload'::public.pipeline_stage
      when 'upload' then 'post_upload_metrics'::public.pipeline_stage
      else null end
    else case item.current_stage
      when 'idea' then 'script'::public.pipeline_stage
      when 'script' then 'shoot'::public.pipeline_stage
      when 'shoot' then 'production'::public.pipeline_stage
      when 'production' then 'upload'::public.pipeline_stage
      when 'upload' then 'post_upload_metrics'::public.pipeline_stage
      else null end
  end;

  if item.workflow_route = 'design' and item.current_stage = 'idea' then
    skipped := array['script', 'shoot'];
  elsif item.workflow_route = 'ad_hoc' and item.current_stage = 'production' then
    skipped := array['idea', 'script', 'shoot'];
  end if;

  if next_stage is null then
    update public.content_items set
      stage_status = 'approved', lifecycle = 'closed', closed_at = now(),
      due_at = null
    where id = item.id returning * into item;
    insert into public.stage_history (
      content_item_id, from_stage, to_stage, action, actor_id, note, metadata
    ) values (
      item.id, previous_stage, null,
      case when history_kind = 'override_advanced'
        then 'override_advanced'::public.history_action
        else 'closed'::public.history_action end,
      actor, p_override_reason,
      jsonb_build_object(
        'workflow_route', item.workflow_route,
        'submitted_by', submitter
      )
    );
  else
    update public.content_items set
      current_stage = next_stage,
      stage_status = 'in_progress',
      due_at = p_next_due_at,
      workflow_step = case next_stage
        when 'script' then 'Drafting'
        when 'shoot' then 'Shoot brief'
        when 'production' then 'Edit or design'
        when 'upload' then 'Platform scheduling'
        else 'Publish confirmation' end,
      published_at = case when next_stage = 'post_upload_metrics'
        then coalesce(published_at, now()) else published_at end
    where id = item.id returning * into item;
    insert into public.stage_history (
      content_item_id, from_stage, to_stage, action, actor_id, note, metadata
    ) values (
      item.id, previous_stage, next_stage, history_kind, actor,
      p_override_reason,
      jsonb_build_object(
        'submitted_by', submitter,
        'workflow_route', item.workflow_route,
        'skipped_stages', to_jsonb(skipped)
      )
    );
  end if;

  if history_kind = 'override_advanced' then
    insert into public.notifications (
      recipient_id, content_item_id, kind, title, body, dedupe_key
    )
    select distinct ur.profile_id, item.id, 'override_used'::public.notification_kind,
      'Owner override: ' || item.title, trim(p_override_reason),
      'override:' || item.id::text || ':' || now()::text || ':' || ur.profile_id::text
    from public.user_roles ur
    where ur.role in ('admin', 'content_approver');
  end if;
  return item;
end;
$$;

-- Anyone who can approve a stage can also send it back.
create or replace function public.request_stage_changes(p_item_id uuid, p_note text)
returns public.content_items
language plpgsql
security definer
set search_path to ''
as $$
declare
  item public.content_items;
  actor uuid := (select private.current_profile_id());
begin
  if actor is null then raise exception 'Authentication required'; end if;
  if char_length(trim(coalesce(p_note, ''))) < 2 then
    raise exception 'A change note is required';
  end if;
  select * into item from public.content_items where id = p_item_id for update;
  if item.id is null or item.stage_status <> 'pending_approval' then
    raise exception 'Stage is not awaiting approval';
  end if;
  if not (
    (select private.can_operate())
    or ((select private.current_user_active()) and exists (
      select 1 from private.stage_approvers(item.id, item.current_stage) approver
      where approver = actor
    ))
  ) then
    raise exception 'Only someone who can approve this stage can request changes';
  end if;
  update public.content_items set stage_status = 'changes_requested'
  where id = item.id returning * into item;
  insert into public.stage_history (
    content_item_id, from_stage, to_stage, action, actor_id, note
  ) values (
    item.id, item.current_stage, item.current_stage,
    'changes_requested', actor, p_note
  );
  return item;
end;
$$;

-- The last Production checkpoint no longer belongs to one person.
create or replace function public.update_workflow_step(p_item_id uuid, p_workflow_step text)
returns public.content_items
language plpgsql
security definer
set search_path to ''
as $$
declare
  item public.content_items;
  allowed_steps text[];
  actor uuid := (select private.current_profile_id());
begin
  if actor is null then raise exception 'Authentication required'; end if;
  select * into item from public.content_items where id = p_item_id for update;
  if item.id is null then raise exception 'Content item not found'; end if;
  if not (
    (select private.has_role('admin'))
    or (select private.is_assigned(item.id, 'responsible', item.current_stage))
  ) then raise exception 'Not authorized to update this checkpoint'; end if;
  allowed_steps := case item.current_stage
    when 'idea' then array['Topic research', 'HOD input', 'Calendar slot']
    when 'script' then array['Drafting', 'Subject-matter validation', 'Financial compliance']
    when 'shoot' then array['Shoot brief', 'Recording']
    when 'production' then case when item.workflow_route = 'ad_hoc'
      then array['Ad hoc publish check']
      else array['Edit or design', 'Harshit quality check', 'Final approval'] end
    when 'upload' then array['Platform scheduling', 'Publishing']
    else array['Publish confirmation', 'Live link captured', 'Learning note']
  end;
  if not (p_workflow_step = any(allowed_steps)) then
    raise exception 'Checkpoint does not belong to the current route and stage';
  end if;
  update public.content_items set workflow_step = p_workflow_step
  where id = item.id returning * into item;
  insert into public.stage_history (
    content_item_id, from_stage, to_stage, action, actor_id, note
  ) values (
    item.id, item.current_stage, item.current_stage, 'edited', actor,
    'Checkpoint moved to ' || p_workflow_step
  );
  return item;
end;
$$;

update public.content_items
set workflow_step = 'Final approval'
where workflow_step = 'Chahal final approval';

commit;
