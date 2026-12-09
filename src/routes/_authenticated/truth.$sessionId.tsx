import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { getSession, parseStoredContext } from "@/lib/guidance.functions";
import { createJournalEntry } from "@/lib/journal.functions";
import { BIBLE_BOOKS } from "@/lib/bible-books";
import { toast } from "sonner";
import { BookmarkPlus, BookMarked, BookOpen, ChevronLeft, Sparkles, User, Users, X } from "lucide-react";
import { MoodPicker } from "@/components/journal/MoodPicker";
import { TagsEditor } from "@/components/journal/TagsEditor";
import type { Mood } from "@/components/journal/JournalMeta";
import { LoadingScreen } from "@/components/LoadingScreen";

function resolveChapterLink(ref: string | null | undefined): { book: string; chapter: string; label: string } | null {
  if (!ref) return null;
  const match = ref.trim().match(/^([1-3]?\s*[A-Za-z][A-Za-z\s]*?)\s+(\d+)(?::\d+.*)?$/);
  if (!match) return null;
  const rawBook = match[1].trim().toLowerCase().replace(/\s+/g, " ");
  const chapterNum = Number(match[2]);
  if (!Number.isInteger(chapterNum) || chapterNum < 1) return null;
  const normalized =
    rawBook === "psalm" ? "psalms" : rawBook === "song of songs" ? "song of solomon" : rawBook;
  const book = BIBLE_BOOKS.find((b) => b.name.toLowerCase() === normalized);
  if (!book || chapterNum > book.chapters) return null;
  return { book: book.slug, chapter: String(chapterNum), label: `${book.name} ${chapterNum}` };
}

export const Route = createFileRoute("/_authenticated/truth/$sessionId")({
  component: TruthSession,
  errorComponent: ({ error, reset }) => (
    <div className="mx-auto max-w-md p-8 text-center space-y-4">
      <p className="text-sm text-muted-foreground">{(error instanceof Error && error.message) || "Couldn't load this moment."}</p>
      <button
        onClick={() => reset()}
        className="rounded-full bg-gradient-cta px-4 py-2 text-sm font-medium text-primary-foreground shadow-soft"
      >
        Try again
      </button>
    </div>
  ),
});

