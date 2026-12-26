import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const getMyStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [pr, ans, off, jr, jv, sv] = await Promise.all([
      supabase.from("prayer_requests").select("id", { count: "exact", head: true }).eq("user_id", userId),
      supabase.from("prayer_requests").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "answered"),
      supabase.from("prayers_offered").select("id", { count: "exact", head: true }).eq("user_id", userId),
      supabase.from("journal_entries").select("id", { count: "exact", head: true }).eq("user_id", userId),
      supabase.from("journal_entries").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("kind", "saved_verse"),
      supabase.from("verses_saved").select("id", { count: "exact", head: true }).eq("user_id", userId),
    ]);
    return {
      prayersRequested: pr.count ?? 0,
      prayersAnswered: ans.count ?? 0,
      prayersOffered: off.count ?? 0,
      journalEntries: jr.count ?? 0,
      versesSaved: (jv.count ?? 0) + (sv.count ?? 0),
      circlesJoined: 0,
      prayedForOthers: off.count ?? 0,
      prayedForMe: 0,
    };
  });

export type NotificationPreferences = {
  notify_prayer_commitment: boolean;
  notify_encouragement: boolean;
  notify_circle_activity: boolean;
};

export const getNotificationPreferences = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<NotificationPreferences> => {
    const { data } = await context.supabase
      .from("notification_preferences" as never)
      .select("notify_prayer_commitment, notify_encouragement, notify_circle_activity")
      .eq("user_id", context.userId)
      .maybeSingle();
    const row = (data as NotificationPreferences | null) ?? null;
    return {
      notify_prayer_commitment: row?.notify_prayer_commitment ?? true,
      notify_encouragement: row?.notify_encouragement ?? true,
      notify_circle_activity: row?.notify_circle_activity ?? true,
    };
  });

export const upsertNotificationPreferences = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: NotificationPreferences) =>
    z.object({
      notify_prayer_commitment: z.boolean(),
      notify_encouragement: z.boolean(),
      notify_circle_activity: z.boolean(),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("notification_preferences" as never)
      .upsert({ user_id: context.userId, ...data } as never, { onConflict: "user_id" });
    if (error) {
      console.error("[upsertNotificationPreferences] supabase error:", error);
      throw new Error("Couldn't save notification preferences. Please try again.");
    }
    return { ok: true };
  });
