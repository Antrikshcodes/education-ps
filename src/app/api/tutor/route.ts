import { geminiConfigured, GenerationError } from "@/lib/ai/gemini";
import { readCommand } from "@/lib/ai/request";
import { tutorAnswer } from "@/lib/tutor/gemini";
import { retrieve } from "@/lib/tutor/retrieve";
import type { TurnEvent } from "@/lib/tutor/types";
import { z } from "zod";
import { authorize, privateHeaders, problem } from "@/lib/documents/server";
import { conversation, library, sessions } from "@/lib/tutor/store";

const lookup = z.strictObject({
  document: z.uuid().optional(),
  session: z.uuid().optional(),
  offset: z.coerce.number().int().min(0).max(1000000).default(0),
});

export async function GET(request: Request) {
  const access = await authorize(request);
  if (access instanceof Response) return access;
  const parsed = lookup.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success || (parsed.data.session && !parsed.data.document))
    return problem("Invalid tutor selection.", 400);
  const { document, session, offset } = parsed.data;
  if (document && session) {
    const result = await conversation(access, document, session, offset, 30);
    if (result instanceof Response) return result;
    return Response.json(
      { messages: result.messages, more: result.more },
      { headers: privateHeaders },
    );
  }
  const result = document
    ? await sessions(access, document, offset)
    : await library(access, offset);
  if (result instanceof Response) return result;
  return Response.json(result, { headers: privateHeaders });
}

export const maxDuration = 100;
const ask = z.strictObject({
  adultDemo: z.literal(true),
  document: z.uuid(),
  session: z.uuid().nullable(),
  previous: z.uuid().nullable(),
  question: z
    .string()
    .trim()
    .min(1)
    .max(2000)
    .refine((value) => !value.includes("\0")),
});

export async function POST(request: Request) {
  const access = await authorize(request);
  if (access instanceof Response) return access;
  const body = await readCommand(
    request,
    ask,
    16 * 1024,
    "Choose a PDF and ask a question of up to 2,000 characters.",
  );
  if (body instanceof Response) return body;
  const { document, session, previous, question } = body;
  const chat = await conversation(access, document, session, 0, 6);
  if (chat instanceof Response) return chat;
  if ((chat.messages.at(-1)?.id ?? null) !== previous)
    return problem("This chat has changed. Reopen it to read the latest messages.", 409);
  if (!geminiConfigured())
    return problem("AI generation is unavailable. Please try again later or contact support.", 503);
  const { client } = access;
  const quota = await client.rpc("claim_tutor_question");
  if (quota.error) return problem("Couldn’t check tutor usage. Please refresh and try again.", 503);
  if (quota.data !== true)
    return problem("You can ask 20 questions per 10 minutes. Please try later.", 429);
  const history = chat.messages.map(({ role, content }) => ({
    role,
    content: content.slice(0, 700),
  }));
  const passages = retrieve(chat.pages, chat.pageCount, question, history);
  if (!passages.length) return problem("There are no readable passages in this PDF.", 422);

  const cancel = new AbortController();
  const signal = AbortSignal.any([request.signal, cancel.signal, AbortSignal.timeout(80000)]);
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: TurnEvent) =>
        controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      try {
        const answer = await tutorAnswer(
          { question, history, passages, title: chat.title },
          signal,
          (text) => send({ type: "paragraph", text }),
        );
        signal.throwIfAborted();
        const { data, error } = await client.rpc("save_tutor_turn", {
          p_document: document,
          p_session: session,
          p_previous: previous,
          p_question: question,
          p_answer: answer.content,
          p_sources: answer.sources,
        });
        if (error || !z.uuid().safeParse(data).success)
          throw new GenerationError(
            error?.code === "PT409"
              ? "Conversation changed. Reopen it before retrying."
              : "Couldn’t confirm the save. Check history before retrying.",
            502,
          );
        if (!cancel.signal.aborted) send({ type: "done", session: data, answer });
      } catch (error) {
        if (!cancel.signal.aborted && !request.signal.aborted)
          send({
            type: "error",
            error:
              error instanceof GenerationError
                ? error.message
                : "The response was interrupted. Please retry.",
          });
      } finally {
        if (!cancel.signal.aborted) controller.close();
      }
    },
    cancel() {
      cancel.abort();
    },
  });
  return new Response(stream, {
    headers: {
      ...privateHeaders,
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "X-Accel-Buffering": "no",
    },
  });
}
