import ReactMarkdown from "react-markdown";
import { ArrowUpRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { Notes } from "@/lib/notes/schema";

function Prose({ text }: { text: string }) {
  return (
    <div className="space-y-3 leading-7 text-foreground/85 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:whitespace-pre-wrap [&_ul]:list-disc [&_ul]:pl-5">
      <ReactMarkdown
        skipHtml
        unwrapDisallowed
        allowedElements={["p", "em", "strong", "code", "pre", "ol", "ul", "li", "br"]}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}

function Points({ heading, items }: { heading: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h4 className="mb-2 font-semibold">{heading}</h4>
      <ul className="list-disc space-y-1.5 pl-5 marker:text-primary">
        {items.map((item, i) => (
          <li key={i}>
            <Prose text={item} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function NotesViewer({ id, notes }: { id: string; notes: Notes }) {
  return (
    <div className="grid min-w-0 items-start gap-6 [overflow-wrap:anywhere] lg:grid-cols-[12rem_minmax(0,1fr)]">
      <nav
        aria-label="Table of contents"
        className="flex flex-col gap-3 border-l pl-4 text-sm lg:sticky lg:top-24 lg:max-h-[70vh] lg:overflow-auto"
      >
        <h2 className="text-xs tracking-widest text-muted-foreground uppercase">On this page</h2>
        {notes.topics.map((topic, i) => (
          <a key={i} href={`#topic-${i}`} className="hover:text-primary">
            {topic.title}
          </a>
        ))}
        <a href="#revision" className="font-medium text-accent-foreground">
          Revision summary
        </a>
      </nav>
      <Card className="min-w-0 gap-7 px-5 sm:p-9">
        <section className="space-y-4">
          <h2 className="text-2xl">{notes.title}</h2>
          <Prose text={notes.overview} />
          <Points heading="What the source leaves unclear" items={notes.gaps} />
        </section>
        {notes.topics.map((topic, i) => (
          <section key={i} id={`topic-${i}`} className="scroll-mt-24 space-y-5 border-t pt-7">
            <h3 className="text-xl">
              <span className="mr-3 font-normal text-primary">
                {String(i + 1).padStart(2, "0")}
              </span>
              {topic.title}
            </h3>
            <Prose text={topic.explanation} />
            <Points heading="Subtopics" items={topic.subtopics} />
            <Points heading="Definitions" items={topic.definitions} />
            <Points heading="Important concepts" items={topic.concepts} />
            <Points heading="Examples" items={topic.examples} />
            <blockquote className="space-y-2 border-l-2 border-primary/40 pl-4 text-sm leading-6 text-muted-foreground">
              <p>“{topic.source.quote}”</p>
              <a
                className="inline-flex items-center gap-1 font-medium text-accent-foreground hover:underline"
                href={`/library/${id}?page=${topic.source.page}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Source · Page {topic.source.page}
                <ArrowUpRight className="size-4" />
              </a>
            </blockquote>
          </section>
        ))}
        {(notes.shortQuestions.length > 0 || notes.longQuestions.length > 0) && (
          <section className="space-y-4 border-t pt-6">
            <h3 className="text-xl">Practice on paper</h3>
            <p className="text-sm text-muted-foreground">
              These questions are for practice. Your exam may cover different material.
            </p>
            <Points heading="Short answers" items={notes.shortQuestions} />
            <Points heading="Long answers" items={notes.longQuestions} />
          </section>
        )}
        <section id="revision" className="scroll-mt-24 space-y-4 rounded-xl bg-accent p-5">
          <h3 className="text-xl text-accent-foreground">Revision summary</h3>
          <Prose text={notes.revisionSummary} />
          <Points heading="Key takeaways" items={notes.takeaways} />
        </section>
        <p className="text-xs text-muted-foreground">
          AI can make mistakes. Check any important details against the linked pages.
        </p>
      </Card>
    </div>
  );
}
