import "server-only";
import {
  ApiError,
  GoogleGenAI,
  type GenerateContentConfig,
  type GenerateContentResponse,
} from "@google/genai";
import { z } from "zod";
import { serverEnv } from "@/lib/env.server";

export class GenerationError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export function geminiConfigured() {
  return Boolean(serverEnv.geminiApiKey && serverEnv.geminiModel);
}

export function geminiClient() {
  const apiKey = serverEnv.geminiApiKey;
  const model = serverEnv.geminiModel;
  if (!apiKey || !model)
    throw new GenerationError(
      "AI generation is unavailable. Please try again later or contact support.",
      503,
    );

  const client = new GoogleGenAI({
    apiKey,
    vertexai: false,
    httpOptions: { timeout: 75000, retryOptions: { attempts: 1 } },
  });
  return { client, model };
}

export function jsonConfig(
  schema: z.ZodType,
  systemInstruction: string,
  maxOutputTokens: number,
  abortSignal: AbortSignal,
  compact = false,
): GenerateContentConfig {
  // Nested, bounded lists in notes can exceed Gemini's structured-output
  // complexity limit. Keep every bound in the local Zod validation below.
  const responseJsonSchema = z.toJSONSchema(schema, {
    io: "input",
    override({ jsonSchema }) {
      if (!compact) return;
      delete jsonSchema.minItems;
      delete jsonSchema.maxItems;
      delete jsonSchema.minLength;
      delete jsonSchema.maxLength;
    },
  });
  delete responseJsonSchema.$schema;
  return {
    abortSignal,
    systemInstruction,
    maxOutputTokens,
    responseMimeType: "application/json",
    responseJsonSchema,
  };
}

// Never surface model thoughts, safety diagnostics or arbitrary tool output.
export function readCandidate(result: GenerateContentResponse) {
  const candidate = result.candidates?.[0];
  const reason = candidate?.finishReason;
  if (
    result.promptFeedback?.blockReason ||
    (reason && reason !== "STOP" && reason !== "MAX_TOKENS")
  )
    throw new GenerationError("Gemini couldn’t answer this request. Try different material.", 422);
  const text =
    candidate?.content?.parts
      ?.filter((part) => !part.thought)
      .map((part) => part.text ?? "")
      .join("") ?? "";
  return { text, complete: reason === "STOP" };
}

export function geminiError(error: unknown, signal: AbortSignal) {
  if (error instanceof GenerationError) return error;
  if (
    signal.aborted ||
    (error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name)) ||
    (error instanceof ApiError && [408, 504].includes(error.status))
  )
    return new GenerationError("Gemini took too long. Try a shorter request.", 504);
  if (error instanceof ApiError) {
    if (error.status === 429)
      return new GenerationError("Gemini’s usage limit was reached. Please try again later.", 429);
    if ([400, 401, 403, 404, 503].includes(error.status))
      return new GenerationError(
        "AI generation is unavailable. Try again later or contact support.",
        503,
      );
  }
  return new GenerationError("Couldn’t reach Gemini. Please try again later.", 502);
}

export function createGemini(
  signal: AbortSignal,
  task: "notes" | "quiz" | "flashcards" | "planner" = "notes",
) {
  const { client, model } = geminiClient();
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
        signal.throwIfAborted();
        const result = await client.models.generateContent({
          model,
          contents: JSON.stringify(input),
          config: jsonConfig(schema, system + repair, maxTokens, signal, task === "notes"),
        });
        signal.throwIfAborted();
        const { text, complete } = readCandidate(result);
        if (complete && text) {
          let data: unknown;
          try {
            data = JSON.parse(text);
          } catch {
            data = null;
          }
          const parsed = schema.safeParse(data);
          if (parsed.success && valid(parsed.data)) return parsed.data;
        }
      } catch (error) {
        throw geminiError(error, signal);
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
