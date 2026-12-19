begin;

-- Internal helpers are never RPCs. Only the migration owner can enter this schema.
create schema learnova_rewards;
revoke all on schema learnova_rewards from public, anon, authenticated, service_role;

-- Immutable activity receipts also serve as the XP ledger. Achievement receipts
-- are the unlocks, even if the original study material is subsequently removed.
create table public.xp_transactions (
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check(kind in ('session','task','quiz','high_score','review','deck','goal','achievement')),
  reference_id text not null check(length(reference_id) between 1 and 150),
  activity_date date not null,
  xp_amount integer not null check(xp_amount >= 0),
  units bigint not null default 0 check(units >= 0),
  perfect boolean not null default false,
  occurred_at timestamptz not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key(user_id,kind,reference_id)
);
create index reward_calendar on public.xp_transactions(user_id,activity_date,kind);

create table public.learning_goals (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  metric text not null check(metric in ('schedule','minutes','tasks','questions','reviews')),
  target integer not null check(target between 1 and 720),
  timezone text not null,
  updated_at timestamptz not null default clock_timestamp()
);

create table public.reward_notifications (
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check(kind in ('level','achievement','streak','goal')),
  event_key text not null,
  message text not null,
  created_at timestamptz not null default clock_timestamp(),
  claimed_at timestamptz,
  primary key(user_id,kind,event_key)
);
create index reward_inbox on public.reward_notifications(user_id,created_at desc);

alter table public.xp_transactions enable row level security;
alter table public.learning_goals enable row level security;
alter table public.reward_notifications enable row level security;
revoke all on public.xp_transactions,public.learning_goals,public.reward_notifications
  from public,anon,authenticated,service_role;
grant select on public.xp_transactions,public.learning_goals,public.reward_notifications to authenticated;
create policy earned_xp on public.xp_transactions for select to authenticated
  using(user_id=(select auth.uid()));
create policy personal_goal on public.learning_goals for select to authenticated
  using(user_id=(select auth.uid()));
create policy personal_notifications on public.reward_notifications for select to authenticated
  using(user_id=(select auth.uid()));


-- Change the schedule in one place. Existing receipts keep their original value.
create function learnova_rewards.rates() returns jsonb language sql immutable set search_path='' as $$
  select '{"session":20,"task":10,"quiz":25,"high_score":15,"review":0,"deck":15,"goal":30}'::jsonb
$$;

create function learnova_rewards.zone_for(u uuid) returns text language sql stable set search_path='' as $$
  select coalesce((select timezone from public.study_plans where user_id=u order by created_at limit 1),
    (select timezone from public.learning_goals where user_id=u),'UTC')
$$;

-- All producers serialize per account, including simultaneous quiz and planner commits.
create function learnova_rewards.lock_account(u uuid) returns void language sql set search_path='' as $$
  select pg_advisory_xact_lock(hashtextextended('learnova:rewards:'||u::text,0))
$$;

create function learnova_rewards.credit(u uuid,k text,ref text,d date,stamp timestamptz,
  quantity bigint default 0,is_perfect boolean default false)
returns boolean language plpgsql set search_path='' as $$
declare
  points integer := (learnova_rewards.rates()->>k)::integer;
begin
  if stamp is null or stamp>clock_timestamp() then return false; end if;
  -- Bound repeatable awards without dropping genuine study history.
  if k in ('task','quiz','session','deck') and
    (select count(*) from public.xp_transactions where user_id=u and activity_date=d
      and kind=k and xp_amount>0)>=12 then points:=0; end if;
  insert into public.xp_transactions(user_id,kind,reference_id,activity_date,xp_amount,units,perfect,occurred_at)
    values(u,k,ref,d,points,quantity,is_perfect,stamp)
    on conflict do nothing;
  return found;
end;
$$;


