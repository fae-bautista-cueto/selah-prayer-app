import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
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
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useAppLanguage } from "@/hooks/use-app-language";
import { generateGuidance } from "@/lib/guidance.functions";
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
import {
  consumeTrialAction,
  trialAlreadyCounted,
  trialExhausted,
  trialRemaining,
  TRIAL_LIMIT,
} from "@/lib/trial";
import { PassageResultCard } from "@/components/discover/PassageResultCard";
import {
  ChapterReaderDrawer,
  type ChapterReaderTarget,
} from "@/components/discover/ChapterReaderDrawer";
import {
  BibleVersionPickerButton,
  BibleVersionSheet,
} from "@/components/bible/BibleVersionSheet";
import { SoftSignupModal } from "@/components/SoftSignupModal";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type TruthSearchParams = {
  q?: string;
  translation?: string;
};

export const Route = createFileRoute("/truth")({
  validateSearch: (search: Record<string, unknown>): TruthSearchParams => ({
    q: typeof search.q === "string" && search.q.trim() ? search.q.trim() : undefined,
    translation:
      typeof search.translation === "string" && search.translation.trim()
        ? search.translation.trim().toLowerCase()
        : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Truth — Selah" },
      {
        name: "description",
        content:
          "Search your struggle, emotion, or question and find verbatim Scripture across Bible versions.",
      },
    ],
  }),
  component: TruthPage,
});

const EMOTION_CHIPS = ["Anxiety", "Fear", "Grief", "Anger", "Lust", "Confusion"] as const;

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
  "Understanding what you shared and identifying biblical themes…",
  "Gathering Scripture passages…",
  "Organizing relevant passages and study notes…",
];

