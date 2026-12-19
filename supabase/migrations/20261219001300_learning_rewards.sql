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

commit;
