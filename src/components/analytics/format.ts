export function duration(ms: number) {
  if (!ms) return "0m";
  if (ms < 60000) return "<1m";
  const minutes = Math.floor(ms / 60000);
  const hours = Math.floor(minutes / 60);
  return hours ? hours + "h" + (minutes % 60 ? " " + (minutes % 60) + "m" : "") : minutes + "m";
}
export const percent = (value: number | null) => (value === null ? "—" : value + "%");
const short = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "short", day: "numeric" });
export const dateLabel = (date: string) => short.format(new Date(date));
