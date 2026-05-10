import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const listJournal = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("journal_entries")
      .select("id, kind, body, session_id, created_at")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error("Couldn't load your journal.");
    return data ?? [];
  });

export const createJournalEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { body: string; kind?: "reflection" | "saved_verse" | "answered_prayer"; sessionId?: string }) =>
    z.object({
      body: z.string().trim().min(1).max(4000),
      kind: z.enum(["reflection", "saved_verse", "answered_prayer"]).optional(),
      sessionId: z.string().uuid().optional(),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { error, data: row } = await context.supabase
      .from("journal_entries")
      .insert({
        user_id: context.userId,
        body: data.body,
        kind: data.kind ?? "reflection",
        session_id: data.sessionId ?? null,
      })
      .select("id")
      .single();
    if (error) throw new Error("Couldn't save entry.");
    return { id: row.id };
  });

export const deleteJournalEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("journal_entries").delete().eq("id", data.id);
    if (error) throw new Error("Couldn't delete entry.");
    return { ok: true };
  });
