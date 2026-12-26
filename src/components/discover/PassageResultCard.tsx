import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Copy,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import {
  getRelatedPassages,
  type DiscoverPassageItem,
  type DiscoverRelatedResponse,
} from "@/lib/discover.functions";
import { HighlightScripture } from "@/components/discover/HighlightScripture";
import type { ChapterReaderTarget } from "@/components/discover/ChapterReaderDrawer";
import { useAppLanguage } from "@/hooks/use-app-language";
import { cn } from "@/lib/utils";

type PassageResultCardProps = {
  item: DiscoverPassageItem;
  isBookmarked: boolean;
  onToggleBookmark: (item: DiscoverPassageItem) => boolean | void;
  onOpenChapter: (target: ChapterReaderTarget) => void;
  onSelectTopic: (topic: string) => void;
  onGoDeeper?: (item: DiscoverPassageItem) => void;
  isDiving?: boolean;
};

export function PassageResultCard({
  item,
  isBookmarked,
  onToggleBookmark,
  onOpenChapter,
  onSelectTopic,
  onGoDeeper,
  isDiving = false,
}: PassageResultCardProps) {
  const { t } = useAppLanguage();
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);

  const [relatedOpen, setRelatedOpen] = useState(false);
  const [relatedLoading, setRelatedLoading] = useState(false);
  const [relatedData, setRelatedData] = useState<DiscoverRelatedResponse | null>(null);
  const [copiedRelatedRef, setCopiedRelatedRef] = useState<string | null>(null);

  const verseLabel =
    item.startVerse === item.endVerse
      ? `${item.chapter}:${item.startVerse}`
      : `${item.chapter}:${item.startVerse}-${item.endVerse}`;

  const cleanVersionTag = item.translationId.includes("_")
    ? item.translationName
    : item.translationId.toUpperCase();

  async function handleCopy() {
    const formatted = `"${item.text}" — ${item.reference} (${cleanVersionTag})`;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      toast.success(`Copied ${item.reference} (${cleanVersionTag})`);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy passage to clipboard.");
    }
  }

  function handleBookmarkClick() {
    const result = onToggleBookmark(item);
    const nowSaved = typeof result === "boolean" ? result : !isBookmarked;
    if (nowSaved) {
      toast.success(t.saved.toastSaved, {
        description: `${item.reference} (${cleanVersionTag})`,
        duration: 4000,
        action: {
          label: t.saved.toastView,
          onClick: () => {
            void navigate({ to: "/saved" });
          },
        },
      });
    } else {
      toast.success(`Removed ${item.reference} from bookmarks`, { duration: 2500 });
    }
  }

  const normalizedSubtopic = (item.subtopic || "").trim();
  const subtopicDuplicatesCore =
    item.addressesMainTopic &&
    normalizedSubtopic.length > 0 &&
    /^(core\s*passages?|core\s*passage)$/i.test(normalizedSubtopic);
  const showSubtopic =
    normalizedSubtopic.length > 0 &&
    !subtopicDuplicatesCore &&
    (!item.addressesMainTopic ||
      normalizedSubtopic.toLowerCase() !== t.truth.corePassage.trim().toLowerCase());

  const commentaryNote =
    item.noteKind === "direct" ? "" : (item.explanation || "").trim();
  const hasCommentaryNote = commentaryNote.length > 0;

  const relatedKeywords =
    item.topicTags.length > 0
      ? item.topicTags.slice(0, 2)
      : normalizedSubtopic && !/^(core\s*passages?|matching\s*scripture)$/i.test(normalizedSubtopic)
        ? [normalizedSubtopic]
        : [];
  const hasZeroRelated =
    !relatedLoading && Boolean(relatedData?.ok && relatedData.items.length === 0);
  const showExploreRelatedButton = relatedKeywords.length > 0 && !hasZeroRelated;

  async function handleToggleRelated() {
    if (relatedOpen) {
      setRelatedOpen(false);
      return;
    }
    if (relatedKeywords.length === 0 || hasZeroRelated) return;
    setRelatedOpen(true);
    if (relatedData && relatedData.ok && relatedData.translation.id === item.translationId) {
      return;
    }
    setRelatedLoading(true);
    try {
      const res = await getRelatedPassages({
        data: {
          excludeReference: item.reference,
          keywords: relatedKeywords,
          translation: item.translationId,
        },
      });
      setRelatedData(res);
      if (res.ok && res.items.length === 0) {
        setRelatedOpen(false);
      }
    } catch {
      setRelatedData({
        ok: false,
        errorMessage: "Could not load related passages right now.",
      });
    } finally {
      setRelatedLoading(false);
    }
  }

  async function handleCopyRelated(ref: string, text: string, translationId: string) {
    try {
      await navigator.clipboard.writeText(`"${text}" — ${ref} (${translationId.toUpperCase()})`);
      setCopiedRelatedRef(ref);
      toast.success(`Copied ${ref}`);
      window.setTimeout(() => setCopiedRelatedRef(null), 1600);
    } catch {
      toast.error("Could not copy passage.");
    }
  }

  return (
    <article className="rounded-3xl border border-border/80 bg-card/85 p-4 shadow-soft backdrop-blur-sm transition-colors hover:border-border sm:p-6 md:p-7">
      {/* Top editorial reference & metadata bar (unboxed typographic hierarchy) */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1.5">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <button
            type="button"
            onClick={() =>
              onOpenChapter({
                book: item.book,
                bookName: item.bookName,
                chapter: item.chapter,
                highlightStartVerse: item.startVerse,
                highlightEndVerse: item.endVerse,
              })
            }
            className="text-left font-display text-xl font-medium tracking-tight text-foreground transition hover:text-primary"
          >
            {item.bookName} {verseLabel}
          </button>
          <span className="text-xs text-muted-foreground" aria-hidden="true">
            ·
          </span>
          <span className="text-xs font-medium tracking-wide text-muted-foreground">
            {item.translationId.includes("_")
              ? item.translationName
              : `${item.translationName} (${item.translationId.toUpperCase()})`}
          </span>
        </div>

        {(item.addressesMainTopic || showSubtopic) && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {item.addressesMainTopic && (
              <span className="font-medium text-primary">{t.truth.corePassage}</span>
            )}
            {item.addressesMainTopic && showSubtopic && <span aria-hidden="true">·</span>}
            {showSubtopic && <span>{normalizedSubtopic}</span>}
          </div>
        )}
      </div>

      {/* Verbatim Scripture passage */}
      <blockquote className="font-scripture mt-4 text-[1.0625rem] leading-[1.82] text-foreground sm:text-[1.125rem]">
        <HighlightScripture text={item.text} phrases={item.highlightPhrases} />
      </blockquote>

      {/* Public-domain commentary preview (hidden cleanly when no commentary snippet exists) */}
      {hasCommentaryNote && (
        <div className="mt-5 rounded-2xl border border-border/60 bg-secondary/45 px-4 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 font-medium uppercase tracking-[0.12em] text-foreground/75">
              <BookOpen className="h-3 w-3 text-primary" />
              {t.truth.passageNote}
            </span>
            <span>{item.commentarySource || "Public Domain"}</span>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-foreground/85">{commentaryNote}</p>
        </div>
      )}

      {/* Interactive related topic tags */}
      {item.topicTags.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {item.topicTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onSelectTopic(tag)}
              className="inline-flex min-h-9 items-center rounded-xl border border-border/70 bg-background/70 px-3 py-1.5 text-xs text-muted-foreground transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
              title={`Explore "${tag}" across Scripture`}
            >
              {tag}
            </button>
          ))}
        </div>
      )}

      {/* Action bar */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          {onGoDeeper && (
            <button
              type="button"
              onClick={() => onGoDeeper(item)}
              disabled={isDiving}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-gradient-cta px-4 py-2 text-xs font-medium text-primary-foreground shadow-soft transition hover:opacity-95 disabled:opacity-50 active:scale-[0.97]"
            >
              {isDiving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {t.truth.opening}
                </>
              ) : (
                <>
                  {t.truth.goDeeper}
                  <ArrowRight className="h-3 w-3" />
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              onOpenChapter({
                book: item.book,
                bookName: item.bookName,
                chapter: item.chapter,
                highlightStartVerse: item.startVerse,
                highlightEndVerse: item.endVerse,
              })
            }
            className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full bg-primary/10 px-3.5 py-2 text-xs font-medium text-primary transition hover:bg-primary/15"
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0" />
            <span>{t.truth.readWholeTruth}</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border border-border/80 bg-background/80 px-3.5 py-2 text-xs font-medium text-foreground/85 transition hover:bg-secondary"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-success" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-muted-foreground" />
            )}
            {copied ? t.truth.copied : t.truth.copy}
          </button>

          <button
            type="button"
            onClick={handleBookmarkClick}
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-medium transition",
              isBookmarked
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-border/80 bg-background/80 text-foreground/85 hover:bg-secondary",
            )}
          >
            <Bookmark className={cn("h-3.5 w-3.5", isBookmarked && "fill-current")} />
            {isBookmarked ? t.truth.bookmarked : t.truth.bookmark}
          </button>
        </div>

        {showExploreRelatedButton && (
          <button
            type="button"
            onClick={handleToggleRelated}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground"
          >
            <Compass className="h-3.5 w-3.5" />
            {t.truth.exploreRelated}
            {relatedOpen ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </div>

      {/* Expandable verified related passages panel (hidden when 0 related verses match) */}
      {relatedOpen && !hasZeroRelated && (
        <div className="mt-4 rounded-2xl border border-border/70 bg-background/70 p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">
              {t.truth.relatedScriptureIn} {cleanVersionTag}
            </span>
          </div>

          {relatedLoading && (
            <div className="flex items-center gap-2 py-5 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              {t.truth.searchingRelated}
            </div>
          )}

          {!relatedLoading && relatedData && !relatedData.ok && (
            <p className="py-3 text-xs text-muted-foreground">{relatedData.errorMessage}</p>
          )}

          {!relatedLoading && relatedData?.ok && relatedData.items.length > 0 && (
            <ul className="mt-3 divide-y divide-border/60">
              {relatedData.items.map((rel) => (
                <li
                  key={`${rel.book}:${rel.chapter}:${rel.verse}`}
                  className="py-3 first:pt-1 last:pb-0"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenChapter({
                          book: rel.book,
                          bookName: rel.bookName,
                          chapter: rel.chapter,
                          highlightStartVerse: rel.verse,
                          highlightEndVerse: rel.verse,
                        })
                      }
                      className="text-xs font-semibold text-foreground hover:text-primary"
                    >
                      {rel.reference} · {rel.translationId.includes("_") ? rel.translationName : rel.translationId.toUpperCase()}
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyRelated(rel.reference, rel.text, rel.translationId)
                        }
                        className="inline-flex min-h-9 items-center gap-1 rounded-full px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground"
                      >
                        {copiedRelatedRef === rel.reference ? (
                          <Check className="h-3.5 w-3.5 text-success" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {t.truth.copy}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenChapter({
                            book: rel.book,
                            bookName: rel.bookName,
                            chapter: rel.chapter,
                            highlightStartVerse: rel.verse,
                            highlightEndVerse: rel.verse,
                          })
                        }
                        className="inline-flex min-h-9 items-center rounded-full px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-primary/10"
                      >
                        {t.truth.chapterShort}
                      </button>
                    </div>
                  </div>
                  <p className="font-scripture mt-1 text-sm leading-relaxed text-foreground/90">{rel.text}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </article>
  );
}
