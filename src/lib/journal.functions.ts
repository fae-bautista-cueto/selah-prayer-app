import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const MOOD = z.enum(["peaceful", "anxious", "grateful", "hopeful", "weary", "joyful"]);
const KIND = z.enum(["reflection", "saved_verse", "answered_prayer", "prayer"]);

export const listJournal = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("journal_entries")
      .select("id, kind, body, title, reference, verse_text, mood, tags, session_id, created_at, updated_at, is_draft")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error("Couldn't load your journal.");
    return data ?? [];
  });

export const createJournalEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: {
    body?: string;
    title?: string;
    kind?: "reflection" | "saved_verse" | "answered_prayer" | "prayer";
    sessionId?: string;
    isDraft?: boolean;
    reference?: string;
    verseText?: string;
    mood?: "peaceful" | "anxious" | "grateful" | "hopeful" | "weary" | "joyful" | null;
    tags?: string[];
  }) =>
    z.object({
      body: z.string().trim().max(4000).optional(),
      title: z.string().trim().max(120).optional(),
      kind: KIND.optional(),
      sessionId: z.string().uuid().optional(),
      isDraft: z.boolean().optional(),
      reference: z.string().trim().max(120).optional(),
      verseText: z.string().trim().max(2000).optional(),
      mood: MOOD.nullable().optional(),
      tags: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const body = (data.body ?? "").trim();
    const hasVerse = !!(data.reference || data.verseText);
    if (!body && !hasVerse) throw new Error("Write a reflection or attach a verse.");

    const { error, data: row } = await context.supabase
      .from("journal_entries")
      .insert({
        user_id: context.userId,
        body: body || null,
        title: data.title ?? null,
        kind: data.kind ?? "reflection",
        session_id: data.sessionId ?? null,
        is_draft: data.isDraft ?? false,
        reference: data.reference ?? null,
        verse_text: data.verseText ?? null,
        mood: data.mood ?? null,
        tags: data.tags ?? [],
      })
      .select("id")
      .single();
    if (error) {
      console.error("[createJournalEntry] supabase error:", error);
      throw new Error("Couldn't save entry.");
    }
    return { id: row.id };
  });

export const updateJournalEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: {
    id: string;
    body?: string | null;
    title?: string;
    isDraft?: boolean;
    mood?: "peaceful" | "anxious" | "grateful" | "hopeful" | "weary" | "joyful" | null;
    tags?: string[];
  }) =>
    z.object({
      id: z.string().uuid(),
      body: z.string().trim().max(4000).nullable().optional(),
      title: z.string().trim().max(120).optional(),
      isDraft: z.boolean().optional(),
      mood: MOOD.nullable().optional(),
      tags: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const patch: {
      body?: string | null;
      title?: string | null;
      is_draft?: boolean;
      mood?: string | null;
      tags?: string[];
    } = {};
    if (data.body !== undefined) patch.body = data.body ? data.body : null;
    if (data.title !== undefined) patch.title = data.title ? data.title : null;
    if (data.isDraft !== undefined) patch.is_draft = data.isDraft;
    if (data.mood !== undefined) patch.mood = data.mood;
    if (data.tags !== undefined) patch.tags = data.tags;
    const { error } = await context.supabase
      .from("journal_entries").update(patch)
      .eq("id", data.id).eq("user_id", context.userId);
    if (error) {
      console.error("[updateJournalEntry] supabase error:", error);
      throw new Error("Couldn't update entry.");
    }
    return { ok: true };
  });

export const deleteJournalEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("journal_entries")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error("Couldn't delete entry.");
    return { ok: true };
  });
