import assert from "node:assert/strict";

export async function verifyFlashcards(db, a, b, document) {
  const rows = async (sql) => (await db.query(sql)).rows;
  const denied = (sql) => assert.rejects(rows(sql), { code: "42501" });
  const deck = crypto.randomUUID();
  const cards = Array.from({ length: 10 }, (_, i) => ({
    id: crypto.randomUUID(),
    front: "Question " + i,
    back: "Answer " + i,
    kind: "question",
    difficulty: "medium",
    topic: "Review",
    page: 1,
    quote: "Private",
  }));
  const create = (owner, id, items = cards) =>
    `select public.save_flashcard_deck('${owner}','${document}','${id}','Deck','{"count":10}','${JSON.stringify(items)}')`;
  const login = (who) =>
    db.exec(`reset role;set role authenticated;set request.jwt.claim.sub='${who}';`);
  const rate = (n, rating, expected = 0, id = deck) =>
    `select public.rate_flashcard('${id}','${cards[n].id}',${expected},'${rating}') as result`;
  const queue = "select id from public.flashcard_queue(null,false)";
  const overview = async () => (await rows("select public.flashcard_overview() as value"))[0].value;
  const due = async (n) => {
    await db.exec(
      `reset role; update flashcards set review_at=now()-interval '3 days' where id='${cards[n].id}'`,
    );
    await login(a);
  };
  await denied(create(a, deck));
  await db.exec("reset role; set role service_role");
  await denied(create(b, deck));
  await rows(create(a, deck));
  await assert.rejects(rows(create(a, crypto.randomUUID())), { code: "23505" });
  await login(a);
  assert.equal((await overview()).decks.length, 1);
  assert.equal((await overview()).decks[0].due, 10);
  assert.equal((await rows(queue)).length, 10);
  await denied("update flashcards set review_count=999");
  await denied("insert into flashcard_reviews(rating) values('easy')");
  await denied("update flashcard_decks set user_id=auth.uid()");
  await denied(rate(0, "easy", 0, crypto.randomUUID()));
  await assert.rejects(rows(rate(0, "invalid")), { code: "22023" });
  for (const [i, rating] of ["again", "hard", "good", "easy"].entries()) {
    const [{ result }] = await rows(rate(i, rating));
    assert.equal(result.interval, [0, 1, 1, 4][i]);
    assert.equal(result.reviews, 1);
    assert.equal(result.stage, "learning");
  }
  assert.equal(
    (
      await rows(
        "select extract(epoch from review_at-last_reviewed_at)::int as seconds from flashcards where last_rating='again'",
      )
    )[0].seconds,
    600,
  );
  assert.equal((await rows(queue)).length, 6);
  assert.equal((await rows(`select id from public.flashcard_queue('${deck}',true)`)).length, 10);
  await assert.rejects(rows(rate(2, "good", 1)), { code: "PT409" });
  await due(2);
  assert.equal((await rows(queue))[0].id, cards[2].id);
  await assert.rejects(rows(rate(2, "good", 0)), { code: "PT409" });
  assert.equal((await rows(rate(2, "good", 1)))[0].result.interval, 6);
  await due(2);
  assert.equal((await rows(rate(2, "good", 2)))[0].result.interval, 15);
  await due(2);
  assert.equal((await rows(rate(2, "good", 3)))[0].result.stage, "mastered");
  assert.equal((await overview()).decks[0].mastered, 1);
  await due(2);
  await rows(rate(2, "again", 4));
  assert.equal((await overview()).decks[0].mastered, 0);
  assert.equal((await overview()).today, 8);
  assert.deepEqual(
    await rows("select repetitions,interval_days from flashcards where review_count=5"),
    [{ repetitions: 0, interval_days: 0 }],
  );
  await login(b);
  assert.deepEqual(await overview(), { decks: [], today: 0 });
  assert.deepEqual(await rows(queue), []);
  await denied(rate(7, "good"));
  assert.deepEqual(await rows("update flashcard_decks set title='bad' returning id"), []);
  assert.deepEqual(await rows("delete from flashcard_decks returning id"), []);
  await db.exec("reset role;set role anon");
  await denied(rate(7, "hard"));
  await denied(queue);
  await login(a);
  const quota = async () => (await rows("select claim_flashcard_generation() as ok"))[0].ok;
  for (let i = 0; i < 5; i++) assert.equal(await quota(), true);
  assert.equal(await quota(), false);
  await rows(`update flashcard_decks set title='Renamed' where id='${deck}'`);
  assert.equal((await overview()).decks[0].title, "Renamed");
  await rows(`delete from flashcard_decks where id='${deck}'`);
  assert.deepEqual(await rows("select id from flashcards"), []);
  assert.deepEqual(await rows("select id from flashcard_reviews"), []);
}
