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
  className,
}: {
  onOpenChapter?: (target: ChapterReaderTarget) => void;
  onNavigateAway?: () => void;
  className?: string;
}) {
  const { bookmarks, hydrated, removeBookmark } = useDiscoverBookmarks();
  const { t } = useAppLanguage();
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function handleCopy(bm: DiscoverBookmark) {
    try {
      await navigator.clipboard.writeText(
        `"${bm.text}" — ${bm.reference} (${bm.translationId.toUpperCase()})`,
      );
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
      <div className={cn("space-y-3", className)}>
        <div className="selah-card h-28 animate-pulse bg-card/60" />
        <div className="selah-card h-28 animate-pulse bg-card/60" />
      </div>
    );
  }

  if (bookmarks.length === 0) {
    return (
      <div className={cn("selah-card px-5 py-10 text-center space-y-3", className)}>
        <Bookmark className="mx-auto h-6 w-6 text-muted-foreground/60" aria-hidden="true" />
        <div className="space-y-1 max-w-sm mx-auto">
          <p className="text-sm font-medium text-foreground">
            Passages you bookmark will stay here for quiet days.
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Tap the bookmark icon on any verse in Truth Search to keep it close.
          </p>
        </div>
        <div className="pt-1">
          <Link
            to="/truth"
            onClick={onNavigateAway}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-gradient-cta px-5 py-2.5 text-xs font-medium text-primary-foreground shadow-soft transition hover:opacity-95"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Open Truth Search</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <ul className={cn("space-y-3.5", className)}>
      {bookmarks.map((bm) => {
        const bookSlug = resolveBookSlugForBookmark(bm.book, bm.bookName);
        const savedLabel = formatShortDate(bm.savedAt);

        return (
          <li
            key={bm.id}
            className="selah-card p-4 sm:p-5 space-y-3 transition-colors"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 space-y-0.5">
                <p className="font-display text-base font-medium text-foreground leading-snug">
                  {bm.reference}
                </p>
                <p className="text-xs text-muted-foreground">
                  {bm.translationName} ({bm.translationId.toUpperCase()})
                  {savedLabel ? ` · Saved ${savedLabel}` : ""}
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

            <blockquote className="font-scripture text-[15px] leading-relaxed text-foreground/95">
              “{bm.text}”
            </blockquote>

            {(bm.searchQuery || bm.contextNote) && (
              <div className="rounded-xl border border-border/65 bg-secondary/35 px-3.5 py-2.5 space-y-1">
                {bm.searchQuery && (
                  <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                    From: {bm.searchQuery}
                  </p>
                )}
                {bm.contextNote && (
                  <p className="text-xs leading-relaxed text-foreground/80">
                    {bm.contextNote}
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {onOpenChapter ? (
                <button
                  type="button"
                  onClick={() =>
                    onOpenChapter({
                      book: bm.book,
                      bookName: bm.bookName,
                      chapter: bm.chapter,
                      highlightStartVerse: bm.startVerse,
                      highlightEndVerse: bm.endVerse,
                      translationId: bm.translationId,
                    })
                  }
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
                className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-background px-4 py-2 text-xs font-medium text-foreground transition hover:bg-secondary active:scale-[0.98]"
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
