import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useServerFn } from "@tanstack/react-start";
import { generateGuidance } from "@/lib/guidance.functions";
import { toast } from "sonner";
import { ArrowRight, BookOpen, HandHeart, Search, Sparkles, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import heroBible from "@/assets/hero-bible.jpg";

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
    <div className="relative min-h-[100dvh] overflow-hidden px-5 py-10 md:px-10 md:py-16 animate-fade-in grain">
      <div
        className="pointer-events-none absolute inset-0 -z-20 opacity-[0.14]"
        style={{ backgroundImage: `url(${heroBible})`, backgroundSize: "cover", backgroundPosition: "center right" }}
      />
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[var(--gradient-hero)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] bg-gradient-to-b from-background via-background/80 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-background to-transparent" />

      <div className="mx-auto grid min-h-[calc(100dvh-5rem)] w-full max-w-6xl grid-cols-1 items-center gap-10 pb-24 md:grid-cols-[1.05fr_0.95fr] md:pb-0">
        <section className="space-y-7 animate-fade-up">
          <span className="inline-flex items-center gap-2 rounded-full bg-background/60 px-3 py-1 text-xs font-medium uppercase tracking-wider text-muted-foreground backdrop-blur shadow-soft">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            Biblical truth for real struggles
          </span>

          <div className="space-y-5">
            <h1 className="text-balance text-[42px] font-semibold leading-[1.05] tracking-tight md:text-6xl lg:text-[72px]">
              Find biblical truth when you need it most.
            </h1>
            <p className="max-w-xl text-pretty text-base leading-relaxed text-muted-foreground md:text-lg">
              Search your struggle, understand scripture in context, and move quietly into prayer and reflection.
            </p>
          </div>

          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            <div className="flex -space-x-2">
              {["from-primary to-prayer", "from-truth to-primary", "from-journal to-prayer"].map((g) => (
                <span key={g} className={`h-7 w-7 rounded-full bg-gradient-to-br ${g} ring-2 ring-background`} />
              ))}
            </div>
            <span className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" /> Truth · Context · Prayer
            </span>
          </div>
        </section>

        <div className="w-full space-y-5 animate-fade-up">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-2 rounded-full bg-[var(--gradient-truth)] px-3 py-1 text-xs font-medium uppercase tracking-wider text-primary-foreground shadow-soft">
              <Sparkles className="h-3 w-3" /> The Truth Layer
            </span>
            <h2 className="text-2xl font-semibold">What are you going through?</h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="selah-card selah-glow p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-4 h-4 w-4 text-muted-foreground" />
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="I'm anxious about the future…"
                  rows={5}
                  maxLength={2000}
                  autoFocus
                  className="w-full resize-none bg-transparent py-3 pl-10 pr-3 text-base text-foreground placeholder:text-muted-foreground focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-between gap-3 px-1 pb-1">
                <span className="text-xs text-muted-foreground">You can be honest here.</span>
                <button
                  type="submit"
                  disabled={!text.trim() || submitting || loading}
                  aria-label="Continue"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--gradient-cta)] px-4 py-2 text-sm font-medium text-primary-foreground shadow-soft transition-transform hover:scale-[1.02] disabled:opacity-40 disabled:hover:scale-100"
                >
                  {submitting ? "…" : <>Continue <ArrowRight className="h-3.5 w-3.5" /></>}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {CHIPS.map((c) => (
                <button
                  type="button"
                  key={c}
                  onClick={() => setCategory(category === c ? null : c)}
                  className={cn(
                    "rounded-full px-4 py-1.5 text-sm font-medium transition-all",
                    category === c
                      ? "bg-gradient-to-r from-truth to-primary text-primary-foreground shadow-soft"
                      : "bg-background/60 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
          </form>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <MiniLayer icon={<BookOpen className="h-3.5 w-3.5" />} label="Context" tone="truth" />
            <MiniLayer icon={<Sparkles className="h-3.5 w-3.5" />} label="Meaning" tone="primary" />
            <MiniLayer icon={<HandHeart className="h-3.5 w-3.5" />} label="Prayer" tone="prayer" />
          </div>
        </div>
      </div>
    </div>
  );
}

function MiniLayer({ icon, label, tone }: { icon: React.ReactNode; label: string; tone: "truth" | "primary" | "prayer" }) {
  const toneClass = {
    truth: "text-truth bg-truth/10",
    primary: "text-primary bg-primary/10",
    prayer: "text-prayer bg-prayer/10",
  }[tone];
  return (
    <div className="glass p-4 shadow-soft">
      <div className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${toneClass}`}>
        {icon}
        {label}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">A quiet step in your Selah rhythm.</p>
    </div>
  );
}
