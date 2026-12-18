begin;

create function public.claim_planner_generation() returns boolean
language plpgsql security definer set search_path='' as $$
declare cutoff timestamptz := now()-interval '10 minutes';
begin
 if auth.uid() is null then return false; end if;
 insert into public.planner_accounts as a(user_id,window_start,attempts) values(auth.uid(),now(),1)
 on conflict(user_id) do update
 set attempts=case when a.window_start is null or a.window_start<=cutoff then 1 else a.attempts+1 end,
     window_start=case when a.window_start is null or a.window_start<=cutoff then now() else a.window_start end
 where a.window_start is null or a.window_start<=cutoff or a.attempts<5;
 return found;
end;
$$;

-- Narrow AI context to matching topics or subjects. Never send quiz answers
-- or raw PDF text to the scheduler.
create function public.planner_context(p_plan uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
 with plan as (select subject,topics from public.study_plans where id=p_plan and user_id=auth.uid()),
 terms as (select lower(subject) as term from plan union
   select lower(item->>'name') from plan,jsonb_array_elements(topics) item),
 related as (select d.id from public.documents d where d.user_id=auth.uid() and exists(
   select 1 from terms where strpos(lower(d.title||' '||coalesce(d.subject,'')),term)>0))
 select jsonb_build_object(
 'progress',coalesce((select jsonb_agg(rows) from (
   select left(topic_name,100) topic,mastery_score from public.topic_progress
   where user_id=auth.uid() and (document_id in (select id from related) or lower(topic_name) in (select term from terms))
   order by updated_at desc limit 40) rows),'[]'),
 'notes',coalesce((select jsonb_agg(rows) from (
   select left(title,120) title,left(content,600) excerpt from public.study_notes
   where user_id=auth.uid() and (document_id in (select id from related) or exists (
      select 1 from terms where strpos(lower(title||' '||left(content,2500)),term)>0))
   order by created_at desc limit 4) rows),'[]'),
 'quizzes',coalesce((select jsonb_agg(rows) from (
   select left(title,120) title,percentage from public.quiz_sessions
   where user_id=auth.uid() and submitted_at is not null and
    (document_id in (select id from related) or exists(select 1 from terms where strpos(lower(title),term)>0))
   order by submitted_at desc limit 8) rows),'[]'),
 'reviews',coalesce((select jsonb_agg(rows) from (
   select left(topic,100) topic,count(*) due from public.flashcards
   where user_id=auth.uid() and review_at<=now() and
    (document_id in (select id from related) or lower(topic) in (select term from terms))
   group by topic order by count(*) desc limit 12) rows),'[]'))
$$;
revoke all on function public.claim_planner_generation(),public.planner_context(uuid) from public,anon;
grant execute on function public.claim_planner_generation(),public.planner_context(uuid) to authenticated;
commit;