-- Level L starts at base * (L - 1)^2. No mutable level or XP balance.
create function learnova_rewards.progression(total bigint) returns jsonb
language sql immutable set search_path='' as $$
  with curve as (select 100::bigint as base),
  step as (select base,floor(sqrt(total::numeric/base))::bigint n from curve)
  select jsonb_build_object('total',total,'level',n+1,'start',base*n*n,'next',base*(n+1)*(n+1)) from step
$$;

create function learnova_rewards.balance(u uuid) returns jsonb language sql stable set search_path='' as $$
  select learnova_rewards.progression(coalesce(sum(xp_amount),0))
    from public.xp_transactions where user_id=u
$$;

create function learnova_rewards.level_notice(u uuid,prior_level integer) returns void
language plpgsql set search_path='' as $$
declare
  reached integer:=(learnova_rewards.balance(u)->>'level')::integer;
begin
  if reached>prior_level then
    insert into public.reward_notifications(user_id,kind,event_key,message)
      values(u,'level',reached::text,'You reached level '||reached) on conflict do nothing;
  end if;
end;
$$;


-- Dates are frozen at acquisition. Local dates, rather than 24-hour intervals,
-- remain adjacent through DST. Yesterday's run stays active until midnight.
create function learnova_rewards.streak(u uuid,today date) returns jsonb
language sql stable set search_path='' as $$
  with days as (
    select distinct activity_date d from public.xp_transactions
    where user_id=u and kind in ('session','task','quiz','review')
  ), runs as (
    -- A westward timezone change can temporarily put an earned date ahead of
    -- today. Keep lifetime history, but never extend today's run into tomorrow.
    select max(d) last_day,count(*) length,max(d) filter(where d<=today) through_day,
      count(*) filter(where d<=today) through_length from (
      select d,d-row_number() over(order by d)::integer as run from days
    ) grouped group by run
  )
  select jsonb_build_object('current',coalesce(max(through_length) filter(where through_day>=today-1),0),
    'longest',coalesce(max(length),0),'days',coalesce(sum(length),0),'last',max(last_day))
  from runs
$$;


-- Keep the planner's scheduled minutes as the default. Only first completions
-- on the scheduled day advance this reward. Other targets use the same ledger.
create function learnova_rewards.goal(u uuid,d date,zone text) returns jsonb
language plpgsql stable set search_path='' as $$
declare
  mode text;
  needed integer;
  done bigint;
  earned boolean;
begin
  select metric,target into mode,needed from public.learning_goals where user_id=u;
  mode:=coalesce(mode,'schedule');
  if mode='schedule' then
    select coalesce(sum(t.duration_minutes),0),
      coalesce(sum(t.duration_minutes) filter(where t.status='completed' and x.reference_id is not null),0)
      into needed,done
      from public.study_tasks t left join public.xp_transactions x
        on x.user_id=t.user_id and x.kind='task' and x.reference_id=t.id::text and x.activity_date=d
      where t.user_id=u and t.plan_id is not null and t.status<>'skipped'
        and t.scheduled_at>=d::timestamp at time zone zone
        and t.scheduled_at<(d+1)::timestamp at time zone zone;
  else
    select case mode
      when 'minutes' then coalesce(sum(units) filter(where kind='session'),0)::bigint/60000
      when 'questions' then coalesce(sum(units) filter(where kind='quiz'),0)
      when 'reviews' then count(*) filter(where kind='review')
      when 'tasks' then count(*) filter(where kind='task') end
      into done from public.xp_transactions where user_id=u and activity_date=d;
  end if;
  select exists(select from public.xp_transactions where user_id=u and kind='goal'
    and activity_date=d) into earned;
  return jsonb_build_object('metric',mode,'target',needed,'done',done,'earned',earned);
end;
$$;

create function learnova_rewards.check_goal(u uuid,d date,zone text) returns void
language plpgsql set search_path='' as $$
declare
  g jsonb:=learnova_rewards.goal(u,d,zone);
  key text:=to_char(d,'YYYY-MM-DD');
