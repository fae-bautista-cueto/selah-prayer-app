import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { getSession } from "@/lib/guidance.functions";
import { createJournalEntry } from "@/lib/journal.functions";
import { toast } from "sonner";
import { BookmarkPlus } from "lucide-react";

export const Route = createFileRoute("/_authenticated/truth/$sessionId")({
  component: TruthSession,
});

function TruthSession() {
  const { sessionId } = Route.useParams();
  const navigate = useNavigate();
  const fetchSession = useServerFn(getSession);
  const journal = useServerFn(createJournalEntry);
  const [saving, setSaving] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ["session", sessionId],
    queryFn: () => fetchSession({ data: { id: sessionId } }),
  });

  if (isLoading) return <div className="min-h-[60vh] flex items-center justify-center text-sm text-muted-foreground">…</div>;
  if (error || !data) return <div className="p-8 text-center text-sm text-muted-foreground">Couldn't load this moment.</div>;

  async function saveToJournal() {
    if (saving) return;
    setSaving(true);
    try {
      await journal({
        data: {
          body: `${data!.scripture_ref}\n\n${data!.scripture_text}`,
          kind: "saved_verse",
          sessionId,
        },
      });
      toast.success("Saved to your journal.");
      navigate({ to: "/journal" });
    } catch {
      toast.error("Couldn't save.");
      setSaving(false);
    }
  }

  return (
    <article className="max-w-2xl mx-auto px-5 md:px-8 py-12 md:py-20 space-y-14 md:space-y-20 animate-fade-in pb-32">
      {/* Scripture — largest */}
      <section className="space-y-5 animate-fade-up">
        <p className="text-xs uppercase tracking-[0.25em] text-truth">{data.scripture_ref}</p>
        <p className="text-3xl md:text-4xl font-light leading-snug text-foreground">
          {data.scripture_text}
        </p>
      </section>

      {/* Context */}
      <section className="selah-card p-6 md:p-8 space-y-3 animate-fade-up">
        <h2 className="text-xs uppercase tracking-[0.25em] text-muted-foreground">Context</h2>
        <p className="text-base text-foreground leading-relaxed">{data.context}</p>
      </section>

      {/* Understanding */}
      <section className="selah-card p-6 md:p-8 space-y-3 animate-fade-up">
        <h2 className="text-xs uppercase tracking-[0.25em] text-muted-foreground">Understanding</h2>
        <p className="text-base text-foreground leading-relaxed">{data.understanding}</p>
      </section>

      {/* Application */}
      <section className="selah-card p-6 md:p-8 space-y-3 animate-fade-up">
        <h2 className="text-xs uppercase tracking-[0.25em] text-muted-foreground">Application</h2>
        <p className="text-base text-foreground leading-relaxed">{data.application}</p>
      </section>

      {/* Prayer */}
      <section className="selah-card selah-glow p-6 md:p-8 space-y-3 animate-fade-up">
        <h2 className="text-xs uppercase tracking-[0.25em] text-prayer">Prayer</h2>
        <p className="text-base md:text-lg italic text-foreground leading-relaxed whitespace-pre-wrap">
          {data.prayer || "Sit quietly with the verse above. Let it speak."}
        </p>
      </section>

      <section className="flex justify-center pt-2 animate-fade-in">
        <button
          onClick={saveToJournal}
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-primary-foreground text-sm shadow-soft disabled:opacity-50"
        >
          <BookmarkPlus className="h-4 w-4" />
          {saving ? "Saving…" : "Save to journal"}
        </button>
      </section>
    </article>
  );
}
