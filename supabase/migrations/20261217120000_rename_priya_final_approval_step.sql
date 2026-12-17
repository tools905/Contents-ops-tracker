-- Priya has left AAFM; Chahal now gives final approval in Production.
-- Rename the checklist step so the app and the database accept the same name.
begin;

create or replace function public.update_workflow_step(p_item_id uuid, p_workflow_step text)
 RETURNS content_items
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      else array['Edit or design', 'Harshit quality check', 'Chahal final approval'] end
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
$function$

;

update public.content_items
set workflow_step = 'Chahal final approval'
where workflow_step = 'Priya final approval';

commit;
