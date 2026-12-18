begin;

-- One revision serializes changes across all plans sharing the same calendar.
create table public.planner_accounts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  revision integer not null default 0,
  window_start timestamptz,
  attempts integer not null default 0
);
create table public.study_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check(char_length(btrim(title)) between 1 and 100),
  subject text not null check(char_length(btrim(subject)) between 1 and 100),
  description text not null,
  goal text not null,
  start_date date not null,
  end_date date not null,
  exam_date date,
  timezone text not null,
  topics jsonb not null check(jsonb_typeof(topics)='array' and jsonb_array_length(topics) between 1 and 12),
  availability jsonb not null check(jsonb_typeof(availability)='object'),
  focus text not null check(focus in ('balanced','concepts','revision','exam')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id,id),
  check(end_date between start_date and start_date+365 and (exam_date is null or exam_date>=start_date))
);
create index planner_deadlines on public.study_plans(user_id,end_date);
create trigger touch_record before update on public.study_plans
  for each row execute function public.learnova_touch_updated_at();

-- Existing rows with no plan or task keep their original meaning.
alter table public.study_tasks
  add column plan_id uuid,
  add column description text,
  add column subject text,
  add column topic text,
  add column task_type text check(task_type in ('learn','revise','practice','quiz','flashcards','study')),
  add column priority text check(priority in ('low','medium','high','critical')),
  add column status text check(status in ('pending','in_progress','completed','skipped')),
  add column due_date date,
  add unique(user_id,id),
  add foreign key(user_id,plan_id) references public.study_plans(user_id,id) on delete cascade,
  add constraint scheduled_task check(plan_id is null or (
    scheduled_at is not null and duration_minutes is not null and duration_minutes between 5 and 240
    and status is not null and task_type is not null and priority is not null and due_date is not null
    and topic is not null and subject is not null and description is not null
    and (status='completed')=(completed_at is not null)));
create index planner_calendar on public.study_tasks(user_id,scheduled_at) where plan_id is not null;
create index planner_tasks on public.study_tasks(user_id,plan_id,status);

alter table public.study_sessions
  add column task_id uuid,
  add column running_since timestamptz,
  add column elapsed_ms bigint not null default 0 check(elapsed_ms>=0),
  add column target_minutes integer check(target_minutes between 5 and 240),
  add column state text check(state in ('running','paused','finished')),
  add foreign key(user_id,task_id) references public.study_tasks(user_id,id) on delete set null (task_id),
  add constraint timer_state check(state is null or (
    target_minutes is not null and (state='running')=(running_since is not null)
    and (state='finished')=(ended_at is not null)));
create unique index planner_single_timer on public.study_sessions(user_id) where state in ('running','paused');
create unique index planner_task_timer on public.study_sessions(user_id,task_id) where task_id is not null;

alter table public.planner_accounts enable row level security;
alter table public.study_plans enable row level security;
create policy read_plans on public.study_plans for select to authenticated using(user_id=(select auth.uid()));
create policy read_revision on public.planner_accounts for select to authenticated using(user_id=(select auth.uid()));
revoke all on public.study_plans,public.planner_accounts,public.study_tasks,public.study_sessions from public,anon,authenticated;
grant select on public.study_plans,public.study_tasks,public.study_sessions to authenticated;
grant select(user_id,revision) on public.planner_accounts to authenticated;
grant select,insert,update,delete on public.study_plans,public.planner_accounts,public.study_tasks,public.study_sessions to service_role;

create function public.planner_snapshot() returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
  'now',now(),
  'revision',coalesce((select revision from public.planner_accounts where user_id=auth.uid()),0),
  'plans',coalesce((select jsonb_agg(p order by p.created_at desc) from public.study_plans p where user_id=auth.uid()),'[]'),
  'tasks',coalesce((select jsonb_agg(t order by t.scheduled_at) from public.study_tasks t where user_id=auth.uid() and plan_id is not null),'[]'),
  'sessions',coalesce((select jsonb_agg(s order by s.started_at desc) from public.study_sessions s where user_id=auth.uid() and state is not null),'[]'))
$$;
revoke all on function public.planner_snapshot() from public,anon;
grant execute on function public.planner_snapshot() to authenticated;
commit;
