import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export type PrayerRequestRow = {
  id: string;
  message: string;
  category: string | null;
  anonymous: boolean;
  created_at: string;
  /** Null for anonymous requests (redacted server-side to preserve anonymity). */
  user_id: string | null;
  lat: number | null;
  lng: number | null;
  status: "open" | "answered" | "removed";
};

/** ~1km precision — never store/expose finer location than this. */
function coarse(v: number | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  return Math.round(v * 100) / 100;
}

export const listPrayerRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ items: PrayerRequestRow[]; error: string | null }> => {
    // Caller is authenticated (middleware). The base table is owner-only at the
    // RLS level so identities/locations can never be read directly by clients;
    // the shared feed is assembled here and redacted before it leaves the server.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("prayer_requests")
      .select("id, message, category, anonymous, created_at, user_id, lat, lng, status")
      .neq("status", "removed")
      .eq("hidden_by_reports", false)
      .eq("pending_review", false)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) {
      console.error("[listPrayerRequests] supabase error:", error);
      return { items: [], error: error.message };
    }
    const items = (data ?? []).map((r) => ({
      ...r,
      // Redact the author's id on anonymous posts (owner still sees their own).
      user_id: r.anonymous && r.user_id !== context.userId ? null : r.user_id,
      lat: coarse(r.lat),
      lng: coarse(r.lng),
    })) as PrayerRequestRow[];
    return { items, error: null };
  });


export const createPrayerRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: {
    message: string;
    anonymous?: boolean;
    category?: string;
    lat?: number;
    lng?: number;
  }) =>
    z.object({
      message: z.string().trim().min(1).max(1000),
      anonymous: z.boolean().optional(),
      category: z.string().max(64).optional(),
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
        lat: coarse(data.lat),
        lng: coarse(data.lng),

      })
      .select("id")
      .maybeSingle();
    if (error) {
      console.error("[createPrayerRequest] supabase error:", error);
      throw new Error(`Couldn't share your request: ${error.message}`);
    }
    return { id: row?.id ?? null };
  });

export const updatePrayerRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string; message?: string; category?: string }) =>
    z.object({
      id: z.string().uuid(),
      message: z.string().trim().min(1).max(1000).optional(),
      category: z.string().max(64).optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const patch: { message?: string; category?: string } = {};
    if (data.message !== undefined) patch.message = data.message;
    if (data.category !== undefined) patch.category = data.category;
    const { error } = await context.supabase
      .from("prayer_requests").update(patch)
      .eq("id", data.id).eq("user_id", context.userId);
    if (error) throw new Error(`Couldn't update request: ${error.message}`);
    return { ok: true };
  });

export const markPrayerAnswered = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("prayer_requests").update({ status: "answered" })
      .eq("id", data.id).eq("user_id", context.userId);
    if (error) throw new Error(`Couldn't mark as answered: ${error.message}`);
    return { ok: true };
  });

export const removePrayerRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("prayer_requests").delete()
      .eq("id", data.id).eq("user_id", context.userId);
    if (error) throw new Error(`Couldn't remove request: ${error.message}`);
    return { ok: true };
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

export const respondToRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { requestId: string; body?: string }) =>
    z.object({
      requestId: z.string().uuid(),
      body: z.string().trim().min(1).max(500).optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("prayer_responses")
      .insert({
        request_id: data.requestId,
        responder_id: context.userId,
        body: data.body ?? null,
        status: "pending",
      });
    if (error) throw new Error(`Couldn't send: ${error.message}`);
    return { ok: true };
  });

export const requestConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { requestId: string }) =>
    z.object({ requestId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    // Resolve the recipient server-side; never trust a client-supplied user id.
    // The recipient id is used only to create the connect row — it is never returned.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: req, error: lookupError } = await supabaseAdmin
      .from("prayer_requests")
      .select("user_id, anonymous")
      .eq("id", data.requestId)
      .maybeSingle();
    if (lookupError || !req) throw new Error("That request is no longer available.");
    if (req.anonymous) throw new Error("This request was posted anonymously.");
    if (req.user_id === context.userId) throw new Error("That's your own request.");
    const { error } = await context.supabase
      .from("connect_requests")
      .insert({ request_id: data.requestId, requester_id: context.userId, recipient_id: req.user_id });
    if (error) throw new Error(`Couldn't connect: ${error.message}`);
    return { ok: true };
  });


