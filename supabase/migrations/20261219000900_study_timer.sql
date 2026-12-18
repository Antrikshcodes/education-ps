begin;
-- Invoked inside the account revision transaction by the server writer.
create function public.planner_timer(p_owner uuid, p_task uuid, p_event text, p_minutes integer)
returns void language plpgsql security invoker set search_path='' as $$
declare
  stamp timestamptz := clock_timestamp();
  s public.study_sessions%rowtype;
begin
  perform 1 from public.study_tasks where user_id=p_owner and id=p_task and plan_id is not null
    and status in ('pending','in_progress') for update;
  if not found then raise insufficient_privilege; end if;
  if p_event='start' then
    insert into public.study_sessions(user_id,task_id,started_at,running_since,target_minutes,state)
      values (p_owner,p_task,stamp,stamp,p_minutes,'running');
    update public.study_tasks set status='in_progress' where user_id=p_owner and id=p_task;
    return;
  end if;
  select * into s from public.study_sessions where user_id=p_owner and task_id=p_task for update;
  if not found or s.state='finished' or
    (p_event='pause' and s.state<>'running') or (p_event='resume' and s.state<>'paused')
    or p_event not in ('pause','resume','finish') then
    raise exception 'Invalid timer transition' using errcode='PT409';
  end if;
  if s.state='running' then
    s.elapsed_ms := s.elapsed_ms+greatest(0,floor(extract(epoch from stamp-s.running_since)*1000))::bigint;
  end if;
  update public.study_sessions set
    elapsed_ms=s.elapsed_ms, running_since=case when p_event='resume' then stamp end,
    ended_at=case when p_event='finish' then stamp end,
    state=case p_event when 'pause' then 'paused' when 'resume' then 'running' else 'finished' end
    where id=s.id and user_id=p_owner;
  if p_event='finish' then
    update public.study_tasks set status='completed',completed_at=stamp where user_id=p_owner and id=p_task;
  end if;
end;
$$;
revoke all on function public.planner_timer(uuid,uuid,text,integer) from public,anon,authenticated;
grant execute on function public.planner_timer(uuid,uuid,text,integer) to service_role;
commit;