begin
  if (g->>'earned')::boolean then return; end if;
  if (g->>'target')::int>0 and (g->>'done')::bigint>=(g->>'target')::int then
    if learnova_rewards.credit(u,'goal',key,d,clock_timestamp()) then
      insert into public.reward_notifications(user_id,kind,event_key,message)
        values(u,'goal',key,'Daily goal complete · +'||(learnova_rewards.rates()->>'goal')||' XP');
    end if;
  end if;
end;
$$;


-- The metric key and threshold are the complete unlock condition.
create function learnova_rewards.catalog() returns table(
  id text,name text,description text,icon text,category text,metric text,target integer,reward integer
) language sql immutable set search_path='' as $$
  values
    ('session','First study session','Finish a timer with at least five active minutes.','timer','Learning','sessions',1,10),
    ('quiz','First quiz','Submit a quiz with at least half the questions answered.','quiz','Learning','quizzes',1,10),
    ('review','First review','Rate a due flashcard.','cards','Learning','reviews',1,10),
    ('plan','First study plan','Complete every scheduled task in a plan.','plan','Learning','plans',1,25),
    ('days3','Three days in a row','Study on three consecutive days.','flame','Consistency','streak',3,30),
    ('days7','One week strong','Study on seven consecutive days.','flame','Consistency','streak',7,100),
    ('days14','Two weeks strong','Study on fourteen consecutive days.','flame','Consistency','streak',14,150),
    ('days30','Thirty days strong','Study on thirty consecutive days.','flame','Consistency','streak',30,300),
    ('perfect','Perfect score','Answer every question correctly on a qualifying quiz.','target','Performance','perfect',1,30),
    ('quiz5','Five quizzes','Complete five qualifying quizzes.','quiz','Performance','quizzes',5,25),
    ('quiz10','Ten quizzes','Complete ten qualifying quizzes.','quiz','Performance','quizzes',10,50),
    ('review100','A hundred reviews','Record 100 scheduled flashcard ratings.','cards','Performance','reviews',100,60),
    ('topic','First topic mastered','Reach 85% with at least five observations in one topic.','book','Progress','topics',1,30),
    ('topic10','Ten topics mastered','Reach mastery in ten topics at once.','book','Progress','topics',10,150),
    ('hours10','Ten hours studied','Accumulate ten hours in qualifying timers.','clock','Progress','minutes',600,75),
    ('hours50','Fifty hours studied','Accumulate fifty hours in qualifying timers.','clock','Progress','minutes',3000,250)
$$;


-- Mirror analytics evidence thresholds with reward-eligible quizzes only.
-- Self-reported topic_progress and unscored work cannot unlock mastery.
create function learnova_rewards.mastered(u uuid) returns integer
language sql stable set search_path='' as $$
  with ratings as (
    select distinct on (r.flashcard_id) r.flashcard_id,r.rating
    from public.flashcard_reviews r where r.user_id=u and r.reviewed_at<=clock_timestamp()
    order by r.flashcard_id,r.reviewed_at desc,r.id
  ), evidence as (
    select c.document_id,lower(btrim(c.topic)) topic,r.rating in ('good','easy') correct
    from ratings r join public.flashcards c on c.user_id=u and c.id=r.flashcard_id
    union all
    select q.document_id,lower(btrim(item->>'topic')),
      item->'correct'<>'null'::jsonb and item->'correct'=q.answers->(n::integer-1)
    from public.quiz_sessions q
    join public.xp_transactions x on x.user_id=q.user_id and x.kind='quiz' and x.reference_id=q.id::text
    cross join lateral jsonb_array_elements(q.assessment) with ordinality as items(item,n)
    where q.user_id=u and q.settings is not null and q.score is not null
  )
  select count(*)::integer from (
    select document_id,topic from evidence where topic<>'' group by document_id,topic
    having count(*)>=5 and count(*) filter(where correct)*100>=85*count(*)
  ) mastered
$$;

