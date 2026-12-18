begin;

create index analytics_sessions on public.study_sessions(user_id,ended_at)
  where state='finished';
create index analytics_quizzes on public.quiz_sessions(user_id,submitted_at)
  where settings is not null and score is not null;
create index analytics_completions on public.study_tasks(user_id,completed_at)
  where plan_id is not null and status='completed';

-- Only this projection needs the protected assessment and answer columns.
-- Never return a question, answer, key or unsubmitted attempt.
create function public.analytics_quiz_topics(p_from timestamptz)
returns table(document_id uuid, topic text, questions bigint, correct bigint, studied timestamptz)
language sql stable security definer set search_path='' as $$
  select q.document_id, min(btrim(item->>'topic')), count(*),
    count(*) filter(where item->'correct' <> 'null'::jsonb
      and item->'correct'=q.answers->(n::integer-1)), max(q.submitted_at)
  from public.quiz_sessions q
  cross join lateral jsonb_array_elements(q.assessment) with ordinality as items(item,n)
  where q.user_id=auth.uid() and q.settings is not null and q.score is not null
    and q.submitted_at between p_from and now() and btrim(item->>'topic')<>''
  group by q.document_id,lower(btrim(item->>'topic'))
$$;
revoke all on function public.analytics_quiz_topics(timestamptz) from public,anon;
grant execute on function public.analytics_quiz_topics(timestamptz) to authenticated;

create function public.learning_analytics(p_range text) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare
  owner_id uuid:=auth.uid();
  zone text;
  today date;
  first_day date;
  since_time timestamptz;
  tomorrow timestamptz;
