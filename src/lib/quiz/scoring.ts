import type { Evaluation, PrivateQuestion, Selections, PublicQuestion, Feedback } from "./schema";

export function validAnswers(items: PrivateQuestion[], answers: Selections) {
  return (
    answers.length === items.length &&
    answers.every(
      (value, i) =>
        value === null ||
        (items[i].type === "boolean"
          ? typeof value === "boolean"
          : typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 4),
    )
  );
}

export function evaluate(items: PrivateQuestion[], answers: Selections): Evaluation {
  if (!validAnswers(items, answers)) throw new Error("Invalid answer selection.");
  const topics = new Map<string, Evaluation["topics"][number]>();
  let score = 0,
    unanswered = 0;
  items.forEach(({ topic, correct }, i) => {
    const key = topic.trim().toLowerCase();
    const group = topics.get(key) ?? { name: topic, score: 0, total: 0 };
    group.total++;
    if (answers[i] === null) unanswered++;
    else if (answers[i] === correct) {
      score++;
      group.score++;
    }
    topics.set(key, group);
  });
  return {
    score,
    incorrect: items.length - score - unanswered,
    unanswered,
    percentage: Math.round((score * 100) / items.length),
    topics: [...topics.values()],
  };
}

// Explicit allowlists keep private payload fields out of both JSON and RSC props.
export function visibleQuestions(items: PrivateQuestion[]): PublicQuestion[] {
  return items.map(({ id, text, options, topic, type, difficulty }) => ({
    id,
    text,
    options,
    topic,
    type,
    difficulty,
  }));
}

export function feedbackFor(
  items: PrivateQuestion[],
  answers: Selections,
  completed: boolean,
  immediate: boolean,
): (Feedback | null)[] {
  return items.map(({ correct, explanation, page, quote }, i) =>
    completed || (immediate && answers[i] !== null) ? { correct, explanation, page, quote } : null,
  );
}
