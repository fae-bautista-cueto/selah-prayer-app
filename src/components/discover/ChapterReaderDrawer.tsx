import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Loader2,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  getBibleChapter,
  type DiscoverChapterResponse,
  type DiscoverTranslation,
} from "@/lib/discover.functions";
import { BIBLE_BOOKS } from "@/lib/bible-books";
import {
  BibleVersionPickerButton,
  BibleVersionSheet,
} from "@/components/bible/BibleVersionSheet";
import { useAuth } from "@/hooks/use-auth";
import { useAppLanguage } from "@/hooks/use-app-language";
import { isNavigatorOffline, useOnlineStatus } from "@/hooks/use-online-status";
import {
  getAnyCachedChapterForRef,
  getCachedChapter,
  readChapterFromIndexedDB,
  saveCachedChapter,
  type CachedBibleChapter,
} from "@/lib/offline-cache";
import { cn } from "@/lib/utils";

export type ChapterReaderTarget = {
  book: string;
  bookName: string;
  chapter: number;
  highlightStartVerse?: number;
  highlightEndVerse?: number;
  translationId?: string;
};

type ChapterReaderDrawerProps = {
  target: ChapterReaderTarget | null;
  translationId: string;
  translations: DiscoverTranslation[];
  onClose: () => void;
  onTranslationChange: (translationId: string) => void;
  backLabel?: string;
};

function findMatchingLocalBook(bookName: string) {
  const norm = bookName.trim().toLowerCase();
  return BIBLE_BOOKS.find(
    (b) =>
      b.name.toLowerCase() === norm ||
      (norm === "psalm" && b.slug === "psalms") ||
      (norm === "song of songs" && b.slug === "song-of-solomon"),
  );
}

function cachedToChapterResponse(cached: CachedBibleChapter): DiscoverChapterResponse {
  const localBook = findMatchingLocalBook(cached.bookName);
  return {
    ok: true,
    book: {
      id: cached.bookSlug,
      name: cached.bookName,
      testament: localBook?.testament ?? "OT",
    },
    chapter: cached.chapter,
    translation: {
      id: cached.translationId,
      name: cached.translationName,
      shortName: cached.translationShortName,
      language: "en",
    },
    verses: cached.verses.map((v) => ({ verse: v.verse, text: v.text })),
  };
}

