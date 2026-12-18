import { Layers } from "lucide-react";
import { FeaturePreview } from "@/components/layout/feature-preview";

export const metadata = { title: "Flashcards" };

export default function FlashcardsPage() {
  return (
    <FeaturePreview
      title="Flashcards"
      icon={Layers}
      description="Review terms and definitions from your notes in short practice sessions. Explore a sample reading while decks are in development."
    />
  );
}