-- A task or timer cannot add scored evidence. Stop scanning assessments once
-- every topic milestone has been earned, including on subsequent page loads.
create function learnova_rewards.metrics(u uuid,run jsonb,scored boolean default true) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object(
    'sessions',count(*) filter(where kind='session'),
    'minutes',coalesce(sum(units) filter(where kind='session'),0)::bigint/60000,
    'quizzes',count(*) filter(where kind='quiz'),
    'perfect',count(*) filter(where kind='quiz' and perfect),
    'reviews',count(*) filter(where kind='review'),
    'streak',run->'longest',
    'topics',case when scored and exists (
      select from learnova_rewards.catalog() c where c.metric='topics' and not exists(
        select from public.xp_transactions t where t.user_id=u and t.kind='achievement' and t.reference_id=c.id
      )
    ) then learnova_rewards.mastered(u) else 0 end,
    'plans',(select count(*) from (
      select plan_id from public.study_tasks where user_id=u and plan_id is not null
      group by plan_id having bool_and(status='completed') and max(completed_at)<=clock_timestamp()
    ) complete)
  ) from public.xp_transactions where user_id=u
$$;

create function learnova_rewards.unlock(u uuid,d date,scored boolean default true) returns void
language plpgsql set search_path='' as $$
declare
  counts jsonb:=learnova_rewards.metrics(u,learnova_rewards.streak(u,d),scored);
begin
  with unlocked as (
    insert into public.xp_transactions(user_id,kind,reference_id,activity_date,xp_amount,occurred_at)
      select u,'achievement',id,d,reward,clock_timestamp() from learnova_rewards.catalog()
      where (counts->>metric)::bigint>=target
      on conflict do nothing returning reference_id,xp_amount
  )
  insert into public.reward_notifications(user_id,kind,event_key,message)
    select u,case when metric='streak' then 'streak' else 'achievement' end,id,
      name||' · +'||xp_amount||' XP'
    from unlocked join learnova_rewards.catalog() on id=reference_id;
end;
$$;


-- This projection reads only columns whose writes are restricted by Phases 7–9.
-- UUIDs survive option/question shuffling, so repeated retakes can be recognized.
create view learnova_rewards.sources as
  select 'session' kind,user_id,id,ended_at stamp,elapsed_ms units,null::int percentage,null::uuid deck
    from public.study_sessions where state='finished' and elapsed_ms>=300000 and started_at<=ended_at
      and elapsed_ms<=extract(epoch from ended_at-started_at)*1000+1000
  union all
  select 'task',user_id,id,completed_at,duration_minutes,null,null
    from public.study_tasks where plan_id is not null and status='completed'
  union all
  select 'quiz',q.user_id,q.id,q.submitted_at,a.answered,q.percentage,null
    from public.quiz_sessions q
    cross join lateral (select count(*) answered from jsonb_array_elements(q.answers) answer
      where answer<>'null'::jsonb) a
    where q.settings is not null and q.score is not null and a.answered*2>=q.total_questions
  union all
  select 'review',r.user_id,r.id,r.reviewed_at,1,null,c.deck_id
    from public.flashcard_reviews r join public.flashcards c
    on c.id=r.flashcard_id and c.user_id=r.user_id;

create function learnova_rewards.capture(e learnova_rewards.sources,zone text,live boolean)
returns boolean language plpgsql set search_path='' as $$
declare
  d date:=(e.stamp at time zone zone)::date;
  u uuid:=e.user_id;
  ref text:=e.id::text;
