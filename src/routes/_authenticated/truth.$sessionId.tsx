import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { getSession } from "@/lib/guidance.functions";
import { createJournalEntry } from "@/lib/journal.functions";
import { toast } from "sonner";
import { BookmarkPlus, BookOpen, HandHeart, Sparkles, Users, X } from "lucide-react";
import { MoodPicker } from "@/components/journal/MoodPicker";
import { TagsEditor } from "@/components/journal/TagsEditor";
import type { Mood } from "@/components/journal/JournalMeta";

export const Route = createFileRoute("/_authenticated/truth/$sessionId")({
  component: TruthSession,
  errorComponent: ({ error, reset }) => (
    <div className="mx-auto max-w-md p-8 text-center space-y-4">
      <p className="text-sm text-muted-foreground">{error.message || "Couldn't load this moment."}</p>
      <button
        onClick={() => reset()}
        className="rounded-full bg-[var(--gradient-cta)] px-4 py-2 text-sm font-medium text-primary-foreground shadow-soft"
      >
        Try again
      </button>
    </div>
  ),
});

function TruthSession() {
  const { sessionId } = Route.useParams();
  const navigate = useNavigate();
  const fetchSession = useServerFn(getSession);
  const journal = useServerFn(createJournalEntry);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [reflection, setReflection] = useState("");
  const [mood, setMood] = useState<Mood | null>(null);
  const [tags, setTags] = useState<string[]>(["scripture"]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["session", sessionId],
    queryFn: () => fetchSession({ data: { id: sessionId } }),
  });

  if (isLoading) return <div className="min-h-[60vh] flex items-center justify-center text-sm text-muted-foreground">…</div>;
  if (error || !data) return <div className="p-8 text-center text-sm text-muted-foreground">Couldn't load this moment.</div>;

  const saveMut = useMutation({
    mutationFn: () => journal({
      data: {
        kind: "saved_verse",
        sessionId,
        reference: data.scripture_ref,
        verseText: data.scripture_text,
        body: reflection.trim() || undefined,
        mood: mood ?? undefined,
        tags,
      },
    }),
    onSuccess: () => { toast.success("Saved to your journal."); navigate({ to: "/journal" }); },
    onError: (e: Error) => toast.error(e.message || "Couldn't save."),
  });

  return (
    <article className="mx-auto max-w-4xl px-5 py-10 pb-32 md:px-8 md:py-14 animate-fade-in">
      <section className="space-y-5 animate-fade-up">
        <span className="inline-flex items-center gap-2 rounded-full bg-[var(--gradient-truth)] px-3 py-1 text-xs font-medium uppercase tracking-wider text-primary-foreground shadow-soft">
          <Sparkles className="h-3 w-3" /> The Truth Layer
        </span>
        <p className="text-xs font-medium uppercase tracking-[0.25em] text-truth">{data.scripture_ref}</p>
        <h1 className="text-balance text-3xl font-semibold leading-tight text-foreground md:text-5xl">
          {data.scripture_text}
        </h1>
      </section>

      <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-3">
        <Layer icon={<BookOpen className="h-3.5 w-3.5" />} tone="truth" label="Context">
          {data.context}
        </Layer>
        <Layer icon={<Users className="h-3.5 w-3.5" />} tone="primary" label="Understanding">
          {data.understanding}
        </Layer>
        <Layer icon={<Sparkles className="h-3.5 w-3.5" />} tone="primary" label="Application">
          {data.application}
        </Layer>
      </div>

      <section className="glass mt-5 border-l-[3px] border-l-prayer p-6 shadow-soft animate-fade-up md:p-8">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-prayer">
          <HandHeart className="h-3.5 w-3.5" /> Prayer
        </div>
        <p className="mt-4 whitespace-pre-wrap text-base italic leading-relaxed text-foreground/85 md:text-lg">
          {data.prayer || "Sit quietly with the verse above. Let it speak."}
        </p>
      </section>

      <section className="flex justify-center pt-2 animate-fade-in">
        <button
          onClick={saveToJournal}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-full bg-[var(--gradient-cta)] px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-soft transition-transform hover:scale-[1.02] disabled:opacity-50 disabled:hover:scale-100"
        >
          <BookmarkPlus className="h-4 w-4" />
          {saving ? "Saving…" : "Save to journal"}
        </button>
      </section>
    </article>
  );
}

function Layer({ icon, tone, label, children }: { icon: React.ReactNode; tone: "truth" | "primary"; label: string; children: React.ReactNode }) {
  const toneClass = tone === "truth" ? "text-truth bg-truth/10 border-l-truth" : "text-primary bg-primary/10 border-l-primary";
  return (
    <section className={`glass border-l-[3px] p-5 shadow-soft animate-fade-up ${toneClass}`}>
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider">
        {icon}
        {label}
      </div>
      <p className="mt-3 text-sm leading-relaxed text-foreground/85">{children}</p>
    </section>
  );
}
