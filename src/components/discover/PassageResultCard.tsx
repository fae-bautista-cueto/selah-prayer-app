import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Copy,
  Feather,
  Loader2,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import {
  getRelatedPassages,
  type DiscoverPassageItem,
  type DiscoverRelatedResponse,
} from "@/lib/discover.functions";
import { createJournalEntry } from "@/lib/journal.functions";
import { useAuth } from "@/hooks/use-auth";
import { HighlightScripture } from "@/components/discover/HighlightScripture";
import type { ChapterReaderTarget } from "@/components/discover/ChapterReaderDrawer";
import { cn } from "@/lib/utils";

type PassageResultCardProps = {
  item: DiscoverPassageItem;
  isBookmarked: boolean;
  onToggleBookmark: (item: DiscoverPassageItem) => void;
  onOpenChapter: (target: ChapterReaderTarget) => void;
  onSelectTopic: (topic: string) => void;
};

export function PassageResultCard({
  item,
  isBookmarked,
  onToggleBookmark,
  onOpenChapter,
  onSelectTopic,
}: PassageResultCardProps) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [copied, setCopied] = useState(false);
  const [savingJournal, setSavingJournal] = useState(false);
  const [savedToJournal, setSavedToJournal] = useState(false);

  const [relatedOpen, setRelatedOpen] = useState(false);
  const [relatedLoading, setRelatedLoading] = useState(false);
  const [relatedData, setRelatedData] = useState<DiscoverRelatedResponse | null>(null);
  const [copiedRelatedRef, setCopiedRelatedRef] = useState<string | null>(null);

  const verseLabel =
    item.startVerse === item.endVerse
      ? `${item.chapter}:${item.startVerse}`
      : `${item.chapter}:${item.startVerse}-${item.endVerse}`;

  async function handleCopy() {
    const formatted = `"${item.text}" — ${item.reference} (${item.translationId.toUpperCase()})`;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      toast.success(`Copied ${item.reference} (${item.translationId.toUpperCase()})`);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy passage to clipboard.");
    }
  }

  async function handleSaveToJournal() {
    if (!user || savingJournal || savedToJournal) return;
    setSavingJournal(true);
    try {
      await createJournalEntry({
        data: {
          kind: "saved_verse",
          title: item.reference,
          reference: `${item.reference} (${item.translationId.toUpperCase()})`,
          verseText: item.text,
          body: `AI study reflection: ${item.explanation}`,
          tags: item.topicTags.slice(0, 5),
        },
      });
      setSavedToJournal(true);
      qc.invalidateQueries({ queryKey: ["journal"] });
      qc.invalidateQueries({ queryKey: ["my-stats"] });
      toast.success(`Saved ${item.reference} to your Selah journal.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save to journal.");
    } finally {
      setSavingJournal(false);
    }
  }

  async function handleToggleRelated() {
    if (relatedOpen) {
      setRelatedOpen(false);
      return;
    }
    setRelatedOpen(true);
    if (relatedData && relatedData.ok && relatedData.translation.id === item.translationId) {
      return;
    }
    setRelatedLoading(true);
    try {
      const keywords = item.topicTags.length > 0 ? item.topicTags.slice(0, 2) : [item.subtopic];
      const res = await getRelatedPassages({
        data: {
          excludeReference: item.reference,
          keywords,
          translation: item.translationId,
        },
      });
      setRelatedData(res);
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
    <article className="rounded-3xl border border-border/80 bg-card/85 p-6 shadow-soft backdrop-blur-sm transition-colors hover:border-border sm:p-7">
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
            {item.translationName} ({item.translationId.toUpperCase()})
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {item.addressesMainTopic && (
            <span className="font-medium text-primary">Core passage</span>
          )}
          {item.addressesMainTopic && item.subtopic && <span aria-hidden="true">·</span>}
          {item.subtopic && <span>{item.subtopic}</span>}
        </div>
      </div>

      {/* Verbatim Scripture passage */}
      <blockquote className="mt-4 text-[1.0625rem] leading-[1.82] text-foreground sm:text-[1.125rem]">
        <HighlightScripture text={item.text} phrases={item.highlightPhrases} />
      </blockquote>

      {/* Clearly separated AI Relevance Reflection */}
      <div className="mt-5 rounded-2xl border border-border/60 bg-secondary/45 px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 font-medium uppercase tracking-[0.12em] text-foreground/75">
            <Sparkles className="h-3 w-3 text-primary" />
            AI relevance note
          </span>
          <span>Study aid · not definitive interpretation</span>
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-foreground/85">{item.explanation}</p>
      </div>

      {/* Interactive related topic tags */}
      {item.topicTags.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          {item.topicTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onSelectTopic(tag)}
              className="rounded-lg border border-border/70 bg-background/70 px-2.5 py-1 text-xs text-muted-foreground transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
              title={`Explore "${tag}" across Scripture`}
            >
              {tag}
            </button>
          ))}
        </div>
      )}

      {/* Action bar */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-4">
        <div className="flex flex-wrap items-center gap-1.5">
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
            className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3.5 py-1.5 text-xs font-medium text-primary transition hover:bg-primary/15"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Read full chapter
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-background/80 px-3 py-1.5 text-xs font-medium text-foreground/85 transition hover:bg-secondary"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-success" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-muted-foreground" />
            )}
            {copied ? "Copied" : "Copy"}
          </button>

          <button
            type="button"
            onClick={() => onToggleBookmark(item)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition",
              isBookmarked
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-border/80 bg-background/80 text-foreground/85 hover:bg-secondary",
            )}
          >
            <Bookmark className={cn("h-3.5 w-3.5", isBookmarked && "fill-current")} />
            {isBookmarked ? "Bookmarked" : "Bookmark"}
          </button>

          {user && (
            <button
              type="button"
              onClick={handleSaveToJournal}
              disabled={savingJournal || savedToJournal}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition",
                savedToJournal
                  ? "border-success/35 bg-success/10 text-success"
                  : "border-border/80 bg-background/80 text-foreground/85 hover:bg-secondary",
              )}
            >
              {savingJournal ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : savedToJournal ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Feather className="h-3.5 w-3.5 text-muted-foreground" />
              )}
              {savedToJournal ? "In journal" : "Journal"}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleToggleRelated}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground"
        >
          <Compass className="h-3.5 w-3.5" />
          Explore related
          {relatedOpen ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {/* Expandable verified related passages panel */}
      {relatedOpen && (
        <div className="mt-4 rounded-2xl border border-border/70 bg-background/70 p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">
              Related Scripture in {item.translationId.toUpperCase()}
            </span>
            <span>Verified via Tuxr Bible API</span>
          </div>

          {relatedLoading && (
            <div className="flex items-center gap-2 py-5 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              Searching related passages…
            </div>
          )}

          {!relatedLoading && relatedData && !relatedData.ok && (
            <p className="py-3 text-xs text-muted-foreground">{relatedData.errorMessage}</p>
          )}

          {!relatedLoading && relatedData?.ok && relatedData.items.length === 0 && (
            <p className="py-3 text-xs text-muted-foreground">
              No additional matching verses found for these themes in {item.translationName}.
            </p>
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
                      {rel.reference} · {rel.translationId.toUpperCase()}
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyRelated(rel.reference, rel.text, rel.translationId)
                        }
                        className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
                      >
                        {copiedRelatedRef === rel.reference ? (
                          <Check className="h-3 w-3 text-success" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        Copy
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
                        className="text-[11px] font-medium text-primary hover:underline"
                      >
                        Chapter
                      </button>
                    </div>
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-foreground/90">{rel.text}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </article>
  );
}
