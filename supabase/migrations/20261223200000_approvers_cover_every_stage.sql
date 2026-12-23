-- Any Content Approver can approve any stage they did not submit themselves,
-- so cards never wait for one person or for the Owner. The Accountable person
-- keeps the same rights as before.
begin;

create or replace function private.stage_approvers(p_item_id uuid, p_stage public.pipeline_stage)
returns setof uuid
language sql
stable
security definer
set search_path to ''
as $$
  with submitter as (
    select private.stage_submitter(p_item_id, p_stage) as id
  )
  select p.id from public.profiles p, submitter s
  where p.is_active
    and (
      (
        exists (
          select 1 from public.item_stage_assignments a
          where a.content_item_id = p_item_id and a.stage = p_stage
            and a.assignment_type = 'accountable' and a.profile_id = p.id
        )
        and (p_stage not in ('script', 'production') or p.id is distinct from s.id)
      )
      or (
        exists (
          select 1 from public.user_roles r
          where r.profile_id = p.id and r.role = 'content_approver'
        )
        and p.id is distinct from s.id
      )
    );
$$;

-- Approvers must be able to open every card they can approve.
create or replace function private.can_view_item(item_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select (select private.current_user_active()) and (
    (select private.has_role('admin'))
    or (select private.has_role('read_only_stakeholder'))
    or (select private.has_role('content_approver'))
    or (select private.is_assigned(item_id))
    or exists (
      select 1 from public.content_items i
      where i.id = item_id
        and (select private.has_role('monitoring'))
        and (i.published_at is not null or i.current_stage = 'post_upload_metrics')
    )
  );
$$;

commit;
