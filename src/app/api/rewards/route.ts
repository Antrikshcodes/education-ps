import { authorize, privateHeaders, problem } from "@/lib/documents/server";
import { readCommand } from "@/lib/ai/request";
import { notices, rewardCommand, rewardSchema } from "@/lib/rewards/schema";
import { loadRewards } from "@/lib/rewards/server";

const unavailable = () =>
  problem("Learning progress is unavailable. Refresh or check the rewards migration.", 502);
const respond = (value: unknown) => Response.json(value, { headers: privateHeaders });
export async function GET(request: Request) {
  const access = await authorize(request);
  if (access instanceof Response) return access;
  if (new URL(request.url).search) return problem("Progress takes no filters.", 400);
  const snapshot = await loadRewards(access.client);
  return snapshot ? respond(snapshot) : unavailable();
}

export async function POST(request: Request) {
  const access = await authorize(request);
  if (access instanceof Response) return access;
  if (new URL(request.url).search) return problem("Send only a goal or notification command.", 400);
  const command = await readCommand(
    request,
    rewardCommand,
    1024,
    "Check your daily goal settings.",
  );
  if (command instanceof Response) return command;
  if (command.action === "notifications") {
    const { data, error } = await access.client.rpc("claim_reward_notifications");
    const parsed = notices.safeParse(data);
    return error || !parsed.success ? unavailable() : respond(parsed.data);
  }
  const { data, error } = await access.client.rpc("set_learning_goal", {
    p_metric: command.metric,
    p_target: command.target,
    p_zone: command.zone,
  });
  if (error?.code === "PT429")
    return problem("Wait two seconds before changing your goal again.", 429);
  if (error?.code === "22023") return problem("Check your target and time zone.", 400);
  const parsed = rewardSchema.safeParse(data);
  return error || !parsed.success ? unavailable() : respond(parsed.data);
}
