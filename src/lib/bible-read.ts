/**
 * Reading helpers over the locally stored World English Bible.
 * `bible_verses` is public-readable, so the browser client is enough — and no
 * external Bible service is ever contacted.
 */
import { supabase } from "@/integrations/supabase/client";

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

/** All verses of one chapter, in order. */
export async function fetchChapter(bookSlug: string, chapter: number): Promise<ChapterVerse[]> {
  const { data, error } = await supabase
    .from("bible_verses")
    .select("id, book, chapter, verse, text")
    .eq("book_slug", bookSlug)
    .eq("chapter", chapter)
    .order("verse", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as ChapterVerse[];
}

/** The signed-in reader's highlights for a set of verses. */
export async function fetchHighlights(verseIds: string[]): Promise<Highlight[]> {
  if (verseIds.length === 0) return [];
  const { data, error } = await supabase
    .from("verse_highlights")
    .select("verse_id, color")
    .in("verse_id", verseIds);
  if (error) return [];
  return (data ?? []) as Highlight[];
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
