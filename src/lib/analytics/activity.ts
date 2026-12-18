import type { Day, Snapshot } from "./schema";

export function totals(days: Day[]) {
  let ms = 0,
    sessions = 0,
    planned = 0,
    completed = 0,
    pending = 0,
    completedMinutes = 0,
    reviews = 0,
    active = 0;
  for (const d of days) {
    ms += d.ms;
    sessions += d.sessions;
    planned += d.planned;
    completed += d.completed;
    pending += d.pending;
    completedMinutes += d.completed_minutes;
    reviews += d.reviews;
    if (d.ms > 0 || d.quizzes || d.reviews || d.finished) active++;
  }
  return {
    ms,
    sessions,
    planned,
    completed,
    pending,
    completedMinutes,
    reviews,
    active,
    goal: planned ? Math.round((100 * completedMinutes) / planned) : null,
  };
}

export function activity({ days, today, start }: Snapshot) {
  const first = start ?? days[0]?.day ?? today;
  // UTC arithmetic on date labels counts calendar days even in 23/25 hour weeks.
  const span = 1 + (Date.parse(today) - Date.parse(first)) / 86400000;
  const weekStart = Date.parse(today) - ((new Date(today).getUTCDay() + 6) % 7) * 86400000;
  const range = totals(days);
  const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label) => ({
    label,
    ms: 0,
  }));
  for (const d of days) weekdays[(new Date(d.day).getUTCDay() + 6) % 7].ms += d.ms;
  return {
    first,
    span,
    weekdays,
    range,
    consistency: days.length ? Math.round((100 * range.active) / span) : null,
    today: totals(days.filter((d) => d.day === today)),
    week: totals(days.filter((d) => Date.parse(d.day) >= weekStart)),
  };
}
