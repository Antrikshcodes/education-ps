begin;

create table public.flashcard_decks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  document_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 100),
  settings jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, document_id, id),
  foreign key (user_id,document_id) references public.documents(user_id,id) on delete cascade
);
create index flashcard_deck_owner on public.flashcard_decks(user_id,created_at desc);
create trigger touch_record before update on public.flashcard_decks
  for each row execute function public.learnova_touch_updated_at();

alter table public.flashcards
  add column deck_id uuid,
  add column card_type text not null default 'question' check (card_type in ('concept','question','formula')),
  add column difficulty text not null default 'medium' check (difficulty in ('easy','medium','hard')),
  add column topic text not null default 'General',
  add column source_page integer check (source_page > 0),
  add column source_quote text,
  add column review_count integer not null default 0 check (review_count >= 0),
  add column repetitions integer not null default 0 check (repetitions >= 0),
  add column ease_factor numeric(4,2) not null default 2.50 check (ease_factor between 1.30 and 3.00),
  add column interval_days integer not null default 0 check (interval_days between 0 and 3650),
  add column last_reviewed_at timestamptz,
  add column last_rating text check(last_rating in ('again','hard','good','easy')),
  add column stage text not null default 'new' check(stage in ('new','learning','review','mastered')),
  add unique(user_id,id);

-- Preserve legacy rows and any existing deadlines, grouped by their own PDF.
insert into public.flashcard_decks(user_id,document_id,title,created_at)
  select c.user_id,c.document_id,left(d.title,100),min(c.created_at)
  from public.flashcards c join public.documents d on (c.user_id,c.document_id)=(d.user_id,d.id)
  group by c.user_id,c.document_id,d.title;
update public.flashcards c set deck_id=d.id,review_at=coalesce(c.review_at,now())
  from public.flashcard_decks d where (c.user_id,c.document_id)=(d.user_id,d.document_id);
alter table public.flashcards
  alter column deck_id set not null,
  alter column review_at set default now(),
  alter column review_at set not null,
  add foreign key (user_id,document_id,deck_id)
    references public.flashcard_decks(user_id,document_id,id) on delete cascade;
create index flashcard_due on public.flashcards(user_id,review_at,id);
create index flashcard_deck_due on public.flashcards(user_id,deck_id,review_at,id);

create table public.flashcard_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  flashcard_id uuid not null,
  rating text not null check (rating in ('again','hard','good','easy')),
  reviewed_at timestamptz not null,
  previous_interval_days integer not null,
  next_interval_days integer not null,
  foreign key(user_id,flashcard_id) references public.flashcards(user_id,id) on delete cascade
);
create index flashcard_activity on public.flashcard_reviews(user_id,reviewed_at desc);
create index flashcard_history on public.flashcard_reviews(user_id,flashcard_id);

alter table public.flashcard_decks enable row level security;
alter table public.flashcard_reviews enable row level security;
revoke all on public.flashcard_decks,public.flashcards,public.flashcard_reviews from public,anon,authenticated;
grant select on public.flashcard_decks,public.flashcards,public.flashcard_reviews to authenticated;
grant update(title),delete on public.flashcard_decks to authenticated;
create policy own_decks on public.flashcard_decks for all to authenticated
  using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy own_reviews on public.flashcard_reviews for select to authenticated
  using (user_id=(select auth.uid()));
-- Cards retain the original owner policy. Only trusted functions change schedules.
grant select,insert on public.flashcard_decks,public.flashcards to service_role;

create function public.save_flashcard_deck(
 p_owner uuid,p_document uuid,p_id uuid,p_title text,p_settings jsonb,p_cards jsonb
) returns uuid language plpgsql security invoker set search_path='' as $$
begin
 if not exists (select 1 from public.documents where user_id=p_owner and id=p_document and status='ready')
   then raise insufficient_privilege; end if;
 if jsonb_array_length(p_cards) not in (10,20,30,50) or
    jsonb_array_length(p_cards) is distinct from (p_settings->>'count')::int
   then raise invalid_parameter_value; end if;
 insert into public.flashcard_decks(id,user_id,document_id,title,settings)
   values(p_id,p_owner,p_document,p_title,p_settings);
 insert into public.flashcards(id,user_id,document_id,deck_id,front,back,card_type,difficulty,topic,source_page,source_quote)
   select c.id,p_owner,p_document,p_id,c.front,c.back,c.kind,c.difficulty,c.topic,c.page,c.quote
   from jsonb_to_recordset(p_cards) as c(id uuid,front text,back text,kind text,difficulty text,topic text,page int,quote text);
 return p_id;
end;
$$;
revoke all on function public.save_flashcard_deck(uuid,uuid,uuid,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.save_flashcard_deck(uuid,uuid,uuid,text,jsonb,jsonb) to service_role;

create table public.flashcard_usage (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 started_at timestamptz not null default now(),
 attempts integer not null default 1 check (attempts between 1 and 5)
);
alter table public.flashcard_usage enable row level security;
revoke all on public.flashcard_usage from public,anon,authenticated;
create function public.claim_flashcard_generation() returns boolean
language plpgsql security definer set search_path='' as $$
declare cutoff timestamptz := now()-interval '10 minutes';
begin
 if auth.uid() is null then return false; end if;
 insert into public.flashcard_usage as q(user_id) values(auth.uid())
 on conflict(user_id) do update
 set attempts=case when q.started_at<=cutoff then 1 else q.attempts+1 end,
     started_at=case when q.started_at<=cutoff then now() else q.started_at end
 where q.started_at<=cutoff or q.attempts<5;
 return found;
end;
$$;
revoke all on function public.claim_flashcard_generation() from public,anon;
grant execute on function public.claim_flashcard_generation() to authenticated;
commit;
