"use client";
import { useAiDemo } from "@/components/ai-demo";
import { useState, useEffect } from "react";
import { CalendarDays, Plus, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import type { Snapshot } from "@/lib/planner/schema";
import { local, overdue } from "@/lib/planner/time";
import { Schedule } from "./calendar";
import { Modal, dateLabel, nice, usePlanner, type Action } from "./controls";
import { PersonalGoal } from "./goal";
import type { Rewards } from "@/lib/rewards/schema";
import { Daily } from "./daily";
import { TaskDetails, Review, type Preview } from "./details";
import { PlanForm } from "./plan-form";
import { TaskForm } from "./task-form";
import { Timer } from "./timer";

type Panel =
  | { kind: "plan" }
  | { kind: "task"; planId?: string; date?: string }
  | { kind: "edit" | "detail"; id: string }
  | { kind: "review"; preview: Preview };
export function Workspace({
  initial,
  requested,
  rewards,
}: {
  initial: Snapshot;
  requested?: string;
  rewards: Rewards | null;
}) {
  const { adultDemo, confirmation } = useAiDemo();
  const { data: saved, busy, error, clear, save, run } = usePlanner(initial);
  // Keep "today" and overdue filters current while a page stays open.
  // The server still rechecks the clock for every write.
  const [tick, setTick] = useState({ base: initial.now, now: initial.now });
  useEffect(() => {
    const start = performance.now();
    const update = () =>
      setTick({
        base: saved.now,
        now: new Date(Date.parse(saved.now) + performance.now() - start).toISOString(),
      });
    const timer = setInterval(update, 30000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [saved.now]);
  const data = tick.base === saved.now ? { ...saved, now: tick.now } : saved;
  const [panel, show] = useState<Panel | null>(
    requested && initial.tasks.some((t) => t.id === requested)
      ? { kind: "detail", id: requested }
      : null,
  );
  const [target, focus] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState("");
  const zone = data.plans[0]?.timezone;
  const day = zone ? local(data.now, zone).date : "";
  const task =
    panel && (panel.kind === "edit" || panel.kind === "detail")
      ? data.tasks.find((t) => t.id === panel.id)
      : undefined;
  const late = data.tasks.filter((t) => overdue(t, data.now)).length;
  function open(next: Panel | null) {
    clear();
    show(next);
    setNotice("");
    setLoading("");
  }
  function submit(action: Action) {
    setLoading("");
    save(action, (result) => {
      open(null);
      if (action.action === "plan") setNotice("Plan created. Add a task or generate a schedule.");
      else if (action.action === "timer") {
        if (action.event === "start") window.scrollTo({ top: 0 });
        if (action.event === "finish") setNotice("Session saved and task completed.");
      } else {
        setNotice("Calendar updated.");
        if (action.action === "insert" || action.action === "move")
          focus(action.tasks[0].date + "#" + result.revision);
        if (action.action === "edit") focus(action.task.date + "#" + result.revision);
      }
    });
  }
  function preview(action: "generate" | "suggest", id?: string) {
    if (action === "generate" && !adultDemo) return;
    setLoading(
      action === "generate" ? "Planning study and revision sessions…" : "Checking free time…",
    );
    void run<Omit<Preview, "action">>(
      action === "generate" ? { action, adultDemo: true, id: id! } : { action, id },
      (value) => {
        open({
          kind: "review",
          preview: { ...value, action: action === "generate" ? "insert" : "move" } as Preview,
        });
      },
    );
  }
  const details = (id: string) => open({ kind: "detail", id });
  const create = (
    <Button onClick={() => open({ kind: "plan" })} disabled={busy}>
      <Plus />
      New plan
    </Button>
  );
  return (
    <>
      <PageHeader
        title="Study planner"
        description="Organize your week around your goals and available time."
        action={
          zone ? (
            <div className="flex flex-wrap gap-2">
              {create}
              <Button variant="outline" disabled={busy} onClick={() => open({ kind: "task" })}>
                Add task
              </Button>
            </div>
          ) : undefined
        }
      />
      {!panel && (
        <div
          aria-live="polite"
          className={
            busy || error
              ? "fixed bottom-5 left-1/2 z-30 w-max max-w-[90vw] -translate-x-1/2 rounded-xl border bg-card px-5 py-3 text-sm text-accent-foreground shadow-lg"
              : "mb-4 text-sm text-accent-foreground"
          }
        >
          {error ? (
            <p className="text-destructive" role="alert">
              {error}{" "}
              <button className="underline" onClick={() => window.location.reload()}>
                Refresh
              </button>
            </p>
          ) : busy ? (
            loading || "Saving…"
          ) : (
            notice
          )}
        </div>
      )}
      {rewards && <PersonalGoal initial={rewards} now={data.now} />}
      {!zone ? (
        <Card className="items-center gap-4 px-6 py-14 text-center">
          <span className="rounded-xl bg-accent p-3 text-primary">
            <CalendarDays />
          </span>
          <h2 className="text-2xl">Plan your first week</h2>
          <p className="max-w-md text-sm leading-6 text-muted-foreground">
            Start with a subject, an exam or a goal. Choose your study hours, then build your own
            schedule or ask Gemini for a draft.
          </p>
          {create}
        </Card>
      ) : (
        <div className="space-y-6">
          <Timer key={saved.now} data={saved} busy={busy} submit={submit} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {data.plans.length} {data.plans.length === 1 ? "plan" : "plans"} · {late} overdue ·{" "}
              {zone}
            </p>
            <Button variant="outline" disabled={!late || busy} onClick={() => preview("suggest")}>
              <RefreshCw />
              Reschedule my plan
            </Button>
          </div>
          <fieldset className="min-w-0 space-y-6" disabled={busy}>
            <Schedule
              key={target}
              initialDate={target.split("#")[0] || day}
              data={data}
              open={details}
              add={(date) => open({ kind: "task", date })}
            />
            <div className="grid gap-5 lg:grid-cols-2">
              <section className="min-w-0 space-y-3">
                <h2 className="text-xl">Today · {dateLabel(day)}</h2>
                <Daily data={data} open={details} />
              </section>
              <section className="min-w-0 space-y-3">
                <h2 className="text-xl">Study plans</h2>
                {confirmation}
                {data.plans.map((plan) => {
                  const tasks = data.tasks.filter(
                    (t) => t.plan_id === plan.id && t.status !== "skipped",
                  );
                  const complete = tasks.filter((t) => t.status === "completed").length;
                  const a = plan.availability;
                  return (
                    <Card key={plan.id} className="gap-3 p-5 [overflow-wrap:anywhere]">
                      <div>
                        <p className="text-xs font-medium text-accent-foreground">
                          {plan.subject} · {nice(plan.focus)}
                        </p>
                        <h3 className="mt-1 text-lg">{plan.title}</h3>
                        <p className="text-sm">{plan.goal}</p>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {complete} of {tasks.length} tasks complete · Target{" "}
                        {dateLabel(plan.end_date)}
                        {plan.exam_date && " · Exam " + dateLabel(plan.exam_date)}
                      </p>
                      <div className="h-1.5 rounded-full bg-accent">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{
                            width: (tasks.length ? (100 * complete) / tasks.length : 0) + "%",
                          }}
                        />
                      </div>
                      <details className="space-y-2 text-sm text-muted-foreground">
                        <summary className="cursor-pointer text-foreground">
                          Topics and availability
                        </summary>
                        <p>{plan.description}</p>
                        <p>
                          {plan.topics.map((t) => t.name + " (" + t.difficulty + ")").join(", ")}
                        </p>
                        <p>
                          {a.days
                            .map((i) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][i])
                            .join(", ")}{" "}
                          · {a.start}–{a.end} · Up to {a.limit} sessions and {a.daily} minutes daily
                          · {a.length} min sessions · {a.gap} min breaks
                        </p>
                      </details>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          disabled={busy || !adultDemo}
                          onClick={() => preview("generate", plan.id)}
                        >
                          <Sparkles />
                          Generate schedule
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => open({ kind: "task", planId: plan.id })}
                        >
                          Add task
                        </Button>
                      </div>
                    </Card>
                  );
                })}
                <p className="text-xs leading-5 text-muted-foreground">
                  Generating a draft sends your goals and relevant study signals, including short
                  note excerpts, to Gemini. Review it before saving.
                </p>
              </section>
            </div>
          </fieldset>
        </div>
      )}
      {panel && (
        <Modal
          key={panel.kind}
          busy={busy}
          error={error}
          progress={loading}
          close={() => open(null)}
          title={
            panel.kind === "plan"
              ? "Create study plan"
              : panel.kind === "task"
                ? "Schedule a task"
                : panel.kind === "edit"
                  ? "Edit task"
                  : panel.kind === "review"
                    ? "Review schedule"
                    : (task?.title ?? "Study task")
          }
        >
          {panel.kind === "plan" && <PlanForm submit={submit} now={data.now} timezone={zone} />}
          {panel.kind === "task" && (
            <TaskForm
              data={data}
              planId={panel.planId ?? data.plans[0].id}
              date={panel.date}
              submit={submit}
            />
          )}
          {panel.kind === "review" && (
            <Review data={data} preview={panel.preview} submit={submit} close={() => open(null)} />
          )}
          {task && panel.kind === "detail" && (
            <TaskDetails
              data={data}
              task={task}
              edit={() => open({ kind: "edit", id: task.id })}
              suggest={() => preview("suggest", task.id)}
              submit={submit}
            />
          )}
          {task && panel.kind === "edit" && (
            <TaskForm data={data} task={task} planId={task.plan_id} submit={submit} />
          )}
        </Modal>
      )}
    </>
  );
}
