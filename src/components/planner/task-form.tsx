"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { kinds, priorities, type Snapshot, type Task } from "@/lib/planner/schema";
import { Calendar, asDraft } from "@/lib/planner/schedule";
import { deadline } from "@/lib/planner/time";
import { field, label, nice, type Submit } from "./controls";

export function TaskForm({
  data,
  task,
  planId,
  date,
  submit,
}: {
  data: Snapshot;
  task?: Task;
  planId: string;
  date?: string;
  submit: Submit;
}) {
  const [id, setId] = useState(task?.plan_id ?? planId);
  const plan = data.plans.find((p) => p.id === id) ?? data.plans[0];
  const a = plan.availability;
  const slot = task
    ? asDraft(task, plan)
    : new Calendar(data).next(
        plan,
        {
          title: "",
          description: "",
          plan_id: plan.id,
          subject: plan.subject,
          topic: plan.topics[0].name,
          priority: "medium",
          task_type: "study",
          duration_minutes: a.length,
          due_date: deadline(plan),
        },
        date,
      );
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const get = (name: string) => String(values.get(name) ?? "");
        const draft = {
          plan_id: plan.id,
          title: get("title"),
          subject: get("subject"),
          topic: get("topic"),
          description: get("description"),
          task_type: kinds.find((k) => k === get("task_type")) ?? "study",
          priority: priorities.find((p) => p === get("priority")) ?? "medium",
          duration_minutes: Number(get("duration")),
          due_date: get("due"),
          date: get("date"),
          time: get("time"),
        };
        submit(
          task
            ? { action: "edit", id: task.id, task: draft }
            : { action: "insert", tasks: [draft] },
        );
      }}
    >
      <label className={label}>
        Study plan
        <select
          disabled={!!task}
          value={plan.id}
          onChange={(e) => setId(e.target.value)}
          className={field}
        >
          {data.plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </label>
      <label className={label}>
        Task title
        <Input
          name="title"
          className={field}
          defaultValue={task?.title}
          required
          maxLength={140}
          placeholder="Solve five practice questions"
        />
      </label>
      <label className={label}>
        Description
        <textarea
          name="description"
          defaultValue={task?.description}
          className={field + " h-16 py-2"}
          maxLength={700}
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2" key={plan.id}>
        <label className={label}>
          Subject
          <Input
            className={field}
            name="subject"
            defaultValue={task?.subject ?? plan.subject}
            required
            maxLength={100}
          />
        </label>
        <label className={label}>
          Topic
          <Input
            name="topic"
            className={field}
            defaultValue={task?.topic ?? plan.topics[0].name}
            required
            list="plan-topics"
            maxLength={100}
          />
          <datalist id="plan-topics">
            {plan.topics.map((t) => (
              <option key={t.name} value={t.name} />
            ))}
          </datalist>
        </label>
        <label className={label}>
          Activity
          <select name="task_type" className={field} defaultValue={task?.task_type ?? "study"}>
            {kinds.map((k) => (
              <option key={k} value={k}>
                {nice(k)}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Priority
          <select name="priority" className={field} defaultValue={task?.priority ?? "medium"}>
            {priorities.map((k) => (
              <option key={k} value={k}>
                {nice(k)}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Date
          <Input
            className={field}
            name="date"
            type="date"
            min={plan.start_date}
            max={deadline(plan)}
            required
            defaultValue={slot?.date ?? date}
          />
        </label>
        <label className={label}>
          Start time
          <Input
            className={field}
            name="time"
            type="time"
            min={a.start}
            max={a.end}
            required
            defaultValue={slot?.time ?? a.start}
          />
        </label>
        <label className={label}>
          Duration (minutes)
          <Input
            className={field}
            name="duration"
            type="number"
            min={5}
            max={240}
            required
            defaultValue={task?.duration_minutes ?? a.length}
          />
        </label>
        <label className={label}>
          Due by
          <Input
            className={field}
            name="due"
            type="date"
            min={plan.start_date}
            max={deadline(plan)}
            required
            defaultValue={task?.due_date ?? deadline(plan)}
          />
        </label>
      </div>
      <p className="text-xs leading-5 text-muted-foreground">
        {a.days.map((i) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][i]).join(", ")} ·{" "}
        {a.start}–{a.end} · {plan.timezone} · {a.gap} min breaks
      </p>
      <Button className="w-full">{task ? "Save changes" : "Schedule task"}</Button>
    </form>
  );
}
