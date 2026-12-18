import { personalReport } from "@/lib/analytics/report";
import { duration } from "@/components/analytics/format";
import { requireViewer } from "@/lib/viewer";
import { serverClient } from "@/lib/supabase/server";
import { Clock3, Flame, GraduationCap, Target } from "lucide-react";
import { Card } from "@/components/ui/card";
import { statistics } from "@/lib/demo";
import { cn } from "@/lib/utils";

const visuals = [
  { icon: Clock3, tone: "bg-violet-100 text-violet-700", ink: "text-violet-500" },
  { icon: GraduationCap, tone: "bg-teal-50 text-teal-700", ink: "text-teal-500" },
  { icon: Flame, tone: "bg-orange-50 text-orange-600", ink: "text-orange-400" },
  { icon: Target, tone: "bg-blue-50 text-blue-600", ink: "text-blue-500" },
];

function Sparkline({ values, className }: { values: readonly number[]; className: string }) {
  const min = Math.min(...values);
  const range = Math.max(...values) - min || 1;
  const points = values.map((value, i) => [i * 12 + 2, 28 - (23 * (value - min)) / range]);
  const line = points
    .map(([x, y], i) => {
      if (!i) return `M${x},${y}`;
      return `C${x - 6},${points[i - 1][1]} ${x - 6},${y} ${x},${y}`;
    })
    .join(" ");
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 76 36"
      className={cn("w-[34%] max-w-24 shrink-0 max-[520px]:hidden", className)}
    >
      <path d={line + " L74 35H2Z"} fill="currentColor" opacity=".09" />
      <path d={line} stroke="currentColor" fill="none" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

async function latestScore() {
  const { id } = await requireViewer();
  const client = await serverClient("read");
  const result = await client
    ?.from("quiz_sessions")
    .select("percentage", { count: "exact" })
    .eq("user_id", id)
    .not("submitted_at", "is", null)
    .lte("submitted_at", new Date().toISOString())
    .not("settings", "is", null)
    .order("submitted_at", { ascending: false })
    .limit(1);
  if (!result || result.error) return null;
  return { score: result.data[0]?.percentage, count: result.count };
}

export async function Statistics({ preview = true }: { preview?: boolean }) {
  const [latest, report] = preview
    ? [null, null]
    : await Promise.all([latestScore(), personalReport("7")]);
  const personal = [
    {
      label: "Study Time",
      value: report ? duration(report.activity.range.ms) : "—",
      detail: "Last 7 days",
    },
    {
      label: "Topics Mastered",
      value: report ? String(report.topics.mastered) : "—",
      detail: !report
        ? "Analytics unavailable"
        : report.topics.items.length
          ? report.topics.weak + " need revision"
          : "No data yet",
    },
    {
      label: "Active Days",
      value: report ? report.activity.range.active + " / 7" : "—",
      detail: "Last 7 days",
    },
    {
      label: "Latest Quiz Score",
      value: latest?.score != null ? latest.score + "%" : "—",
      detail:
        latest?.count != null
          ? latest.count + (latest.count === 1 ? " quiz completed" : " quizzes completed")
          : "Score unavailable",
    },
  ];
  return (
    <section
      aria-label="Learning statistics"
      className="grid grid-cols-2 gap-3 sm:gap-4 min-[920px]:grid-cols-4"
    >
      {statistics.map((sample, i) => {
        const { label, value, detail } = preview ? sample : personal[i];
        const { icon: Icon, tone, ink } = visuals[i];

        return (
          <Card key={label} className="justify-between gap-3 p-3.5 sm:p-4 xl:p-5">
            <div className="flex items-center gap-2.5 max-[440px]:flex-col max-[440px]:items-start">
              <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", tone)}>
                <Icon className="size-[18px]" />
              </span>
              <h2 className="text-[13px] font-medium tracking-[-.015em] text-muted-foreground xl:text-sm">
                {label}
              </h2>
            </div>
            <div className="flex items-end justify-between gap-1">
              <div>
                <p className="whitespace-nowrap text-2xl leading-tight font-semibold tracking-[-.045em] xl:text-[28px]">
                  {value}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
              </div>
              {preview && <Sparkline values={sample.trend} className={ink} />}
            </div>
          </Card>
        );
      })}
    </section>
  );
}