begin
  if owner_id is null then raise insufficient_privilege; end if;
  if p_range is null or p_range not in ('7','30','90','all') then raise invalid_parameter_value; end if;
  select coalesce((select timezone from public.study_plans where user_id=owner_id order by created_at limit 1),'UTC') into zone;
  today:=(now() at time zone zone)::date;
  first_day:=case when p_range='all' then null else today-(p_range::integer-1) end;
  since_time:=coalesce(first_day::timestamp at time zone zone,'-infinity'::timestamptz);
  tomorrow:=(today+1)::timestamp at time zone zone;

  return (
    with sessions as (
      select (ended_at at time zone zone)::date as day,sum(elapsed_ms) ms,count(*) sessions
      from public.study_sessions where user_id=owner_id and state='finished'
        and ended_at between since_time and now() and started_at<=ended_at
      group by 1
    ), scheduled as (
      select (scheduled_at at time zone zone)::date as day,duration_minutes,subject,topic,document_id,
        status='completed' and completed_at<=now() done,status<>'pending' started
      from public.study_tasks where user_id=owner_id and plan_id is not null and status<>'skipped'
        and scheduled_at>=since_time and scheduled_at<tomorrow
    ), completions as (
      select (completed_at at time zone zone)::date as day,subject,topic,document_id
      from public.study_tasks where user_id=owner_id and plan_id is not null and status='completed'
        and completed_at between since_time and now()
    ), attempts as (
      select (q.submitted_at at time zone zone)::date as day, q.percentage, q.document_id,
        d.title, nullif(btrim(d.subject),'') subject
      from public.quiz_sessions q join public.documents d
        on d.id=q.document_id and d.user_id=q.user_id
      where q.user_id=owner_id and q.settings is not null and q.score is not null
        and q.submitted_at between since_time and now()
    ), reviews as (
      select r.id,r.flashcard_id,r.reviewed_at,r.rating,(r.reviewed_at at time zone zone)::date as day
      from public.flashcard_reviews r where r.user_id=owner_id and r.reviewed_at between since_time and now()
    ), last_review as (
      select distinct on(flashcard_id) flashcard_id,day,rating from reviews
      order by flashcard_id,reviewed_at desc,id
    ), cards as (
      select c.document_id,c.deck_id,c.topic,c.stage,c.review_at,r.day,r.rating
      from public.flashcards c left join last_review r on r.flashcard_id=c.id
      where c.user_id=owner_id and c.created_at<=now()
    ), decks as (
      select d.id,d.title,count(*) total,count(c.day) reviewed,
        count(*) filter(where c.stage='mastered') mastered,
        count(*) filter(where c.review_at<=now()) due,
        count(*) filter(where c.review_at>now() and c.review_at<tomorrow) later,
        count(*) filter(where c.review_at>=tomorrow and c.review_at<((today+8)::timestamp at time zone zone)) upcoming
      from cards c join public.flashcard_decks d on d.id=c.deck_id and d.user_id=owner_id
      group by d.id,d.title
    ), goals as (
      select day,sum(duration_minutes) planned,
        coalesce(sum(duration_minutes) filter(where done),0) completed_minutes,
        count(*) filter(where done) completed,count(*) filter(where not done) pending
      from scheduled group by day
    ), day_scores as (
      select day,count(*) quizzes,sum(percentage) points,min(percentage) low,max(percentage) high
      from attempts group by day
    ), events as (
      select day from sessions union select day from goals union select day from day_scores
      union select day from reviews union select day from completions
    ), daily as (
      select e.day,coalesce(s.ms,0) ms,coalesce(s.sessions,0) sessions,
        coalesce(g.planned,0) planned,coalesce(g.completed_minutes,0) completed_minutes,
        coalesce(g.completed,0) completed,coalesce(g.pending,0) pending,
        coalesce(q.quizzes,0) quizzes,coalesce(q.points,0) points,q.low,q.high,
        coalesce(r.reviews,0) reviews,coalesce(t.finished,0) finished
      from events e left join sessions s using(day) left join goals g using(day)
      left join day_scores q using(day)
      left join (select day,count(*) reviews from reviews group by day) r using(day)
      left join (select day,count(*) finished from completions group by day) t using(day)
    ), performance as (
      select document_id,title,subject,day,sum(percentage) points,count(*) attempts
      from attempts group by document_id,title,subject,day
    ), evidence as (
      select document_id,null::text subject,topic,questions,correct,0 cards,0 recalled,0 tasks,
        0 planned,0 tracked,(studied at time zone zone)::date studied,false started,null::date recorded
      from public.analytics_quiz_topics(since_time)
      union all
      select document_id,null,topic,0,0,count(*),count(*) filter(where rating in ('good','easy')),
        0,0,0,max(day),true,null from cards where day is not null group by document_id,topic
      union all
      select document_id,case when document_id is null then subject end,topic,0,0,0,0,1,0,0,day,true,null from completions
      union all
      select document_id,case when document_id is null then subject end,topic,0,0,0,0,0,1,0,null,started,null from scheduled
      union all
      -- The legacy mastery field is user-editable. Keep the reported date separate from verified activity.
      select document_id,null,left(topic_name,160),0,0,0,0,0,0,1,null,false,
        case when last_studied_at between since_time and now() then (last_studied_at at time zone zone)::date end
        from public.topic_progress
        where user_id=owner_id and updated_at between since_time and now()
    ), topics as (
      select e.document_id,coalesce(d.title,e.subject) source,min(e.topic) name,
        sum(e.questions) questions,sum(e.correct) correct,sum(e.cards) cards,sum(e.recalled) recalled,
        sum(e.tasks) tasks,sum(e.planned) planned,sum(e.tracked) tracked,max(e.studied) studied,
        bool_or(e.started) started,max(e.recorded) recorded
      from evidence e left join public.documents d on d.id=e.document_id and d.user_id=owner_id
      group by e.document_id,d.title,e.subject,lower(btrim(e.topic))
    )
    select jsonb_build_object('zone',zone,'today',today,'start',first_day,
      'days',coalesce((select jsonb_agg(daily order by day) from daily),'[]'),
      'performance',coalesce((select jsonb_agg(performance order by day) from performance),'[]'),
      'topics',coalesce((select jsonb_agg(topics order by name) from topics),'[]'),
      'decks',coalesce((select jsonb_agg(decks order by due desc,title) from decks),'[]'))
  );
end;
$$;
revoke all on function public.learning_analytics(text) from public,anon;
grant execute on function public.learning_analytics(text) to authenticated;
commit;
