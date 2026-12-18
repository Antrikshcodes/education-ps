import { z } from "zod";
import { claudeConfigured, GenerationError } from "@/lib/ai/claude";
import { readCommand } from "@/lib/ai/request";
import { authorize, documentWriter, privateHeaders, problem } from "@/lib/documents/server";
import { generateQuiz } from "@/lib/quiz/generate";
import { command } from "@/lib/quiz/schema";
import { validAnswers } from "@/lib/quiz/scoring";
import { createAttempt, loadQuiz, publicAttempt, updateAttempt } from "@/lib/quiz/store";

export const maxDuration = 180;
const respond = (value: unknown) =>
  value instanceof Response ? value : Response.json(value, { headers: privateHeaders });

export async function GET(request: Request) {
  const access = await authorize(request);
  if (access instanceof Response) return access;
  const id = z.uuid().safeParse(new URL(request.url).searchParams.get("id"));
  if (!id.success) return problem("Invalid quiz ID.", 400);
  const stored = await loadQuiz(access.owner, id.data);
  return stored instanceof Response ? stored : respond(publicAttempt(stored.row));
}

export async function POST(request: Request) {
  try {
    const access = await authorize(request);
    if (access instanceof Response) return access;
    const body = await readCommand(
      request,
      command,
      16384,
      "Check the quiz settings or answer format.",
    );
    if (body instanceof Response) return body;
    const { client, owner } = access;
    if (body.action === "generate") {
      const { data: pdf, error } = await client
        .from("documents")
        .select("title,status,extracted_text,page_count")
        .eq("id", body.document)
        .eq("user_id", owner)
        .maybeSingle();
      if (error) return problem("Couldn’t load this PDF.", 502);
      if (!pdf) return problem("Document not found.", 404);
      if (pdf.status !== "ready" || !pdf.extracted_text?.trim())
        return problem("Choose a ready PDF with readable text.", 409);
      if (!claudeConfigured())
        return problem(
          "Set ANTHROPIC_API_KEY and ANTHROPIC_MODEL on the server to generate quizzes.",
          503,
        );
      const writer = documentWriter();
      if (!writer) return problem("Quiz storage is not configured.", 503);
      const quota = await client.rpc("claim_quiz_generation");
      if (quota.error) return problem("Couldn’t check usage. Check the quiz migration.", 503);
      if (quota.data !== true)
        return problem("You can generate five quizzes per 10 minutes. Try again later.", 429);
      const items = await generateQuiz(
        pdf.extracted_text,
        pdf.page_count,
        body.settings,
        request.signal,
      );
      return respond(
        await createAttempt(writer, owner, body.document, pdf.title, body.settings, items),
      );
    }
    const stored = await loadQuiz(owner, body.id);
    if (stored instanceof Response) return stored;
    const { row, writer } = stored;
    if (body.action === "retake") {
      if (!row.submitted_at) return problem("Finish the current attempt before retaking it.", 409);
      return respond(
        await createAttempt(
          writer,
          owner,
          row.document_id,
          row.document_title,
          row.settings,
          row.assessment,
        ),
      );
    }
    if (row.submitted_at || row.revision !== body.revision)
      return problem("This attempt changed. Reload to see the latest version.", 409);
    const answers = [...row.answers];
    if (body.action === "check") {
      if (!row.settings.feedback || answers[body.index] !== null)
        return problem("This question cannot be checked.", 409);
      answers[body.index] = body.answer;
    } else {
      if (row.settings.feedback && row.answers.some((value, i) => value !== body.answers[i]))
        return problem(
          "Immediate feedback answers must be checked individually and cannot be changed.",
          409,
        );
      answers.splice(0, answers.length, ...body.answers);
    }
    if (!validAnswers(row.assessment, answers))
      return problem("Invalid answer for this question.", 400);
    return respond(await updateAttempt(writer, owner, row, answers, body.action === "submit"));
  } catch (error) {
    if (error instanceof GenerationError) return problem(error.message, error.status);
    return problem("Couldn’t process this request. Reopen your quiz history before retrying.", 502);
  }
}
