import "server-only";
import { serverClient } from "@/lib/supabase/server";
import { requireViewer } from "@/lib/viewer";
import { rewardSchema } from "./schema";

export async function loadRewards(client: NonNullable<Awaited<ReturnType<typeof serverClient>>>) {
  const { data, error } = await client.rpc("learning_rewards");
  const parsed = rewardSchema.safeParse(data);
  return error || !parsed.success ? null : parsed.data;
}
export async function personalRewards() {
  await requireViewer();
  const client = await serverClient("read");
  return client ? loadRewards(client) : null;
}
