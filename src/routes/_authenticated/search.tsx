import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { generateGuidance } from "@/lib/guidance.functions";
import { toast } from "sonner";
import { ArrowRight } from "lucide-react";

export const Route = createFileRoute("/_authenticated/search")({
  component: SearchPage,
});

const SUGGESTIONS = ["Anxiety", "Loneliness", "Doubt", "Forgiveness", "Patience", "Hope", "Shame", "Purpose"];

function SearchPage() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const generate = useServerFn(generateGuidance);

  async function go(query: string) {
    if (busy || !query.trim()) return;
    setBusy(true);
    try {
      const { sessionId } = await generate({ data: { input: query.trim() } });
      navigate({ to: "/flow/$sessionId", params: { sessionId } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-5 md:px-8 py-10 space-y-8 animate-fade-in">
      <h1 className="text-xl font-light">Search</h1>
      <form onSubmit={(e) => { e.preventDefault(); void go(text); }} className="selah-card p-2">
        <input
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="What are you searching for?"
          className="w-full bg-transparent px-4 py-3 text-base focus:outline-none"
        />
        <div className="flex justify-end pb-1 px-2">
          <button disabled={!text.trim() || busy} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-primary text-primary-foreground text-sm disabled:opacity-40">
            Continue <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>

      <div className="space-y-3">
        <h2 className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Try one of these</h2>
        <div className="flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button key={s} onClick={() => void go(s)} disabled={busy} className="px-3.5 py-1.5 rounded-full text-sm border border-border bg-card text-muted-foreground hover:text-foreground">
              {s}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
