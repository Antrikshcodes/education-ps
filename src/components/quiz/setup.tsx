"use client";
import { useAiDemo } from "@/components/ai-demo";

import { useState } from "react";
import { FileText, LoaderCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Settings } from "@/lib/quiz/schema";
import { useQuizAction } from "./actions";

const field =
  "mt-2 block h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-sm font-normal";
const counts = [5, 10, 15, 20] as const;
const toggles = [
  ["feedback", "Explain each answer immediately"],
  ["shuffleQuestions", "Shuffle questions"],
  ["shuffleOptions", "Shuffle options"],
] as const;
const defaults: Settings = {
  count: 10,
  type: "mixed",
  difficulty: "mixed",
  focus: "entire",
  topic: "",
  feedback: false,
  shuffleQuestions: false,
  shuffleOptions: true,
};

export function QuizSetup({
  documents,
  configured,
}: {
  documents: { id: string; title: string }[];
  configured: boolean;
}) {
  const { adultDemo, confirmation } = useAiDemo();
  const [settings, change] = useState(defaults);
  const [document, select] = useState(documents[0].id);
  const { busy, error, run, startQuiz } = useQuizAction();
  return (
    <Card className="p-5 sm:p-7">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!adultDemo) return;
          void run(() => startQuiz({ action: "generate", adultDemo, document, settings }));
        }}
        className="space-y-5"
      >
        <fieldset disabled={busy} className="min-w-0 space-y-5 text-sm font-medium">
          <legend className="mb-4 flex items-center gap-2 text-lg font-semibold">
            <FileText className="size-5 text-primary" />
            Create a quiz
          </legend>
          <label className="block">
            Study material
            <select className={field} value={document} onChange={(e) => select(e.target.value)}>
              {documents.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-5 sm:grid-cols-2">
            <fieldset>
              <legend className="mb-2">Questions</legend>
              <div className="grid grid-cols-4 gap-2">
                {counts.map((count) => (
                  <label key={count}>
                    <input
                      type="radio"
                      name="count"
                      className="peer sr-only"
                      checked={count === settings.count}
                      onChange={() => change({ ...settings, count })}
                    />
                    <span className="grid h-11 cursor-pointer place-items-center rounded-lg border transition-colors peer-checked:border-primary peer-checked:bg-accent peer-checked:text-accent-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring hover:bg-muted">
                      {count}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label>
              Difficulty
              <select
                className={field}
                value={settings.difficulty}
                onChange={(e) =>
                  change({ ...settings, difficulty: e.target.value as Settings["difficulty"] })
                }
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
                <option value="mixed">Mixed</option>
              </select>
            </label>
            <label>
              Question type
              <select
                className={field}
                value={settings.type}
                onChange={(e) => change({ ...settings, type: e.target.value as Settings["type"] })}
              >
                <option value="mcq">Multiple choice</option>
                <option value="boolean">True or false</option>
                <option value="mixed">Mixed types</option>
              </select>
            </label>
            <label>
              Focus
              <select
                className={field}
                value={settings.focus}
                onChange={(e) =>
                  change({ ...settings, focus: e.target.value as Settings["focus"], topic: "" })
                }
              >
                <option value="entire">Entire document</option>
                <option value="important">Important concepts</option>
                <option value="exam">Exam preparation</option>
                <option value="topic">Specific topic</option>
              </select>
            </label>
          </div>
          {settings.focus === "topic" && (
            <label className="block">
              Topic or chapter in your PDF
              <input
                className={field}
                value={settings.topic}
                onChange={(e) => change({ ...settings, topic: e.target.value })}
                placeholder="Enter a term from the reading"
                minLength={2}
                maxLength={100}
                required
              />
            </label>
          )}
          <div className="flex flex-wrap gap-x-6 gap-y-3 border-t pt-5 font-normal">
            {toggles.map(([key, label]) => (
              <label key={key} className="flex items-center gap-2">
                <input
                  className="size-4 accent-primary"
                  type="checkbox"
                  checked={settings[key]}
                  onChange={(e) => change({ ...settings, [key]: e.target.checked })}
                />
                {label}
              </label>
            ))}
          </div>
          {settings.feedback && (
            <p className="font-normal text-accent-foreground">
              Once you check an answer, it’s saved and locked for this attempt.
            </p>
          )}
        </fieldset>
        {configured && confirmation}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busy || !configured || !adultDemo}>
            {busy ? <LoaderCircle className="motion-safe:animate-spin" /> : <Sparkles />}
            {busy ? "Generating quiz…" : "Generate quiz"}
          </Button>
          <p role="status" className="min-w-44 flex-1 text-xs leading-5 text-muted-foreground">
            {!configured
              ? "AI generation is unavailable. Please try again later or contact support."
              : busy
                ? "Gemini is preparing questions and checking supporting passages. Keep this page open."
                : "Selected passages are sent to Gemini. Your quiz is saved automatically when it’s ready."}
          </p>
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </form>
    </Card>
  );
}
