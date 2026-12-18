import type { Evidence } from "./schema";

export const levels = [
  "Needs revision",
  "Insufficient data",
  "Not started",
  "Strong",
  "Mastered",
] as const;
export type Level = (typeof levels)[number];

export function mastery(t: Evidence) {
  const observed = t.questions + t.cards;
  const successes = t.correct + t.recalled;
  // Completing work is evidence of effort, not a correct response.
  const ratio = observed ? (100 * successes) / observed : null;
  let level: Level;
  if (!observed && !t.tasks && !t.tracked && !t.started && t.planned) level = "Not started";
  else if (observed < 5 || ratio === null) level = "Insufficient data";
  else if (ratio >= 85) level = "Mastered";
  else if (ratio >= 70) level = "Strong";
  else level = "Needs revision";
  return {
    ...t,
    level,
    observed,
    successes,
    score: ratio === null ? null : Math.round(ratio * 10) / 10,
  };
}

export function topics(rows: Evidence[]) {
  const items = rows
    .map(mastery)
    .sort(
      (a, b) => levels.indexOf(a.level) - levels.indexOf(b.level) || a.name.localeCompare(b.name),
    );
  const counts = levels.map((level) => ({
    level,
    count: items.filter((t) => t.level === level).length,
  }));
  return {
    items,
    counts,
    mastered: items.filter((t) => t.level === "Mastered").length,
    weak: items.filter((t) => t.level === "Needs revision").length,
  };
}
