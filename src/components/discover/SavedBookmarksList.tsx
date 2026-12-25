import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Bookmark, BookOpen, Check, Copy, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  resolveBookSlugForBookmark,
  useDiscoverBookmarks,
  writePreferredTranslation,
  type DiscoverBookmark,
} from "@/lib/discover-bookmarks";
import type { ChapterReaderTarget } from "@/components/discover/ChapterReaderDrawer";
import { useAppLanguage } from "@/hooks/use-app-language";
import { cn } from "@/lib/utils";

function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return "";
  }
}

export function SavedBookmarksList({
  onOpenChapter,
  onNavigateAway,
  layout = "stack",
  className,
}: {
  onOpenChapter?: (target: ChapterReaderTarget) => void;
  onNavigateAway?: () => void;
  layout?: "stack" | "grid";
  className?: string;
}) {
  const { bookmarks, hydrated, removeBookmark } = useDiscoverBookmarks();
  const { t } = useAppLanguage();
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const isGrid = layout === "grid";

  async function handleCopy(bm: DiscoverBookmark) {
    const versionTag = bm.translationId.includes("_")
      ? bm.translationName
      : bm.translationId.toUpperCase();
    try {
      await navigator.clipboard.writeText(`"${bm.text}" — ${bm.reference} (${versionTag})`);
      setCopiedId(bm.id);
      toast.success(`Copied ${bm.reference}`);
      window.setTimeout(() => setCopiedId((curr) => (curr === bm.id ? null : curr)), 1600);
    } catch {
      toast.error("Could not copy passage.");
    }
  }

  function handleRemove(bm: DiscoverBookmark) {
    removeBookmark(bm.id);
    toast.success(`Removed ${bm.reference} from bookmarks`);
  }

  if (!hydrated) {
    return (
      <div
        className={cn(
          isGrid ? "grid grid-cols-1 gap-4 md:grid-cols-2" : "space-y-3",
          className,
        )}
      >
        <div className="h-40 animate-pulse rounded-3xl border border-border/60 bg-card/65" />
        <div className="h-40 animate-pulse rounded-3xl border border-border/60 bg-card/65" />
      </div>
    );
  }

  if (bookmarks.length === 0) {
    return (
      <div
        className={cn(
          "rounded-3xl border border-border/80 bg-card/85 px-6 py-12 text-center shadow-soft backdrop-blur-sm space-y-4",
          className,
        )}
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-secondary/75 text-muted-foreground">
          <Bookmark className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="mx-auto max-w-sm space-y-1.5">
          <p className="font-display text-base font-medium text-foreground">
            {t.saved.emptyTitle}
          </p>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t.saved.emptyBody}
          </p>
        </div>
        <div className="pt-1">
          <Link
            to="/truth"
            onClick={onNavigateAway}
            className="inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-gradient-cta px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-soft transition hover:opacity-95 active:scale-[0.98]"
          >
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.saved.findTruthCta}</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <ul
      className={cn(
        isGrid ? "grid grid-cols-1 gap-4 md:grid-cols-2 items-stretch" : "space-y-3.5",
        className,
      )}
    >
      {bookmarks.map((bm) => {
        const bookSlug = resolveBookSlugForBookmark(bm.book, bm.bookName);
        const savedLabel = formatShortDate(bm.savedAt);
        const translationLabel = bm.translationId.includes("_")
          ? bm.translationName
          : `${bm.translationName} (${bm.translationId.toUpperCase()})`;

        const readerTarget: ChapterReaderTarget = {
          book: bm.book,
          bookName: bm.bookName,
          chapter: bm.chapter,
          highlightStartVerse: bm.startVerse,
          highlightEndVerse: bm.endVerse,
          translationId: bm.translationId,
        };

        return (
          <li
            key={bm.id}
            className={cn(
              "rounded-3xl border border-border/80 bg-card/85 shadow-soft backdrop-blur-sm transition-colors hover:border-border",
              isGrid
                ? "flex flex-col justify-between gap-4 p-5 sm:p-6"
                : "space-y-3.5 p-4 sm:p-5",
            )}
          >
            <div className="space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  {onOpenChapter ? (
                    <button
                      type="button"
                      onClick={() => onOpenChapter(readerTarget)}
                      className="text-left font-display text-lg font-medium tracking-tight text-foreground leading-snug transition hover:text-primary"
                    >
                      {bm.reference}
                    </button>
                  ) : (
                    <p className="font-display text-lg font-medium tracking-tight text-foreground leading-snug">
                      {bm.reference}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    <span>{translationLabel}</span>
                    {savedLabel && (
                      <>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>Saved {savedLabel}</span>
                      </>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemove(bm)}
                  aria-label={`Remove ${bm.reference} from bookmarks`}
                  title="Remove bookmark"
                  className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive active:scale-95"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <blockquote className="font-scripture text-[1.03125rem] leading-[1.8] text-foreground/95">
                “{bm.text}”
              </blockquote>

              {(bm.searchQuery || bm.contextNote) && (
                <div className="rounded-2xl border border-border/60 bg-secondary/45 px-3.5 py-3 space-y-1">
                  {bm.searchQuery && (
                    <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                      From: {bm.searchQuery}
                    </p>
                  )}
                  {bm.contextNote && (
                    <p className="text-xs leading-relaxed text-foreground/85">
                      {bm.contextNote}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3.5">
              {onOpenChapter ? (
                <button
                  type="button"
                  onClick={() => onOpenChapter(readerTarget)}
                  className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full bg-primary/10 px-4 py-2 text-xs font-medium text-primary transition hover:bg-primary/15 active:scale-[0.98]"
                >
                  <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t.truth.readWholeTruth}</span>
                </button>
              ) : bookSlug ? (
                <Link
                  to="/bible/$book/$chapter"
                  params={{ book: bookSlug, chapter: String(bm.chapter) }}
                  onClick={() => {
                    writePreferredTranslation(bm.translationId);
                    onNavigateAway?.();
                  }}
                  className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full bg-primary/10 px-4 py-2 text-xs font-medium text-primary transition hover:bg-primary/15 active:scale-[0.98]"
                >
                  <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t.truth.readWholeTruth}</span>
                </Link>
              ) : (
                <Link
                  to="/truth"
                  search={{ q: bm.reference }}
                  onClick={onNavigateAway}
                  className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full bg-primary/10 px-4 py-2 text-xs font-medium text-primary transition hover:bg-primary/15 active:scale-[0.98]"
                >
                  <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t.truth.readWholeTruth}</span>
                </Link>
              )}

              <button
                type="button"
                onClick={() => void handleCopy(bm)}
                className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border border-border/80 bg-background/80 px-4 py-2 text-xs font-medium text-foreground/85 transition hover:bg-secondary active:scale-[0.98]"
              >
                {copiedId === bm.id ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                )}
                <span>{copiedId === bm.id ? t.truth.copied : t.truth.copy}</span>
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
