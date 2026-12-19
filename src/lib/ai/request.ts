import "server-only";
import type { z } from "zod";
import { problem } from "@/lib/documents/server";

export function parseJSON(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function readCommand<S extends z.ZodType>(
  request: Request,
  command: S,
  limit: number,
  invalid: string,
): Promise<z.infer<S> | Response> {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json" || !request.body)
    return problem("Send a JSON request.", 415);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        return problem("This request is too large.", 413);
      }
      chunks.push(value);
    }
  } catch {
    return problem("Request interrupted. Check your connection and try again.", 400);
  } finally {
    reader.releaseLock();
  }
  const parsed = command.safeParse(parseJSON(Buffer.concat(chunks).toString()));
  return parsed.success ? parsed.data : problem(invalid, 400);
}
