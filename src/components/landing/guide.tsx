import { Plus } from "lucide-react";

const steps = [
  ["Bring your material", "Start with a PDF from class, like a chapter on cell biology."],
  [
    "Make sense of it",
    "Read a short outline, then ask your tutor how mitosis differs from meiosis.",
  ],
  [
    "Check your recall",
    "Practice with flashcards and quizzes. Plan your next session around what you missed.",
  ],
];

const questions = [
  [
    "What can I try today?",
    "Upload a text-based PDF, read its pages and generate study notes with source quotes. Ask the tutor a question, try a quiz or schedule a review.",
  ],
  [
    "Do I need an account?",
    "Yes. Sign in to access your private library and profile. The sample dashboard uses example activity.",
  ],
  [
    "What materials can I upload?",
    "Upload one PDF at a time, up to 20 MB. Choose documents with selectable text. Image-only scans and locked files cannot be converted to text.",
  ],
];

export function Guide() {
  return (
    <div className="container-page">
      <section id="how-it-works" className="border-b py-16 lg:py-24">
        <h2 className="text-3xl sm:text-4xl">How it works</h2>
        <p className="mt-3 text-muted-foreground">
          From a class reading to a revision plan in three steps.
        </p>
        <ol className="mt-10 grid gap-8 md:grid-cols-3">
          {steps.map(([title, text], index) => (
            <li key={title}>
              <span className="font-display text-3xl text-primary italic">0{index + 1}</span>
              <h3 className="mt-3 text-xl">{title}</h3>
              <p className="mt-2 max-w-sm leading-7 text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </section>
      <section id="faq" className="grid gap-6 py-16 md:grid-cols-[1fr_2fr] lg:py-24">
        <h2 className="text-3xl sm:text-4xl">FAQ</h2>
        <div className="divide-y">
          {questions.map(([question, answer]) => (
            <details className="group" key={question}>
              <summary className="flex list-none items-center justify-between gap-3 py-5 text-lg font-medium tracking-tight">
                {question}
                <Plus className="size-5 shrink-0 text-primary transition-transform group-open:rotate-45" />
              </summary>
              <p className="max-w-prose pb-6 leading-7 text-muted-foreground">{answer}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