function TruthSession() {
  const { sessionId } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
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

  const ctx = useMemo(() => parseStoredContext(data?.context), [data?.context]);
  const chapterLink = useMemo(() => resolveChapterLink(data?.scripture_ref), [data?.scripture_ref]);

  const saveMut = useMutation({
    mutationFn: () => journal({
      data: {
        kind: "saved_verse",
        sessionId,
        reference: data?.scripture_ref ?? "",
        verseText: data?.scripture_text ?? "",
        body: reflection.trim() || undefined,
        mood: mood ?? undefined,
        tags,
      },
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["journal"] });
      qc.invalidateQueries({ queryKey: ["my-stats"] });
      toast.success("Saved to your journal.");
      navigate({ to: "/journal" });
    },
    onError: (e: Error) => toast.error(e.message || "Couldn't save."),
  });

  if (isLoading) return <LoadingScreen variant="inline" />;
  if (error || !data) {
    return (
      <div className="p-8 text-center space-y-3">
        <p className="text-sm text-muted-foreground">Couldn't load this moment.</p>
        <Link to="/truth" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
          <ChevronLeft className="h-3.5 w-3.5" /> Back to Truth
        </Link>
      </div>
    );
  }

  return (
    <article className="mx-auto max-w-3xl px-5 py-10 pb-32 md:px-8 md:py-14 animate-fade-in">
      <div className="mb-6">
        <Link
          to="/truth"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Back to Truth
        </Link>
      </div>

      <section className="space-y-5 animate-fade-up">
        <span className="inline-flex items-center gap-2 rounded-full bg-gradient-truth px-3 py-1 text-xs font-medium uppercase tracking-wider text-primary-foreground shadow-soft">
          <Sparkles className="h-3 w-3" /> The Truth Layer
        </span>
        <p className="text-xs font-medium uppercase tracking-[0.25em] text-truth">{data.scripture_ref}</p>
        <h1 className="text-balance text-3xl font-semibold leading-tight text-foreground md:text-5xl">
          {data.scripture_text}
        </h1>
      </section>

      <section className="glass mt-10 border-l-[3px] border-l-truth p-6 shadow-soft animate-fade-up md:p-8 space-y-5">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-truth">
          <BookOpen className="h-3.5 w-3.5" /> Context
        </div>

        {ctx.who_wrote_it && (
          <ContextRow icon={<User className="h-3.5 w-3.5" />} label="Who wrote it">{ctx.who_wrote_it}</ContextRow>
        )}
        {ctx.who_it_was_written_to && (
          <ContextRow icon={<Users className="h-3.5 w-3.5" />} label="Who it was written to">{ctx.who_it_was_written_to}</ContextRow>
        )}
        {ctx.what_it_means && (
          <ContextRow icon={<Sparkles className="h-3.5 w-3.5" />} label="What it means">{ctx.what_it_means}</ContextRow>
        )}
        {ctx.scholarship_note && (
          <p className="rounded-xl bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">Where scholars differ.</span> {ctx.scholarship_note}
          </p>
        )}
        {!ctx.who_wrote_it && !ctx.who_it_was_written_to && !ctx.what_it_means && (
          <p className="text-sm text-muted-foreground">No context available for this verse.</p>
        )}
      </section>

      <section className="flex flex-wrap justify-center gap-3 pt-8 animate-fade-in">
        <button
          onClick={() => setSheetOpen(true)}
          className="inline-flex items-center gap-2 rounded-full bg-gradient-cta px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-soft transition-transform hover:scale-[1.02]"
        >
          <BookmarkPlus className="h-4 w-4" />
          Save to journal
        </button>
        {chapterLink && (
          <Link
            to="/bible/$book/$chapter"
            params={{ book: chapterLink.book, chapter: chapterLink.chapter }}
            className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-5 py-2.5 text-sm text-foreground hover:bg-accent transition-colors"
          >
            <BookMarked className="h-4 w-4 text-primary" />
            Read {chapterLink.label}
          </Link>
        )}
      </section>

      {sheetOpen && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-foreground/20 backdrop-blur-sm animate-fade-in" onClick={() => setSheetOpen(false)}>
          <div className="w-full md:max-w-lg selah-card p-5 m-3 space-y-4 animate-fade-up max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium">Save verse</h2>
              <button onClick={() => setSheetOpen(false)} aria-label="Close"><X className="h-4 w-4" /></button>
            </div>

            <blockquote className="rounded-2xl border-l-[3px] border-l-truth bg-truth/10 p-3">
              <p className="text-sm italic text-foreground/85">"{data.scripture_text}"</p>
              <p className="mt-1 text-[11px] uppercase tracking-[0.2em] text-truth">{data.scripture_ref}</p>
            </blockquote>

            <textarea
              autoFocus
              value={reflection}
              onChange={(e) => setReflection(e.target.value)}
              rows={5}
              maxLength={4000}
              placeholder="Your reflection on this verse (optional)…"
              className="w-full rounded-2xl border border-border bg-background/60 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none"
            />

            <div className="space-y-2">
              <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Mood</p>
              <MoodPicker value={mood} onChange={setMood} />
            </div>

            <div className="space-y-2">
              <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Tags</p>
              <TagsEditor value={tags} onChange={setTags} suggestions={["scripture", "comfort"]} />
            </div>

            <div className="flex flex-wrap gap-2 justify-end pt-2">
              <button onClick={() => setSheetOpen(false)} className="rounded-full px-4 py-2 text-sm bg-card border border-border hover:bg-accent">Cancel</button>
              <button onClick={() => saveMut.mutate()} disabled={saveMut.isPending}
                className="rounded-full bg-gradient-cta px-4 py-2 text-sm font-medium text-primary-foreground shadow-soft disabled:opacity-50">
                {saveMut.isPending ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}

function ContextRow({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.2em] text-truth/80">
        {icon}{label}
      </div>
      <p className="text-sm leading-relaxed text-foreground/85">{children}</p>
    </div>
  );
}
