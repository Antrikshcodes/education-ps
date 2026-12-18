import { History, MessageSquareText, Plus, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Session } from "@/lib/tutor/types";

type Props = {
  sessions: Session[];
  selected: string | null;
  more: boolean;
  disabled: boolean;
  open: (id: string | null) => void;
  loadMore: () => void;
};

export function HistoryPanel({ sessions, selected, more, disabled, open, loadMore }: Props) {
  const [expanded, setExpanded] = useState(false);
  function choose(id: string | null) {
    setExpanded(false);
    open(id);
  }
  return (
    <aside className="min-h-0 min-w-0 border-b bg-muted/60 lg:flex lg:flex-col lg:border-r lg:border-b-0">
      <div className="flex items-center justify-between gap-2 px-3 py-2 lg:flex-col lg:items-stretch lg:p-4">
        <Button size="sm" variant="outline" disabled={disabled} onClick={() => choose(null)}>
          <Plus />
          New session
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="lg:hidden"
          aria-expanded={expanded}
          aria-controls="tutor-history"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <X /> : <History />}History
        </Button>
        <h2 className="mt-4 hidden text-xs font-semibold tracking-wider text-muted-foreground uppercase lg:block">
          PDF conversations
        </h2>
      </div>
      <div
        id="tutor-history"
        className={cn(
          "max-h-52 space-y-1 overflow-y-auto px-2 pb-3 lg:block lg:max-h-none",
          !expanded && "hidden",
        )}
      >
        {!sessions.length && (
          <p className="p-2 text-sm leading-6 text-muted-foreground">
            Your first conversation will appear here after a reply.
          </p>
        )}
        {sessions.map((chat) => (
          <button
            type="button"
            key={chat.id}
            disabled={disabled}
            aria-pressed={chat.id === selected}
            onClick={() => choose(chat.id)}
            className={cn(
              "flex w-full items-start gap-2 rounded-lg p-3 text-left text-sm transition-colors hover:bg-background",
              chat.id === selected && "bg-accent text-accent-foreground hover:bg-accent",
            )}
          >
            <MessageSquareText className="mt-0.5 size-4 shrink-0" />
            <span className="min-w-0">
              <span className="line-clamp-2 font-medium [overflow-wrap:anywhere]">
                {chat.title}
              </span>
              <time dateTime={chat.updated_at} className="mt-1 block text-xs text-muted-foreground">
                {new Date(chat.updated_at).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  timeZone: "UTC",
                })}
              </time>
            </span>
          </button>
        ))}
        {more && (
          <Button variant="link" disabled={disabled} onClick={loadMore}>
            Older sessions
          </Button>
        )}
      </div>
    </aside>
  );
}
