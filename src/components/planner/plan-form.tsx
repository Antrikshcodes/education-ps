"use client";
import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { planSchema } from "@/lib/planner/schema";
import { local, plus } from "@/lib/planner/time";
import { field, label, type Submit } from "./controls";

export function PlanForm({
  timezone,
  now,
  submit,
}: {
  timezone?: string;
  now: string;
  submit: Submit;
}) {
  const [zone, setZone] = useState(timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
  const today = local(now, zone).date;
  const [topics, setTopics] = useState([0]);
  const [issue, setIssue] = useState("");
  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const val = (key: string) => String(form.get(key) ?? "");
        const plan = planSchema.safeParse({
          title: val("title"),
          subject: val("subject"),
          description: val("description"),
          goal: val("goal"),
          timezone: zone,
          start_date: val("start_date"),
          end_date: val("end_date"),
          exam_date: val("exam_date") || null,
          focus: val("focus"),
          topics: topics.map((i) => ({ name: val("name" + i), difficulty: val("difficulty" + i) })),
          availability: {
            days: form.getAll("days").map(Number),
            start: val("start"),
            end: val("end"),
            daily: Number(val("daily")),
            limit: Number(val("limit")),
            length: Number(val("length")),
            gap: Number(val("gap")),
          },
        });
        if (!plan.success) {
          setIssue(
            !form.has("days") ? "Select at least one study day." : plan.error.issues[0].message,
          );
          return;
        }
        setIssue("");
        submit({ action: "plan", plan: plan.data });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>
          Plan name
          <Input
            name="title"
            className={field}
            required
            maxLength={100}
            placeholder="Semester finals"
          />
        </label>
        <label className={label}>
          Subject or course
          <Input
            name="subject"
            required
            className={field}
            maxLength={100}
            placeholder="Python programming"
          />
        </label>
        <label className={label + " sm:col-span-2"}>
          Study goal
          <Input
            className={field}
            name="goal"
            required
            maxLength={200}
            placeholder="Write solutions from memory"
          />
        </label>
        <label className={label + " sm:col-span-2"}>
          Description (optional)
          <textarea name="description" className={field + " h-16 py-2"} maxLength={700} />
        </label>
      </div>
      <div className="space-y-2">
        <h3>Topics and difficulty</h3>
        {topics.map((i, n) => (
          <div className="flex items-center gap-2" key={i}>
            <Input
              name={"name" + i}
              required
              aria-label={"Topic " + (n + 1)}
              placeholder={"Topic " + (n + 1)}
              maxLength={100}
            />
            <select
              name={"difficulty" + i}
              aria-label={"Difficulty " + (n + 1)}
              className="h-10 rounded-lg border px-2 text-sm"
              defaultValue="medium"
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
            {topics.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={"Remove topic " + (n + 1)}
                onClick={() => setTopics(topics.filter((t) => t !== i))}
              >
                <X />
              </Button>
            )}
          </div>
        ))}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={topics.length >= 12}
          onClick={() => setTopics([...topics, Math.max(...topics) + 1])}
        >
          <Plus />
          Add topic
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3" key={zone}>
        <label className={label}>
          Start date
          <Input name="start_date" type="date" className={field} defaultValue={today} required />
        </label>
        <label className={label}>
          Target date
          <Input
            name="end_date"
            type="date"
            className={field}
            defaultValue={plus(today, 14)}
            required
          />
        </label>
        <label className={label}>
          Exam (optional)
          <Input name="exam_date" className={field} type="date" />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>
          Learning focus
          <select className={field} name="focus">
            <option value="balanced">Balanced learning and revision</option>
            <option value="concepts">Learn concepts</option>
            <option value="revision">Revision</option>
            <option value="exam">Exam preparation</option>
          </select>
        </label>
        <label className={label}>
          Calendar time zone
          <select
            className={field}
            value={zone}
            disabled={!!timezone}
            onChange={(e) => setZone(e.target.value)}
          >
            {[...new Set([zone, "UTC", ...Intl.supportedValuesOf("timeZone")])].map((z) => (
              <option key={z}>{z}</option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">Available study days</legend>
        <div className="grid grid-cols-7 gap-1">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day, i) => (
            <label key={day} className="cursor-pointer">
              <input
                className="peer sr-only"
                type="checkbox"
                name="days"
                value={(i + 1) % 7}
                defaultChecked={i < 5}
              />
              <span className="block rounded-lg border py-3 text-center text-xs font-medium peer-checked:border-primary/30 peer-checked:bg-accent peer-checked:text-accent-foreground peer-focus-visible:ring-2">
                {day}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <label className={label}>
          From
          <Input className={field} name="start" type="time" defaultValue="17:00" required />
        </label>
        <label className={label}>
          Until
          <Input className={field} name="end" type="time" defaultValue="20:00" required />
        </label>
        {(
          [
            ["daily", "Daily minutes", 120, 5, 720],
            ["limit", "Sessions per day", 3, 1, 12],
            ["length", "Session minutes", 30, 5, 240],
            ["gap", "Break minutes", 5, 0, 90],
          ] as const
        ).map(([key, title, value, min, max]) => (
          <label key={key} className={label}>
            {title}
            <Input
              className={field}
              name={key}
              type="number"
              defaultValue={value}
              min={min}
              max={max}
              required
            />
          </label>
        ))}
      </div>
      <p className="text-xs leading-5 text-muted-foreground">
        Daily minutes include required breaks. Plans share a calendar and respect the lowest daily
        limit on each study day.
      </p>
      {issue && (
        <p role="alert" className="text-sm text-destructive">
          {issue}
        </p>
      )}
      <Button className="w-full">Create plan</Button>
    </form>
  );
}
