import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import { serverEnv } from "@/lib/env.server";

export class GenerationError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export function claudeConfigured() {
  return Boolean(serverEnv.anthropicApiKey && serverEnv.anthropicModel);
}

export function claudeClient() {
  const apiKey = serverEnv.anthropicApiKey;
  const model = serverEnv.anthropicModel;
  if (!apiKey || !model)
    throw new GenerationError(
      "Set ANTHROPIC_API_KEY and ANTHROPIC_MODEL on the server and restart Learnova.",
      503,
    );

  const client = new Anthropic({
    apiKey,
    maxRetries: 0,
    timeout: 75000,
    logLevel: "off",
    fetchOptions: { cache: "no-store" },
  });
  return { client, model };
}

export function claudeError(error: unknown, signal: AbortSignal) {
  if (error instanceof GenerationError) return error;
  if (
    signal.aborted ||
    error instanceof Anthropic.APIConnectionTimeoutError ||
    (error instanceof Anthropic.APIError && error.status === 408)
  )
    return new GenerationError("Claude took too long. Try a shorter request.", 504);
  if (error instanceof Anthropic.APIError) {
    if (error.status === 429 || error.status === 529)
      return new GenerationError("Claude is busy. Please retry in a few minutes.", 429);
    if ([400, 401, 403, 404].includes(error.status ?? 0))
      return new GenerationError(
        "Claude could not accept this request. Check the server key, model and structured output support.",
        503,
      );
  }
  return new GenerationError("Couldn’t reach Claude. Please try again later.", 502);
}

export function createClaude(
  signal: AbortSignal,
  task: "notes" | "quiz" | "flashcards" | "planner" = "notes",
) {
  const { client, model } = claudeClient();
  // Share a single repair attempt across all stages of this generation.
  let canRetry = true;
  return async function structured<S extends z.ZodType>(
    schema: S,
    system: string,
    input: unknown,
    maxTokens: number,
    valid: (value: z.infer<S>) => boolean,
  ): Promise<z.infer<S>> {
    let repair = "";
    for (;;) {
      try {
        const result = await client.messages.create(
          {
            model,
            max_tokens: maxTokens,
            system: system + repair,
            messages: [{ role: "user", content: JSON.stringify(input) }],
            output_config: { format: zodOutputFormat(schema) },
          },
          { signal },
        );
        const block = result.content.find((item) => item.type === "text");
        if (result.stop_reason === "end_turn" && block) {
          let data: unknown;
          try {
            data = JSON.parse(block.text);
          } catch {
            data = null;
          }
          const parsed = schema.safeParse(data);
          if (parsed.success && valid(parsed.data)) return parsed.data;
        }
      } catch (error) {
        throw claudeError(error, signal);
      }
      if (!canRetry || signal.aborted)
        throw new GenerationError(
          task === "planner"
            ? "Couldn’t verify the proposed activities. Please retry or schedule tasks manually."
            : task === "flashcards"
              ? "Couldn’t verify enough distinct flashcards. Choose fewer cards or a broader focus."
              : task === "quiz"
                ? "Couldn’t verify enough distinct questions. Try fewer questions or a broader focus."
                : "Couldn’t verify the generated notes against this PDF. Try a clearer source or a different style.",
          422,
        );
      canRetry = false;
      repair =
        task === "planner"
          ? "\nRetry with exactly one activity per eligible topic ID. No dates, times, duplicate titles or extra fields."
          : task === "flashcards"
            ? "\nRetry with the requested card count and variety. Avoid repeated prompts, keep answers short and copy every quote exactly."
            : task === "quiz"
              ? "\nRetry from scratch. Match the requested count, types and difficulty, use distinct questions and options, and copy exact short supporting quotes."
              : "\nRetry with a shorter complete response. Match the schema, use unique topics and copy every quote exactly from the cited page.";
    }
  };
}
