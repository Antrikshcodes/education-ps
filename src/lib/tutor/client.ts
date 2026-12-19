import type { TurnEvent } from "./types";

async function failure(res: Response) {
  const data = await res.json().catch(() => null);
  return new Error(data?.error || "Learnova couldn’t reach the tutor. Try again.");
}

export async function lookup<T>(query: Record<string, string>): Promise<T> {
  const response = await fetch("/api/tutor?" + new URLSearchParams(query), {
    cache: "no-store",
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw await failure(response);
  return response.json();
}

export async function askTutor(
  input: {
    adultDemo: true;
    document: string;
    session: string | null;
    previous: string | null;
    question: string;
  },
  signal: AbortSignal,
  append: (text: string) => void,
) {
  const res = await fetch("/api/tutor", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal: AbortSignal.any([signal, AbortSignal.timeout(110000)]),
  });
  if (!res.ok || !res.body) throw await failure(res);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        let event: TurnEvent;
        try {
          event = JSON.parse(line);
        } catch {
          throw new Error("The reply was interrupted. Reopen your conversation to check it.");
        }
        if (!event || typeof event !== "object") throw new Error("Unexpected reply. Please retry.");
        if (event.type === "error") throw new Error(event.error);
        if (event.type === "done" && typeof event.session === "string" && event.session)
          return event;
        if (event.type !== "paragraph" || typeof event.text !== "string")
          throw new Error("Unexpected reply. Please retry.");
        append(event.text);
      }
    }
    throw new Error("The reply was interrupted. Check your history before retrying.");
  } finally {
    reader.releaseLock();
  }
}
