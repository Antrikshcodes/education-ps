import type { Plan, Session, Task } from "./schema";

export const minute = 60000;
export const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const clock = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0");
export function plus(date: string, days: number) {
  const d = new Date(date + "T12:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export const weekday = (date: string) => new Date(date + "T12:00Z").getUTCDay();
export const monday = (date: string) => plus(date, -((weekday(date) + 6) % 7));
export const deadline = (p: Plan) =>
  p.exam_date && p.exam_date < p.end_date ? p.exam_date : p.end_date;
const formats = new Map<string, Intl.DateTimeFormat>();
export function local(instant: number | string, timezone: string) {
  let format = formats.get(timezone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    formats.set(timezone, format);
  }
  const fields = Object.fromEntries(
    format.formatToParts(new Date(instant)).map((p) => [p.type, p.value]),
  );
  return {
    date: fields.year + "-" + fields.month + "-" + fields.day,
    time: fields.hour + ":" + fields.minute,
  };
}
// Round-trip both neighboring UTC offsets. Skip missing and repeated local
// minutes at daylight-saving transitions instead of guessing which one to use.
export function instant(date: string, time: string, zone: string) {
  const target = date + "T" + time;
  const utc = Date.parse(target + "Z");
  const matches = new Set<number>();
  for (const probe of [utc - 86400000, utc + 86400000]) {
    const wall = local(probe, zone);
    const candidate = utc + probe - Date.parse(wall.date + "T" + wall.time + "Z");
    const check = local(candidate, zone);
    if (check.date + "T" + check.time === target) matches.add(candidate);
  }
  return matches.size === 1 ? [...matches][0] : null;
}
export const endTime = (t: Task) => Date.parse(t.scheduled_at) + t.duration_minutes * minute;
export const unfinished = (t: Task) => t.status === "pending" || t.status === "in_progress";
export const overdue = (t: Task, now: string) => unfinished(t) && endTime(t) <= Date.parse(now);
export function elapsed(session: Session, now: number) {
  return (
    session.elapsed_ms +
    (session.running_since ? Math.max(0, now - Date.parse(session.running_since)) : 0)
  );
}
