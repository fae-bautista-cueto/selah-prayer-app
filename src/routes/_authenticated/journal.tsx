import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listJournal } from "@/lib/journal.functions";
import { EmptyState } from "@/components/EmptyState";
import { format } from "date-fns";
import { BookOpen, HandHeart, Sparkles, CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/journal")({
  component: JournalPage,
});

const KIND_META: Record<string, { label: string; icon: typeof BookOpen; color: string }> = {
  reflection: { label: "Reflection", icon: HandHeart, color: "text-prayer" },
  saved_verse: { label: "Saved verse", icon: Sparkles, color: "text-truth" },
  answered_prayer: { label: "Answered prayer", icon: CheckCircle2, color: "text-success" },
};

function JournalPage() {
  const list = useServerFn(listJournal);
  const { data = [], isLoading } = useQuery({ queryKey: ["journal"], queryFn: () => list() });

  return (
    <div className="mx-auto max-w-3xl px-5 py-10 pb-32 md:px-8 space-y-8 animate-fade-in">
      <header className="space-y-1">
        <span className="inline-flex items-center gap-2 rounded-full bg-[var(--gradient-journal)] px-3 py-1 text-xs font-medium uppercase tracking-wider text-primary-foreground shadow-soft">
          <BookOpen className="h-3 w-3" /> Journal
        </span>
        <h1 className="mt-4 text-3xl font-semibold md:text-[42px]">A quiet record of grace.</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground md:text-base">Saved verses, prayers, and reflections stay here.</p>
      </header>

      {isLoading ? (
        <p className="text-sm text-muted-foreground py-12 text-center">…</p>
      ) : data.length === 0 ? (
        <EmptyState
          title="Your journal is quiet."
          description="Saved verses, prayers, and reflections will appear here."
          action={{ label: "Begin", to: "/" }}
        />
      ) : (
        <ol className="relative space-y-6">
          {data.map((e) => {
            const meta = KIND_META[e.kind] ?? KIND_META.reflection;
            const Icon = meta.icon;
            return (
              <li key={e.id} className="glass p-5 space-y-2 shadow-soft animate-fade-up">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Icon className={`h-3.5 w-3.5 ${meta.color}`} />
                    <span className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
                      {meta.label}
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {format(new Date(e.created_at), "MMM d, yyyy")}
                  </span>
                </div>
                <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">{e.body}</p>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
