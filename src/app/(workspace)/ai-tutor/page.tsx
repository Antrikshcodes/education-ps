import { MessageCircleMore, Upload } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { TutorWorkspace } from "@/components/tutor/workspace";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RefreshLibrary } from "@/components/library/controls";
import { geminiConfigured } from "@/lib/ai/gemini";
import { requireViewer } from "@/lib/viewer";
import { serverClient } from "@/lib/supabase/server";
import { library, sessions } from "@/lib/tutor/store";

export const metadata = { title: "AI Tutor" };

export default async function TutorPage({ searchParams }: PageProps<"/ai-tutor">) {
  const viewer = await requireViewer();
  const client = await serverClient("read");
  const selected = (await searchParams).document;
  if (selected !== undefined && !z.uuid().safeParse(selected).success) notFound();
  const access = client && { client, owner: viewer.id };
  const docs = access && (await library(access, 0));
  const id =
    typeof selected === "string"
      ? selected
      : docs && !(docs instanceof Response)
        ? docs.documents[0]?.id
        : null;
  const chats = access && id ? await sessions(access, id, 0) : null;
  if (chats instanceof Response && chats.status === 404) notFound();
  return (
    <section className="space-y-4">
      <h1 className="text-3xl">AI Tutor</h1>
      {!docs || docs instanceof Response || chats instanceof Response ? (
        <Card className="items-start px-6">
          Couldn’t load your tutor workspace.
          <RefreshLibrary />
        </Card>
      ) : chats ? (
        <TutorWorkspace
          key={chats.pdf.id}
          library={docs}
          pdf={chats.pdf}
          initial={{ sessions: chats.sessions, more: chats.more }}
          configured={geminiConfigured()}
        />
      ) : (
        <Card className="items-center px-6 py-16 text-center">
          <div className="rounded-xl bg-accent p-4 text-primary">
            <MessageCircleMore className="size-7" />
          </div>
          <h2 className="text-xl">Start with your study material</h2>
          <p className="max-w-md text-sm leading-6 text-muted-foreground">
            Upload a PDF with selectable text. Once it’s ready, ask questions and check each
            explanation against the source.
          </p>
          <Button asChild>
            <Link href="/library">
              <Upload />
              Open My Library
            </Link>
          </Button>
        </Card>
      )}
    </section>
  );
}
