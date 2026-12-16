import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { getSession, parseStoredContext } from "@/lib/guidance.functions";
import { BIBLE_BOOKS } from "@/lib/bible-books";
import { toast } from "sonner";
import { BookMarked, BookOpen, Check, ChevronLeft, Copy, Sparkles, User, Users } from "lucide-react";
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
  const fetchSession = useServerFn(getSession);
  const [copied, setCopied] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ["session", sessionId],
    queryFn: () => fetchSession({ data: { id: sessionId } }),
  });

  const ctx = useMemo(() => parseStoredContext(data?.context), [data?.context]);
  const chapterLink = useMemo(() => resolveChapterLink(data?.scripture_ref), [data?.scripture_ref]);

  async function handleCopy() {
    if (!data?.scripture_text) return;
    try {
      await navigator.clipboard.writeText(`“${data.scripture_text}” — ${data.scripture_ref ?? ""}`.trim());
      setCopied(true);
      toast.success("Copied verse.");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy verse.");
    }
  }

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
    <article className="mx-auto max-w-3xl px-4 py-6 pb-12 sm:px-6 md:px-8 md:py-14 animate-fade-in">
      <div className="mb-4 sm:mb-6">
        <Link
          to="/truth"
          className="inline-flex min-h-10 -ml-1.5 items-center gap-1 rounded-lg px-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Back to Truth
        </Link>
      </div>

      <section className="space-y-4 sm:space-y-5 animate-fade-up">
        <span className="inline-flex items-center gap-2 rounded-full bg-gradient-truth px-3 py-1 text-xs font-medium uppercase tracking-wider text-primary-foreground shadow-soft">
          <Sparkles className="h-3 w-3" /> The Truth Layer
        </span>
        <p className="text-xs font-medium uppercase tracking-[0.25em] text-truth">{data.scripture_ref}</p>
        <h1 className="text-balance text-2xl font-semibold leading-tight text-foreground sm:text-3xl md:text-5xl">
          {data.scripture_text}
        </h1>
      </section>

      <section className="glass mt-8 border-l-[3px] border-l-truth p-5 shadow-soft animate-fade-up sm:mt-10 sm:p-6 md:p-8 space-y-5">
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
          <p className="rounded-xl bg-muted/40 p-3.5 text-xs leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">Where scholars differ.</span> {ctx.scholarship_note}
          </p>
        )}
        {!ctx.who_wrote_it && !ctx.who_it_was_written_to && !ctx.what_it_means && (
          <p className="text-sm text-muted-foreground">No context available for this verse.</p>
        )}
      </section>

      <section className="flex flex-col justify-center gap-3 pt-8 sm:flex-row sm:flex-wrap animate-fade-in">
        {chapterLink && (
          <Link
            to="/bible/$book/$chapter"
            params={{ book: chapterLink.book, chapter: chapterLink.chapter }}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-gradient-cta px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-soft transition-transform hover:scale-[1.02] sm:w-auto"
          >
            <BookMarked className="h-4 w-4" />
            Read {chapterLink.label}
          </Link>
        )}
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-border bg-card px-5 py-2.5 text-sm font-medium text-foreground hover:bg-accent transition-colors sm:w-auto"
        >
          {copied ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4 text-primary" />}
          {copied ? "Copied" : "Copy verse"}
        </button>
      </section>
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