export function ChapterReaderDrawer({
  target,
  translationId,
  translations,
  onClose,
  onTranslationChange,
  backLabel,
}: ChapterReaderDrawerProps) {
  const { user } = useAuth();
  const { t } = useAppLanguage();
  const isOnline = useOnlineStatus();
  const [chapterNum, setChapterNum] = useState<number>(target?.chapter ?? 1);
  const [readerTranslation, setReaderTranslation] = useState<string>(
    target?.translationId ?? translationId,
  );
  const [retryToken, setRetryToken] = useState(0);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DiscoverChapterResponse | null>(null);
  const [copiedVerse, setCopiedVerse] = useState<number | null>(null);
  const [versionSheetOpen, setVersionSheetOpen] = useState(false);
  const highlightedRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (target) {
      setChapterNum(target.chapter);
      setReaderTranslation(target.translationId ?? translationId);
    }
  }, [target, translationId]);

  const localBook = useMemo(
    () => (target ? findMatchingLocalBook(target.bookName) : undefined),
    [target],
  );

  useEffect(() => {
    if (!target) return;
    let cancelled = false;
    setLoading(true);
    setResult(null);

    const bookSlug = localBook?.slug ?? target.book.trim().toLowerCase().replace(/\s+/g, "-");

    const load = async () => {
      const readCached = async (): Promise<DiscoverChapterResponse | null> => {
        const exact =
          getCachedChapter(bookSlug, chapterNum, readerTranslation) ??
          (await readChapterFromIndexedDB(bookSlug, chapterNum, readerTranslation));
        if (exact && exact.verses.length > 0) return cachedToChapterResponse(exact);
        const anyCached = getAnyCachedChapterForRef(bookSlug, chapterNum);
        if (anyCached && anyCached.verses.length > 0) return cachedToChapterResponse(anyCached);
        return null;
      };

      if (isNavigatorOffline()) {
        const cached = await readCached();
        if (!cancelled) {
          setResult(
            cached ?? {
              ok: false,
              errorCode: "OFFLINE",
              errorMessage:
                "This chapter isn't saved offline yet. Open it once while online to read it anytime without signal.",
            },
          );
          setLoading(false);
        }
        return;
      }

      try {
        const res = await getBibleChapter({
          data: {
            book: target.book,
            chapter: chapterNum,
            translation: readerTranslation,
          },
        });
        if (res.ok) {
          saveCachedChapter({
            bookSlug,
            bookName: res.book.name || target.bookName,
            chapter: chapterNum,
            translationId: res.translation.id || readerTranslation,
            translationName: res.translation.name,
            translationShortName: res.translation.shortName,
            verses: res.verses,
          });
        }
        if (!cancelled) setResult(res);
      } catch {
        const cached = await readCached();
        if (!cancelled) {
          setResult(
            cached ?? {
              ok: false,
              errorCode: isNavigatorOffline() ? "OFFLINE" : "UNAVAILABLE",
              errorMessage: isNavigatorOffline()
                ? "This chapter isn't saved offline yet. Open it once while online to read it anytime without signal."
                : "Could not load this chapter right now. Please try again.",
            },
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [target, localBook, chapterNum, readerTranslation, retryToken]);

  // Smoothly scroll the target verse into view once loaded
  useEffect(() => {
    if (!loading && result?.ok && target && chapterNum === target.chapter) {
      const timer = window.setTimeout(() => {
        highlightedRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 120);
      return () => window.clearTimeout(timer);
    }
  }, [loading, result, target, chapterNum]);

  const maxChapters = localBook?.chapters ?? 150;
  const canPrev = chapterNum > 1;
  const canNext = chapterNum < maxChapters;

  const isTargetChapter = target !== null && chapterNum === target.chapter;

  async function handleCopyVerse(verseNumber: number, verseText: string) {
    if (!result || !result.ok) return;
    const versionBadge = (
      result.translation.shortName || result.translation.id.toUpperCase()
    ).toUpperCase();
    const formatted = `"${verseText}" — ${result.book.name} ${result.chapter}:${verseNumber} (${versionBadge})`;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedVerse(verseNumber);
      toast.success(`Copied ${result.book.name} ${result.chapter}:${verseNumber}`);
      window.setTimeout(() => setCopiedVerse(null), 1800);
    } catch {
      toast.error("Could not copy to clipboard.");
    }
  }

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[90dvh] w-[calc(100vw-1rem)] max-w-2xl flex-col gap-0 overflow-hidden rounded-2xl border border-border/80 bg-background p-0 shadow-2xl sm:w-full sm:rounded-3xl">
        {/* Header */}
        <DialogHeader className="border-b border-border/70 px-4 py-3.5 pr-14 text-left sm:px-6 sm:py-5">
          <button
            type="button"
            onClick={onClose}
            className="mb-1 inline-flex min-h-9 w-fit -ml-2 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{backLabel ?? t.truth.backToTruth}</span>
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
              <BookOpen className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span>{t.truth.fullChapter}</span>
              {result?.ok && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{result.translation.name}</span>
                </>
              )}
            </div>
            <DialogTitle className="mt-1.5 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              {result?.ok ? result.book.name : target?.bookName} {chapterNum}
            </DialogTitle>
            <DialogDescription className="mt-0.5 text-xs text-muted-foreground">
              {t.truth.tapVerseToCopy}
            </DialogDescription>
          </div>
        </DialogHeader>

        {/* Controls strip: Bible version switcher + chapter prev/next */}
        <div className="flex flex-col gap-2.5 border-b border-border/60 bg-secondary/35 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 whitespace-nowrap text-xs font-medium text-muted-foreground">
              {t.truth.versionLabel}
            </span>
            <BibleVersionPickerButton
              translations={translations}
              selectedId={readerTranslation}
              disabled={loading}
              onClick={() => setVersionSheetOpen(true)}
              className="flex-1 sm:flex-initial sm:max-w-[16rem]"
            />
          </div>

          <div className="flex items-center gap-2">
            {localBook && (
              <span className="hidden text-xs text-muted-foreground sm:inline">
                {t.truth.chapterAbbr} {chapterNum} / {localBook.chapters}
              </span>
            )}
            <button
              type="button"
              disabled={!canPrev || loading}
              onClick={() => setChapterNum((c) => Math.max(1, c - 1))}
              className="inline-flex min-h-10 flex-1 items-center justify-center gap-1 rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-medium text-foreground transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40 sm:flex-initial"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              {t.truth.prev}
            </button>
            <button
              type="button"
              disabled={!canNext || loading}
              onClick={() => setChapterNum((c) => c + 1)}
              className="inline-flex min-h-10 flex-1 items-center justify-center gap-1 rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-medium text-foreground transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40 sm:flex-initial"
            >
              {t.truth.next}
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Scrollable chapter body */}
        <div className="flex-1 overflow-y-auto px-3 py-4 sm:px-8 sm:py-6">
          {loading && (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <p className="mt-3 text-sm text-muted-foreground">
                {t.truth.loadingChapter} {target?.bookName} {chapterNum}…
              </p>
            </div>
          )}

          {!loading && result && !result.ok && (
            !isOnline || result.errorCode === "OFFLINE" ? (
              <div className="rounded-2xl border border-border/80 bg-card/90 p-6 text-center space-y-3">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-secondary/80 text-muted-foreground">
                  <WifiOff className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-foreground">
                  This chapter isn&apos;t saved offline yet
                </p>
                <p className="mx-auto max-w-sm text-xs leading-relaxed text-muted-foreground">
                  {result.errorMessage}
                </p>
                <button
                  type="button"
                  onClick={() => setRetryToken((n) => n + 1)}
                  className="mt-1 inline-flex min-h-11 items-center rounded-full border border-border bg-background px-4 py-2 text-xs font-medium text-foreground transition hover:bg-secondary"
                >
                  {t.truth.tryAgain}
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-destructive/25 bg-destructive/5 p-6 text-center">
                <AlertCircle className="mx-auto h-6 w-6 text-destructive" />
                <p className="mt-3 text-sm font-medium text-foreground">{result.errorMessage}</p>
                <button
                  type="button"
                  onClick={() => setRetryToken((n) => n + 1)}
                  className="mt-4 inline-flex min-h-11 items-center rounded-full border border-border bg-background px-4 py-2 text-xs font-medium text-foreground transition hover:bg-secondary"
                >
                  {t.truth.tryAgain}
                </button>
              </div>
            )
          )}

          {!loading && result?.ok && (
            <article className="space-y-2.5 sm:space-y-3">
              {result.verses.map((v) => {
                const startV = target?.highlightStartVerse;
                const endV = target?.highlightEndVerse ?? startV;
                const isHighlighted =
                  isTargetChapter &&
                  startV !== undefined &&
                  endV !== undefined &&
                  v.verse >= startV &&
                  v.verse <= endV;
                const isFirstHighlight = isTargetChapter && startV === v.verse;

                return (
                  <div
                    key={v.verse}
                    ref={isFirstHighlight ? highlightedRef : undefined}
                    onClick={() => handleCopyVerse(v.verse, v.text)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleCopyVerse(v.verse, v.text);
                      }
                    }}
                    className={cn(
                      "group flex items-baseline gap-2.5 rounded-xl px-2.5 py-2.5 text-left transition cursor-pointer sm:gap-3 sm:px-3",
                      isHighlighted
                        ? "bg-journal/12 ring-1 ring-journal/30"
                        : "hover:bg-secondary/50 active:bg-secondary/70",
                    )}
                    title={`Copy ${result.book.name} ${result.chapter}:${v.verse}`}
                  >
                    <span className="w-6 shrink-0 select-none text-right font-mono text-xs tabular-nums text-muted-foreground">
                      {v.verse}
                    </span>
                    <p className="font-scripture flex-1 text-base leading-[1.82] text-foreground sm:text-[1.03125rem]">
                      {v.text}
                    </p>
                    <span className="shrink-0 opacity-45 transition sm:opacity-0 sm:group-hover:opacity-100">
                      {copiedVerse === v.verse ? (
                        <Check className="h-4 w-4 text-success" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                      )}
                    </span>
                  </div>
                );
              })}
            </article>
          )}
        </div>

        {/* Footer attribution + optional deep link into Selah's Bible reader for signed-in users */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-secondary/25 px-4 py-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] text-xs text-muted-foreground sm:px-6 sm:py-3.5">
          <span className="min-w-0 truncate">
            {result?.ok
              ? `${result.translation.name} (${result.translation.shortName || result.translation.id.toUpperCase()})`
              : "Scripture"}
          </span>
          {user && localBook && (
            <Link
              to="/bible/$book/$chapter"
              params={{ book: localBook.slug, chapter: String(chapterNum) }}
              onClick={onClose}
              className="inline-flex min-h-9 items-center gap-1 font-medium text-primary hover:underline"
            >
              {t.truth.openInBibleReader}
              <ExternalLink className="h-3 w-3" />
            </Link>
          )}
        </div>

        <BibleVersionSheet
          open={versionSheetOpen}
          translations={translations}
          selectedId={readerTranslation}
          onSelect={(next) => {
            setReaderTranslation(next);
            onTranslationChange(next);
          }}
          onClose={() => setVersionSheetOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
