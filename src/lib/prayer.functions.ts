import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const listPrayerRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("prayer_requests")
      .select("id, message, category, anonymous, created_at, user_id, circle_id, lat, lng")
      .is("circle_id", null)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) {
      console.error("[listPrayerRequests] supabase error:", error);
      // Return empty list instead of throwing — keeps the map page rendering.
      return [];
    }
    return data ?? [];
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
      .single();
    if (error) throw new Error("Couldn't share your request. Please try again.");
    return { id: row.id };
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
      throw new Error("Couldn't record your prayer.");
    }
    return { ok: true };
  });
