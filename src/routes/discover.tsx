import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  discoverBibleTopics,
  getBibleTranslations,
  type DiscoverPassageItem,
  type DiscoverSearchResponse,
  type DiscoverTranslation,
} from "@/lib/discover.functions";
import {
  readPreferredTranslation,
  useDiscoverBookmarks,
  writePreferredTranslation,
} from "@/lib/discover-bookmarks";
import { PassageResultCard } from "@/components/discover/PassageResultCard";
import {
  ChapterReaderDrawer,
  type ChapterReaderTarget,
} from "@/components/discover/ChapterReaderDrawer";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type DiscoverSearchParams = {
  q?: string;
  translation?: string;
};

export const Route = createFileRoute("/discover")({
  validateSearch: (search: Record<string, unknown>): DiscoverSearchParams => ({
    q: typeof search.q === "string" && search.q.trim() ? search.q.trim() : undefined,
    translation:
      typeof search.translation === "string" && search.translation.trim()
        ? search.translation.trim().toLowerCase()
        : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Discover Scripture by Topic — Selah" },
      {
        name: "description",
        content:
          "Search the Bible by topic, emotion, life situation, or personal question. Verbatim Scripture verified from the Tuxr Bible API with AI-assisted relevance guidance.",
      },
    ],
  }),
  component: DiscoverPage,
});

const EXAMPLE_TOPICS = [
  "Grief",
  "Losing someone you love",
  "Feeling abandoned",
  "Fear of the future",
  "Anxiety and overthinking",
  "Forgiving someone who hurt you",
  "Feeling spiritually disconnected",
  "Loneliness",
  "Finding purpose",
  "Hope during difficult times",
  "Learning to trust God",
  "Feeling unworthy of love",
] as const;

const PAGE_SIZE = 8;

const LOADING_STAGES = [
  "Understanding your question and identifying biblical themes…",
  "Searching and validating verbatim Scripture from the Bible API…",
  "Ranking verified passages and organizing relevance notes…",
];