begin
  if e.kind='quiz' and exists(
    select from public.xp_transactions x
    join public.quiz_sessions old_quiz on old_quiz.user_id=x.user_id and old_quiz.id::text=x.reference_id
    join public.quiz_sessions submitted on submitted.user_id=x.user_id and submitted.id=e.id
    where x.user_id=u and x.activity_date=d and x.kind='quiz'
      and submitted.assessment->0->>'id' is not null
      and old_quiz.assessment @> jsonb_build_array(jsonb_build_object('id',submitted.assessment->0->>'id'))
  ) then return false; end if;
  if not learnova_rewards.credit(u,e.kind,ref,d,e.stamp,e.units,coalesce(e.percentage=100,false))
    then return false; end if;
  if e.kind='quiz' and e.percentage>=80 and exists(select from public.xp_transactions
      where user_id=u and kind='quiz' and reference_id=ref and xp_amount>0) then
    perform learnova_rewards.credit(u,'high_score',ref,d,e.stamp);
  elsif e.kind='review' and live and not exists(
    select from public.flashcards where user_id=u and deck_id=e.deck and review_at<=e.stamp
  ) then
    -- The scheduler has already advanced the rated card. Only a cleared deck
    -- counts as a session, even when using the cross-deck review queue.
    perform learnova_rewards.credit(u,'deck',e.deck::text||':'||to_char(d,'YYYY-MM-DD'),d,e.stamp);
  end if;
  return true;
end;
$$;


create function learnova_rewards.on_activity() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  e learnova_rewards.sources;
  zone text;
  today date;
  before_level integer;
begin
  select * into e from learnova_rewards.sources
    where user_id=new.user_id and kind=tg_argv[0] and id=new.id;
  if not found or e.stamp>clock_timestamp() then return new; end if;
  perform learnova_rewards.lock_account(e.user_id);
  zone:=learnova_rewards.zone_for(e.user_id);
  today:=(clock_timestamp() at time zone zone)::date;
  before_level:=(learnova_rewards.balance(e.user_id)->>'level')::int;
  if learnova_rewards.capture(e,zone,true) then
    perform learnova_rewards.check_goal(e.user_id,(e.stamp at time zone zone)::date,zone);
    perform learnova_rewards.unlock(e.user_id,today,e.kind in ('quiz','review'));
    perform learnova_rewards.level_notice(e.user_id,before_level);
  end if;
  return new;
end;
$$;

create trigger reward_session after insert or update of state on public.study_sessions
  for each row when (new.state='finished') execute function learnova_rewards.on_activity('session');
create trigger reward_task after insert or update of status on public.study_tasks
  for each row when (new.status='completed') execute function learnova_rewards.on_activity('task');
create trigger reward_quiz after insert or update of submitted_at on public.quiz_sessions
  for each row when (new.submitted_at is not null) execute function learnova_rewards.on_activity('quiz');
create trigger reward_review after insert on public.flashcard_reviews
  for each row execute function learnova_rewards.on_activity('review');

-- Credit retained, eligible history once. Historical queue boundaries and old
-- targets cannot be established, so skip old deck and goal bonuses.
do $$
declare
  e learnova_rewards.sources;
  u uuid;
  zone text;
  today date;
begin
  for e in select * from learnova_rewards.sources where stamp<=now() order by user_id,stamp,id loop
    if u is distinct from e.user_id then
      u:=e.user_id;
      zone:=learnova_rewards.zone_for(u);
    end if;
    perform learnova_rewards.capture(e,zone,false);
  end loop;
  for u in select distinct user_id from public.xp_transactions loop
    zone:=learnova_rewards.zone_for(u);
    today:=(now() at time zone zone)::date;
    perform learnova_rewards.check_goal(u,today,zone);
    perform learnova_rewards.unlock(u,today);
  end loop;
  update public.reward_notifications set claimed_at=now();
end;
$$;


create function public.learning_rewards() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  u uuid:=auth.uid();
  zone text;
  today date;
  run jsonb;
  counts jsonb;
  milestones jsonb;
