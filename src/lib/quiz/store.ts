import "server-only";
import { documentWriter, problem } from "@/lib/documents/server";
import { prepareAttempt } from "./generate";
import {
  assessment,
  selections,
  settingsSchema,
  validSet,
  type Summary,
  type Attempt,
  type Settings,
  type PrivateQuestion,
  type Selections,
} from "./schema";
import { evaluate, feedbackFor, validAnswers, visibleQuestions } from "./scoring";

export const summaryFields =
  "id,document_id,document_title,title,score,percentage,total_questions,created_at,submitted_at" as const;
type Stored = Summary & {
  revision: number;
  settings: Settings;
  assessment: PrivateQuestion[];
  answers: Selections;
};
type Writer = NonNullable<ReturnType<typeof documentWriter>>;
const failed = () =>
  problem("Couldn’t access this quiz. Check the quiz migration and try again.", 502);
const conflict = () =>
  problem("This attempt has changed or was already submitted. Reload it before continuing.", 409);

// Every service-role operation includes the authenticated account. The
// composite FK binds an existing session to a document owned by that account.
export async function loadQuiz(owner: string, id: string) {
  const writer = documentWriter();
  if (!writer) return problem("Quiz storage is not configured.", 503);
  const { data, error } = await writer
    .from("quiz_sessions")
    .select(`${summaryFields},revision,settings,assessment,answers`)
    .eq("user_id", owner)
    .eq("id", id)
    .maybeSingle();
  if (error) return failed();
  if (!data || !data.settings) return problem("Quiz not found.", 404);
  const config = settingsSchema.safeParse(data.settings);
  const items = assessment.safeParse(data.assessment);
  const answers = selections.safeParse(data.answers);
  if (
    !config.success ||
    !items.success ||
    !answers.success ||
    !validSet(items.data, config.data) ||
    !validAnswers(items.data, answers.data)
  )
    return failed();
  const row: Stored = {
    ...data,
    settings: config.data,
    assessment: items.data,
    answers: answers.data,
  };
  return { writer, row };
}

export function publicAttempt(row: Stored): Attempt {
  const completed = row.submitted_at !== null;
  const {
    id,
    title,
    document_title,
    document_id,
    created_at,
    submitted_at,
    score,
    percentage,
    total_questions,
    settings,
    revision,
    answers,
  } = row;
  return {
    id,
    title,
    document_title,
    document_id,
    created_at,
    submitted_at,
    score,
    percentage,
    total_questions,
    settings,
    revision,
    answers,
    questions: visibleQuestions(row.assessment),
    feedback: feedbackFor(row.assessment, answers, completed, settings.feedback),
    evaluation: completed ? evaluate(row.assessment, answers) : null,
  };
}

export async function createAttempt(
  writer: Writer,
  owner: string,
  document: string,
  name: string,
  settings: Settings,
  questions: PrivateQuestion[],
) {
  const title =
    settings.topic ||
    {
      important: "Important concepts",
      entire: "Full document",
      exam: "Exam preparation",
      topic: "Topic practice",
    }[settings.focus];
  const { data, error } = await writer
    .from("quiz_sessions")
    .insert({
      user_id: owner,
      document_id: document,
      document_title: name.slice(0, 240),
      title: title + " · " + settings.count + " questions",
      total_questions: settings.count,
      settings,
      assessment: prepareAttempt(questions, settings),
      answers: Array(settings.count).fill(null),
    })
    .select("id")
    .single();
  return error ? failed() : { id: data.id };
}

export async function updateAttempt(
  writer: Writer,
  owner: string,
  row: Stored,
  answers: Selections,
  submit: boolean,
) {
  const score = submit ? evaluate(row.assessment, answers).score : null;
  const { data, error } = await writer
    .from("quiz_sessions")
    .update({
      answers,
      revision: row.revision + 1,
      score,
      submitted_at: submit ? new Date().toISOString() : null,
    })
    .eq("user_id", owner)
    .eq("id", row.id)
    .eq("revision", row.revision)
    .is("submitted_at", null)
    .select("revision,score,percentage,submitted_at")
    .maybeSingle();
  if (error) return failed();
  if (!data) return conflict();
  return publicAttempt({ ...row, ...data, answers });
}