function DiscoverPage() {
  const navigate = Route.useNavigate();
  const routeSearch = Route.useSearch();

  // Translations loaded dynamically via GET /v1/translations (never hardcoded).
  const [translations, setTranslations] = useState<DiscoverTranslation[]>([]);
  const [translationsLoading, setTranslationsLoading] = useState(true);
  const [translationsError, setTranslationsError] = useState<string | null>(null);
  const [selectedTranslation, setSelectedTranslation] = useState<string>(
    routeSearch.translation || "web",
  );

  // Search state
  const [queryInput, setQueryInput] = useState(routeSearch.q ?? "");
  const [activeQuery, setActiveQuery] = useState<string>("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [loadingStageIndex, setLoadingStageIndex] = useState(0);
  const [response, setResponse] = useState<DiscoverSearchResponse | null>(null);

  // Result display controls
  const [selectedSubtopic, setSelectedSubtopic] = useState<string>("ALL");
  const [groupedView, setGroupedView] = useState(false);

  // Drawers / modals
  const [chapterTarget, setChapterTarget] = useState<ChapterReaderTarget | null>(null);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [copiedBookmarkId, setCopiedBookmarkId] = useState<string | null>(null);

  const { bookmarks, isBookmarked, toggleBookmark, removeBookmark } = useDiscoverBookmarks();

  // Deduplicate / ignore out-of-order responses
  const requestCounterRef = useRef(0);
  const resultsTopRef = useRef<HTMLDivElement | null>(null);
  const initialQueryRunRef = useRef(false);

  const executeSearch = useCallback(
    async (
      query: string,
      translationId: string,
      targetPage: number,
      options?: { scrollToResults?: boolean; subtopic?: string; syncUrl?: boolean },
    ) => {
      const cleaned = query.trim();
      if (cleaned.length < 2) {
        toast.message("Enter a topic, feeling, or question to search Scripture.");
        return;
      }

      const subtopicValue = options?.subtopic ?? "ALL";
      const reqId = ++requestCounterRef.current;
      setActiveQuery(cleaned);
      setPage(targetPage);
      setSelectedSubtopic(subtopicValue);
      setLoading(true);

      if (options?.syncUrl !== false) {
        void navigate({
          search: { q: cleaned, translation: translationId },
          replace: true,
        });
      }

      try {
        const res = await discoverBibleTopics({
          data: {
            query: cleaned,
            translation: translationId,
            subtopic: subtopicValue === "ALL" ? undefined : subtopicValue,
            page: targetPage,
            pageSize: PAGE_SIZE,
          },
        });
        if (requestCounterRef.current !== reqId) return;
        setResponse(res);
        if (options?.scrollToResults) {
          window.setTimeout(() => {
            resultsTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
          }, 80);
        }
      } catch {
        if (requestCounterRef.current !== reqId) return;
        setResponse({
          ok: false,
          errorCode: "BIBLE_API_UNAVAILABLE",
          errorMessage:
            "Unable to complete your search right now. Please check your connection and try again.",
        });
      } finally {
        if (requestCounterRef.current === reqId) {
          setLoading(false);
        }
      }
    },
    [navigate],
  );

  // Fetch translations dynamically on mount + hydrate preferred translation & URL query
  const loadTranslations = useCallback(async () => {
    setTranslationsLoading(true);
    setTranslationsError(null);
    try {
      const res = await getBibleTranslations();
      if (!res.ok) {
        setTranslationsError(res.errorMessage);
        return;
      }
      setTranslations(res.translations);
      const urlPref = routeSearch.translation;
      const savedPref = readPreferredTranslation();
      const matched =
        (urlPref
          ? res.translations.find((t) => t.id.toLowerCase() === urlPref)
          : undefined) ??
        (savedPref
          ? res.translations.find((t) => t.id.toLowerCase() === savedPref)
          : undefined);
      const resolvedTranslation = matched ? matched.id : res.defaultTranslation;
      setSelectedTranslation(resolvedTranslation);

      if (routeSearch.q && !initialQueryRunRef.current) {
        initialQueryRunRef.current = true;
        setQueryInput(routeSearch.q);
        void executeSearch(routeSearch.q, resolvedTranslation, 1, { syncUrl: false });
      }
    } catch {
      setTranslationsError(
        "Could not connect to the Bible database to load available translations.",
      );
    } finally {
      setTranslationsLoading(false);
    }
  }, [executeSearch, routeSearch.q, routeSearch.translation]);

  useEffect(() => {
    loadTranslations();
  }, [loadTranslations]);

  // Cycle transparent loading progress stages while Gemini + Tuxr API run
  useEffect(() => {
    if (!loading) {
      setLoadingStageIndex(0);
      return;
    }
    const t1 = window.setTimeout(() => setLoadingStageIndex(1), 1600);
    const t2 = window.setTimeout(() => setLoadingStageIndex(2), 3600);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [loading]);

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    executeSearch(queryInput, selectedTranslation, 1, { scrollToResults: true });
  }

  function handleExampleOrTopicSelect(topic: string) {
    setQueryInput(topic);
    executeSearch(topic, selectedTranslation, 1, { scrollToResults: true });
  }

  function handleTranslationChange(nextTranslationId: string) {
    setSelectedTranslation(nextTranslationId);
    writePreferredTranslation(nextTranslationId);
    if (activeQuery) {
      executeSearch(activeQuery, nextTranslationId, 1, { subtopic: selectedSubtopic });
    }
  }

  function handleSubtopicChange(nextSubtopic: string) {
    if (!activeQuery || loading) return;
    executeSearch(activeQuery, selectedTranslation, 1, { subtopic: nextSubtopic });
  }

  function handlePageChange(nextPage: number) {
    if (!activeQuery || loading) return;
    executeSearch(activeQuery, selectedTranslation, nextPage, {
      subtopic: selectedSubtopic,
      scrollToResults: true,
    });
  }

  function handleResetSearch() {
    requestCounterRef.current++;
    setQueryInput("");
    setActiveQuery("");
    setResponse(null);
    setPage(1);
    setSelectedSubtopic("ALL");
    setLoading(false);
    void navigate({ search: {}, replace: true });
  }

  function handleToggleBookmark(item: DiscoverPassageItem) {
    const nowSaved = toggleBookmark(item);
    toast.success(
      nowSaved
        ? `Bookmarked ${item.reference} (${item.translationId.toUpperCase()})`
        : `Removed ${item.reference} from bookmarks`,
    );
  }

  async function handleCopyBookmark(
    id: string,
    reference: string,
    text: string,
    translationId: string,
  ) {
    try {
      await navigator.clipboard.writeText(
        `"${text}" — ${reference} (${translationId.toUpperCase()})`,
      );
      setCopiedBookmarkId(id);
      toast.success(`Copied ${reference}`);
      window.setTimeout(() => setCopiedBookmarkId(null), 1600);
    } catch {
      toast.error("Could not copy passage.");
    }
  }

  const currentTranslationMeta = useMemo(
    () => translations.find((t) => t.id === selectedTranslation),
    [translations, selectedTranslation],
  );

  const visibleItems = useMemo(() => {
    if (!response || !response.ok) return [];
    return response.items;
  }, [response]);

  const groupedItems = useMemo(() => {
    const groups = new Map<string, DiscoverPassageItem[]>();
    for (const item of visibleItems) {
      const key = item.subtopic || "Related Passages";
      const list = groups.get(key) ?? [];
      list.push(item);
      groups.set(key, list);
    }
    return Array.from(groups.entries());
  }, [visibleItems]);

  const totalPages = response?.ok ? Math.max(1, Math.ceil(response.total / response.pageSize)) : 1;
  const rangeStart =
    response?.ok && response.items.length > 0 ? (response.page - 1) * response.pageSize + 1 : 0;
  const rangeEnd = response?.ok ? rangeStart + response.items.length - 1 : 0;

  return (
    <div className="min-h-screen bg-gradient-hero">
      <div className="mx-auto max-w-4xl px-4 pb-20 pt-8 sm:px-6 md:pt-12 lg:px-8">
        {/* Top editorial utility bar */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
            <Compass className="h-3.5 w-3.5 text-primary" />
            <span>Bible Topic Discovery</span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Dynamic translation selector */}
            <div className="flex items-center gap-2">
              <label
                htmlFor="discover-translation-select"
                className="sr-only sm:not-sr-only sm:text-xs sm:text-muted-foreground"
              >
                Translation
              </label>
              {translationsLoading ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-card/80 px-3 py-1.5 text-xs text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Loading translations…
                </span>
              ) : translations.length > 0 ? (
                <select
                  id="discover-translation-select"
                  value={selectedTranslation}
                  onChange={(e) => handleTranslationChange(e.target.value)}
                  disabled={loading}
                  aria-label="Bible translation"
                  className="rounded-full border border-border/80 bg-card/90 px-3.5 py-1.5 text-xs font-medium text-foreground shadow-2xs backdrop-blur-sm transition hover:border-primary/40 focus:border-primary focus:outline-none disabled:opacity-60"
                >
                  {translations.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.id.toUpperCase()} — {t.name}
                    </option>
                  ))}
                </select>
              ) : (
                <button
                  type="button"
                  onClick={loadTranslations}
                  className="inline-flex items-center gap-1.5 rounded-full border border-destructive/30 bg-destructive/5 px-3 py-1.5 text-xs font-medium text-destructive"
                >
                  <RefreshCw className="h-3 w-3" />
                  Retry translations
                </button>
              )}
            </div>

            {/* Saved bookmarks button */}
            <button
              type="button"
              onClick={() => setBookmarksOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-card/90 px-3.5 py-1.5 text-xs font-medium text-foreground shadow-2xs backdrop-blur-sm transition hover:border-primary/40 hover:bg-secondary/60"
            >
              <Bookmark className="h-3.5 w-3.5 text-primary" />
              <span>Saved</span>
              {bookmarks.length > 0 && (
                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                  ({bookmarks.length})
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Translations load error notice */}
        {translationsError && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-xs text-destructive">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {translationsError}
            </span>
            <button
              type="button"
              onClick={loadTranslations}
              className="rounded-full border border-destructive/30 bg-background px-3 py-1 font-medium text-destructive hover:bg-destructive/10"
            >
              Try again
            </button>
          </div>
        )}

        {/* Editorial Masthead & Natural-Language Search Composer */}
        <section className="mt-8 sm:mt-10">
          <h1 className="max-w-2xl font-display text-3xl font-medium tracking-tight text-foreground sm:text-4xl text-balance">
            Search Scripture by what you are walking through
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            Enter a topic, emotion, life situation, or personal question in your own words. Every
            verse is retrieved verbatim from the Tuxr Bible API
            {currentTranslationMeta
              ? ` in the ${currentTranslationMeta.name} (${currentTranslationMeta.id.toUpperCase()})`
              : ""}
            , with AI-assisted relevance notes kept clearly separate from Scripture.
          </p>

          <form onSubmit={handleFormSubmit} className="mt-6">
            <div className="rounded-3xl border border-border/90 bg-card/90 p-2.5 shadow-soft backdrop-blur-md transition focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/15">
              <div className="flex items-start gap-3 px-3 pt-2">
                <Search className="mt-1 h-5 w-5 shrink-0 text-muted-foreground" />
                <textarea
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      executeSearch(queryInput, selectedTranslation, 1, {
                        scrollToResults: true,
                      });
                    }
                  }}
                  rows={2}
                  maxLength={500}
                  aria-label="Search the Bible by topic, emotion, or question"
                  placeholder="Try “Losing someone you love”, “Anxiety and overthinking”, or “How do I forgive someone who deeply hurt me?”"
                  className="w-full resize-none bg-transparent text-base leading-relaxed text-foreground placeholder:text-muted-foreground/75 focus:outline-none"
                />
                {queryInput && (
                  <button
                    type="button"
                    onClick={handleResetSearch}
                    aria-label="Clear search"
                    className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border/50 px-3 pt-2.5 pb-1">
                <p className="text-xs text-muted-foreground">
                  Press Enter to search · Full sentences and personal questions welcome
                </p>
                <button
                  type="submit"
                  disabled={loading || queryInput.trim().length < 2}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-cta px-5 py-2 text-sm font-medium text-primary-foreground shadow-soft transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Searching…
                    </>
                  ) : (
                    <>
                      Discover Scripture
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </section>

        {/* Curated example topics (prominent before first search, compact toggleable after) */}
        {!activeQuery && !loading && (
          <section className="mt-10" aria-labelledby="example-topics-heading">
            <div className="flex items-baseline justify-between gap-4">
              <h2
                id="example-topics-heading"
                className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground"
              >
                Explore topics &amp; seasons of life
              </h2>
              <span className="text-xs text-muted-foreground">Click any topic to begin</span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {EXAMPLE_TOPICS.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => handleExampleOrTopicSelect(topic)}
                  className="group flex items-center justify-between gap-3 rounded-2xl border border-border/75 bg-card/75 px-4 py-3.5 text-left text-sm font-medium text-foreground shadow-2xs transition hover:border-primary/40 hover:bg-card hover:text-primary"
                >
                  <span className="leading-snug">{topic}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60 transition group-hover:translate-x-0.5 group-hover:text-primary" />
                </button>
              ))}
            </div>

            <div className="mt-10 rounded-3xl border border-border/70 bg-card/55 p-6">
              <h3 className="text-sm font-medium text-foreground">
                How Bible Topic Discovery works
              </h3>
              <ol className="mt-3 grid grid-cols-1 gap-4 text-xs leading-relaxed text-muted-foreground sm:grid-cols-3">
                <li>
                  <span className="block font-medium text-foreground">
                    1. Understands your question
                  </span>
                  Interprets themes, emotions, and biblical concepts behind natural-language
                  searches.
                </li>
                <li>
                  <span className="block font-medium text-foreground">
                    2. Verifies real Scripture
                  </span>
                  Retrieves and validates every passage verbatim from the Tuxr Bible API in your
                  selected translation.
                </li>
                <li>
                  <span className="block font-medium text-foreground">
                    3. Ranks &amp; explains relevance
                  </span>
                  Organizes verified passages by subtopic with clearly labeled AI study notes.
                </li>
              </ol>
            </div>
          </section>
        )}

        {/* Anchor for scrolling cleanly to results */}
        <div ref={resultsTopRef} className="scroll-mt-6" />

        {/* Loading State while Gemini interprets & Tuxr API validates */}
        {loading && (
          <section className="mt-8 space-y-5" aria-live="polite" aria-busy="true">
            <div className="rounded-3xl border border-border/80 bg-card/85 p-6 shadow-soft backdrop-blur-sm">
              <div className="flex items-start gap-3.5">
                <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-primary" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">
                    Exploring Scripture for “{activeQuery}”
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {LOADING_STAGES[loadingStageIndex]}
                  </p>
                  <div className="mt-3 flex items-center gap-2">
                    {LOADING_STAGES.map((_, idx) => (
                      <span
                        key={idx}
                        className={cn(
                          "h-1 flex-1 rounded-full transition-colors",
                          idx <= loadingStageIndex ? "bg-primary" : "bg-border",
                        )}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {[0, 1, 2].map((skeleton) => (
              <div
                key={skeleton}
                className="animate-pulse rounded-3xl border border-border/60 bg-card/65 p-6"
              >
                <div className="h-5 w-44 rounded-lg bg-secondary" />
                <div className="mt-4 space-y-2.5">
                  <div className="h-4 w-full rounded bg-secondary/80" />
                  <div className="h-4 w-11/12 rounded bg-secondary/80" />
                  <div className="h-4 w-3/4 rounded bg-secondary/80" />
                </div>
                <div className="mt-5 h-16 w-full rounded-2xl bg-secondary/50" />
              </div>
            ))}
          </section>
        )}

        {/* Error State (Rate limits, Bible API outages, Gemini unavailable / auth issues) */}
        {!loading && response && !response.ok && (
          <section className="mt-8" role="alert">
            <div className="rounded-3xl border border-destructive/25 bg-card/90 p-6 shadow-soft sm:p-8">
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                  <AlertCircle className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-lg font-medium text-foreground">
                    {response.errorCode === "RATE_LIMITED" ||
                    response.errorCode === "AI_RATE_LIMITED"
                      ? "Temporarily rate-limited"
                      : response.errorCode === "AI_NOT_CONFIGURED" ||
                          response.errorCode === "AI_AUTH_FAILED"
                        ? "AI topic search is not available right now"
                        : "Could not complete this Scripture search"}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    {response.errorMessage}
                  </p>
                  {response.retryAfterSeconds && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Suggested wait time: about {response.retryAfterSeconds} seconds.
                    </p>
                  )}
                  <div className="mt-5 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => executeSearch(activeQuery, selectedTranslation, page)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-medium text-primary-foreground transition hover:opacity-95"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Try again
                    </button>
                    <button
                      type="button"
                      onClick={handleResetSearch}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-4 py-2 text-xs font-medium text-foreground transition hover:bg-secondary"
                    >
                      Back to topics
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Successful Results View */}
        {!loading && response?.ok && (
          <section className="mt-8 space-y-6">
            {/* Topic Overview Card */}
            <div className="rounded-3xl border border-border/80 bg-card/85 p-6 shadow-soft backdrop-blur-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 font-medium uppercase tracking-[0.14em] text-primary">
                      <Sparkles className="h-3 w-3" />
                      AI topic overview
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {response.translation.name} ({response.translation.id.toUpperCase()})
                    </span>
                  </div>
                  <h2 className="mt-1.5 font-display text-2xl font-medium tracking-tight text-foreground">
                    {response.analysis.mainTopic}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-foreground/85">
                    {response.analysis.topicSummary}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleResetSearch}
                  className="shrink-0 rounded-full border border-border/80 bg-background/80 px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                >
                  New topic
                </button>
              </div>

              {/* Clickable related biblical themes */}
              {response.analysis.relatedThemes.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-4">
                  <span className="mr-1 text-xs text-muted-foreground">Related themes:</span>
                  {response.analysis.relatedThemes.map((theme) => (
                    <button
                      key={theme}
                      type="button"
                      onClick={() => handleExampleOrTopicSelect(theme)}
                      className="rounded-lg border border-border/75 bg-background/80 px-2.5 py-1 text-xs font-medium text-foreground/80 transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
                    >
                      {theme}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Empty State when no verified passages matched */}
            {response.items.length === 0 ? (
              <div className="rounded-3xl border border-border/80 bg-card/85 p-8 text-center shadow-soft">
                <BookOpen className="mx-auto h-7 w-7 text-muted-foreground/70" />
                <h3 className="mt-3 font-display text-lg font-medium text-foreground">
                  No verified passages matched this query
                </h3>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
                  {response.emptyReason ??
                    `No verified passages in ${response.translation.name} closely matched "${response.query}".`}
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                  {EXAMPLE_TOPICS.slice(0, 4).map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => handleExampleOrTopicSelect(topic)}
                      className="rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium text-foreground transition hover:border-primary/40 hover:text-primary"
                    >
                      {topic}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {/* Results toolbar: verified count, subtopic filter, group toggle */}
                <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                  <p className="text-xs text-muted-foreground">
                    Showing{" "}
                    <span className="font-medium text-foreground">
                      {rangeStart}–{rangeEnd}
                    </span>{" "}
                    of <span className="font-medium text-foreground">{response.total}</span>{" "}
                    verified passages in{" "}
                    <span className="font-medium text-foreground">
                      {response.translation.id.toUpperCase()}
                    </span>
                  </p>

                  {response.subtopics.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setGroupedView((v) => !v)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition",
                        groupedView
                          ? "border-primary/40 bg-primary/10 text-primary"
                          : "border-border/80 bg-card/80 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Layers className="h-3.5 w-3.5" />
                      {groupedView ? "Grouped by subtopic" : "Group by subtopic"}
                    </button>
                  )}
                </div>

                {/* Subtopic filter tabs */}
                {response.subtopics.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5 px-1">
                    <button
                      type="button"
                      onClick={() => handleSubtopicChange("ALL")}
                      className={cn(
                        "rounded-full px-3 py-1 text-xs font-medium transition",
                        selectedSubtopic === "ALL"
                          ? "bg-foreground text-background"
                          : "border border-border/75 bg-card/75 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      All subtopics ({response.verifiedPassagesTotal})
                    </button>
                    {response.subtopics.map((sub) => (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => handleSubtopicChange(sub)}
                        className={cn(
                          "rounded-full px-3 py-1 text-xs font-medium transition",
                          selectedSubtopic === sub
                            ? "bg-foreground text-background"
                            : "border border-border/75 bg-card/75 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {sub}
                        {response.subtopicCounts[sub] ? ` (${response.subtopicCounts[sub]})` : ""}
                      </button>
                    ))}
                  </div>
                )}

                {/* Passage list (flat ranked or grouped by subtopic) */}
                {groupedView ? (
                  <div className="space-y-8">
                    {groupedItems.map(([subtopic, group]) => (
                      <div key={subtopic} className="space-y-4">
                        <div className="flex items-center gap-3 px-1">
                          <h3 className="font-display text-sm font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                            {subtopic}
                          </h3>
                          <div className="h-px flex-1 bg-border/70" />
                        </div>
                        <div className="space-y-4">
                          {group.map((item) => (
                            <PassageResultCard
                              key={item.id}
                              item={item}
                              isBookmarked={isBookmarked(item.id)}
                              onToggleBookmark={handleToggleBookmark}
                              onOpenChapter={setChapterTarget}
                              onSelectTopic={handleExampleOrTopicSelect}
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {visibleItems.map((item) => (
                      <PassageResultCard
                        key={item.id}
                        item={item}
                        isBookmarked={isBookmarked(item.id)}
                        onToggleBookmark={handleToggleBookmark}
                        onOpenChapter={setChapterTarget}
                        onSelectTopic={handleExampleOrTopicSelect}
                      />
                    ))}
                  </div>
                )}

                {/* Pagination Controls */}
                {totalPages > 1 && (
                  <nav
                    aria-label="Search results pagination"
                    className="flex items-center justify-between gap-4 rounded-2xl border border-border/75 bg-card/80 px-5 py-3.5"
                  >
                    <button
                      type="button"
                      disabled={response.page <= 1 || loading}
                      onClick={() => handlePageChange(response.page - 1)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium text-foreground transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Previous
                    </button>

                    <span className="text-xs text-muted-foreground">
                      Page <span className="font-medium text-foreground">{response.page}</span> of{" "}
                      <span className="font-medium text-foreground">{totalPages}</span>
                    </span>

                    <button
                      type="button"
                      disabled={!response.hasMore || loading}
                      onClick={() => handlePageChange(response.page + 1)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium text-foreground transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Next
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </nav>
                )}

                {/* Further Study Prompts */}
                {response.analysis.relatedExplorations.length > 0 && (
                  <div className="rounded-3xl border border-border/75 bg-card/70 p-6">
                    <h3 className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                      Continue studying
                    </h3>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {response.analysis.relatedExplorations.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => handleExampleOrTopicSelect(prompt)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-background/85 px-3.5 py-2 text-xs font-medium text-foreground transition hover:border-primary/40 hover:text-primary"
                        >
                          <span>{prompt}</span>
                          <ArrowRight className="h-3 w-3 text-muted-foreground" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </div>

      {/* Full Chapter Reader Dialog */}
      <ChapterReaderDrawer
        target={chapterTarget}
        translationId={selectedTranslation}
        translations={translations}
        onClose={() => setChapterTarget(null)}
        onTranslationChange={handleTranslationChange}
      />

      {/* Saved Bookmarks Dialog */}
      <Dialog open={bookmarksOpen} onOpenChange={setBookmarksOpen}>
        <DialogContent className="flex max-h-[85vh] w-full max-w-xl flex-col gap-0 overflow-hidden rounded-3xl border border-border/80 bg-background p-0 shadow-2xl">
          <DialogHeader className="border-b border-border/70 px-6 py-5 pr-12 text-left">
            <DialogTitle className="font-display text-xl font-medium">
              Bookmarked Scripture
            </DialogTitle>
            <DialogDescription className="mt-1 text-xs text-muted-foreground">
              Passages you saved from Bible Topic Discovery on this device.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-6 py-5">
            {bookmarks.length === 0 ? (
              <div className="py-12 text-center">
                <Bookmark className="mx-auto h-7 w-7 text-muted-foreground/60" />
                <p className="mt-3 text-sm font-medium text-foreground">No saved passages yet</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Use the Bookmark button on any search result to keep passages close at hand.
                </p>
              </div>
            ) : (
              <ul className="space-y-4">
                {bookmarks.map((bm) => (
                  <li key={bm.id} className="rounded-2xl border border-border/75 bg-card/80 p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-display text-base font-medium text-foreground">
                        {bm.reference}{" "}
                        <span className="text-xs font-normal text-muted-foreground">
                          · {bm.translationName} ({bm.translationId.toUpperCase()})
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => removeBookmark(bm.id)}
                        aria-label={`Remove ${bm.reference} bookmark`}
                        className="rounded-full p-1 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-foreground/90">{bm.text}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setBookmarksOpen(false);
                          setChapterTarget({
                            book: bm.book,
                            bookName: bm.bookName,
                            chapter: bm.chapter,
                            highlightStartVerse: bm.startVerse,
                            highlightEndVerse: bm.endVerse,
                            translationId: bm.translationId,
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary hover:bg-primary/15"
                      >
                        <BookOpen className="h-3 w-3" />
                        Read chapter
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyBookmark(bm.id, bm.reference, bm.text, bm.translationId)
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-foreground hover:bg-secondary"
                      >
                        {copiedBookmarkId === bm.id ? (
                          <Check className="h-3 w-3 text-success" />
                        ) : (
                          <Copy className="h-3 w-3 text-muted-foreground" />
                        )}
                        {copiedBookmarkId === bm.id ? "Copied" : "Copy"}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
