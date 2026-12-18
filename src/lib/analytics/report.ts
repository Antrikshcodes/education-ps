import "server-only";
import { cache } from "react";
import { serverClient } from "@/lib/supabase/server";
import { requireViewer } from "@/lib/viewer";
import { activity } from "./activity";
import { quizzes } from "./quizzes";
import { topics } from "./mastery";
import { cardSummary } from "./cards";
import { insights } from "./insights";
import { snapshotSchema, type Period } from "./schema";

type Client = NonNullable<Awaited<ReturnType<typeof serverClient>>>;
export async function report(client: Client, period: Period) {
  const { data, error } = await client.rpc("learning_analytics", { p_range: period });
  if (error) return null;
  const result = snapshotSchema.safeParse(data);
  if (!result.success) return null;
  const s = result.data;
  const metrics = {
    activity: activity(s),
    quizzes: quizzes(s),
    topics: topics(s.topics),
    cards: cardSummary(s.decks),
  };
  return {
    ...metrics,
    period,
    zone: s.zone,
    today: s.today,
    days: s.days,
    decks: s.decks,
    insights: insights(metrics),
  };
}
// React memoization is scoped to the current server render, never shared across accounts.
export const personalReport = cache(async (period: Period) => {
  await requireViewer();
  const client = await serverClient("read");
  return client ? report(client, period) : null;
});
export type Report = NonNullable<Awaited<ReturnType<typeof report>>>;
