import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  Bookmark,
  BookMarked,
  BookOpen,
  Check,
  Copy,
  Library,
  Loader2,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { getPassageContext } from "@/lib/commentary.functions";
import { getBibleTranslations, type DiscoverTranslation } from "@/lib/discover.functions";
import { useDiscoverBookmarks } from "@/lib/discover-bookmarks";
import {
  ChapterReaderDrawer,
  type ChapterReaderTarget,
} from "@/components/discover/ChapterReaderDrawer";
import { cn } from "@/lib/utils";

type TruthContextSearch = {
  ref?: string;
  translation?: string;
  q?: string;
};

export const Route = createFileRoute("/truth_/context")({
  staticData: { sitemap: false },
  validateSearch: (search: Record<string, unknown>): TruthContextSearch => ({
    ref: typeof search.ref === "string" && search.ref.trim() ? search.ref.trim() : undefined,
    translation:
      typeof search.translation === "string" && search.translation.trim()
        ? search.translation.trim().toLowerCase()
        : undefined,
    q: typeof search.q === "string" && search.q.trim() ? search.q.trim() : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Scripture Context — Selah Guided Way" },
      {
        name: "description",
        content:
          "Read verified Scripture in its chapter context alongside trusted public-domain Bible commentary.",
      },
    ],
  }),
  component: TruthContextPage,
});

