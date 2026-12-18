import { z } from "zod";
import { DocumentDetails } from "@/components/library/details";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { materials } from "@/lib/demo";

export const metadata = { title: "Study material" };

export default async function MaterialPage({ params, searchParams }: PageProps<"/library/[slug]">) {
  const { slug } = await params;
  if (z.uuid().safeParse(slug).success)
    return <DocumentDetails id={slug} page={Number((await searchParams).page)} />;
  const item = materials.find((material) => material.slug === slug);
  if (!item) notFound();
  return (
    <article className="mx-auto max-w-3xl">
      <Link
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-accent-foreground hover:underline"
        href="/library"
      >
        <ArrowLeft className="size-4" />
        My Library
      </Link>
      <PageHeader
        title={item.title}
        description={item.course + " · " + item.type + " · " + item.progress + "% complete"}
      />
      <Card className="gap-5 p-6 leading-7 sm:p-9">
        <p className="text-sm font-medium text-accent-foreground">
          Sample reading · Last studied {item.lastRead.toLowerCase()}
        </p>
        <h2 className="text-2xl">{item.section}</h2>
        <p>{item.excerpt}</p>
        <div className="rounded-lg bg-accent p-5">
          <h3 className="mb-2 text-accent-foreground">Try it on paper</h3>
          <p>{item.prompt}</p>
        </div>
      </Card>
    </article>
  );
}
