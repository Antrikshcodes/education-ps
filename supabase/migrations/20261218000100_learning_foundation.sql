begin;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Metadata is only used as a display preference. It never grants permissions.
create function public.learnova_create_profile() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(left(btrim(new.raw_user_meta_data ->> 'display_name'), 80), ''), 'Student'))
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.learnova_create_profile() from public, anon, authenticated;
create trigger learnova_profile_on_signup after insert on auth.users
  for each row execute function public.learnova_create_profile();

insert into public.profiles (id, display_name)
select id, coalesce(nullif(left(btrim(raw_user_meta_data ->> 'display_name'), 80), ''), 'Student')
from auth.users on conflict (id) do nothing;

alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated;
grant select, update(display_name) on public.profiles to authenticated;
create policy read_own_profile on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy edit_own_profile on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Composite references prevent linking a student's rows to someone else's data.
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (btrim(title) <> ''),
  subject text,
  storage_path text not null check (storage_path like user_id::text || '/_%'),
  progress smallint not null default 0 check (progress between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  unique (user_id, storage_path)
);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  document_id uuid not null,
  content text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (user_id, document_id) references public.documents(user_id, id) on delete cascade
);

create table public.tutor_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  document_id uuid not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (user_id, document_id) references public.documents(user_id, id) on delete cascade
);

create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  document_id uuid not null,
  title text not null,
  questions jsonb not null check (jsonb_typeof(questions) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, document_id) references public.documents(user_id, id) on delete cascade
);

create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  quiz_id uuid not null,
  score smallint not null check (score between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (user_id, quiz_id) references public.quizzes(user_id, id) on delete cascade
);

create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  document_id uuid not null,
  front text not null,
  back text not null,
  review_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (user_id, document_id) references public.documents(user_id, id) on delete cascade
);

create table public.study_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  document_id uuid,
  title text not null check (btrim(title) <> ''),
  scheduled_at timestamptz,
  duration_minutes integer check (duration_minutes > 0),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (user_id, document_id) references public.documents(user_id, id) on delete set null (document_id)
);

create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  document_id uuid,
  started_at timestamptz not null default now(),
  ended_at timestamptz check (ended_at >= started_at),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (user_id, document_id) references public.documents(user_id, id) on delete set null (document_id)
);

create function public.learnova_touch_updated_at() returns trigger
  language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
revoke all on function public.learnova_touch_updated_at() from public, anon, authenticated;
create trigger touch_profile before update on public.profiles
  for each row execute function public.learnova_touch_updated_at();

-- Give all personal learning records the same owner-only access model.
do $$
declare
  relation_name text;
begin
  foreach relation_name in array array[
    'documents', 'notes', 'tutor_messages', 'quizzes', 'quiz_attempts',
    'flashcards', 'study_tasks', 'study_sessions'
  ] loop
    execute format('alter table public.%I enable row level security', relation_name);
    execute format('revoke all on public.%I from public, anon, authenticated', relation_name);
    execute format('grant select, insert, update, delete on public.%I to authenticated', relation_name);
    execute format('create policy own_records on public.%I for all to authenticated
      using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', relation_name);
    execute format('create index on public.%I (user_id, created_at desc)', relation_name);
    execute format('create trigger touch_record before update on public.%I
      for each row execute function public.learnova_touch_updated_at()', relation_name);
  end loop;
end;
$$;

commit;
