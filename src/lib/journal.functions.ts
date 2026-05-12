import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const listJournal = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("journal_entries")
      .select("id, kind, body, title, session_id, created_at, updated_at, is_draft")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error("Couldn't load your journal.");
    return data ?? [];
  });

export const createJournalEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { body: string; title?: string; kind?: "reflection" | "saved_verse" | "answered_prayer"; sessionId?: string; isDraft?: boolean }) =>
    z.object({
      body: z.string().trim().min(1).max(4000),
      title: z.string().trim().max(120).optional(),
      kind: z.enum(["reflection", "saved_verse", "answered_prayer"]).optional(),
      sessionId: z.string().uuid().optional(),
      isDraft: z.boolean().optional(),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { error, data: row } = await context.supabase
      .from("journal_entries")
      .insert({
        user_id: context.userId,
        body: data.body,
        title: data.title ?? null,
        kind: data.kind ?? "reflection",
        session_id: data.sessionId ?? null,
        is_draft: data.isDraft ?? false,
      })
      .select("id")
      .single();
    if (error) throw new Error("Couldn't save entry.");
    return { id: row.id };
  });

export const updateJournalEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string; body?: string; title?: string; isDraft?: boolean }) =>
    z.object({
      id: z.string().uuid(),
      body: z.string().trim().min(1).max(4000).optional(),
      title: z.string().trim().max(120).optional(),
      isDraft: z.boolean().optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const patch: { body?: string; title?: string; is_draft?: boolean } = {};
    if (data.body !== undefined) patch.body = data.body;
    if (data.title !== undefined) patch.title = data.title;
    if (data.isDraft !== undefined) patch.is_draft = data.isDraft;
    const { error } = await context.supabase
      .from("journal_entries").update(patch)
      .eq("id", data.id).eq("user_id", context.userId);
    if (error) throw new Error("Couldn't update entry.");
    return { ok: true };
  });

export const deleteJournalEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("journal_entries").delete().eq("id", data.id);
    if (error) throw new Error("Couldn't delete entry.");
    return { ok: true };
  });
