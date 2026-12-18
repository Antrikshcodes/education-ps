export type Pdf = { id: string; title: string; page_count: number | null };
export type Session = { id: string; title: string; updated_at: string };
export type Source = { page: number | null; quote: string };
export type Answer = { content: string; sources: Source[] };
export type Message = Answer & { id: string; role: "assistant" | "user"; created_at: string };
export type TurnEvent =
  | { type: "paragraph"; text: string }
  | { type: "done"; session: string; answer: Answer }
  | { type: "error"; error: string };
