begin;

-- Preserve unstructured notes from prior versions. The existing owner policies,
-- document FK and update trigger also cover the new structured versions.
alter table public.study_notes add column style text
  check (style in ('concise', 'detailed', 'exam', 'beginner'));

-- One fixed window per account across all instances. Only the function below
-- can increment the count. Clients cannot clear or choose another user's quota.
create table public.notes_generation_limits (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  started_at timestamptz not null default now(),
  attempts integer not null default 1 check (attempts between 1 and 5)
);
alter table public.notes_generation_limits enable row level security;
revoke all on table public.notes_generation_limits from public, anon, authenticated;

create function public.claim_notes_generation() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  cutoff timestamptz := now() - interval '10 minutes';
begin
  if auth.uid() is null then return false; end if;

  insert into public.notes_generation_limits as quota (user_id)
  values (auth.uid())
  on conflict (user_id) do update
    set attempts = case when quota.started_at <= cutoff then 1 else quota.attempts + 1 end,
        started_at = case when quota.started_at <= cutoff then now() else quota.started_at end
    where quota.attempts < 5 or quota.started_at <= cutoff;
  return found;
end;
$$;
revoke all on function public.claim_notes_generation() from public, anon, authenticated;
grant execute on function public.claim_notes_generation() to authenticated;

commit;
