begin;

-- Keep existing names, column privileges, account backfill and RLS policies.
alter table public.profiles rename column display_name to full_name;
alter table public.profiles add column avatar_url text
  check (avatar_url is null or (avatar_url like 'https://%' and length(avatar_url) <= 2048));
grant update (full_name, avatar_url) on public.profiles to authenticated;

create or replace function public.learnova_create_profile() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    'Student'
  ), 80))
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.learnova_create_profile() from public, anon, authenticated;

alter table public.documents
  add column original_filename text check (btrim(original_filename) <> ''),
  add column file_type text not null default 'application/octet-stream' check (btrim(file_type) <> ''),
  add column file_size bigint check (file_size >= 0),
  add column status text not null default 'pending'
    check (status in ('pending', 'uploaded', 'processing', 'ready', 'failed'));
-- The earlier schema did not record byte counts. Preserve unknown sizes as null.
update public.documents set original_filename =
  coalesce(nullif(regexp_replace(storage_path, '^.*/', ''), ''), title);
alter table public.documents alter column original_filename set not null;

alter table public.notes rename to study_notes;
alter table public.study_notes add column title text not null default 'Untitled note'
  check (btrim(title) <> '');
create index study_notes_document on public.study_notes(user_id, document_id, created_at desc);

create table public.chat_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  document_id uuid not null,
  title text not null default 'New conversation' check (btrim(title) <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, document_id) references public.documents(user_id, id) on delete cascade
);
create index chat_sessions_document on public.chat_sessions(user_id, document_id, updated_at desc);

-- Migrate earlier transcripts into one session per owner/document pair.
insert into public.chat_sessions(user_id, document_id, title, created_at, updated_at)
  select user_id, document_id, 'Earlier conversation', min(created_at), max(updated_at)
  from public.tutor_messages group by user_id, document_id;
alter table public.tutor_messages rename to chat_messages;
alter table public.chat_messages add column session_id uuid;
update public.chat_messages m set session_id = s.id from public.chat_sessions s
  where s.user_id = m.user_id and s.document_id = m.document_id;
alter table public.chat_messages
  alter column session_id set not null,
  add foreign key (user_id, session_id) references public.chat_sessions(user_id, id) on delete cascade,
  drop column document_id;
create index chat_messages_session on public.chat_messages(user_id, session_id, created_at);
-- Replace the inherited permissive policy. The composite FK also checks ownership on writes.
drop policy own_records on public.chat_messages;
create policy session_owner on public.chat_messages for all to authenticated
  using (user_id = (select auth.uid()) and exists (
    select 1 from public.chat_sessions s
    where s.id = chat_messages.session_id and s.user_id = (select auth.uid())
  ))
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.chat_sessions s
    where s.id = chat_messages.session_id and s.user_id = (select auth.uid())
  ));

-- Session summaries coexist with the original question sets and attempts.
create table public.quiz_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  document_id uuid not null,
  title text not null check (btrim(title) <> ''),
  score integer check (score between 0 and total_questions),
  total_questions integer not null check (total_questions > 0),
  created_at timestamptz not null default now(),
  foreign key (user_id, document_id) references public.documents(user_id, id) on delete cascade
);
create index quiz_sessions_document on public.quiz_sessions(user_id, document_id, created_at desc);

create table public.topic_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  document_id uuid not null,
  topic_name text not null check (btrim(topic_name) <> ''),
  mastery_score smallint not null default 0 check (mastery_score between 0 and 100),
  last_studied_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, document_id, topic_name),
  foreign key (user_id, document_id) references public.documents(user_id, id) on delete cascade
);

alter table public.chat_sessions enable row level security;
alter table public.quiz_sessions enable row level security;
alter table public.topic_progress enable row level security;
revoke all on public.chat_sessions, public.quiz_sessions, public.topic_progress from public, anon, authenticated;
grant select, insert, update, delete on public.chat_sessions, public.quiz_sessions, public.topic_progress to authenticated;

create policy own_records on public.chat_sessions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_records on public.quiz_sessions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_records on public.topic_progress for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create trigger touch_record before update on public.chat_sessions
  for each row execute function public.learnova_touch_updated_at();
create trigger touch_record before update on public.topic_progress
  for each row execute function public.learnova_touch_updated_at();

commit;
