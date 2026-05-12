import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export type PrayerRequestRow = {
  id: string;
  message: string;
  category: string | null;
  anonymous: boolean;
  created_at: string;
  user_id: string;
  circle_id: string | null;
  lat: number | null;
  lng: number | null;
};

export const listPrayerRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ items: PrayerRequestRow[]; error: string | null }> => {
    // RLS already restricts visibility to public requests + the user's circles.
    const { data, error } = await context.supabase
      .from("prayer_requests")
      .select("id, message, category, anonymous, created_at, user_id, circle_id, lat, lng")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) {
      console.error("[listPrayerRequests] supabase error:", error);
      return { items: [], error: error.message };
    }
    return { items: (data ?? []) as PrayerRequestRow[], error: null };
  });

export const createPrayerRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: {
    message: string;
    anonymous?: boolean;
    category?: string;
    circleId?: string;
    lat?: number;
    lng?: number;
  }) =>
    z.object({
      message: z.string().trim().min(1).max(1000),
      anonymous: z.boolean().optional(),
      category: z.string().max(64).optional(),
      circleId: z.string().uuid().optional(),
      lat: z.number().min(-90).max(90).optional(),
      lng: z.number().min(-180).max(180).optional(),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { error, data: row } = await context.supabase
      .from("prayer_requests")
      .insert({
        user_id: context.userId,
        message: data.message,
        anonymous: data.anonymous ?? false,
        category: data.category ?? null,
        circle_id: data.circleId ?? null,
        lat: data.lat ?? null,
        lng: data.lng ?? null,
      })
      .select("id")
      .maybeSingle();
    if (error) {
      console.error("[createPrayerRequest] supabase error:", error);
      throw new Error(`Couldn't share your request: ${error.message}`);
    }
    return { id: row?.id ?? null };
  });

export const offerPrayer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { requestId: string }) =>
    z.object({ requestId: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("prayers_offered")
      .insert({ request_id: data.requestId, user_id: context.userId });
    if (error && !error.message.includes("duplicate")) {
      console.error("[offerPrayer] supabase error:", error);
      throw new Error("Couldn't record your prayer.");
    }
    return { ok: true };
  });
