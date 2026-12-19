import type { Route } from "next";
import { z } from "zod";

export const nameSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[^\p{Cc}]+$/u);

export function destination(value: unknown): Route {
  if (
    typeof value === "string" &&
    /^\/(dashboard|planner|settings|ai-tutor|quizzes(?:\/[0-9a-f-]{36})?|flashcards(?:\/(?:due|[0-9a-f-]{36}))?|analytics|achievements|library(?:\/[a-z0-9-]+(?:\/notes)?)?)$/.test(
      value,
    )
  ) {
    return value as Route;
  }
  return "/dashboard";
}
