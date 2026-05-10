import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { getSession } from "@/lib/guidance.functions";
import { createJournalEntry } from "@/lib/journal.functions";
import { toast } from "sonner";
import { HandHeart, Heart } from "lucide-react";

export const Route = createFileRoute("/_authenticated/flow/$sessionId")({
  component: FlowPage,
});

function FlowPage() {
  const { sessionId } = Route.useParams();
  const navigate = useNavigate();
  const fetchSession = useServerFn(getSession);
  const journal = useServerFn(createJournalEntry);
  const [pickingPath, setPickingPath] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ["session", sessionId],
    queryFn: () => fetchSession({ data: { id: sessionId } }),
  });

  if (isLoading) return <div className="min-h-[60vh] flex items-center justify-center text-sm text-muted-foreground">…</div>;
  if (error || !data) return <div className="p-8 text-center text-sm text-muted-foreground">Couldn't load this session.</div>;

  async function prayQuietly() {
    if (pickingPath) return;
    setPickingPath(true);
    try {
      await journal({ data: { body: `Prayed quietly with: ${data!.scripture_ref}`, kind: "reflection", sessionId } });
      toast.success("Held in prayer.");
      navigate({ to: "/journal" });
    } catch {
      toast.error("Couldn't save.");
      setPickingPath(false);
    }
  }

  return (
    <article className="max-w-2xl mx-auto px-5 md:px-8 py-10 md:py-16 space-y-10 md:space-y-16 animate-fade-in">
      <section className="space-y-4 animate-fade-up">
        <p className="text-xs uppercase tracking-[0.2em] text-truth">{data.scripture_ref}</p>
        <p className="text-2xl md:text-3xl font-light leading-relaxed text-foreground">
          {data.scripture_text}
        </p>
      </section>

      <section className="space-y-2 animate-fade-up">
        <h2 className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Context</h2>
        <p className="text-base text-foreground leading-relaxed">{data.context}</p>
      </section>

      <section className="space-y-2 animate-fade-up">
        <h2 className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Understanding</h2>
        <p className="text-base text-foreground leading-relaxed">{data.understanding}</p>
      </section>

      <section className="space-y-2 animate-fade-up">
        <h2 className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Application</h2>
        <p className="text-base text-foreground leading-relaxed">{data.application}</p>
      </section>

      <section className="py-8 text-center animate-fade-in">
        <p className="text-sm italic text-muted-foreground">Take a moment to reflect.</p>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3 animate-fade-up">
        <button
          onClick={() => navigate({ to: "/prayer/new", search: { from: sessionId } })}
          className="selah-card px-5 py-4 text-left hover:border-primary/40 transition-colors"
        >
          <HandHeart className="h-4 w-4 text-prayer mb-2" />
          <div className="text-sm font-medium">Request prayer</div>
          <div className="text-xs text-muted-foreground mt-0.5">Share with the community.</div>
        </button>
        <button
          onClick={prayQuietly}
          disabled={pickingPath}
          className="selah-card px-5 py-4 text-left hover:border-primary/40 transition-colors disabled:opacity-50"
        >
          <Heart className="h-4 w-4 text-primary mb-2" />
          <div className="text-sm font-medium">Pray quietly</div>
          <div className="text-xs text-muted-foreground mt-0.5">Save to your journal.</div>
        </button>
      </section>
    </article>
  );
}