function TruthPage() {
  const { user } = useAuth();
  const { lang, t } = useAppLanguage();
  const navigate = Route.useNavigate();
  const routeSearch = Route.useSearch();
  const generate = useServerFn(generateGuidance);

  // Translations loaded dynamically via GET /v1/translations (never hardcoded).
  const [translations, setTranslations] = useState<DiscoverTranslation[]>([]);
  const [translationsLoading, setTranslationsLoading] = useState(true);
  const [translationsError, setTranslationsError] = useState<string | null>(null);
  const [selectedTranslation, setSelectedTranslation] = useState<string>(
    routeSearch.translation || "web",
  );
  const [versionSheetOpen, setVersionSheetOpen] = useState(false);

  // Search & emotion state
  const [queryInput, setQueryInput] = useState(routeSearch.q ?? "");
  const [emotion, setEmotion] = useState<string | null>(null);
  const [activeQuery, setActiveQuery] = useState<string>("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [loadingStageIndex, setLoadingStageIndex] = useState(0);
  const [response, setResponse] = useState<DiscoverSearchResponse | null>(null);

  // Result display controls
  const [selectedSubtopic, setSelectedSubtopic] = useState<string>("ALL");
  const [groupedView, setGroupedView] = useState(false);

  // Deeper context, guest trial, drawers & modals
  const [divingId, setDivingId] = useState<string | null>(null);
  const [signupOpen, setSignupOpen] = useState(false);
  const [signupForced, setSignupForced] = useState(false);
  const [remaining, setRemaining] = useState<number>(TRIAL_LIMIT);
  const [showTour, setShowTour] = useState(false);
  const [chapterTarget, setChapterTarget] = useState<ChapterReaderTarget | null>(null);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [copiedBookmarkId, setCopiedBookmarkId] = useState<string | null>(null);

  const { bookmarks, isBookmarked, toggleBookmark, removeBookmark } = useDiscoverBookmarks();

  const requestCounterRef = useRef(0);
  const resultsTopRef = useRef<HTMLDivElement | null>(null);
  const initialQueryRunRef = useRef(false);
  const initialRouteSearchRef = useRef(routeSearch);
  const executeSearchRef = useRef<typeof executeSearch | null>(null);

  useEffect(() => {
    setRemaining(trialRemaining());
    if (typeof window !== "undefined" && !localStorage.getItem("selah:tour-truth")) {
      setShowTour(true);
    }
  }, []);

  const { data: profileIdentity } = useQuery({
    queryKey: ["profile-identity", user?.id, user?.provider],
    enabled: Boolean(user?.id),
    staleTime: 60_000,
    queryFn: async () => {
      if (!user?.id) return null;
      if (user.provider === "firebase") {
        const { getFirebaseUserProfile } = await import("@/integrations/firebase/client");
        const fbProfile = await getFirebaseUserProfile(user.id).catch(() => null);
        return {
          name: fbProfile?.displayName || user.displayName || user.email?.split("@")[0] || null,
          avatar: fbProfile?.photoUrl || user.avatarUrl || null,
        };
      }
      const { data: row } = await supabase
        .from("profiles")
        .select("display_name, avatar_url")
        .eq("id", user.id)
        .maybeSingle();
      return {
        name: (row?.display_name as string | null) ?? (user.email?.split("@")[0] ?? null),
        avatar: (row?.avatar_url as string | null) ?? null,
      };
    },
  });
  const greetName = user ? (profileIdentity?.name ?? user.displayName ?? user.email?.split("@")[0] ?? null) : null;

  const dismissTour = useCallback(() => {
    setShowTour(false);
    if (typeof window !== "undefined") localStorage.setItem("selah:tour-truth", "1");
  }, []);

  /** Blocks a new search when a guest has used all free trials (translation switches, pagination, and reading stay free). */
  const canStartSearch = useCallback(
    (cleanedQuery: string): boolean => {
      if (user) return true;
      const key = `search:${cleanedQuery.toLowerCase()}`;
      if (!trialExhausted() || trialAlreadyCounted(key)) return true;
      setSignupForced(true);
      setSignupOpen(true);
      return false;
    },
    [user],
  );

  const executeSearch = useCallback(
    async (
      query: string,
      translationId: string,
      targetPage: number,
      options?: {
        scrollToResults?: boolean;
        subtopic?: string;
        syncUrl?: boolean;
        countTrial?: boolean;
      },
    ) => {
      const cleaned = query.trim();
      if (cleaned.length < 2) {
        toast.message("Enter a struggle, feeling, or question to find Scripture.");
        return;
      }

      const shouldCountTrial = options?.countTrial !== false;
      if (shouldCountTrial && !canStartSearch(cleaned)) {
        return;
      }

      dismissTour();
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
            uiLanguage: lang,
            subtopic: subtopicValue === "ALL" ? undefined : subtopicValue,
            page: targetPage,
            pageSize: PAGE_SIZE,
          },
        });
        if (requestCounterRef.current !== reqId) return;
        setResponse(res);

        if (res.ok && !user && shouldCountTrial) {
          const { remaining: nextRemaining } = consumeTrialAction(
            `search:${cleaned.toLowerCase()}`,
          );
          setRemaining(nextRemaining);
        }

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
    [canStartSearch, dismissTour, lang, navigate, user],
  );

  executeSearchRef.current = executeSearch;

  // Dynamically load available Bible versions once on mount (never re-trigger on search/user updates).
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
      const urlPref = initialRouteSearchRef.current.translation;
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

      const initialQuery = initialRouteSearchRef.current.q;
      if (initialQuery && !initialQueryRunRef.current) {
        initialQueryRunRef.current = true;
        setQueryInput(initialQuery);
        const matchingChip = EMOTION_CHIPS.find(
          (c) => c.toLowerCase() === initialQuery.toLowerCase(),
        );
        if (matchingChip) setEmotion(matchingChip);
        void executeSearchRef.current?.(initialQuery, resolvedTranslation, 1, { syncUrl: false });
      }
    } catch {
      setTranslationsError("Could not load available Bible versions right now.");
    } finally {
      setTranslationsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTranslations();
  }, [loadTranslations]);

  // Keep Truth's selected Bible version synchronized when user switches App Language or Bible Reader version
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (typeof detail === "string" && detail) {
        setSelectedTranslation(detail.toLowerCase());
      }
    };
    window.addEventListener("selah:translation-changed", onSync);
    return () => window.removeEventListener("selah:translation-changed", onSync);
  }, []);

  // Cycle loading stages while Gemini + Bible API run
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

  function composeSearchQuery(rawText: string, activeEmotion: string | null): string {
    const trimmed = rawText.trim();
    if (!trimmed) return activeEmotion ?? "";
    if (!activeEmotion) return trimmed;
    if (trimmed.toLowerCase().includes(activeEmotion.toLowerCase())) return trimmed;
    return `${trimmed} (${activeEmotion})`;
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    const effective = composeSearchQuery(queryInput, emotion);
    if (!effective) return;
    void executeSearch(effective, selectedTranslation, 1, { scrollToResults: true });
  }

  function handleToggleEmotion(chip: string) {
    const next = emotion === chip ? null : chip;
    setEmotion(next);
    const trimmed = queryInput.trim();
    if (next) {
      // If input was empty or previously set to another emotion chip, replace it cleanly
      const wasChip = EMOTION_CHIPS.some((c) => c.toLowerCase() === trimmed.toLowerCase());
      const nextInput = !trimmed || wasChip ? next : trimmed;
      if (!trimmed || wasChip) setQueryInput(next);
      const effective = composeSearchQuery(nextInput, next);
      void executeSearch(effective, selectedTranslation, 1, { scrollToResults: true });
    } else if (trimmed && !EMOTION_CHIPS.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      void executeSearch(trimmed, selectedTranslation, 1, { scrollToResults: true });
    } else {
      setQueryInput("");
    }
  }

  function handleTopicSelect(topic: string) {
    const matchingChip = EMOTION_CHIPS.find((c) => c.toLowerCase() === topic.toLowerCase()) ?? null;
    setEmotion(matchingChip);
    setQueryInput(topic);
    void executeSearch(topic, selectedTranslation, 1, { scrollToResults: true });
  }

  function handleTranslationChange(nextTranslationId: string) {
    setSelectedTranslation(nextTranslationId);
    writePreferredTranslation(nextTranslationId);
    if (activeQuery) {
      void executeSearch(activeQuery, nextTranslationId, 1, {
        subtopic: selectedSubtopic,
        countTrial: false,
      });
    }
  }

  function handleSubtopicChange(nextSubtopic: string) {
    if (!activeQuery || loading) return;
    void executeSearch(activeQuery, selectedTranslation, 1, {
      subtopic: nextSubtopic,
      countTrial: false,
    });
  }

  function handlePageChange(nextPage: number) {
    if (!activeQuery || loading) return;
    void executeSearch(activeQuery, selectedTranslation, nextPage, {
      subtopic: selectedSubtopic,
      scrollToResults: true,
      countTrial: false,
    });
  }

  function handleResetSearch() {
    requestCounterRef.current++;
    setQueryInput("");
    setEmotion(null);
    setActiveQuery("");
    setResponse(null);
    setPage(1);
    setSelectedSubtopic("ALL");
    setLoading(false);
    void navigate({ search: {}, replace: true });
  }

  async function handleGoDeeper(item: DiscoverPassageItem) {
    if (!user) {
      setSignupForced(false);
      setSignupOpen(true);
      return;
    }
    setDivingId(item.id);
    try {
      const { sessionId } = await generate({
        data: {
          input: activeQuery || queryInput.trim() || item.reference,
          category: emotion ?? undefined,
          reference: item.reference,
          verseText: item.text,
          translation: item.translationId,
        },
      });
      void navigate({ to: "/truth/$sessionId", params: { sessionId } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't open historical context.");
      setDivingId(null);
    }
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
  const canSubmit = !loading && (queryInput.trim().length >= 2 || Boolean(emotion));

  return (
    <div className="min-h-screen bg-gradient-hero">
      <div className="mx-auto max-w-4xl px-4 pb-10 pt-5 sm:px-6 sm:pt-8 md:pb-20 md:pt-12 lg:px-8 animate-fade-in">
        {/* Top utility bar: Truth Layer identity + Translation selector + Bookmarks */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="inline-flex w-fit items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-truth">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> {t.truth.eyebrow}
          </p>

          <div className="flex w-full items-center gap-2 sm:w-auto min-w-0">
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-initial">
              <span className="sr-only sm:not-sr-only sm:whitespace-nowrap sm:text-xs sm:text-muted-foreground">
                {t.truth.bibleVersion}
              </span>
              {translations.length > 0 ? (
                <BibleVersionPickerButton
                  translations={translations}
                  selectedId={selectedTranslation}
                  disabled={loading}
                  onClick={() => setVersionSheetOpen(true)}
                  className="flex-1 sm:flex-initial sm:max-w-[17rem]"
                />
              ) : translationsLoading ? (
                <span className="inline-flex min-h-10 flex-1 items-center gap-1.5 rounded-full border border-border/80 bg-card/80 px-3.5 py-2 text-xs text-muted-foreground sm:flex-initial">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {t.truth.loadingVersions}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={loadTranslations}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-destructive/30 bg-destructive/5 px-3.5 py-2 text-xs font-medium text-destructive"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {t.truth.retryVersions}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setBookmarksOpen(true)}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-border/80 bg-card/90 px-3.5 py-2 text-xs font-medium text-foreground shadow-2xs backdrop-blur-sm transition hover:border-primary/40 hover:bg-secondary/60"
            >
              <Bookmark className="h-3.5 w-3.5 text-primary" />
              <span>{t.truth.saved}</span>
              {bookmarks.length > 0 && (
                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                  ({bookmarks.length})
                </span>
              )}
            </button>
          </div>
        </div>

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

        {/* Header & Natural-Language Truth Search Composer */}
        <header className="mt-6 space-y-2 sm:mt-8">
          {greetName && (
            <p className="text-xs text-muted-foreground sm:text-sm">
              {t.nav.hello}{" "}
              <span className="font-medium text-foreground">{greetName.split(" ")[0]}</span>.
            </p>
          )}
          <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-[28px] md:text-[32px] md:leading-[1.18]">
            {t.truth.heading}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground text-pretty">
            {t.truth.subtitle}
          </p>

          {!user && (
            <div className="space-y-1 pt-1">
              <p className="text-xs text-muted-foreground tabular-nums">
                {remaining > 0 ? (
                  <>
                    <span className="font-semibold text-foreground">
                      {remaining} of {TRIAL_LIMIT}
                    </span>{" "}
                    free searches left
                  </>
                ) : (
                  <span className="font-semibold text-foreground">
                    You&apos;ve used all {TRIAL_LIMIT} free searches
                  </span>
                )}
              </p>
              <p className="text-xs text-muted-foreground/80">
                One new search counts as one use. Switching Bible versions, reading full chapters,
                and bookmarking are always free.
              </p>
            </div>
          )}
        </header>

        <form onSubmit={handleFormSubmit} className="mt-6">
          <div className="selah-card selah-glow rounded-3xl p-2 sm:p-2.5 transition focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/15">
            <div className="flex items-start gap-2.5 px-2.5 pt-2 sm:gap-3 sm:px-3">
              <Search className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
              <textarea
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    const effective = composeSearchQuery(queryInput, emotion);
                    if (effective) {
                      void executeSearch(effective, selectedTranslation, 1, {
                        scrollToResults: true,
                      });
                    }
                  }
                }}
                rows={3}
                maxLength={500}
                aria-label="Share what you are going through or ask a biblical question"
                placeholder={t.truth.placeholder}
                className="w-full min-w-0 resize-none bg-transparent text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/75 focus:outline-none"
              />
              {(queryInput || activeQuery) && (
                <button
                  type="button"
                  onClick={handleResetSearch}
                  aria-label="Clear search"
                  className="-mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="mt-2 flex flex-col gap-2.5 border-t border-border/50 px-2.5 pt-2.5 pb-1 sm:flex-row sm:items-center sm:justify-between sm:px-3">
              <p className="text-xs text-muted-foreground">{t.truth.composerHint}</p>
              <button
                type="submit"
                aria-label={t.truth.findTruth}
                disabled={!canSubmit}
                className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-1.5 rounded-full bg-gradient-cta px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-soft transition hover:opacity-95 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {t.truth.searching}
                  </>
                ) : (
                  <>
                    <span>{t.truth.findTruth}</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        </form>

        {showTour && !user && !activeQuery && (
          <p className="mt-3 text-center text-xs text-muted-foreground animate-fade-in">
            Type what's on your heart, or tap a feeling below. You have {remaining} free searches.
          </p>
        )}

        {/* Quick emotion chips */}
        <div className="mt-5 flex flex-wrap gap-2">
          {EMOTION_CHIPS.map((c, idx) => {
            const label = t.truth.emotions[idx] ?? c;
            const active = emotion === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => handleToggleEmotion(c)}
                aria-pressed={active}
                className={cn(
                  "inline-flex min-h-9 items-center rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors active:scale-[0.97]",
                  active
                    ? "border-transparent bg-gradient-cta text-primary-foreground shadow-soft"
                    : "border-border bg-card text-foreground hover:border-primary/40",
                )}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Curated seasons & topics before first search */}
        {!activeQuery && !loading && (
          <section className="mt-10" aria-labelledby="truth-topics-heading">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2
                id="truth-topics-heading"
                className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground"
              >
                {t.truth.exploreTitle}
              </h2>
              <span className="text-xs text-muted-foreground">{t.truth.exploreSub}</span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {EXAMPLE_TOPICS.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => handleTopicSelect(topic)}
                  className="group flex items-center justify-between gap-3 rounded-2xl border border-border/75 bg-card/75 px-4 py-3.5 text-left text-sm font-medium text-foreground shadow-2xs transition hover:border-primary/40 hover:bg-card hover:text-primary"
                >
                  <span className="leading-snug">{topic}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60 transition group-hover:translate-x-0.5 group-hover:text-primary" />
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Anchor for scrolling cleanly to results */}
        <div ref={resultsTopRef} className="scroll-mt-6" />

        {/* Loading State while Gemini interprets & Bible API verifies */}
        {loading && (
          <section className="mt-8 space-y-5" aria-live="polite" aria-busy="true">
            <div className="rounded-3xl border border-border/80 bg-card/85 p-6 shadow-soft backdrop-blur-sm">
              <div className="flex items-start gap-3.5">
                <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-primary" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">
                    Searching Scripture for “{activeQuery}”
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

        {/* Error State */}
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
                        ? "Truth search AI is unavailable right now"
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
                      onClick={() =>
                        void executeSearch(activeQuery, selectedTranslation, page, {
                          countTrial: false,
                        })
                      }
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
                      Start over
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Successful Bible API Results View */}
        {!loading && response?.ok && (
          <section className="mt-8 space-y-6">
            {/* Clear exit back to Truth prompts */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleResetSearch}
                className="inline-flex min-h-11 -ml-2 items-center gap-1.5 rounded-xl px-2.5 py-2 text-sm font-medium text-muted-foreground transition hover:bg-secondary/70 hover:text-foreground active:scale-[0.98]"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Back to Truth</span>
              </button>
              <span className="text-xs text-muted-foreground tabular-nums">
                {response.total} {response.total === 1 ? "passage" : "passages"}
              </span>
            </div>

            {/* Topic Overview Card */}
            <div className="rounded-3xl border border-border/80 bg-card/85 p-4 shadow-soft backdrop-blur-sm sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 font-medium uppercase tracking-[0.14em] text-truth">
                      <Sparkles className="h-3 w-3" />
                      {t.truth.topicOverview}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {response.translation.name} ({response.translation.shortName})
                    </span>
                  </div>
                  <h2 className="mt-1.5 font-display text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                    {response.analysis.mainTopic}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-foreground/85">
                    {response.analysis.topicSummary}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleResetSearch}
                  className="inline-flex min-h-10 shrink-0 items-center rounded-full border border-border/80 bg-background/80 px-4 py-2 text-xs font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                >
                  {t.truth.newSearch}
                </button>
              </div>

              {response.analysis.relatedThemes.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/60 pt-4">
                  <span className="mr-1 text-xs text-muted-foreground">
                    {t.truth.relatedThemes}
                  </span>
                  {response.analysis.relatedThemes.map((theme) => (
                    <button
                      key={theme}
                      type="button"
                      onClick={() => handleTopicSelect(theme)}
                      className="inline-flex min-h-9 items-center rounded-xl border border-border/75 bg-background/80 px-3 py-1.5 text-xs font-medium text-foreground/80 transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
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
                      onClick={() => handleTopicSelect(topic)}
                      className="rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium text-foreground transition hover:border-primary/40 hover:text-primary"
                    >
                      {topic}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {/* Results toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                  <p className="text-xs text-muted-foreground">
                    Showing{" "}
                    <span className="font-medium text-foreground">
                      {rangeStart}–{rangeEnd}
                    </span>{" "}
                    of <span className="font-medium text-foreground">{response.total}</span>{" "}
                    verified passages in{" "}
                    <span className="font-medium text-foreground">
                      {response.translation.shortName}
                    </span>
                  </p>

                  {response.subtopics.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setGroupedView((v) => !v)}
                      className={cn(
                        "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition",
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
                  <div className="flex flex-wrap items-center gap-2 px-1">
                    <button
                      type="button"
                      onClick={() => handleSubtopicChange("ALL")}
                      className={cn(
                        "inline-flex min-h-9 items-center rounded-full px-3.5 py-1.5 text-xs font-medium transition",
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
                          "inline-flex min-h-9 items-center rounded-full px-3.5 py-1.5 text-xs font-medium transition",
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

                {/* Passage list */}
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
                              onSelectTopic={handleTopicSelect}
                              onGoDeeper={handleGoDeeper}
                              isDiving={divingId === item.id}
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
                        onSelectTopic={handleTopicSelect}
                        onGoDeeper={handleGoDeeper}
                        isDiving={divingId === item.id}
                      />
                    ))}
                  </div>
                )}

                {/* Pagination */}
                {totalPages > 1 && (
                  <nav
                    aria-label="Search results pagination"
                    className="flex items-center justify-between gap-2 rounded-2xl border border-border/75 bg-card/80 px-3.5 py-3 sm:px-5 sm:py-3.5"
                  >
                    <button
                      type="button"
                      disabled={response.page <= 1 || loading}
                      onClick={() => handlePageChange(response.page - 1)}
                      className="inline-flex min-h-10 items-center gap-1 rounded-full border border-border bg-background px-3.5 py-2 text-xs font-medium text-foreground transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Prev
                    </button>

                    <span className="text-xs text-muted-foreground">
                      Page <span className="font-medium text-foreground">{response.page}</span> of{" "}
                      <span className="font-medium text-foreground">{totalPages}</span>
                    </span>

                    <button
                      type="button"
                      disabled={!response.hasMore || loading}
                      onClick={() => handlePageChange(response.page + 1)}
                      className="inline-flex min-h-10 items-center gap-1 rounded-full border border-border bg-background px-3.5 py-2 text-xs font-medium text-foreground transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Next
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </nav>
                )}

                {/* Continue Studying prompts */}
                {response.analysis.relatedExplorations.length > 0 && (
                  <div className="rounded-3xl border border-border/75 bg-card/70 p-4 sm:p-6">
                    <h3 className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                      Continue studying
                    </h3>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {response.analysis.relatedExplorations.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => handleTopicSelect(prompt)}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border/80 bg-background/85 px-4 py-2 text-xs font-medium text-foreground transition hover:border-primary/40 hover:text-primary"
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
        <DialogContent className="flex max-h-[88dvh] w-[calc(100vw-1rem)] max-w-xl flex-col gap-0 overflow-hidden rounded-2xl border border-border/80 bg-background p-0 shadow-2xl sm:w-full sm:rounded-3xl">
          <DialogHeader className="border-b border-border/70 px-4 py-4 pr-14 text-left sm:px-6 sm:py-5">
            <DialogTitle className="font-display text-xl font-medium">
              Bookmarked Scripture
            </DialogTitle>
            <DialogDescription className="mt-1 text-xs text-muted-foreground">
              Passages you saved from Truth on this device.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-4 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-5">
            {bookmarks.length === 0 ? (
              <div className="py-12 text-center">
                <Bookmark className="mx-auto h-7 w-7 text-muted-foreground/60" />
                <p className="mt-3 text-sm font-medium text-foreground">No saved passages yet</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Use the Bookmark button on any verse to keep passages close at hand.
                </p>
              </div>
            ) : (
              <ul className="space-y-3.5 sm:space-y-4">
                {bookmarks.map((bm) => (
                  <li key={bm.id} className="rounded-2xl border border-border/75 bg-card/80 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <span className="min-w-0 font-display text-base font-medium text-foreground">
                        {bm.reference}{" "}
                        <span className="text-xs font-normal text-muted-foreground">
                          · {bm.translationName} ({bm.translationId.toUpperCase()})
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => removeBookmark(bm.id)}
                        aria-label={`Remove ${bm.reference} bookmark`}
                        className="-mr-1 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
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
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-primary/10 px-3.5 py-2 text-xs font-medium text-primary hover:bg-primary/15"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        Read chapter
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyBookmark(bm.id, bm.reference, bm.text, bm.translationId)
                        }
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-background px-3.5 py-2 text-xs font-medium text-foreground hover:bg-secondary"
                      >
                        {copiedBookmarkId === bm.id ? (
                          <Check className="h-3.5 w-3.5 text-success" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 text-muted-foreground" />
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

      {/* Searchable Bible Version Sheet */}
      <BibleVersionSheet
        open={versionSheetOpen}
        translations={translations}
        selectedId={selectedTranslation}
        onSelect={handleTranslationChange}
        onClose={() => setVersionSheetOpen(false)}
      />

      {/* Guest Soft Signup Modal */}
      <SoftSignupModal
        open={signupOpen}
        onClose={() => setSignupOpen(false)}
        forced={signupForced}
        title={signupForced ? "Create an account to keep going" : undefined}
        reason={
          signupForced
            ? "You've used your free searches. Create a free account to continue searching Scripture, praying, and highlighting verses."
            : "Create a free account to read the full historical context and highlight verses across the Bible."
        }
      />
    </div>
  );
}
