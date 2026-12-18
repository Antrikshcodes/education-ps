"use client";
import { Button } from "@/components/ui/button";
import { statuses, type Snapshot, type Task, type Draft } from "@/lib/planner/schema";
import { endTime, local, unfinished } from "@/lib/planner/time";
import { StartTimer } from "./timer";
import { dateLabel, nice, type Submit } from "./controls";

export function TaskDetails({
  task,
  data,
  edit,
  suggest,
  submit,
}: {
  task: Task;
  data: Snapshot;
  edit: () => void;
  suggest: () => void;
  submit: Submit;
}) {
  const zone = data.plans[0].timezone;
  const { date, time } = local(task.scheduled_at, zone);
  const active = data.sessions.some((s) => s.task_id === task.id && s.state !== "finished");
  return (
    <>
      <div className="space-y-2 text-sm [overflow-wrap:anywhere]">
        <p className="font-medium text-accent-foreground">
          {task.subject} · {task.topic}
        </p>
        <p>
          {nice(task.task_type)} · {nice(task.priority)} priority
        </p>
        <p>
          {dateLabel(date)} · {time}–{local(endTime(task), zone).time} · {task.duration_minutes} min
        </p>
        <p className="text-muted-foreground">
          Due {dateLabel(task.due_date)} · {zone}
        </p>
        <p className="whitespace-pre-wrap">{task.description}</p>
      </div>
      <StartTimer data={data} task={task} submit={submit} />
      {!active && (
        <>
          <div className="border-t pt-4">
            <h3 className="mb-2 text-sm">Task status</h3>
            <div className="flex flex-wrap gap-2">
              {statuses.map((status) => (
                <Button
                  key={status}
                  size="sm"
                  variant={task.status === status ? "default" : "outline"}
                  aria-pressed={task.status === status}
                  disabled={task.status === status}
                  onClick={() => submit({ action: "status", id: task.id, status })}
                >
                  {nice(status)}
                </Button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2 border-t pt-4">
            {task.status !== "completed" && (
              <Button variant="outline" onClick={edit}>
                Edit task
              </Button>
            )}
            {unfinished(task) && (
              <Button variant="outline" onClick={suggest}>
                Suggest new time
              </Button>
            )}
            <Button
              className="text-destructive"
              variant="ghost"
              onClick={() => {
                if (window.confirm("Delete this task? Finished session records will be kept."))
                  submit({ action: "delete", id: task.id });
              }}
            >
              Delete task
            </Button>
          </div>
        </>
      )}
    </>
  );
}
type Move = { id: string; date: string; time: string };
export type Preview = ({ action: "insert"; tasks: Draft[] } | { action: "move"; tasks: Move[] }) & {
  unscheduled: number;
};
export function Review({
  data,
  preview,
  submit,
  close,
}: {
  data: Snapshot;
  preview: Preview;
  submit: Submit;
  close: () => void;
}) {
  return (
    <>
      <p className="text-sm text-muted-foreground">
        Review {preview.tasks.length} proposed {preview.action === "move" ? "moves" : "sessions"} in{" "}
        {data.plans[0].timezone}. Nothing changes until you apply them.
      </p>
      {preview.unscheduled > 0 && (
        <p role="status" className="text-sm text-amber-900">
          {preview.unscheduled}{" "}
          {preview.action === "move" ? "tasks could not move" : "topics did not fit"}. Check the
          available time and deadlines.
        </p>
      )}
      <ol className="divide-y rounded-xl border bg-muted px-4">
        {preview.tasks.map((item, i) => {
          const old = "id" in item ? data.tasks.find((t) => t.id === item.id) : null;
          const before = old ? local(old.scheduled_at, data.plans[0].timezone) : null;
          const task = "title" in item ? item : old;
          if (!task) return null;
          return (
            <li key={i} className="space-y-1 py-3 text-sm [overflow-wrap:anywhere]">
              <h3>{task.title}</h3>
              <p className="text-xs text-muted-foreground">
                {task.subject} · {task.topic} · {nice(task.priority)} · {nice(task.task_type)}
              </p>
              {before && (
                <p className="text-xs text-muted-foreground line-through">
                  {dateLabel(before.date)} · {before.time}
                </p>
              )}
              <p className="font-medium text-accent-foreground">
                {dateLabel(item.date)} · {item.time} · {task.duration_minutes} min
              </p>
              <p>{task.description}</p>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() =>
            submit(
              preview.action === "insert"
                ? { action: "insert", tasks: preview.tasks }
                : { action: "move", tasks: preview.tasks },
            )
          }
        >
          Apply schedule
        </Button>
        <Button onClick={close} variant="outline">
          Discard
        </Button>
      </div>
    </>
  );
}
