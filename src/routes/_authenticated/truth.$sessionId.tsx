import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { getSession, parseStoredContext } from "@/lib/guidance.functions";
import { BIBLE_BOOKS } from "@/lib/bible-books";
import { toast } from "sonner";
import { BookMarked, BookOpen, Check, Copy, Sparkles, User, Users } from "lucide-react";
import { LoadingScreen } from "@/components/LoadingScreen";
import { MobileBackBar } from "@/components/nav/MobileBackBar";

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
  staticData: { sitemap: false },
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

  const isValidSessionId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    sessionId ?? "",
  );

  const { data, isLoading, error } = useQuery({
    queryKey: ["session", sessionId],
    enabled: isValidSessionId,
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

  if (isValidSessionId && isLoading) return <LoadingScreen variant="inline" />;
  if (!isValidSessionId || error || !data || !data.scripture_text?.trim()) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 md:px-8 space-y-6">
        <MobileBackBar label="Back to Truth" fallbackTo="/truth" />
        <div className="selah-card p-8 text-center space-y-3">
          <p className="text-sm text-muted-foreground">
            This study link is no longer available. Open any passage from Truth to read its
            surrounding chapter and public-domain commentary.
          </p>
          <Link to="/truth" className="inline-flex min-h-11 items-center rounded-full bg-gradient-cta px-5 py-2 text-sm font-medium text-primary-foreground shadow-soft">
            Return to Truth
          </Link>
        </div>
      </div>
    );
  }

  return (
    <article className="mx-auto max-w-3xl px-4 py-6 pb-12 sm:px-6 md:px-8 md:py-14 animate-fade-in">
      <div className="mb-4 sm:mb-6">
        <MobileBackBar label="Back to Truth" fallbackTo="/truth" />
      </div>

      <section className="space-y-3 sm:space-y-4 animate-fade-up">
        <p className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-truth">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> The Truth Layer · {data.scripture_ref}
        </p>
        <h1 className="font-scripture text-balance text-xl font-medium leading-[1.4] text-foreground sm:text-2xl md:text-[28px]">
          “{data.scripture_text}”
        </h1>
      </section>

      <section className="selah-card mt-8 p-5 animate-fade-up sm:mt-10 sm:p-6 md:p-8 space-y-5">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-truth">
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" /> Context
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
