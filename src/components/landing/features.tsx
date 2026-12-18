import { Brain, Layers, MessageCircleMore, NotebookPen } from "lucide-react";
import { Card, CardDescription, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const features = [
  {
    name: "Smart notes",
    icon: NotebookPen,
    tone: "bg-violet-100 text-violet-700",
    text: "Turn long PDFs into clear, organized revision notes.",
  },
  {
    name: "AI tutor",
    icon: MessageCircleMore,
    tone: "bg-blue-100 text-blue-700",
    text: "Ask questions and get explanations based on your material.",
  },
  {
    name: "Flashcards",
    icon: Layers,
    tone: "bg-amber-100 text-amber-700",
    text: "Review key terms and ideas with bite-sized memory prompts.",
  },
  {
    name: "Practice quizzes",
    icon: Brain,
    tone: "bg-emerald-100 text-emerald-700",
    text: "Test what you know and see which topics need another look.",
  },
];

export function Features() {
  return (
    <section
      id="features"
      aria-label="Planned features"
      className="scroll-mt-6 border-y bg-muted/70"
    >
      <div className="container-page grid gap-4 py-10 sm:grid-cols-2 lg:grid-cols-4 lg:py-14">
        {features.map(({ name, icon: Icon, tone, text }) => (
          <Card key={name} className="sm:py-7">
            <CardHeader className="gap-2">
              <div className={cn("mb-3 grid size-11 place-items-center rounded-xl", tone)}>
                <Icon className="size-6" strokeWidth={1.8} />
              </div>
              <h2 className="text-[19px]">{name}</h2>
              <CardDescription className="text-[15px]">{text}</CardDescription>
            </CardHeader>
          </Card>
        ))}
      </div>
    </section>
  );
}
