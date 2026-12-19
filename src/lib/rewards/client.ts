"use client";
import type { z } from "zod";
import type { rewardCommand } from "./schema";

export const activityEvent = "learnova:activity";
// A refresh hint only. No browser event carries reward or progress data.
export function activitySaved() {
  window.dispatchEvent(new Event(activityEvent));
}
export async function rewardRequest<T>(
  schema: z.ZodType<T>,
  command?: z.infer<typeof rewardCommand>,
) {
  const response = await fetch(
    "/api/rewards",
    command
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(command),
        }
      : { cache: "no-store" },
  );
  const value = await response.json().catch(() => null);
  if (!response.ok && typeof value?.error === "string") throw new Error(value.error);
  const parsed = schema.safeParse(value);
  if (!response.ok || !parsed.success)
    throw new Error("Couldn't confirm progress. Refresh and try again.");
  return parsed.data;
}