export type ReceivedEncouragement = {
  id: string;
  body: string | null;
  created_at: string;
  status: "pending" | "approved" | "declined";
  approved_at: string | null;
  /** Display name of the sender, or null when they stay unnamed. */
  from: string | null;
};

export type ReceivedConnect = { id: string; created_at: string; from: string | null };

export type PrayersReceived = {
  prayCount: number;
  lastPrayedAt: string | null;
  pending: ReceivedEncouragement[];
  approved: ReceivedEncouragement[];
  connects: ReceivedConnect[];
};

/** Confirms the caller owns the request; throws otherwise. */
async function assertOwnsRequest(requestId: string, userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("prayer_requests")
    .select("user_id")
    .eq("id", requestId)
    .maybeSingle();
  if (error || !data) throw new Error("That prayer is no longer available.");
  if (data.user_id !== userId) throw new Error("That isn't your prayer.");
  return supabaseAdmin;
}

export const listReceivedForRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { requestId: string }) => z.object({ requestId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<PrayersReceived> => {
    const admin = await assertOwnsRequest(data.requestId, context.userId);

    const [offered, responses, connects] = await Promise.all([
      admin.from("prayers_offered").select("created_at").eq("request_id", data.requestId)
        .order("created_at", { ascending: false }),
      admin.from("prayer_responses")
        .select("id, body, created_at, status, approved_at, responder_id")
        .eq("request_id", data.requestId)
        .order("created_at", { ascending: false }),
      admin.from("connect_requests")
        .select("id, created_at, requester_id")
        .eq("request_id", data.requestId).eq("status", "pending")
        .order("created_at", { ascending: false }),
    ]);

    const ids = [
      ...(responses.data ?? []).map((r) => r.responder_id),
      ...(connects.data ?? []).map((c) => c.requester_id),
    ];
    const names = new Map<string, string>();
    if (ids.length > 0) {
      const { data: profiles } = await admin
        .from("profiles").select("id, display_name").in("id", Array.from(new Set(ids)));
      for (const p of profiles ?? []) if (p.display_name) names.set(p.id, p.display_name);
    }

    const mapped = (responses.data ?? []).map((r) => ({
      id: r.id,
      body: r.body,
      created_at: r.created_at,
      status: r.status,
      approved_at: r.approved_at,
      from: names.get(r.responder_id) ?? null,
    })) as ReceivedEncouragement[];

    return {
      prayCount: (offered.data ?? []).length,
      lastPrayedAt: offered.data?.[0]?.created_at ?? null,
      pending: mapped.filter((r) => r.status === "pending"),
      approved: mapped.filter((r) => r.status === "approved"),
      connects: (connects.data ?? []).map((c) => ({
        id: c.id,
        created_at: c.created_at,
        from: names.get(c.requester_id) ?? null,
      })),
    };
  });

export const decideResponse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { requestId: string; responseId: string; decision: "approved" | "declined" }) =>
    z.object({
      requestId: z.string().uuid(),
      responseId: z.string().uuid(),
      decision: z.enum(["approved", "declined"]),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const admin = await assertOwnsRequest(data.requestId, context.userId);
    const { error } = await admin
      .from("prayer_responses")
      .update({
        status: data.decision,
        approved_at: data.decision === "approved" ? new Date().toISOString() : null,
      })
      .eq("id", data.responseId)
      .eq("request_id", data.requestId);
    if (error) throw new Error("Couldn't save that decision.");
    return { ok: true };
  });

export const respondToConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { requestId: string; connectId: string; decision: "accepted" | "declined" }) =>
    z.object({
      requestId: z.string().uuid(),
      connectId: z.string().uuid(),
      decision: z.enum(["accepted", "declined"]),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const admin = await assertOwnsRequest(data.requestId, context.userId);
    const { error } = await admin
      .from("connect_requests")
      .update({ status: data.decision })
      .eq("id", data.connectId)
      .eq("request_id", data.requestId)
      .eq("recipient_id", context.userId);
    if (error) throw new Error("Couldn't save that decision.");
    return { ok: true };
  });

export const reportContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { subjectType: "prayer" | "comment"; subjectId: string; reason?: string }) =>
    z.object({
      subjectType: z.enum(["prayer", "comment"]),
      subjectId: z.string().uuid(),
      reason: z.string().max(500).optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("reports")
      .insert({
        subject_type: data.subjectType,
        subject_id: data.subjectId,
        reporter_id: context.userId,
        reason: data.reason ?? null,
      });
    if (error) throw new Error(`Couldn't report: ${error.message}`);
    return { ok: true };
  });
