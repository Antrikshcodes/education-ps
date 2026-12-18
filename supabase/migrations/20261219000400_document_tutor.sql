begin;

-- References contain verified excerpts and optional 1-based PDF page numbers.
alter table public.chat_messages add column sources jsonb not null default '[]'
  check (jsonb_typeof(sources) = 'array' and jsonb_array_length(sources) <= 8);

create table public.tutor_usage (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  started_at timestamptz not null default now(),
  attempts integer not null default 1 check (attempts between 1 and 20)
);
alter table public.tutor_usage enable row level security;
revoke all on table public.tutor_usage from public, anon, authenticated;

create function public.claim_tutor_question() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  cutoff timestamptz := now() - interval '10 minutes';
begin
  if auth.uid() is null then return false; end if;
  insert into public.tutor_usage as quota (user_id) values (auth.uid())
  on conflict (user_id) do update
    set attempts = case when quota.started_at <= cutoff then 1 else quota.attempts + 1 end,
        started_at = case when quota.started_at <= cutoff then now() else quota.started_at end
    where quota.attempts < 20 or quota.started_at <= cutoff;
  return found;
end;
$$;
revoke all on function public.claim_tutor_question() from public, anon;
grant execute on function public.claim_tutor_question() to authenticated;

-- Save a complete pair under the caller's existing RLS policies. Serialize
-- appends and reject stale tabs instead of interleaving concurrent exchanges.
create function public.save_tutor_turn(
  p_document uuid, p_session uuid, p_previous uuid,
  p_question text, p_answer text, p_sources jsonb
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  caller uuid := auth.uid();
  conversation uuid := p_session;
  latest uuid;
  asked_at timestamptz;
begin
  if caller is null or not exists (
    select 1 from public.documents where user_id = caller and id = p_document and status = 'ready'
  ) then raise insufficient_privilege; end if;
  if char_length(btrim(p_question)) not between 1 and 2000 or
     char_length(btrim(p_answer)) not between 1 and 12000 or
     pg_column_size(p_sources) > 16000 then raise invalid_parameter_value; end if;

  if conversation is null then
    insert into public.chat_sessions (user_id, document_id, title)
      values (caller, p_document, left(regexp_replace(btrim(p_question), '\s+', ' ', 'g'), 80))
      returning id into conversation;
  else
    perform 1 from public.chat_sessions
      where user_id = caller and id = conversation and document_id = p_document for update;
    if not found then raise insufficient_privilege; end if;
  end if;

  select id into latest from public.chat_messages
    where user_id = caller and session_id = conversation
    order by created_at desc, id desc limit 1;
  if latest is distinct from p_previous then
    raise exception 'Stale tutor turn' using errcode = 'PT409';
  end if;

  asked_at := clock_timestamp();
  insert into public.chat_messages (user_id, session_id, role, content, sources, created_at)
    values (caller, conversation, 'user', p_question, '[]', asked_at),
           (caller, conversation, 'assistant', p_answer, p_sources, asked_at + interval '1 microsecond');
  update public.chat_sessions set updated_at = now() where user_id = caller and id = conversation;
  return conversation;
end;
$$;
revoke all on function public.save_tutor_turn(uuid,uuid,uuid,text,text,jsonb) from public, anon;
grant execute on function public.save_tutor_turn(uuid,uuid,uuid,text,text,jsonb) to authenticated;
commit;
