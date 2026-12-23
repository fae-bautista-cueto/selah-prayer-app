/**
 * Reading helpers over the locally stored World English Bible.
 * `bible_verses` is public-readable, so the browser client is enough — and no
 * external Bible service is ever contacted.
 * Automatically caches recently read chapters and highlights for offline reading.
 */
import { supabase } from "@/integrations/supabase/client";
import { findBook } from "@/lib/bible-books";
import { isNavigatorOffline } from "@/hooks/use-online-status";
import {
  getCachedChapter,
  readCachedHighlights,
  readChapterFromIndexedDB,
  saveCachedChapter,
  saveCachedHighlights,
} from "@/lib/offline-cache";

export type ChapterVerse = {
  id: string;
  book: string;
  chapter: number;
  verse: number;
  text: string;
};

export type Highlight = { verse_id: string; color: string };

export const HIGHLIGHT_COLORS = [
  { key: "amber", label: "Amber", css: "rgba(245, 190, 90, 0.30)" },
  { key: "rose", label: "Rose", css: "rgba(244, 150, 165, 0.30)" },
  { key: "sky", label: "Sky", css: "rgba(140, 190, 235, 0.30)" },
  { key: "sage", label: "Sage", css: "rgba(150, 200, 165, 0.32)" },
] as const;

export function highlightCss(color: string): string {
  return HIGHLIGHT_COLORS.find((c) => c.key === color)?.css ?? HIGHLIGHT_COLORS[0].css;
}

function versesFromCached(bookSlug: string, chapter: number): ChapterVerse[] | null {
  const cached = getCachedChapter(bookSlug, chapter, "web");
  if (!cached || cached.verses.length === 0) return null;
  return cached.verses.map((v) => ({
    id: v.id ?? `${bookSlug}-${chapter}-${v.verse}`,
    book: cached.bookName,
    chapter: cached.chapter,
    verse: v.verse,
    text: v.text,
  }));
}

async function versesFromOfflineFallbacks(
  bookSlug: string,
  chapter: number,
): Promise<ChapterVerse[] | null> {
  const local = versesFromCached(bookSlug, chapter);
  if (local) return local;
  const idb = await readChapterFromIndexedDB(bookSlug, chapter, "web");
  if (!idb || idb.verses.length === 0) return null;
  return idb.verses.map((v) => ({
    id: v.id ?? `${bookSlug}-${chapter}-${v.verse}`,
    book: idb.bookName,
    chapter: idb.chapter,
    verse: v.verse,
    text: v.text,
  }));
}

/** All verses of one chapter, in order, with automatic bounded offline caching. */
export async function fetchChapter(bookSlug: string, chapter: number): Promise<ChapterVerse[]> {
  if (isNavigatorOffline()) {
    const cached = await versesFromOfflineFallbacks(bookSlug, chapter);
    if (cached) return cached;
    throw new Error("OFFLINE_CHAPTER_NOT_CACHED");
  }

  try {
    const { data, error } = await supabase
      .from("bible_verses")
      .select("id, book, chapter, verse, text")
      .eq("book_slug", bookSlug)
      .eq("chapter", chapter)
      .order("verse", { ascending: true });
    if (error) throw new Error(error.message);

    const verses = (data ?? []) as ChapterVerse[];
    if (verses.length > 0) {
      const bookName = verses[0]?.book || findBook(bookSlug)?.name || bookSlug;
      saveCachedChapter({
        bookSlug,
        bookName,
        chapter,
        translationId: "web",
        translationName: "World English Bible",
        translationShortName: "WEB",
        verses: verses.map((v) => ({ verse: v.verse, text: v.text, id: v.id })),
      });
    }
    return verses;
  } catch (err) {
    const cached = await versesFromOfflineFallbacks(bookSlug, chapter);
    if (cached) return cached;
    throw err;
  }
}

/** The signed-in reader's highlights for a set of verses, cached locally per chapter. */
export async function fetchHighlights(
  verseIds: string[],
  bookSlug?: string,
  chapter?: number,
): Promise<Highlight[]> {
  if (verseIds.length === 0) return [];
  if (isNavigatorOffline()) {
    return bookSlug && chapter ? readCachedHighlights(bookSlug, chapter) : [];
  }
  try {
    const { data, error } = await supabase
      .from("verse_highlights")
      .select("verse_id, color")
      .in("verse_id", verseIds);
    if (error) {
      return bookSlug && chapter ? readCachedHighlights(bookSlug, chapter) : [];
    }
    const items = (data ?? []) as Highlight[];
    if (bookSlug && chapter) {
      saveCachedHighlights(bookSlug, chapter, items);
    }
    return items;
  } catch {
    return bookSlug && chapter ? readCachedHighlights(bookSlug, chapter) : [];
  }
}

export async function setHighlight(userId: string, verseId: string, color: string) {
  const { error } = await supabase
    .from("verse_highlights")
    .upsert({ user_id: userId, verse_id: verseId, color }, { onConflict: "user_id,verse_id" });
  if (error) throw new Error(error.message);
}

export async function clearHighlight(verseId: string) {
  const { error } = await supabase.from("verse_highlights").delete().eq("verse_id", verseId);
  if (error) throw new Error(error.message);
}
