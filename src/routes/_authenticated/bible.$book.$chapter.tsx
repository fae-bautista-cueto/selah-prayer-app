import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronLeft, ChevronRight, Copy, Highlighter, NotebookPen, X } from "lucide-react";
import { createJournalEntry } from "@/lib/journal.functions";
import { toast } from "sonner";
import { findBook, bookAtOrder } from "@/lib/bible-books";
import {
  fetchChapter,
  fetchHighlights,
  setHighlight,
  clearHighlight,
  highlightCss,
  HIGHLIGHT_COLORS,
} from "@/lib/bible-read";
import { LoadingScreen } from "@/components/LoadingScreen";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/bible/$book/$chapter")({
  loader: ({ params }) => {
    const book = findBook(params.book);
    const chapter = Number(params.chapter);
    if (!book || !Number.isInteger(chapter) || chapter < 1 || chapter > book.chapters) throw notFound();
    return { book, chapter };
  },
  head: ({ params }) => {
    const name = findBook(params.book)?.name ?? "Bible";
    const ref = `${name} ${params.chapter}`;
    return {
      meta: [
        { title: `${ref} — Selah` },
        { name: "description", content: `Read ${ref} in the World English Bible, and highlight the verses that stay with you.` },
        { property: "og:title", content: `${ref} — Selah` },
        { property: "og:description", content: `Read ${ref} in the World English Bible inside Selah.` },
        { property: "og:type", content: "article" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  component: ChapterPage,
});

function ChapterPage() {
  const { book, chapter } = Route.useLoaderData();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const saveJournalEntry = useServerFn(createJournalEntry);
  const saveVerse = useMutation({
    mutationFn: ({ reference, verseText }: { reference: string; verseText: string }) =>
      saveJournalEntry({ data: { kind: "saved_verse", title: reference, reference, verseText } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["journal"] });
      toast.success("Saved to your journal.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  useEffect(() => { setSelected(null); }, [book.slug, chapter]);

  const { data: verses, isLoading, isError, refetch } = useQuery({
    queryKey: ["bible-chapter", book.slug, chapter],
    queryFn: () => fetchChapter(book.slug, chapter),
    staleTime: Infinity,
  });

  const verseIds = useMemo(() => (verses ?? []).map((v) => v.id), [verses]);

  const { data: highlights } = useQuery({
    queryKey: ["verse-highlights", book.slug, chapter],
    queryFn: () => fetchHighlights(verseIds),
    enabled: verseIds.length > 0,
  });

  const byVerse = useMemo(() => {
    const m = new Map<string, string>();
    for (const h of highlights ?? []) m.set(h.verse_id, h.color);
    return m;
  }, [highlights]);

  const refresh = () => qc.invalidateQueries({ queryKey: ["verse-highlights", book.slug, chapter] });

  const highlightMut = useMutation({
    mutationFn: ({ verseId, color }: { verseId: string; color: string | null }) =>
      color === null ? clearHighlight(verseId) : setHighlight(user!.id, verseId, color),
    onSuccess: () => refresh(),
    onError: (e: Error) => toast.error(e.message),
  });

  const prevChapter = chapter > 1
    ? { book: book.slug, chapter: chapter - 1 }
    : (() => { const b = bookAtOrder(book.order - 1); return b ? { book: b.slug, chapter: b.chapters } : null; })();
  const nextChapter = chapter < book.chapters
    ? { book: book.slug, chapter: chapter + 1 }
    : (() => { const b = bookAtOrder(book.order + 1); return b ? { book: b.slug, chapter: 1 } : null; })();

  const Nav = () => (
    <div className="flex items-center justify-between gap-2">
      {prevChapter ? (
        <Link
          to="/bible/$book/$chapter"
          params={{ book: prevChapter.book, chapter: String(prevChapter.chapter) }}
          className="inline-flex min-h-10 items-center gap-1 rounded-full border border-border bg-card px-4 py-2 text-xs font-medium hover:bg-accent"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Previous
        </Link>
      ) : <span />}
      {nextChapter ? (
        <Link
          to="/bible/$book/$chapter"
          params={{ book: nextChapter.book, chapter: String(nextChapter.chapter) }}
          className="inline-flex min-h-10 items-center gap-1 rounded-full border border-border bg-card px-4 py-2 text-xs font-medium hover:bg-accent"
        >
          Next <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      ) : <span />}
    </div>
  );

  const highlightCount = byVerse.size;

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 pb-12 sm:px-6 md:px-8 md:py-14 space-y-5 sm:space-y-6 animate-fade-in">
      <header className="space-y-2.5 sm:space-y-3">
        <Link
          to="/bible/$book"
          params={{ book: book.slug }}
          className="inline-flex min-h-10 -ml-1.5 items-center gap-1 rounded-lg px-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> {book.name}
        </Link>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-3xl font-semibold md:text-[40px]">{book.name} {chapter}</h1>
          {highlightCount > 0 && (
            <span className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
              {highlightCount} {highlightCount === 1 ? "highlight" : "highlights"}
            </span>
          )}
        </div>
      </header>

      <Nav />

      {isLoading ? (
        <LoadingScreen variant="inline" caption="Opening the chapter…" />
      ) : isError ? (
        <div className="selah-card p-6 text-center space-y-3">
          <p className="text-sm text-muted-foreground">We couldn't load this chapter right now.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex min-h-10 items-center rounded-full bg-gradient-cta px-4 py-2 text-xs font-medium text-primary-foreground shadow-soft"
          >
            Try again
          </button>
        </div>
      ) : (verses ?? []).length === 0 ? (
        <p className="selah-card p-6 text-center text-sm text-muted-foreground">This chapter isn't available yet.</p>
      ) : (
        <article className="selah-card space-y-1 p-3.5 sm:p-5 md:p-6">
          {(verses ?? []).map((v) => {
            const color = byVerse.get(v.id) ?? null;
            const isOpen = selected === v.id;
            const reference = `${book.name} ${chapter}:${v.verse}`;
            return (
              <div key={v.id}>
                <button
                  type="button"
                  aria-label={reference}
                  aria-expanded={isOpen}
                  onClick={() => setSelected(isOpen ? null : v.id)}
                  style={color ? { background: highlightCss(color) } : undefined}
                  className={cn(
                    "w-full rounded-xl px-2.5 py-2 text-left text-base leading-[1.85] transition-colors sm:text-[15px]",
                    isOpen ? "ring-2 ring-ring" : "hover:bg-accent/60 active:bg-accent/70",
                  )}
                >
                  <sup className="mr-1.5 select-none text-[11px] font-medium text-muted-foreground">{v.verse}</sup>
                  {v.text}
                </button>

                {isOpen && (
                  <div className="mt-2 mb-3 flex flex-wrap items-center gap-2.5 rounded-2xl border border-border bg-background/80 p-3">
                    <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                      <Highlighter className="h-3.5 w-3.5" /> Highlight
                    </span>
                    <div className="flex items-center gap-2">
                      {HIGHLIGHT_COLORS.map((c) => (
                        <button
                          key={c.key}
                          type="button"
                          aria-label={c.label}
                          onClick={() => highlightMut.mutate({ verseId: v.id, color: c.key })}
                          style={{ background: c.css }}
                          className={cn(
                            "h-8 w-8 rounded-full border border-border transition active:scale-95",
                            color === c.key && "ring-2 ring-ring ring-offset-1",
                          )}
                        />
                      ))}
                    </div>
                    {color && (
                      <button
                        type="button"
                        onClick={() => highlightMut.mutate({ verseId: v.id, color: null })}
                        className="inline-flex min-h-9 items-center gap-1 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-accent"
                      >
                        <X className="h-3.5 w-3.5" /> Clear
                      </button>
                    )}
                    <span className="mx-0.5 hidden h-4 w-px bg-border sm:block" />
                    <button
                      type="button"
                      disabled={saveVerse.isPending}
                      onClick={() => saveVerse.mutate({ reference, verseText: v.text })}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-accent disabled:opacity-50"
                    >
                      <NotebookPen className="h-3.5 w-3.5" /> {saveVerse.isPending ? "Saving…" : "Save to journal"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(`“${v.text}” — ${reference} (WEB)`);
                        toast.success("Copied.");
                      }}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-accent"
                    >
                      <Copy className="h-3.5 w-3.5" /> Copy
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </article>
      )}

      <Nav />
    </div>
  );
}
