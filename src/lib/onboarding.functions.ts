import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";

export type OnboardingProfile = {
  user_id: string;
  carrying: string[];
  carrying_other: string | null;
  engage: string[];
  denomination: string | null;
  intentions: string[];
};

export const getOnboardingProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<OnboardingProfile | null> => {
    const { data } = await context.supabase
      .from("onboarding_profiles")
      .select("user_id, carrying, carrying_other, engage, denomination, intentions")
      .eq("user_id", context.userId)
      .maybeSingle();
    return (data as OnboardingProfile | null) ?? null;
  });

export const getOnboardingStatus = createServerFn({ method: "GET" })
  .handler(async (): Promise<{ completed: boolean }> => {
    try {
      const request = getRequest();
      const authHeader = request?.headers?.get("authorization");
      if (!authHeader?.startsWith("Bearer ")) return { completed: false };
      const token = authHeader.slice(7);
      if (!token) return { completed: false };
      const supabase = createClient<Database>(
        process.env.SUPABASE_URL!,
        process.env.SUPABASE_PUBLISHABLE_KEY!,
        { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } },
      );
      const { data: claimsData } = await supabase.auth.getClaims(token);
      const userId = claimsData?.claims?.sub;
      if (!userId) return { completed: false };
      const { data } = await supabase
        .from("onboarding_profiles")
        .select("carrying, engage, intentions")
        .eq("user_id", userId)
        .maybeSingle();
      if (!data) return { completed: false };
      const has = (a: string[] | null | undefined) => Array.isArray(a) && a.length > 0;
      return { completed: has(data.carrying) || has(data.engage) || has(data.intentions) };
    } catch {
      return { completed: false };
    }
  });

export const upsertOnboardingProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: {
    carrying?: string[];
    carrying_other?: string | null;
    engage?: string[];
    denomination?: string | null;
    intentions?: string[];
  }) =>
    z.object({
      carrying: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
      carrying_other: z.string().trim().max(300).nullable().optional(),
      engage: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
      denomination: z.string().trim().max(120).nullable().optional(),
      intentions: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const payload = {
      user_id: context.userId,
      carrying: data.carrying ?? [],
      carrying_other: data.carrying_other ?? null,
      engage: data.engage ?? [],
      denomination: data.denomination ?? null,
      intentions: data.intentions ?? [],
    };
    const { error } = await context.supabase
      .from("onboarding_profiles")
      .upsert(payload, { onConflict: "user_id" });
    if (error) {
      console.error("[upsertOnboardingProfile] supabase error:", error);
      throw new Error("Couldn't save your preferences. Please try again.");
    }
    return { ok: true };
  });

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
