begin;
-- The API validates a full snapshot. Only commit against that exact revision.
create function public.planner_change(p_owner uuid,p_revision integer,p_data jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare
  act text := p_data->>'action';
  target uuid := (p_data->>'id')::uuid;
  rev integer;
  item jsonb;
  t public.study_tasks%rowtype;
  p public.study_plans%rowtype;
begin
  insert into public.planner_accounts(user_id) values(p_owner) on conflict do nothing;
  update public.planner_accounts set revision=revision+1 where user_id=p_owner and revision=p_revision
    returning revision into rev;
  if not found then raise exception 'Stale calendar' using errcode='PT409'; end if;
  if act='plan' then
    p:=jsonb_populate_record(null::public.study_plans,p_data->'plan');
    if exists(select 1 from public.study_plans where user_id=p_owner and timezone<>p.timezone)
      then raise invalid_parameter_value; end if;
    insert into public.study_plans(user_id,title,description,subject,goal,start_date,end_date,exam_date,timezone,topics,availability,focus)
      values(p_owner,p.title,p.description,p.subject,p.goal,p.start_date,p.end_date,p.exam_date,p.timezone,p.topics,p.availability,p.focus);
  elsif act='timer' then
    perform public.planner_timer(p_owner,target,p_data->>'event',(p_data->>'minutes')::integer);
  elsif act in ('insert','edit','move') then
    if jsonb_array_length(p_data->'tasks') not between 1 and 100 then raise invalid_parameter_value; end if;
    for item in select value from jsonb_array_elements(p_data->'tasks') loop
      t:=jsonb_populate_record(null::public.study_tasks,item);
      if act='insert' then
        insert into public.study_tasks(user_id,plan_id,title,description,subject,topic,task_type,priority,
          scheduled_at,duration_minutes,status,due_date)
          values(p_owner,t.plan_id,t.title,t.description,t.subject,t.topic,t.task_type,t.priority,
            t.scheduled_at,t.duration_minutes,'pending',t.due_date);
      else
        if exists(select 1 from public.study_sessions where user_id=p_owner and task_id=t.id and state<>'finished')
          then raise exception 'Active timer' using errcode='PT409'; end if;
        if act='move' then
          update public.study_tasks set scheduled_at=t.scheduled_at
            where user_id=p_owner and id=t.id and plan_id is not null and status in ('pending','in_progress');
        else
          update public.study_tasks set title=t.title,description=t.description,subject=t.subject,
            topic=t.topic,task_type=t.task_type,priority=t.priority,scheduled_at=t.scheduled_at,
            duration_minutes=t.duration_minutes,due_date=t.due_date
            where user_id=p_owner and id=t.id and plan_id=t.plan_id and status<>'completed';
        end if;
        if not found then raise insufficient_privilege; end if;
      end if;
    end loop;
  elsif act in ('delete','status') then
    if exists(select 1 from public.study_sessions where user_id=p_owner and task_id=target and state<>'finished')
      then raise exception 'Active timer' using errcode='PT409'; end if;
    if act='delete' then
      delete from public.study_tasks where user_id=p_owner and id=target and plan_id is not null;
    else
      update public.study_tasks set status=p_data->>'status',
        completed_at=case when p_data->>'status'='completed' then coalesce(completed_at,now()) end
        where user_id=p_owner and id=target and plan_id is not null;
    end if;
    if not found then raise insufficient_privilege; end if;
  else raise invalid_parameter_value;
  end if;

  if act in ('insert','edit','move','status') and exists (
    select from (
      select scheduled_at, lag(scheduled_at+duration_minutes*interval '1 minute')
        over (order by scheduled_at,id) as prior_end
      from public.study_tasks where user_id=p_owner and plan_id is not null and status<>'skipped'
    ) slots where scheduled_at<prior_end
  ) then raise exception 'Overlapping tasks' using errcode='PT409'; end if;
  return rev;
end;
$$;
revoke all on function public.planner_change(uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.planner_change(uuid,integer,jsonb) to service_role;
commit;
