"use client";
import { requestJSON } from "@/lib/request";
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
  const value = await requestJSON<unknown>("/api/rewards", command);
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new Error("Couldn't confirm progress. Refresh and try again.");
  return parsed.data;
}
