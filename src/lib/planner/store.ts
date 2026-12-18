import "server-only";
import { documentWriter, problem } from "@/lib/documents/server";
import type { serverClient } from "@/lib/supabase/server";
import type { Snapshot } from "./schema";

export async function snapshot(
  client: Awaited<ReturnType<typeof serverClient>>,
): Promise<Snapshot | null> {
  if (!client) return null;
  const { data, error } = await client.rpc("planner_snapshot");
  return error ? null : data;
}
export const conflict = () =>
  problem(
    "This schedule has changed or conflicts with a task or timer. Refresh before trying again.",
    409,
  );
export async function change(owner: string, revision: number, command: unknown) {
  const writer = documentWriter();
  if (!writer) return problem("Planner writes need the server’s Supabase secret key.", 503);
  const { error } = await writer.rpc("planner_change", {
    p_owner: owner,
    p_revision: revision,
    p_data: command,
  });
  if (!error) return null;
  if (["PT409", "23505", "23503"].includes(error.code)) return conflict();
  if (error.code === "42501") return problem("This plan or task is unavailable.", 404);
  return problem("Couldn’t confirm this change. Refresh the calendar to check.", 502);
}
