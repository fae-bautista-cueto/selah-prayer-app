import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

/** Account copy of saved Scripture. Row access is limited to the owner by the database. */

const PAGE_SIZE = 500;

export async function listCloudBookmarks(userId: string): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (;;) {
    const { data, error } = await supabase
      .from("scripture_bookmarks")
      .select("data")
      .eq("user_id", userId)
      .order("bookmark_id", { ascending: true })
      .range(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) throw error;
    if (data.length === 0) return rows;
    for (const row of data) rows.push(row.data);
  }
}

export async function saveCloudBookmark(
  userId: string,
  bookmarkId: string,
  bookmark: { savedAt: string },
): Promise<void> {
  const savedAt = Number.isNaN(Date.parse(bookmark.savedAt))
    ? new Date().toISOString()
    : bookmark.savedAt;
  const { error } = await supabase.from("scripture_bookmarks").upsert(
    {
      user_id: userId,
      bookmark_id: bookmarkId,
      data: bookmark as unknown as NonNullable<Json>,
      saved_at: savedAt,
    },
    { onConflict: "user_id,bookmark_id" },
  );
  if (error) throw error;
}

export async function deleteCloudBookmark(userId: string, bookmarkId: string): Promise<void> {
  const { error } = await supabase
    .from("scripture_bookmarks")
    .delete()
    .eq("user_id", userId)
    .eq("bookmark_id", bookmarkId);
  if (error) throw error;
}
