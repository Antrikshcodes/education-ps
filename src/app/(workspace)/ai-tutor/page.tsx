import { MessageCircleMore } from "lucide-react";
import { FeaturePreview } from "@/components/layout/feature-preview";

export const metadata = { title: "AI Tutor" };

export default function TutorPage() {
  return (
    <FeaturePreview
      title="AI Tutor"
      icon={MessageCircleMore}
      description="Ask about a confusing passage and get an explanation grounded in your notes. For now, each sample reading includes a practice prompt."
    />
  );
}
