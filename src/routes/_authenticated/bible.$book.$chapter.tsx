import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Copy, Highlighter, X } from "lucide-react";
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
import { getBibleChapter } from "@/lib/discover.functions";
import { useBibleTranslations } from "@/hooks/use-bible-translations";
import {
  BibleVersionPickerButton,
  BibleVersionSheet,
} from "@/components/bible/BibleVersionSheet";
import { LoadingScreen } from "@/components/LoadingScreen";
import { MobileBackBar } from "@/components/nav/MobileBackBar";
import { useAuth } from "@/hooks/use-auth";
import { useAppLanguage } from "@/hooks/use-app-language";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/bible/$book/$chapter")({
  loader: ({ params }) => {
    const book = findBook(params.book);
    const chapter = Number(params.chapter);
    if (!book || !Number.isInteger(chapter) || chapter < 1 || chapter > book.chapters) {
      throw notFound();
    }
    return { book, chapter };
  },
  head: ({ params }) => {
    const name = findBook(params.book)?.name ?? "Bible";
    const ref = `${name} ${params.chapter}`;
    return {
      meta: [
        { title: `${ref} — Selah` },
        {
          name: "description",
          content: `Read ${ref} in your chosen Bible version, and highlight the verses that stay with you.`,
        },
        { property: "og:title", content: `${ref} — Selah` },
        { property: "og:description", content: `Read ${ref} inside Selah.` },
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
  const { lang, t } = useAppLanguage();
  const qc = useQueryClient();
  const [selectedVerseNum, setSelectedVerseNum] = useState<number | null>(null);
  const [versionSheetOpen, setVersionSheetOpen] = useState(false);

  const {
    translations,
    selectedId,
    activeTranslation,
    selectTranslation,
    isLoading: versionsLoading,
  } = useBibleTranslations();

  useEffect(() => {
    setSelectedVerseNum(null);
  }, [book.slug, chapter, selectedId]);

  const isLocalWeb = selectedId === "web";

  // Canonical local WEB verses (also supplies stable verse UUIDs for persistent highlights across versions)
  const localChapterQuery = useQuery({
    queryKey: ["bible-chapter", book.slug, chapter],
    queryFn: () => fetchChapter(book.slug, chapter),
    staleTime: Infinity,
  });

  // Selected translation chapter fetched verbatim via unified server Bible engine
  const translatedChapterQuery = useQuery({
    queryKey: ["bible-chapter-version", book.slug, chapter, selectedId],
    enabled: !isLocalWeb,
    staleTime: 30 * 60 * 1000,
    queryFn: async () => {
      const res = await getBibleChapter({
        data: { book: book.name, chapter, translation: selectedId },
      });
      if (!res.ok) throw new Error(res.errorMessage);
      return res;
    },
  });

  const localIdByVerse = useMemo(() => {
    const map = new Map<number, string>();
    for (const v of localChapterQuery.data ?? []) {
      map.set(v.verse, v.id);
    }
    return map;
  }, [localChapterQuery.data]);

  const verses = useMemo(() => {
    if (isLocalWeb) {
      return (localChapterQuery.data ?? []).map((v) => ({
        verse: v.verse,
        text: v.text,
        highlightId: v.id,
      }));
    }
    return (translatedChapterQuery.data?.verses ?? []).map((v) => ({
      verse: v.verse,
      text: v.text,
      highlightId: localIdByVerse.get(v.verse) ?? null,
    }));
  }, [isLocalWeb, localChapterQuery.data, translatedChapterQuery.data, localIdByVerse]);

  const isLoading = isLocalWeb
    ? localChapterQuery.isLoading
    : translatedChapterQuery.isLoading;
  const isError = isLocalWeb ? localChapterQuery.isError : translatedChapterQuery.isError;
  const refetch = isLocalWeb ? localChapterQuery.refetch : translatedChapterQuery.refetch;

  const verseIds = useMemo(
    () => (localChapterQuery.data ?? []).map((v) => v.id),
    [localChapterQuery.data],
  );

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

  const refresh = () =>
    qc.invalidateQueries({ queryKey: ["verse-highlights", book.slug, chapter] });

  const highlightMut = useMutation({
    mutationFn: ({ verseId, color }: { verseId: string; color: string | null }) =>
      color === null ? clearHighlight(verseId) : setHighlight(user!.id, verseId, color),
    onSuccess: () => refresh(),
    onError: (e: Error) => toast.error(e.message),
  });

  const prevChapter =
    chapter > 1
      ? { book: book.slug, chapter: chapter - 1 }
      : (() => {
          const b = bookAtOrder(book.order - 1);
          return b ? { book: b.slug, chapter: b.chapters } : null;
        })();
  const nextChapter =
    chapter < book.chapters
      ? { book: book.slug, chapter: chapter + 1 }
      : (() => {
          const b = bookAtOrder(book.order + 1);
          return b ? { book: b.slug, chapter: 1 } : null;
        })();

  const activeBadge =
    activeTranslation?.shortName ||
    translatedChapterQuery.data?.translation.shortName ||
    selectedId.toUpperCase();

  const Nav = () => (
    <div className="flex items-center justify-between gap-2">
      {prevChapter ? (
        <Link
          to="/bible/$book/$chapter"
          params={{ book: prevChapter.book, chapter: String(prevChapter.chapter) }}
          className="inline-flex min-h-11 items-center gap-1 rounded-full border border-border bg-card px-4 py-2 text-xs font-medium hover:bg-accent"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> {t.bible.previous}
        </Link>
      ) : (
        <span />
      )}
      {nextChapter ? (
        <Link
          to="/bible/$book/$chapter"
          params={{ book: nextChapter.book, chapter: String(nextChapter.chapter) }}
          className="inline-flex min-h-11 items-center gap-1 rounded-full border border-border bg-card px-4 py-2 text-xs font-medium hover:bg-accent"
        >
          {t.bible.next} <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      ) : (
        <span />
      )}
    </div>
  );

  const highlightCount = byVerse.size;

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 pb-12 sm:px-6 md:px-8 md:py-14 space-y-5 sm:space-y-6 animate-fade-in">
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <MobileBackBar
            label={book.name}
            fallbackTo="/bible/$book"
            fallbackParams={{ book: book.slug }}
            preferHistory={false}
          />
          <BibleVersionPickerButton
            translations={translations}
            selectedId={selectedId}
            loading={versionsLoading && translations.length === 0}
            onClick={() => setVersionSheetOpen(true)}
            className="max-w-[62%] sm:max-w-[16rem]"
          />
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-balance tabular-nums sm:text-[28px] md:text-[32px] md:leading-[1.18]">
            {book.name} {chapter}
          </h1>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>{activeTranslation?.name ?? "World English Bible"}</span>
            {highlightCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium uppercase tracking-[0.14em] tabular-nums">
                  {highlightCount}{" "}
                  {highlightCount === 1 ? t.bible.highlightsOne : t.bible.highlightsMany}
                </span>
              </>
            )}
          </div>
        </div>
      </header>

      <Nav />

      {isLoading ? (
        <LoadingScreen
          variant="inline"
          caption={`${t.bible.openingChapter} ${book.name} ${chapter} (${activeBadge})…`}
        />
      ) : isError ? (
        <div className="selah-card p-6 text-center space-y-3">
          <p className="text-sm text-muted-foreground">{t.bible.chapterError}</p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => refetch()}
              className="inline-flex min-h-10 items-center rounded-full bg-gradient-cta px-4 py-2 text-xs font-medium text-primary-foreground shadow-soft"
            >
              {t.bible.tryAgain}
            </button>
            {!isLocalWeb && (
              <button
                type="button"
                onClick={() =>
                  selectTranslation(lang === "fi" ? "fin_wp" : lang === "tl" ? "tgl_bib" : "web")
                }
                className="inline-flex min-h-10 items-center rounded-full border border-border bg-card px-4 py-2 text-xs font-medium text-foreground hover:bg-accent"
              >
                {t.bible.switchToDefault}
              </button>
            )}
          </div>
        </div>
      ) : verses.length === 0 ? (
        <p className="selah-card p-6 text-center text-sm text-muted-foreground">
          {t.bible.chapterUnavailable}
        </p>
      ) : (
        <article className="selah-card space-y-1 p-3.5 sm:p-5 md:p-6">
          {verses.map((v) => {
            const color = v.highlightId ? (byVerse.get(v.highlightId) ?? null) : null;
            const isOpen = selectedVerseNum === v.verse;
            const reference = `${book.name} ${chapter}:${v.verse}`;
            return (
              <div key={v.verse}>
                <button
                  type="button"
                  aria-label={reference}
                  aria-expanded={isOpen}
                  onClick={() => setSelectedVerseNum(isOpen ? null : v.verse)}
                  style={color ? { background: highlightCss(color) } : undefined}
                  className={cn(
                    "font-scripture w-full rounded-xl px-2.5 py-2 text-left text-[1.0625rem] leading-[1.85] transition-colors sm:text-[1.05rem]",
                    isOpen ? "ring-2 ring-ring" : "hover:bg-accent/60 active:bg-accent/70",
                  )}
                >
                  <sup className="mr-1.5 select-none font-sans text-[11px] font-medium tabular-nums text-muted-foreground">
                    {v.verse}
                  </sup>
                  {v.text}
                </button>

                {isOpen && (
                  <div className="mt-2 mb-3 flex flex-wrap items-center gap-2.5 rounded-2xl border border-border bg-background/80 p-3">
                    {v.highlightId && user && (
                      <>
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                          <Highlighter className="h-3.5 w-3.5" /> {t.bible.highlight}
                        </span>
                        <div className="flex items-center gap-2">
                          {HIGHLIGHT_COLORS.map((c) => (
                            <button
                              key={c.key}
                              type="button"
                              aria-label={c.label}
                              onClick={() =>
                                highlightMut.mutate({ verseId: v.highlightId!, color: c.key })
                              }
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
                            onClick={() =>
                              highlightMut.mutate({ verseId: v.highlightId!, color: null })
                            }
                            className="inline-flex min-h-10 items-center gap-1 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-accent"
                          >
                            <X className="h-3.5 w-3.5" /> {t.bible.clear}
                          </button>
                        )}
                        <span className="mx-0.5 hidden h-4 w-px bg-border sm:block" />
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(
                          `“${v.text}” — ${reference} (${activeBadge})`,
                        );
                        toast.success(t.bible.copied);
                      }}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-accent"
                    >
                      <Copy className="h-3.5 w-3.5" /> {t.bible.copy}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </article>
      )}

      <Nav />

      <BibleVersionSheet
        open={versionSheetOpen}
        translations={translations}
        selectedId={selectedId}
        onSelect={selectTranslation}
        onClose={() => setVersionSheetOpen(false)}
      />
    </div>
  );
}