function TruthContextPage() {
  const { ref: verseRef, translation: urlTranslation, q: originQuery } = Route.useSearch();
  const navigate = Route.useNavigate();
  const fetchContext = useServerFn(getPassageContext);
  const { isBookmarked, toggleBookmark } = useDiscoverBookmarks();

  const [selectedTranslation, setSelectedTranslation] = useState(urlTranslation || "web");
  const [activeCommentaryIdx, setActiveCommentaryIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const [chapterTarget, setChapterTarget] = useState<ChapterReaderTarget | null>(null);
  const [translations, setTranslations] = useState<DiscoverTranslation[]>([]);

  useEffect(() => {
    if (urlTranslation && urlTranslation !== selectedTranslation) {
      setSelectedTranslation(urlTranslation);
    }
  }, [urlTranslation, selectedTranslation]);

  useEffect(() => {
    setActiveCommentaryIdx(0);
  }, [verseRef, selectedTranslation]);

  useEffect(() => {
    let cancelled = false;
    void getBibleTranslations()
      .then((res) => {
        if (!cancelled && res.ok) setTranslations(res.translations);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["truth-context", verseRef, selectedTranslation],
    enabled: Boolean(verseRef),
    staleTime: 10 * 60 * 1000,
    queryFn: () =>
      fetchContext({
        data: {
          ref: verseRef!,
          translation: selectedTranslation,
        },
      }),
  });

  const backSearch = {
    ...(originQuery ? { q: originQuery } : {}),
    ...(selectedTranslation ? { translation: selectedTranslation } : {}),
  };

  function handleOpenFullChapter() {
    if (!data?.ok) return;
    setChapterTarget({
      book: data.bookUsfm,
      bookName: data.bookName,
      chapter: data.chapter,
      highlightStartVerse: data.startVerse,
      highlightEndVerse: data.endVerse,
      translationId: data.translation.id,
    });
  }

  function handleDrawerTranslationChange(nextId: string) {
    setSelectedTranslation(nextId);
    void navigate({
      search: {
        ref: verseRef,
        translation: nextId,
        q: originQuery,
      },
      replace: true,
    });
  }

  async function handleCopy() {
    if (!data?.ok || !data.passageText) return;
    const versionTag = data.translation.id.includes("_")
      ? data.translation.name
      : data.translation.shortName;
    try {
      await navigator.clipboard.writeText(
        `“${data.passageText}” — ${data.reference} (${versionTag})`,
      );
      setCopied(true);
      toast.success(`Copied ${data.reference}`);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy verse.");
    }
  }

  const bookmarkId = data?.ok
    ? `${data.translation.id}:${data.bookUsfm}:${data.chapter}:${data.startVerse}-${data.endVerse}`
    : "";
  const bookmarked = bookmarkId ? isBookmarked(bookmarkId) : false;

  function handleBookmark() {
    if (!data?.ok) return;
    const nowSaved = toggleBookmark(
      {
        id: bookmarkId,
        reference: data.reference,
        book: data.bookUsfm,
        bookName: data.bookName,
        chapter: data.chapter,
        startVerse: data.startVerse,
        endVerse: data.endVerse,
        text: data.passageText,
        translationId: data.translation.id,
        translationName: data.translation.name,
        addressesMainTopic: false,
        subtopic: "",
        explanation: "",
        topicTags: [],
        highlightPhrases: [],
        source: "validated-reference",
      },
      { searchQuery: originQuery },
    );
    if (nowSaved) {
      toast.success(`Saved ${data.reference} to Bookmarks`);
    } else {
      toast.success(`Removed ${data.reference} from Bookmarks`);
    }
  }

  if (!verseRef) {
    return (
      <div className="min-h-screen bg-gradient-hero">
        <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 md:py-14">
          <Link
            to="/truth"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 py-2 text-sm font-medium text-muted-foreground transition hover:bg-secondary/70 hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Truth
          </Link>
          <div className="selah-card mt-6 p-8 text-center space-y-4">
            <BookOpen className="mx-auto h-7 w-7 text-muted-foreground/70" />
            <h1 className="font-display text-lg font-medium text-foreground">
              Choose a passage to study
            </h1>
            <p className="mx-auto max-w-md text-sm text-muted-foreground">
              Search a feeling, topic, or verse on Truth to open its surrounding chapter and
              public-domain commentary.
            </p>
            <Link
              to="/truth"
              className="inline-flex min-h-11 items-center rounded-full bg-gradient-cta px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-soft"
            >
              Return to Truth
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const activeCommentary =
    data?.ok && data.commentaries.length > 0
      ? data.commentaries[Math.min(activeCommentaryIdx, data.commentaries.length - 1)]
      : null;

  return (
    <div className="min-h-screen bg-gradient-hero">
      <article className="mx-auto max-w-3xl px-4 pb-16 pt-5 sm:px-6 sm:pt-8 md:py-12 animate-fade-in">
        {/* Back link */}
        <div className="mb-5 flex items-center justify-between gap-2 sm:mb-7">
          <Link
            to="/truth"
            search={backSearch}
            className="inline-flex min-h-11 -ml-2 items-center gap-1.5 rounded-xl px-2.5 py-2 text-sm font-medium text-muted-foreground transition hover:bg-secondary/70 hover:text-foreground active:scale-[0.98]"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Back to Truth</span>
          </Link>
        </div>

        {/* Loading state */}
        {isLoading && (
          <div className="space-y-6">
            <div className="rounded-3xl border border-border/80 bg-card/85 p-6 shadow-soft">
              <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                <span>Loading {verseRef} and public-domain commentary…</span>
              </div>
              <div className="mt-5 space-y-2.5 animate-pulse">
                <div className="h-5 w-48 rounded bg-secondary" />
                <div className="h-4 w-full rounded bg-secondary/80" />
                <div className="h-4 w-11/12 rounded bg-secondary/80" />
                <div className="h-4 w-3/4 rounded bg-secondary/80" />
              </div>
            </div>
          </div>
        )}

        {/* Error / Not found state */}
        {!isLoading && (isError || (data && !data.ok)) && (
          <div className="selah-card p-7 text-center space-y-4">
            <BookOpen className="mx-auto h-7 w-7 text-muted-foreground/70" />
            <h1 className="font-display text-lg font-medium text-foreground">
              Couldn’t load {verseRef}
            </h1>
            <p className="mx-auto max-w-md text-sm text-muted-foreground">
              {data && !data.ok
                ? data.errorMessage
                : "Please check your connection and try again."}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void refetch()}
                className="inline-flex min-h-11 items-center rounded-full bg-gradient-cta px-5 py-2 text-sm font-medium text-primary-foreground shadow-soft"
              >
                Try again
              </button>
              <Link
                to="/truth"
                search={backSearch}
                className="inline-flex min-h-11 items-center rounded-full border border-border bg-card px-5 py-2 text-sm font-medium text-foreground hover:bg-secondary"
              >
                Return to Truth
              </Link>
            </div>
          </div>
        )}

        {/* Loaded Scripture + Public-Domain Commentary + Surrounding Verses */}
        {!isLoading && data?.ok && (
          <div className="space-y-7">
            {/* Hero Scripture Passage */}
            <header className="space-y-3 sm:space-y-4 animate-fade-up">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-truth">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{data.reference}</span>
                <span aria-hidden="true" className="text-border">
                  ·
                </span>
                <span className="normal-case tracking-normal text-xs font-normal text-muted-foreground">
                  {data.translation.name}
                  {!data.translation.id.includes("_")
                    ? ` (${data.translation.shortName})`
                    : ""}
                </span>
              </div>

              {data.passageText && (
                <blockquote className="font-scripture text-balance text-xl font-medium leading-[1.52] text-foreground sm:text-2xl md:text-[26px]">
                  “{data.passageText}”
                </blockquote>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleOpenFullChapter}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-gradient-cta px-4 py-2 text-xs font-medium text-primary-foreground shadow-soft transition hover:opacity-95 active:scale-[0.97]"
                >
                  <BookMarked className="h-3.5 w-3.5" />
                  Read full chapter ({data.bookName} {data.chapter})
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border/80 bg-card px-3.5 py-2 text-xs font-medium text-foreground transition hover:bg-secondary"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-success" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                  )}
                  {copied ? "Copied" : "Copy verse"}
                </button>
                <button
                  type="button"
                  onClick={handleBookmark}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition",
                    bookmarked
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-border/80 bg-card text-foreground hover:bg-secondary",
                  )}
                >
                  <Bookmark className={cn("h-3.5 w-3.5", bookmarked && "fill-current")} />
                  {bookmarked ? "Bookmarked" : "Bookmark"}
                </button>
              </div>
            </header>

            {/* Public-Domain Bible Commentary Card */}
            <section
              aria-labelledby="pd-commentary-heading"
              className="selah-card p-5 sm:p-6 md:p-8 space-y-5 animate-fade-up"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-truth">
                  <Library className="h-3.5 w-3.5" aria-hidden="true" />
                  <h2 id="pd-commentary-heading">Historical Commentary</h2>
                </div>

                {data.commentaries.length > 1 && (
                  <div
                    role="tablist"
                    aria-label="Commentary source"
                    className="inline-flex rounded-full border border-border/80 bg-background/80 p-0.5"
                  >
                    {data.commentaries.map((block, idx) => {
                      const active = idx === activeCommentaryIdx;
                      const shortLabel =
                        block.sourceId === "matthew-henry"
                          ? "Matthew Henry"
                          : block.sourceId === "jamieson-fausset-brown"
                            ? "Jamieson-Fausset-Brown"
                            : block.sourceName;
                      return (
                        <button
                          key={block.sourceId}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setActiveCommentaryIdx(idx)}
                          className={cn(
                            "rounded-full px-3 py-1.5 text-xs font-medium transition",
                            active
                              ? "bg-primary text-primary-foreground shadow-2xs"
                              : "text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {shortLabel}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {activeCommentary ? (
                <div className="space-y-5">
                  {activeCommentary.chapterIntro && (
                    <div className="rounded-2xl border border-border/60 bg-secondary/40 px-4 py-3.5">
                      <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                        Chapter overview · {data.bookName} {data.chapter}
                      </p>
                      <p className="mt-1.5 text-sm leading-relaxed text-foreground/85">
                        {activeCommentary.chapterIntro}
                      </p>
                    </div>
                  )}

                  {activeCommentary.entries.map((entry) => (
                    <div key={entry.verseLabel} className="space-y-2.5">
                      <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                        {entry.verseLabel}
                      </h3>
                      <div className="space-y-3">
                        {entry.paragraphs.map((paragraph, pIdx) => (
                          <p
                            key={pIdx}
                            className="text-sm leading-[1.78] text-foreground/90 sm:text-[15px]"
                          >
                            {paragraph}
                          </p>
                        ))}
                      </div>
                    </div>
                  ))}

                  {/* Clear Public-Domain Attribution */}
                  <div className="border-t border-border/60 pt-4 text-xs text-muted-foreground">
                    <p>{activeCommentary.attribution}</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 py-2">
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    No public-domain commentary entry was found for this specific verse. Reading the
                    surrounding verses below or opening the full chapter is often the clearest way
                    to see its context.
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenFullChapter}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary/10 px-4 py-2 text-xs font-medium text-primary transition hover:bg-primary/15"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Read full chapter ({data.bookName} {data.chapter})
                  </button>
                </div>
              )}
            </section>

            {/* Immediate Surrounding Verses Card */}
            {data.surroundingVerses.length > 0 && (
              <section
                aria-labelledby="surrounding-verses-heading"
                className="selah-card p-5 sm:p-6 md:p-8 space-y-4 animate-fade-up"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-truth">
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    <h2 id="surrounding-verses-heading">
                      In Context · {data.bookName} {data.chapter}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenFullChapter}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Read full chapter ({data.totalChapterVerses} verses)
                  </button>
                </div>

                <div className="space-y-1.5">
                  {data.surroundingVerses.map((v) => (
                    <p
                      key={v.verse}
                      className={cn(
                        "font-scripture rounded-xl px-3 py-2 text-[15px] leading-[1.8] sm:text-base",
                        v.isTarget
                          ? "bg-primary/10 text-foreground ring-1 ring-primary/20"
                          : "text-foreground/75",
                      )}
                    >
                      <sup className="mr-1.5 font-sans text-[11px] font-semibold text-primary/80 tabular-nums">
                        {v.verse}
                      </sup>
                      {v.text}
                    </p>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </article>

      <ChapterReaderDrawer
        target={chapterTarget}
        translationId={selectedTranslation}
        translations={translations}
        onClose={() => setChapterTarget(null)}
        onTranslationChange={handleDrawerTranslationChange}
        backLabel="Back to Context"
      />
    </div>
  );
}
