import type { Snapshot } from "./schema";

type Score = { day: string; points: number; attempts: number };
function scores(rows: Score[]) {
  let points = 0,
    count = 0;
  const byDate = new Map<string, { sum: number; count: number }>();
  for (const row of rows) {
    const day = byDate.get(row.day) ?? { sum: 0, count: 0 };
    day.sum += row.points;
    day.count += row.attempts;
    byDate.set(row.day, day);
    points += row.points;
    count += row.attempts;
  }
  const daily = [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, d]) => ({ day, value: Math.round(d.sum / d.count) }));
  const change = daily.length > 1 ? daily[daily.length - 1].value - daily[0].value : null;
  return { count, average: count ? Math.round(points / count) : null, change };
}

function grouped(rows: Snapshot["performance"], bySubject: boolean) {
  const groups = new Map<string, { name: string; rows: Score[] }>();
  for (const row of rows) {
    const key = bySubject ? row.subject?.toLowerCase() : row.document_id;
    if (!key) continue;
    const group = groups.get(key) ?? {
      name: bySubject ? (row.subject ?? "") : row.title,
      rows: [],
    };
    group.rows.push(row);
    groups.set(key, group);
  }
  return [...groups]
    .map(([id, g]) => ({ id, name: g.name, ...scores(g.rows) }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
export function quizzes({ days, performance }: Snapshot) {
  const attempts = days.filter((d) => d.quizzes > 0);
  const summary = scores(
    attempts.map((d) => ({ day: d.day, points: d.points, attempts: d.quizzes })),
  );
  return {
    ...summary,
    high: summary.count ? attempts.reduce((n, d) => Math.max(n, d.high ?? 0), 0) : null,
    low: summary.count ? attempts.reduce((n, d) => Math.min(n, d.low ?? 100), 100) : null,
    documents: grouped(performance, false),
    subjects: grouped(performance, true),
  };
}
