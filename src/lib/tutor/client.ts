import type { TurnEvent } from "./types";

async function failure(res: Response) {
  const data = await res.json().catch(() => null);
  return new Error(data?.error || "Learnova couldn’t reach the tutor. Try again.");
}

export async function lookup<T>(query: Record<string, string>): Promise<T> {
  const response = await fetch("/api/tutor?" + new URLSearchParams(query), { cache: "no-store" });
  if (!response.ok) throw await failure(response);
  return response.json();
}

export async function askTutor(
  input: { document: string; session: string | null; previous: string | null; question: string },
  signal: AbortSignal,
  append: (text: string) => void,
) {
  const res = await fetch("/api/tutor", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal,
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
        const event: TurnEvent = JSON.parse(line);
        if (event.type === "error") throw new Error(event.error);
        if (event.type === "done") return event;
        append(event.text);
      }
    }
    throw new Error("The reply was interrupted. Check your history before retrying.");
  } finally {
    reader.releaseLock();
  }
}
