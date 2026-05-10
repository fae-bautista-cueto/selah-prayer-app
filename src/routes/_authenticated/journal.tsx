import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listJournal } from "@/lib/journal.functions";
import { EmptyState } from "@/components/EmptyState";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/journal")({
  component: JournalPage,
});

const KIND_LABEL: Record<string, string> = {
  reflection: "Reflection",
  saved_verse: "Saved verse",
  answered_prayer: "Answered prayer",
};

function JournalPage() {
  const list = useServerFn(listJournal);
  const { data = [], isLoading } = useQuery({ queryKey: ["journal"], queryFn: () => list() });

  return (
    <div className="max-w-2xl mx-auto px-5 md:px-8 py-10 space-y-6 animate-fade-in">
      <h1 className="text-xl font-light">Journal</h1>
      {isLoading ? (
        <p className="text-sm text-muted-foreground py-12 text-center">…</p>
      ) : data.length === 0 ? (
        <EmptyState
          title="Your journal is quiet."
          description="Reflections and saved verses will appear here as you return."
          action={{ label: "Begin", to: "/" }}
        />
      ) : (
        <ul className="space-y-4">
          {data.map((e) => (
            <li key={e.id} className="selah-card p-5 space-y-2 animate-fade-up">
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-[0.2em] text-journal-accent">{KIND_LABEL[e.kind] ?? e.kind}</span>
                <span className="text-xs text-muted-foreground">{format(new Date(e.created_at), "MMM d, yyyy")}</span>
              </div>
              <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">{e.body}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
