begin;

-- A due card and its current revision are required, even for direct RPC calls.
-- All decisions use the database clock. The log and update commit together.
create function public.rate_flashcard(p_deck uuid,p_card uuid,p_expected integer,p_rating text)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare
  c public.flashcards%rowtype;
  caller uuid := auth.uid();
  stamp timestamptz := now();
  days integer;
  streak integer;
  ease numeric;
  quality integer;
  due timestamptz;
  phase text;
begin
  quality := case p_rating when 'again' then 1 when 'hard' then 3 when 'good' then 4 when 'easy' then 5 end;
  if quality is null then raise invalid_parameter_value; end if;
  select * into c from public.flashcards
    where user_id=caller and deck_id=p_deck and id=p_card for update;
  if not found then raise insufficient_privilege; end if;
  if c.review_count is distinct from p_expected or c.review_at > stamp then
    raise exception 'Card is not due or has already been rated' using errcode='PT409';
  end if;

  -- Four-button SM-2 variant. Short relearning step for a lapse.
  if quality < 3 then
    days := 0;
    streak := 0;
    ease := c.ease_factor;
    due := stamp + interval '10 minutes';
  else
    streak := c.repetitions + 1;
    ease := greatest(1.30,least(3.00,c.ease_factor+0.1-(5-quality)*(0.08+(5-quality)*0.02)));
    days := least(3650,case
      when quality=3 then greatest(c.interval_days+1,ceil(c.interval_days*1.20))
      when streak=1 then case when quality=5 then 4 else 1 end
      when streak=2 then case when quality=5 then 8 else 6 end
      else ceil(c.interval_days*c.ease_factor*(case when quality=5 then 1.3 else 1 end))
    end);
    due := stamp + days*interval '24 hours';
  end if;
  phase := case when streak>=3 and days>=21 and quality>=4 then 'mastered'
                when streak<2 then 'learning' else 'review' end;
  update public.flashcards set review_count=c.review_count+1,repetitions=streak,
    ease_factor=ease,interval_days=days,last_reviewed_at=stamp,last_rating=p_rating,
    review_at=due,stage=phase where user_id=caller and id=p_card;
  insert into public.flashcard_reviews(user_id,flashcard_id,rating,reviewed_at,previous_interval_days,next_interval_days)
    values(caller,p_card,p_rating,stamp,c.interval_days,days);
  return jsonb_build_object('next',due,'stage',phase,'interval',days,'reviews',c.review_count+1);
end;
$$;

create function public.flashcard_queue(p_deck uuid, p_browse boolean)
returns setof public.flashcards language sql stable security invoker set search_path='' as $$
  select c.* from public.flashcards c
  where c.user_id=auth.uid() and (p_deck is null or c.deck_id=p_deck)
    and (c.review_at<=now() or (p_browse and p_deck is not null))
  order by case when not p_browse and c.review_count>0 then 0 else 1 end,
    case when not p_browse then c.review_at end,c.created_at,c.id
  limit 100
$$;

create function public.flashcard_overview() returns jsonb
language sql stable security invoker set search_path='' set timezone='UTC' as $$
  with decks as (
    select d.id,d.title,d.document_id,d.created_at,p.title as document,
       count(c.id) as total,count(*) filter(where c.stage='mastered') as mastered,
       count(*) filter(where c.review_at<=now()) as due,
       count(*) filter(where c.review_count>0) as studied,
       min(c.review_at) as next_review
    from public.flashcard_decks d
    join public.documents p on (p.user_id,p.id)=(d.user_id,d.document_id)
    join public.flashcards c on (c.user_id,c.deck_id)=(d.user_id,d.id)
    where d.user_id=auth.uid()
    group by d.id,p.title
  )
  select jsonb_build_object(
    'decks',coalesce((select jsonb_agg(decks order by created_at desc,id) from decks),'[]'::jsonb),
    'today',(select count(*) from public.flashcard_reviews
      where user_id=auth.uid() and reviewed_at>=date_trunc('day',now()))
  )
$$;

revoke all on function public.rate_flashcard(uuid,uuid,integer,text),public.flashcard_queue(uuid,boolean),public.flashcard_overview() from public,anon;
grant execute on function public.rate_flashcard(uuid,uuid,integer,text),public.flashcard_queue(uuid,boolean),public.flashcard_overview() to authenticated;
commit;