begin
  if u is null then raise insufficient_privilege; end if;
  zone:=learnova_rewards.zone_for(u);
  today:=(now() at time zone zone)::date;
  run:=learnova_rewards.streak(u,today);
  counts:=learnova_rewards.metrics(u,run);
  select jsonb_agg(to_jsonb(c)||jsonb_build_object('unlocked',x.created_at,
    'reward',coalesce(x.xp_amount,c.reward),
    'progress',case when x.created_at is not null then c.target
      else least(c.target,(counts->>c.metric)::bigint) end) order by c.category,c.target,c.id)
    into milestones
    from learnova_rewards.catalog() c left join public.xp_transactions x
      on x.user_id=u and x.kind='achievement' and x.reference_id=c.id;
  return jsonb_build_object('zone',zone,'today',today,'streak',run,'rates',learnova_rewards.rates(),
    'chooseZone',not exists(select from public.study_plans where user_id=u)
      and not exists(select from public.learning_goals where user_id=u),
    'xp',learnova_rewards.balance(u),'goal',learnova_rewards.goal(u,today,zone),
    'achievements',milestones);
end;
$$;
revoke all on function public.learning_rewards() from public,anon;
grant execute on function public.learning_rewards() to authenticated;


create function public.set_learning_goal(p_metric text,p_target integer,p_zone text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  u uuid:=auth.uid();
  zone text;
  before_level integer;
begin
  if u is null then raise insufficient_privilege; end if;
  if p_metric is null or p_metric not in ('schedule','minutes','tasks','questions','reviews')
    or p_target is null or p_target not between 1 and 720
    or (p_metric='minutes' and p_target<5)
    or (p_metric='tasks' and p_target>12)
    or (p_metric='schedule' and p_target<>1) then raise invalid_parameter_value; end if;
  perform learnova_rewards.lock_account(u);
  if exists(select from public.learning_goals where user_id=u
    and updated_at>clock_timestamp()-interval '2 seconds') then
    raise exception 'Wait before changing goals' using errcode='PT429';
  end if;
  zone:=learnova_rewards.zone_for(u);
  if not exists(select from public.learning_goals where user_id=u)
    and not exists(select from public.study_plans where user_id=u) then
    if p_zone is null or length(p_zone)>80 or (p_zone<>'UTC' and p_zone!~'^[A-Za-z_]+/[A-Za-z0-9_+/-]+$')
      or not exists(select from pg_timezone_names where name=p_zone) then raise invalid_parameter_value; end if;
    zone:=p_zone;
  end if;
  insert into public.learning_goals(user_id,metric,target,timezone) values(u,p_metric,p_target,zone)
    on conflict(user_id) do update set metric=p_metric,target=p_target,updated_at=clock_timestamp();
  before_level:=(learnova_rewards.balance(u)->>'level')::integer;
  perform learnova_rewards.check_goal(u,(clock_timestamp() at time zone zone)::date,zone);
  perform learnova_rewards.level_notice(u,before_level);
  return public.learning_rewards();
end;
$$;
revoke all on function public.set_learning_goal(text,integer,text) from public,anon;
grant execute on function public.set_learning_goal(text,integer,text) to authenticated;


-- Claim atomically across tabs. Even if delivery is interrupted, the latest
-- messages remain available in the bell and unlocks on the achievements page.
create function public.claim_reward_notifications() returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  u uuid:=auth.uid();
  inbox jsonb;
begin
  if u is null then raise insufficient_privilege; end if;
  with claimed as (
      update public.reward_notifications set claimed_at=clock_timestamp()
        where user_id=u and claimed_at is null returning kind,event_key
    ), latest as (
      select kind,event_key,message,created_at from public.reward_notifications
        where user_id=u order by created_at desc,kind,event_key limit 8
    )
    select coalesce(jsonb_agg(jsonb_build_object('kind',l.kind,'message',l.message,
      'fresh',c.event_key is not null,'at',l.created_at) order by l.created_at desc,l.kind,l.event_key),'[]')
      into inbox from latest l left join claimed c using(kind,event_key);
  return inbox;
end;
$$;
revoke all on function public.claim_reward_notifications() from public,anon;
grant execute on function public.claim_reward_notifications() to authenticated;

revoke all on all functions in schema learnova_rewards from public,anon,authenticated,service_role;
revoke all on all tables in schema learnova_rewards from public,anon,authenticated,service_role;

commit;
