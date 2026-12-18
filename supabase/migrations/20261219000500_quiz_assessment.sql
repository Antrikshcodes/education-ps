begin;

-- Legacy summaries retain null settings. The private payload contains the
-- questions, explanations and answer key together for atomic creation.
alter table public.quiz_sessions
  add column document_title text,
  add column settings jsonb,
  add column assessment jsonb,
  add column answers jsonb,
  add column revision integer not null default 0 check (revision >= 0),
  add column submitted_at timestamptz,
  add column percentage integer generated always as
    (round(100.0 * score / total_questions)::integer) stored,
  add constraint quiz_payload check (settings is null or (
    document_title is not null and jsonb_typeof(settings) = 'object'
    and total_questions in (5,10,15,20)
    and assessment is not null and jsonb_typeof(assessment) = 'array'
    and jsonb_array_length(assessment) = total_questions
    and answers is not null and jsonb_typeof(answers) = 'array'
    and jsonb_array_length(answers) = total_questions
    and (score is null) = (submitted_at is null)
  ));
create index quiz_history on public.quiz_sessions(user_id, created_at desc)
  where settings is not null;

-- Preserve own_records RLS and the composite owner/document FK. Authenticated
-- clients can read summaries, never the assessment or mutable scoring fields.
revoke all on public.quiz_sessions from public, anon, authenticated;
grant select (id,user_id,document_id,document_title,title,settings,score,
  total_questions,percentage,created_at,submitted_at,revision)
  on public.quiz_sessions to authenticated;
grant select,insert,update on public.quiz_sessions to service_role;

create table public.quiz_usage (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  started_at timestamptz not null default now(),
  attempts integer not null default 1 check (attempts between 1 and 5)
);
alter table public.quiz_usage enable row level security;
revoke all on public.quiz_usage from public, anon, authenticated;

create function public.claim_quiz_generation() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  cutoff timestamptz := now() - interval '10 minutes';
begin
  if auth.uid() is null then return false; end if;
  insert into public.quiz_usage as quota (user_id) values (auth.uid())
  on conflict (user_id) do update
    set attempts = case when quota.started_at <= cutoff then 1 else quota.attempts + 1 end,
        started_at = case when quota.started_at <= cutoff then now() else quota.started_at end
    where quota.attempts < 5 or quota.started_at <= cutoff;
  return found;
end;
$$;
revoke all on function public.claim_quiz_generation() from public, anon;
grant execute on function public.claim_quiz_generation() to authenticated;
commit;
