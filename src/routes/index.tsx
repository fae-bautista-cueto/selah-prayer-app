import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useServerFn } from "@tanstack/react-start";
import { generateGuidance } from "@/lib/guidance.functions";
import { toast } from "sonner";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Selah — What are you going through?" },
      { name: "description", content: "Share what you are going through and receive scripture, context, and prayer." },
    ],
  }),
  component: HomePage,
});

const CHIPS = ["Lust", "Fear", "Anxiety", "Grief", "Anger", "Confusion"];
const PENDING_KEY = "selah:pending-input";

function HomePage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const generate = useServerFn(generateGuidance);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const input = text.trim();
    if (!input || submitting) return;

    if (!user) {
      sessionStorage.setItem(PENDING_KEY, JSON.stringify({ input, category }));
      navigate({ to: "/auth" });
      return;
    }

    setSubmitting(true);
    try {
      const { sessionId } = await generate({ data: { input, category: category ?? undefined } });
      navigate({ to: "/truth/$sessionId", params: { sessionId } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something didn't work. Try again.");
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center px-5 md:px-8 py-12 animate-fade-in">
      <div className="w-full max-w-2xl space-y-8">
        <div className="text-center space-y-2">
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Selah</p>
          <h1 className="text-2xl md:text-3xl font-light text-foreground">
            What are you going through?
          </h1>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="selah-card selah-glow p-2">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Take your time…"
              rows={4}
              maxLength={2000}
              autoFocus
              className="w-full resize-none bg-transparent px-4 py-3 text-base text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
            <div className="flex items-center justify-between px-2 pb-1">
              <span className="text-xs text-muted-foreground">You can be honest here.</span>
              <button
                type="submit"
                disabled={!text.trim() || submitting || loading}
                aria-label="Continue"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-primary text-primary-foreground text-sm disabled:opacity-40 transition-opacity"
              >
                {submitting ? "…" : <>Continue <ArrowRight className="h-3.5 w-3.5" /></>}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 justify-center">
            {CHIPS.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => setCategory(category === c ? null : c)}
                className={cn(
                  "px-3.5 py-1.5 rounded-full text-sm border transition-colors",
                  category === c
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {c}
              </button>
            ))}
          </div>
        </form>
      </div>
    </div>
  );
}
