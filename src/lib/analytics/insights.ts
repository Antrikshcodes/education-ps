import type { activity } from "./activity";
import type { quizzes } from "./quizzes";
import type { topics } from "./mastery";
import type { cardSummary } from "./cards";
export type Metrics = {
  activity: ReturnType<typeof activity>;
  quizzes: ReturnType<typeof quizzes>;
  topics: ReturnType<typeof topics>;
  cards: ReturnType<typeof cardSummary>;
};

export function insights({ activity, quizzes, topics, cards }: Metrics) {
  const results: string[] = [];
  if (topics.weak) {
    const t = topics.items[0];
    results.push(
      `Revisit ${t.name} in ${t.source}. You had ${t.successes} successful responses out of ${t.observed}.`,
    );
  }
  if (quizzes.change !== null && quizzes.change !== 0) {
    const points = Math.abs(quizzes.change);
    results.push(
      `Your daily quiz average was ${points} percentage ${points === 1 ? "point" : "points"} ${quizzes.change > 0 ? "higher" : "lower"} on your last quiz day than on your first in this period.`,
    );
  }
  if (cards.due)
    results.push(
      `${cards.due} ${cards.due === 1 ? "card is" : "cards are"} due now. Start with your due queue.`,
    );
  const { pending, completed } = activity.range;
  if (pending + completed) {
    results.push(
      `You completed ${completed} of ${pending + completed} scheduled tasks in this period.`,
    );
  }
  if (!results.length && activity.range.active)
    results.push(
      `You studied on ${activity.range.active} of ${activity.span} days in this period.`,
    );
  return results;
}
