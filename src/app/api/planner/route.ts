import { authorize, privateHeaders, problem } from "@/lib/documents/server";
import { GenerationError } from "@/lib/ai/claude";
import { readCommand } from "@/lib/ai/request";
import { command } from "@/lib/planner/schema";
import { change, conflict, snapshot } from "@/lib/planner/store";
import { findPlan, ScheduleError, validate } from "@/lib/planner/schedule";
import { suggest } from "@/lib/planner/reschedule";
import { generate } from "@/lib/planner/generate";

export const maxDuration = 120;
const json = (value: unknown) => Response.json(value, { headers: privateHeaders });
const unavailable = () =>
  problem("Couldn’t load the planner. Check the migrations and refresh.", 502);

export async function GET(request: Request) {
  const access = await authorize(request);
  if (access instanceof Response) return access;
  const state = await snapshot(access.client);
  return state ? json(state) : unavailable();
}

export async function POST(request: Request) {
  try {
    const access = await authorize(request);
    if (access instanceof Response) return access;
    const body = await readCommand(
      request,
      command,
      128 * 1024,
      "Check all required fields, dates, study hours and limits.",
    );
    if (body instanceof Response) return body;
    const { client, owner } = access;
    const data = await snapshot(client);
    if (!data) return unavailable();
    if (body.revision !== data.revision) return conflict();
    if (body.action === "generate") {
      const preview = await generate(client, data, findPlan(data, body.id), request.signal);
      const proposed = command.safeParse({
        action: "insert",
        tasks: preview.tasks,
        revision: data.revision,
      });
      if (!proposed.success)
        return problem("Couldn’t verify the suggested tasks. Please retry.", 422);
      validate(data, proposed.data);
      return json(preview);
    }
    if (body.action === "suggest") {
      const preview = suggest(data, body.id);
      validate(data, { action: "move", tasks: preview.tasks, revision: data.revision });
      return json(preview);
    }
    const issue = await change(owner, data.revision, validate(data, body));
    if (issue) return issue;
    const updated = await snapshot(client);
    return updated ? json(updated) : problem("Saved. Refresh to see the updated calendar.", 502);
  } catch (error) {
    if (error instanceof GenerationError) return problem(error.message, error.status);
    if (error instanceof ScheduleError) return problem(error.message, 422);
    return problem("Couldn’t confirm this request. Refresh the planner before trying again.", 502);
  }
}
