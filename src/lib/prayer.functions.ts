import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { sanitizeSafeImageUrl } from "@/lib/safe-url";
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

const AUTO_REPORT_LIMIT_REASON = "auto: 3+ reports in 30d";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isAuthorizedModerator(claims: unknown): boolean {
  if (!claims || typeof claims !== "object") return false;
  const c = claims as Record<string, unknown>;
  if (c.is_moderator === true || c.role === "service_role") return true;
  const appMeta = c.app_metadata;
  if (appMeta && typeof appMeta === "object") {
    const meta = appMeta as Record<string, unknown>;
    if (meta.is_moderator === true) return true;
    if (meta.role === "moderator" || meta.role === "admin") return true;
  }
  return false;
}

async function clearAutoReportRestriction(
  admin: Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"],
  userId: string | null | undefined,
): Promise<void> {
  if (!userId || !UUID_RE.test(userId)) return;
  try {
    await admin
      .from("users_limited")
      .delete()
      .eq("user_id", userId)
      .eq("reason", AUTO_REPORT_LIMIT_REASON);
  } catch {
    // Non-fatal cleanup; never leak raw database errors.
  }
}

/**
 * "message" covers anything that sends new words or a report to someone else; "action" covers
 * one-tap updates, which have their own, much larger limit.
 */
async function assertPrayerWriteAllowed(
  userId: string,
  errorMessage: string,
  kind: "message" | "action" = "message",
): Promise<void> {
  const { checkPrayerActionLimit, checkPrayerWriteLimit } = await import("./rate-limit.server");
  const gate = kind === "action" ? checkPrayerActionLimit(userId) : checkPrayerWriteLimit(userId);
  if (!gate.allowed) {
    throw new Error(errorMessage);
  }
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
      console.error("[listPrayerRequests] query failed:", error.code ?? "unknown");
      return { items: [], error: "Couldn't load prayer requests right now." };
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
  .validator(
    (data: {
      message: string;
      anonymous?: boolean;
      category?: string;
      lat?: number;
      lng?: number;
    }) =>
      z
        .object({
          message: z.string().trim().min(1).max(1000),
          anonymous: z.boolean().optional(),
          category: z.string().max(64).optional(),
          lat: z.number().min(-90).max(90).optional(),
          lng: z.number().min(-180).max(180).optional(),
        })
        .parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertPrayerWriteAllowed(
      context.userId,
      "Please pause for a moment before sharing another prayer request.",
    );
    const [{ sanitizeMultilineInput, sanitizeSearchInput }, { supabaseAdmin }] = await Promise.all([
      import("./rate-limit.server"),
      import("@/integrations/supabase/client.server"),
    ]);
    const cleanMessage = sanitizeMultilineInput(data.message, 1000);
    if (!cleanMessage) {
      throw new Error("Please enter a prayer request before sharing.");
    }
    const cleanCategory =
      data.category !== undefined ? sanitizeSearchInput(data.category, 64) || null : null;

    // Repeated user reports must never auto-restrict a prayer owner for 30 days
    // or force their new prayers into pending_review.
    await clearAutoReportRestriction(supabaseAdmin, context.userId);

    const { error, data: row } = await context.supabase
      .from("prayer_requests")
      .insert({
        user_id: context.userId,
        message: cleanMessage,
        anonymous: data.anonymous ?? false,
        category: cleanCategory,
        lat: coarse(data.lat),
        lng: coarse(data.lng),
        status: "open",
        hidden_by_reports: false,
        pending_review: false,
      })
      .select("id")
      .maybeSingle();
    if (error) {
      console.error("[createPrayerRequest] insert failed:", error.code ?? "unknown");
      throw new Error("Couldn't share your request right now. Please try again.");
    }
    return { id: row?.id ?? null };
  });

export const updatePrayerRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string; message?: string; category?: string }) =>
    z
      .object({
        id: z.string().uuid(),
        message: z.string().trim().min(1).max(1000).optional(),
        category: z.string().max(64).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertPrayerWriteAllowed(
      context.userId,
      "Please pause for a moment before updating another prayer request.",
      "action",
    );
    await assertOwnsRequest(data.id, context.userId, { rejectRemoved: true });
    const { sanitizeMultilineInput, sanitizeSearchInput } = await import("./rate-limit.server");
    const patch: { message?: string; category?: string | null } = {};
    if (data.message !== undefined) {
      const cleanMessage = sanitizeMultilineInput(data.message, 1000);
      if (!cleanMessage) throw new Error("Prayer message cannot be empty.");
      patch.message = cleanMessage;
    }
    if (data.category !== undefined) {
      patch.category = sanitizeSearchInput(data.category, 64) || null;
    }
    const { error } = await context.supabase
      .from("prayer_requests")
      .update(patch)
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) {
      console.error("[updatePrayerRequest] update failed:", error.code ?? "unknown");
      throw new Error("Couldn't update request.");
    }
    return { ok: true };
  });

export const markPrayerAnswered = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertPrayerWriteAllowed(
      context.userId,
      "Please pause for a moment before updating another prayer request.",
      "action",
    );
    await assertOwnsRequest(data.id, context.userId, { rejectRemoved: true });
    const { error } = await context.supabase
      .from("prayer_requests")
      .update({ status: "answered" })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) {
      console.error("[markPrayerAnswered] update failed:", error.code ?? "unknown");
      throw new Error("Couldn't mark as answered.");
    }
    return { ok: true };
  });

export const removePrayerRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertPrayerWriteAllowed(
      context.userId,
      "Please pause for a moment before removing another prayer request.",
      "action",
    );
    await assertOwnsRequest(data.id, context.userId);
    const { error } = await context.supabase
      .from("prayer_requests")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) {
      console.error("[removePrayerRequest] delete failed:", error.code ?? "unknown");
      throw new Error("Couldn't remove request.");
    }
    return { ok: true };
  });

export const offerPrayer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: { requestId: string }) =>
    z.object({ requestId: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertPrayerWriteAllowed(
      context.userId,
      "Please pause for a moment before recording another prayer.",
      "action",
    );
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: req, error: lookupError } = await supabaseAdmin
      .from("prayer_requests")
      .select("user_id, status, hidden_by_reports, pending_review")
      .eq("id", data.requestId)
      .maybeSingle();
    if (
      lookupError ||
      !req ||
      req.status === "removed" ||
      req.hidden_by_reports ||
      req.pending_review
    ) {
      throw new Error("This prayer is no longer available.");
    }
    if (req.user_id === context.userId) {
      return { ok: true, status: "own_prayer" as const };
    }
    const { error } = await context.supabase
      .from("prayers_offered")
      .insert({ request_id: data.requestId, user_id: context.userId });
    if (error) {
      if (error.message.toLowerCase().includes("duplicate")) {
        return { ok: true, status: "already_prayed" as const };
      }
      console.error("[offerPrayer] insert failed:", error.code ?? "unknown");
      throw new Error("Couldn't record your prayer.");
    }
    return { ok: true, status: "prayed" as const };
  });

export const removePrayerOffered = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: { requestId: string }) =>
    z.object({ requestId: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertPrayerWriteAllowed(
      context.userId,
      "Please pause for a moment before updating your prayer list.",
      "action",
    );
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existingOffer, error: lookupError } = await supabaseAdmin
      .from("prayers_offered")
      .select("id, user_id")
      .eq("request_id", data.requestId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (lookupError) {
      console.error("[removePrayerOffered] lookup failed:", lookupError.code ?? "unknown");
      throw new Error("Couldn't update your prayer list.");
    }
    if (!existingOffer) {
      return { ok: true };
    }
    if (existingOffer.user_id !== context.userId) {
      throw new Error("You can only remove your own prayer record.");
    }
    const { error } = await context.supabase
      .from("prayers_offered")
      .delete()
      .eq("id", existingOffer.id)
      .eq("request_id", data.requestId)
      .eq("user_id", context.userId);
    if (error) {
      console.error("[removePrayerOffered] delete failed:", error.code ?? "unknown");
      throw new Error("Couldn't update your prayer list.");
    }
    return { ok: true };
  });

export const respondToRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { requestId: string; body?: string }) =>
    z
      .object({
        requestId: z.string().uuid(),
        body: z.string().trim().min(1).max(500).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertPrayerWriteAllowed(
      context.userId,
      "Please pause for a moment before sending another encouragement.",
    );
    const [{ supabaseAdmin }, { sanitizeMultilineInput }] = await Promise.all([
      import("@/integrations/supabase/client.server"),
      import("./rate-limit.server"),
    ]);
    const { data: req, error: lookupError } = await supabaseAdmin
      .from("prayer_requests")
      .select("user_id, status, hidden_by_reports, pending_review")
      .eq("id", data.requestId)
      .maybeSingle();
    if (
      lookupError ||
      !req ||
      req.status === "removed" ||
      req.hidden_by_reports ||
      req.pending_review
    ) {
      throw new Error("This prayer is no longer available.");
    }
    if (req.user_id === context.userId) {
      throw new Error("You can't send an encouragement to your own prayer.");
    }
    const cleanBody =
      data.body !== undefined ? sanitizeMultilineInput(data.body, 500) || null : null;

    const { error } = await context.supabase.from("prayer_responses").insert({
      request_id: data.requestId,
      responder_id: context.userId,
      body: cleanBody,
      status: "pending",
    });
    if (error) {
      console.error("[respondToRequest] insert failed:", error.code ?? "unknown");
      throw new Error("Couldn't send encouragement right now.");
    }
    return { ok: true };
  });

export const requestConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { requestId: string; note?: string }) =>
    z
      .object({
        requestId: z.string().uuid(),
        note: z.string().trim().max(300).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertPrayerWriteAllowed(
      context.userId,
      "Please pause for a moment before sending another connection request.",
    );
    // Resolve the recipient server-side; never trust a client-supplied user id.
    const [{ supabaseAdmin }, { sanitizeMultilineInput }] = await Promise.all([
      import("@/integrations/supabase/client.server"),
      import("./rate-limit.server"),
    ]);
    const { data: req, error: lookupError } = await supabaseAdmin
      .from("prayer_requests")
      .select("user_id, anonymous, status, hidden_by_reports, pending_review")
      .eq("id", data.requestId)
      .maybeSingle();
    if (
      lookupError ||
      !req ||
      req.status === "removed" ||
      req.hidden_by_reports ||
      req.pending_review
    ) {
      throw new Error("That request is no longer available.");
    }
    if (req.anonymous) throw new Error("This request was posted anonymously.");
    if (req.user_id === context.userId) throw new Error("That's your own request.");

    // Prevent duplicate pending or accepted connection requests on the same prayer.
    const { data: existing } = await supabaseAdmin
      .from("connect_requests")
      .select("id, status")
      .eq("request_id", data.requestId)
      .eq("requester_id", context.userId)
      .in("status", ["pending", "accepted"])
      .maybeSingle();

    if (existing) {
      return { ok: true, id: existing.id, status: existing.status as "pending" | "accepted" };
    }

    const { data: inserted, error } = await context.supabase
      .from("connect_requests")
      .insert({
        request_id: data.requestId,
        requester_id: context.userId,
        recipient_id: req.user_id,
      })
      .select("id, status")
      .maybeSingle();
    if (error) {
      console.error("[requestConnect] insert failed:", error.code ?? "unknown");
      throw new Error("Couldn't send connection request right now.");
    }

    const connectId = inserted?.id ?? null;
    const cleanNote = data.note !== undefined ? sanitizeMultilineInput(data.note, 300) : "";
    if (connectId && cleanNote.length > 0) {
      try {
        await supabaseAdmin.from("messages").insert({
          connect_id: connectId,
          sender_id: context.userId,
          body: cleanNote,
        });
      } catch {
        // Optional intro note should never block the connection request.
      }
    }

    return { ok: true, id: connectId, status: "pending" as const };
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
  acceptedConnects: ReceivedConnect[];
};

/** Confirms the caller owns the request; throws otherwise. */
async function assertOwnsRequest(
  requestId: string,
  userId: string,
  options?: { rejectRemoved?: boolean },
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("prayer_requests")
    .select("user_id, status")
    .eq("id", requestId)
    .maybeSingle();
  if (error || !data) throw new Error("That prayer is no longer available.");
  if (data.user_id !== userId) throw new Error("That isn't your prayer.");
  if (options?.rejectRemoved && data.status === "removed") {
    throw new Error("That prayer is no longer available.");
  }
  return supabaseAdmin;
}

/**
 * Enforces participant-only access to private encouragements:
 * strictly readable/accessible ONLY by the reply author (responder_id === userId)
 * or the owner of the linked prayer request (prayer.user_id === userId).
 */
async function assertCanAccessEncouragement(responseId: string, userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: response, error: respErr } = await supabaseAdmin
    .from("prayer_responses")
    .select("id, request_id, responder_id, status")
    .eq("id", responseId)
    .maybeSingle();
  if (respErr || !response) {
    throw new Error("That encouragement is no longer available.");
  }
  const { data: prayer, error: prayerErr } = await supabaseAdmin
    .from("prayer_requests")
    .select("id, user_id")
    .eq("id", response.request_id)
    .maybeSingle();
  if (prayerErr || !prayer) {
    throw new Error("That encouragement is no longer available.");
  }
  const isAuthor = response.responder_id === userId;
  const isPrayerOwner = prayer.user_id === userId;
  if (!isAuthor && !isPrayerOwner) {
    throw new Error("That encouragement is no longer available.");
  }
  return { admin: supabaseAdmin, response, prayer };
}

export const listReceivedForRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { requestId: string }) => z.object({ requestId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<PrayersReceived> => {
    const admin = await assertOwnsRequest(data.requestId, context.userId);

    const [offered, responses, connects] = await Promise.all([
      admin
        .from("prayers_offered")
        .select("created_at")
        .eq("request_id", data.requestId)
        .order("created_at", { ascending: false }),
      admin
        .from("prayer_responses")
        .select("id, body, created_at, status, approved_at, responder_id")
        .eq("request_id", data.requestId)
        .order("created_at", { ascending: false }),
      admin
        .from("connect_requests")
        .select("id, created_at, requester_id, status")
        .eq("request_id", data.requestId)
        .in("status", ["pending", "accepted"])
        .order("created_at", { ascending: false }),
    ]);

    const ids = [
      ...(responses.data ?? []).map((r) => r.responder_id),
      ...(connects.data ?? []).map((c) => c.requester_id),
    ];
    const names = new Map<string, string>();
    if (ids.length > 0) {
      const { data: profiles } = await admin
        .from("profiles")
        .select("id, display_name")
        .in("id", Array.from(new Set(ids)));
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

    const allConnects = connects.data ?? [];

    return {
      prayCount: (offered.data ?? []).length,
      lastPrayedAt: offered.data?.[0]?.created_at ?? null,
      pending: mapped.filter((r) => r.status === "pending"),
      approved: mapped.filter((r) => r.status === "approved"),
      connects: allConnects
        .filter((c) => c.status === "pending")
        .map((c) => ({
          id: c.id,
          created_at: c.created_at,
          from: names.get(c.requester_id) ?? null,
        })),
      acceptedConnects: allConnects
        .filter((c) => c.status === "accepted")
        .map((c) => ({
          id: c.id,
          created_at: c.created_at,
          from: names.get(c.requester_id) ?? null,
        })),
    };
  });

export const decideResponse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { requestId: string; responseId: string; decision: "approved" | "declined" }) =>
    z
      .object({
        requestId: z.string().uuid(),
        responseId: z.string().uuid(),
        decision: z.enum(["approved", "declined"]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertPrayerWriteAllowed(
      context.userId,
      "Please pause for a moment before saving another decision.",
      "action",
    );
    const admin = await assertOwnsRequest(data.requestId, context.userId);

    const { data: existing, error: fetchErr } = await admin
      .from("prayer_responses")
      .select("id, request_id, status")
      .eq("id", data.responseId)
      .eq("request_id", data.requestId)
      .maybeSingle();
    if (fetchErr || !existing) {
      throw new Error("That encouragement is no longer available.");
    }
    if (existing.status === "approved") {
      throw new Error("Approved encouragements cannot be changed back to pending or declined.");
    }
    if (existing.status !== "pending") {
      throw new Error("This encouragement has already been decided.");
    }

    const { data: updated, error } = await admin
      .from("prayer_responses")
      .update({
        status: data.decision,
        approved_at: data.decision === "approved" ? new Date().toISOString() : null,
      })
      .eq("id", data.responseId)
      .eq("request_id", data.requestId)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();
    if (error || !updated) {
      if (error) {
        console.error("[decideResponse] update failed:", error.code ?? "unknown");
      }
      throw new Error("Couldn't save that decision.");
    }
    return { ok: true };
  });

export const respondToConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    (d: { requestId?: string; connectId: string; decision: "accepted" | "declined" }) =>
      z
        .object({
          requestId: z.string().uuid().optional(),
          connectId: z.string().uuid(),
          decision: z.enum(["accepted", "declined"]),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertPrayerWriteAllowed(
      context.userId,
      "Please pause for a moment before responding to another request.",
      "action",
    );
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error: fetchErr } = await supabaseAdmin
      .from("connect_requests")
      .select("id, recipient_id, request_id, status")
      .eq("id", data.connectId)
      .maybeSingle();

    if (fetchErr || !row) throw new Error("That connection request is no longer available.");
    if (row.recipient_id !== context.userId) {
      throw new Error("Only the recipient can respond to this request.");
    }
    if (data.requestId && row.request_id && row.request_id !== data.requestId) {
      throw new Error("Connection request mismatch.");
    }
    if (row.status !== "pending") {
      return { ok: true, status: row.status };
    }

    const { error } = await supabaseAdmin
      .from("connect_requests")
      .update({ status: data.decision })
      .eq("id", data.connectId)
      .eq("recipient_id", context.userId)
      .eq("status", "pending");
    if (error) throw new Error("Couldn't save that decision.");
    return { ok: true, status: data.decision };
  });

export const cancelConnectRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { connectId: string }) => z.object({ connectId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertPrayerWriteAllowed(
      context.userId,
      "Please pause for a moment before withdrawing another request.",
      "action",
    );
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error: fetchErr } = await supabaseAdmin
      .from("connect_requests")
      .select("id, requester_id, request_id, status")
      .eq("id", data.connectId)
      .maybeSingle();

    if (fetchErr || !row) throw new Error("That connection request is no longer available.");
    if (row.requester_id !== context.userId) {
      throw new Error("You can only withdraw requests you sent.");
    }
    if (row.status !== "pending") {
      throw new Error("Only pending requests can be withdrawn.");
    }

    const { error: msgDeleteErr } = await supabaseAdmin
      .from("messages")
      .delete()
      .eq("connect_id", data.connectId);
    if (msgDeleteErr) {
      console.error("[cancelConnectRequest] messages delete failed:", msgDeleteErr.code ?? "unknown");
      throw new Error("Couldn't withdraw that request.");
    }

    const { error } = await supabaseAdmin
      .from("connect_requests")
      .delete()
      .eq("id", data.connectId)
      .eq("requester_id", context.userId)
      .eq("status", "pending");
    if (error) {
      console.error("[cancelConnectRequest] delete failed:", error.code ?? "unknown");
      throw new Error("Couldn't withdraw that request.");
    }
    return { ok: true, requestId: row.request_id };
  });

export const removeConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { connectId: string }) => z.object({ connectId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertPrayerWriteAllowed(
      context.userId,
      "Please pause for a moment before removing another connection.",
      "action",
    );
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error: fetchErr } = await supabaseAdmin
      .from("connect_requests")
      .select("id, requester_id, recipient_id, request_id, status")
      .eq("id", data.connectId)
      .maybeSingle();

    if (fetchErr || !row) throw new Error("That connection is no longer available.");
    if (row.requester_id !== context.userId && row.recipient_id !== context.userId) {
      throw new Error("You aren't part of this connection.");
    }

    const { error: msgDeleteErr } = await supabaseAdmin
      .from("messages")
      .delete()
      .eq("connect_id", data.connectId);
    if (msgDeleteErr) {
      console.error("[removeConnection] messages delete failed:", msgDeleteErr.code ?? "unknown");
      throw new Error("Couldn't remove that connection.");
    }

    const participantColumn =
      row.requester_id === context.userId ? "requester_id" : "recipient_id";
    const { error } = await supabaseAdmin
      .from("connect_requests")
      .delete()
      .eq("id", data.connectId)
      .eq(participantColumn, context.userId);
    if (error) {
      console.error("[removeConnection] delete failed:", error.code ?? "unknown");
      throw new Error("Couldn't remove that connection.");
    }
    return { ok: true, requestId: row.request_id };
  });

export type ConnectionMessageItem = {
  id: string;
  connectId: string;
  senderId: string;
  isMine: boolean;
  body: string;
  createdAt: string;
};

export type ConnectionPrayerPreview = {
  id: string;
  message: string;
  category: string | null;
  status: "open" | "answered" | "removed";
  createdAt: string;
};

export type ConnectionItem = {
  id: string;
  status: "pending" | "accepted" | "declined";
  direction: "incoming" | "sent";
  createdAt: string;
  requestId: string | null;
  prayerMessage: string | null;
  prayerCategory: string | null;
  prayerStatus: "open" | "answered" | "removed" | null;
  peerName: string;
  peerAvatarUrl: string | null;
  introNote: string | null;
  messages: ConnectionMessageItem[];
  peerActivePrayers: ConnectionPrayerPreview[];
};

export type MyConnectionsData = {
  incoming: ConnectionItem[];
  sent: ConnectionItem[];
  connected: ConnectionItem[];
  byPrayerId: Record<string, "pending" | "accepted">;
};

export const listMyConnections = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyConnectionsData> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;
    if (!UUID_RE.test(userId)) {
      return { incoming: [], sent: [], connected: [], byPrayerId: {} };
    }

    const { data: rows, error } = await supabaseAdmin
      .from("connect_requests")
      .select("id, created_at, request_id, requester_id, recipient_id, status")
      .or(`requester_id.eq.${userId},recipient_id.eq.${userId}`)
      .in("status", ["pending", "accepted"])
      .order("created_at", { ascending: false })
      .limit(100);

    if (error || !rows || rows.length === 0) {
      return { incoming: [], sent: [], connected: [], byPrayerId: {} };
    }

    const peerIds = Array.from(
      new Set(rows.map((r) => (r.requester_id === userId ? r.recipient_id : r.requester_id))),
    );
    const requestIds = Array.from(
      new Set(rows.map((r) => r.request_id).filter((id): id is string => Boolean(id))),
    );
    const connectIds = rows.map((r) => r.id);
    const connectedPeerIds = Array.from(
      new Set(
        rows
          .filter((r) => r.status === "accepted")
          .map((r) => (r.requester_id === userId ? r.recipient_id : r.requester_id)),
      ),
    );

    const [profilesRes, prayersRes, messagesRes, peerPrayersRes] = await Promise.all([
      peerIds.length > 0
        ? supabaseAdmin.from("profiles").select("id, display_name, avatar_url").in("id", peerIds)
        : Promise.resolve({ data: [] }),
      requestIds.length > 0
        ? supabaseAdmin
            .from("prayer_requests")
            .select("id, user_id, message, category, status, hidden_by_reports")
            .in("id", requestIds)
        : Promise.resolve({ data: [] }),
      connectIds.length > 0
        ? supabaseAdmin
            .from("messages")
            .select("id, connect_id, sender_id, body, created_at")
            .in("connect_id", connectIds)
            .order("created_at", { ascending: true })
        : Promise.resolve({ data: [] }),
      connectedPeerIds.length > 0
        ? supabaseAdmin
            .from("prayer_requests")
            .select("id, user_id, message, category, status, created_at")
            .in("user_id", connectedPeerIds)
            .eq("anonymous", false)
            .eq("status", "open")
            .eq("hidden_by_reports", false)
            .eq("pending_review", false)
            .order("created_at", { ascending: false })
            .limit(40)
        : Promise.resolve({ data: [] }),
    ]);

    const profileMap = new Map<string, { display_name: string | null; avatar_url: string | null }>();
    for (const p of profilesRes.data ?? []) {
      profileMap.set(p.id, { display_name: p.display_name, avatar_url: p.avatar_url });
    }

    const prayerMap = new Map<
      string,
      { message: string; category: string | null; status: "open" | "answered" | "removed" }
    >();
    for (const pr of prayersRes.data ?? []) {
      if ((pr.status === "removed" || pr.hidden_by_reports) && pr.user_id !== userId) {
        continue;
      }
      prayerMap.set(pr.id, { message: pr.message, category: pr.category, status: pr.status });
    }

    const messageMap = new Map<string, ConnectionMessageItem[]>();
    for (const m of messagesRes.data ?? []) {
      const list = messageMap.get(m.connect_id) ?? [];
      list.push({
        id: m.id,
        connectId: m.connect_id,
        senderId: m.sender_id,
        isMine: m.sender_id === userId,
        body: m.body,
        createdAt: m.created_at,
      });
      messageMap.set(m.connect_id, list);
    }

    const peerPrayersMap = new Map<string, ConnectionPrayerPreview[]>();
    for (const pp of peerPrayersRes.data ?? []) {
      const list = peerPrayersMap.get(pp.user_id) ?? [];
      if (list.length < 4) {
        list.push({
          id: pp.id,
          message: pp.message,
          category: pp.category,
          status: pp.status,
          createdAt: pp.created_at,
        });
      }
      peerPrayersMap.set(pp.user_id, list);
    }

    const incoming: ConnectionItem[] = [];
    const sent: ConnectionItem[] = [];
    const connected: ConnectionItem[] = [];
    const byPrayerId: Record<string, "pending" | "accepted"> = {};

    for (const r of rows) {
      const isIncoming = r.recipient_id === userId;
      const peerId = isIncoming ? r.requester_id : r.recipient_id;
      const peer = profileMap.get(peerId);
      const prayer = r.request_id ? prayerMap.get(r.request_id) : undefined;
      const msgs = messageMap.get(r.id) ?? [];

      const item: ConnectionItem = {
        id: r.id,
        status: r.status,
        direction: isIncoming ? "incoming" : "sent",
        createdAt: r.created_at,
        requestId: r.request_id,
        prayerMessage: prayer?.message ?? null,
        prayerCategory: prayer?.category ?? null,
        prayerStatus: prayer?.status ?? null,
        peerName: peer?.display_name?.trim() || "Fellow believer",
        peerAvatarUrl: sanitizeSafeImageUrl(peer?.avatar_url),
        introNote: msgs[0]?.body ?? null,
        messages: msgs,
        peerActivePrayers: r.status === "accepted" ? (peerPrayersMap.get(peerId) ?? []) : [],
      };

      if (r.request_id && (r.status === "pending" || r.status === "accepted")) {
        // Keep accepted precedence over pending if multiple exist
        if (byPrayerId[r.request_id] !== "accepted") {
          byPrayerId[r.request_id] = r.status;
        }
      }

      if (r.status === "accepted") {
        connected.push(item);
      } else if (r.status === "pending") {
        if (isIncoming) incoming.push(item);
        else sent.push(item);
      }
    }

    return { incoming, sent, connected, byPrayerId };
  });

export const sendConnectionMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { connectId: string; body: string }) =>
    z
      .object({
        connectId: z.string().uuid(),
        body: z.string().trim().min(1).max(500),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertPrayerWriteAllowed(
      context.userId,
      "Please pause for a moment before sending another note.",
    );
    const [{ supabaseAdmin }, { sanitizeMultilineInput }] = await Promise.all([
      import("@/integrations/supabase/client.server"),
      import("./rate-limit.server"),
    ]);
    const cleanBody = sanitizeMultilineInput(data.body, 500);
    if (!cleanBody) {
      throw new Error("Please write a short note first.");
    }
    const { data: row, error: fetchErr } = await supabaseAdmin
      .from("connect_requests")
      .select("id, requester_id, recipient_id, status")
      .eq("id", data.connectId)
      .maybeSingle();

    if (fetchErr || !row) throw new Error("That connection is no longer available.");
    if (row.requester_id !== context.userId && row.recipient_id !== context.userId) {
      throw new Error("You aren't part of this connection.");
    }
    if (row.status !== "accepted") {
      throw new Error("You can send a note once both sides have connected.");
    }

    const { data: msg, error } = await supabaseAdmin
      .from("messages")
      .insert({
        connect_id: data.connectId,
        sender_id: context.userId,
        body: cleanBody,
      })
      .select("id, created_at")
      .maybeSingle();

    if (error) {
      console.error("[sendConnectionMessage] insert failed:", error.code ?? "unknown");
      throw new Error("Couldn't send your note right now.");
    }
    return { ok: true, id: msg?.id ?? null, createdAt: msg?.created_at ?? new Date().toISOString() };
  });

export type MyPrayerActivityData = {
  myPrayers: Array<{
    id: string;
    message: string;
    category: string | null;
    anonymous: boolean;
    status: "open" | "answered" | "removed";
    createdAt: string;
    prayCount: number;
    pendingEncouragements: number;
    approvedEncouragements: number;
    pendingConnects: number;
  }>;
  prayedFor: Array<{
    requestId: string;
    offeredAt: string;
    message: string;
    category: string | null;
    status: "open" | "answered" | "removed";
    lat: number | null;
    lng: number | null;
  }>;
  encouragementsSent: Array<{
    id: string;
    requestId: string;
    body: string;
    status: "pending" | "approved" | "declined";
    createdAt: string;
    prayerMessage: string | null;
    prayerCategory: string | null;
  }>;
  encouragementsReceived: Array<{
    id: string;
    requestId: string;
    body: string;
    status: "pending" | "approved" | "declined";
    createdAt: string;
    from: string | null;
    prayerMessage: string | null;
    prayerCategory: string | null;
  }>;
};

export const listMyPrayerActivity = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyPrayerActivityData> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;

    const [ownPrayersRes, offeredRes, sentRespRes] = await Promise.all([
      supabaseAdmin
        .from("prayer_requests")
        .select("id, message, category, anonymous, status, created_at")
        .eq("user_id", userId)
        .neq("status", "removed")
        .order("created_at", { ascending: false })
        .limit(50),
      supabaseAdmin
        .from("prayers_offered")
        .select("request_id, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(100),
      supabaseAdmin
        .from("prayer_responses")
        .select("id, request_id, body, status, created_at")
        .eq("responder_id", userId)
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    const ownPrayers = ownPrayersRes.data ?? [];
    const ownPrayerIds = ownPrayers.map((p) => p.id);
    const offeredRows = offeredRes.data ?? [];
    const sentRows = sentRespRes.data ?? [];

    const referencedPrayerIds = Array.from(
      new Set([
        ...offeredRows.map((o) => o.request_id),
        ...sentRows.map((s) => s.request_id),
      ]),
    );

    const [
      ownOfferedCountsRes,
      ownResponsesRes,
      ownConnectsRes,
      referencedPrayersRes,
    ] = await Promise.all([
      ownPrayerIds.length > 0
        ? supabaseAdmin
            .from("prayers_offered")
            .select("request_id")
            .in("request_id", ownPrayerIds)
        : Promise.resolve({ data: [] }),
      ownPrayerIds.length > 0
        ? supabaseAdmin
            .from("prayer_responses")
            .select("id, request_id, responder_id, body, status, created_at")
            .in("request_id", ownPrayerIds)
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [] }),
      ownPrayerIds.length > 0
        ? supabaseAdmin
            .from("connect_requests")
            .select("request_id, status")
            .in("request_id", ownPrayerIds)
            .eq("status", "pending")
        : Promise.resolve({ data: [] }),
      referencedPrayerIds.length > 0
        ? supabaseAdmin
            .from("prayer_requests")
            .select("id, message, category, status, lat, lng, hidden_by_reports")
            .in("id", referencedPrayerIds)
            // Same visibility rule as the public prayer list: the IDs come from
            // rows the caller can write, so never return a prayer they could
            // not already see there.
            .neq("status", "removed")
            .eq("hidden_by_reports", false)
            .eq("pending_review", false)
        : Promise.resolve({ data: [] }),
    ]);

    const ownPrayerMap = new Map(ownPrayers.map((p) => [p.id, p]));
    const refPrayerMap = new Map(
      (referencedPrayersRes.data ?? [])
        .filter((p) => !p.hidden_by_reports)
        .map((p) => [p.id, p]),
    );

    const prayCountByOwnId = new Map<string, number>();
    for (const o of ownOfferedCountsRes.data ?? []) {
      prayCountByOwnId.set(o.request_id, (prayCountByOwnId.get(o.request_id) ?? 0) + 1);
    }

    const pendingEncByOwnId = new Map<string, number>();
    const approvedEncByOwnId = new Map<string, number>();
    const responderIds = new Set<string>();
    const ownResponses = ownResponsesRes.data ?? [];
    for (const r of ownResponses) {
      responderIds.add(r.responder_id);
      if (r.status === "pending") {
        pendingEncByOwnId.set(r.request_id, (pendingEncByOwnId.get(r.request_id) ?? 0) + 1);
      } else if (r.status === "approved") {
        approvedEncByOwnId.set(r.request_id, (approvedEncByOwnId.get(r.request_id) ?? 0) + 1);
      }
    }

    const pendingConnectsByOwnId = new Map<string, number>();
    for (const c of ownConnectsRes.data ?? []) {
      if (c.request_id) {
        pendingConnectsByOwnId.set(c.request_id, (pendingConnectsByOwnId.get(c.request_id) ?? 0) + 1);
      }
    }

    const responderNames = new Map<string, string>();
    if (responderIds.size > 0) {
      const { data: profiles } = await supabaseAdmin
        .from("profiles")
        .select("id, display_name")
        .in("id", Array.from(responderIds));
      for (const p of profiles ?? []) {
        if (p.display_name) responderNames.set(p.id, p.display_name);
      }
    }

    const myPrayers = ownPrayers.map((p) => ({
      id: p.id,
      message: p.message,
      category: p.category,
      anonymous: p.anonymous,
      status: p.status,
      createdAt: p.created_at,
      prayCount: prayCountByOwnId.get(p.id) ?? 0,
      pendingEncouragements: pendingEncByOwnId.get(p.id) ?? 0,
      approvedEncouragements: approvedEncByOwnId.get(p.id) ?? 0,
      pendingConnects: pendingConnectsByOwnId.get(p.id) ?? 0,
    }));

    const seenOffered = new Set<string>();
    const prayedFor: MyPrayerActivityData["prayedFor"] = [];
    for (const o of offeredRows) {
      if (seenOffered.has(o.request_id)) continue;
      const pr = refPrayerMap.get(o.request_id);
      if (!pr) continue;
      seenOffered.add(o.request_id);
      prayedFor.push({
        requestId: o.request_id,
        offeredAt: o.created_at,
        message: pr.message,
        category: pr.category,
        status: pr.status,
        lat: coarse(pr.lat),
        lng: coarse(pr.lng),
      });
    }

    const encouragementsSent: MyPrayerActivityData["encouragementsSent"] = sentRows
      .filter((s) => Boolean(s.body))
      .map((s) => {
        const pr = refPrayerMap.get(s.request_id) ?? ownPrayerMap.get(s.request_id);
        return {
          id: s.id,
          requestId: s.request_id,
          body: s.body ?? "",
          status: s.status,
          createdAt: s.created_at,
          prayerMessage: pr?.message ?? null,
          prayerCategory: pr?.category ?? null,
        };
      });

    const encouragementsReceived: MyPrayerActivityData["encouragementsReceived"] = ownResponses
      .filter((r) => Boolean(r.body) && r.status !== "declined")
      .map((r) => {
        const pr = ownPrayerMap.get(r.request_id);
        return {
          id: r.id,
          requestId: r.request_id,
          body: r.body ?? "",
          status: r.status,
          createdAt: r.created_at,
          from: responderNames.get(r.responder_id) ?? null,
          prayerMessage: pr?.message ?? null,
          prayerCategory: pr?.category ?? null,
        };
      });

    return {
      myPrayers,
      prayedFor,
      encouragementsSent,
      encouragementsReceived,
    };
  });

export const reportContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    (d: {
      subjectType: "prayer" | "comment" | "connect_request";
      subjectId: string;
      reason?: string;
    }) =>
    z
      .object({
        subjectType: z.enum(["prayer", "comment", "connect_request"]),
        subjectId: z.string().uuid(),
        reason: z.string().max(500).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertPrayerWriteAllowed(
      context.userId,
      "Please wait a moment before sending another report.",
    );

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const callerIsModerator = isAuthorizedModerator(context.claims);
    let subjectOwnerId: string | null = null;
    let prayerWasHiddenBefore = false;

    if (data.subjectType === "prayer") {
      const { data: prayer, error: prayerErr } = await supabaseAdmin
        .from("prayer_requests")
        .select("id, user_id, status, hidden_by_reports")
        .eq("id", data.subjectId)
        .maybeSingle();
      if (prayerErr || !prayer || prayer.status === "removed") {
        throw new Error("That prayer request is no longer available.");
      }
      subjectOwnerId = prayer.user_id;
      prayerWasHiddenBefore = Boolean(prayer.hidden_by_reports);
    } else if (data.subjectType === "comment") {
      // Private encouragements are strictly accessible only to the reply author
      // or the owner of the linked prayer request.
      const { response } = await assertCanAccessEncouragement(data.subjectId, context.userId);
      subjectOwnerId = response.responder_id;
    } else if (data.subjectType === "connect_request") {
      // Only a verified participant in the connection request may report it.
      const { data: connect, error: connectErr } = await supabaseAdmin
        .from("connect_requests")
        .select("id, requester_id, recipient_id")
        .eq("id", data.subjectId)
        .maybeSingle();
      if (
        connectErr ||
        !connect ||
        (connect.requester_id !== context.userId && connect.recipient_id !== context.userId)
      ) {
        throw new Error("That connection request is no longer available.");
      }
      subjectOwnerId =
        connect.requester_id === context.userId ? connect.recipient_id : connect.requester_id;
    }

    // Prevent duplicate reports by the same user on the same item.
    const { data: existingReport } = await supabaseAdmin
      .from("reports")
      .select("id")
      .eq("reporter_id", context.userId)
      .eq("subject_type", data.subjectType)
      .eq("subject_id", data.subjectId)
      .maybeSingle();
    if (existingReport) {
      return { ok: true, alreadyReported: true };
    }

    const { sanitizeMultilineInput } = await import("./rate-limit.server");
    const cleanReason =
      data.reason !== undefined ? sanitizeMultilineInput(data.reason, 500) || null : null;

    const { error } = await context.supabase.from("reports").insert({
      subject_type: data.subjectType,
      subject_id: data.subjectId,
      reporter_id: context.userId,
      reason: cleanReason,
    });
    if (error) {
      console.error("[reportContent] insert failed:", error.code ?? "unknown");
      throw new Error("Couldn't submit report right now.");
    }

    // Flag reported content for moderator review ONLY — never allow a regular
    // signed-in user to hide another person's prayer via a report, and never
    // auto-restrict a prayer owner for 30 days based on repeated reports.
    if (data.subjectType === "prayer" && !callerIsModerator && !prayerWasHiddenBefore) {
      try {
        await supabaseAdmin
          .from("prayer_requests")
          .update({ hidden_by_reports: false })
          .eq("id", data.subjectId);
      } catch {
        // Non-fatal restore safeguard.
      }
    }
    if (subjectOwnerId) {
      await clearAutoReportRestriction(supabaseAdmin, subjectOwnerId);
    }

    return { ok: true, queuedForModeratorReview: true };
  });

/**
 * Moderator-only endpoint to hide, restore, or remove a prayer request.
 * Regular signed-in users are strictly rejected with HTTP 403.
 */
export const moderatePrayerRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    (d: {
      prayerId: string;
      hiddenByReports?: boolean;
      pendingReview?: boolean;
      status?: "open" | "removed";
    }) =>
      z
        .object({
          prayerId: z.string().uuid(),
          hiddenByReports: z.boolean().optional(),
          pendingReview: z.boolean().optional(),
          status: z.enum(["open", "removed"]).optional(),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    if (!isAuthorizedModerator(context.claims)) {
      throw new Response("Forbidden: Only authorized moderators can change prayer moderation status.", {
        status: 403,
      });
    }
    const patch: {
      hidden_by_reports?: boolean;
      pending_review?: boolean;
      status?: "open" | "removed";
    } = {};
    if (data.hiddenByReports !== undefined) patch.hidden_by_reports = data.hiddenByReports;
    if (data.pendingReview !== undefined) patch.pending_review = data.pendingReview;
    if (data.status !== undefined) patch.status = data.status;

    if (Object.keys(patch).length === 0) {
      return { ok: true };
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("prayer_requests")
      .update(patch)
      .eq("id", data.prayerId);
    if (error) {
      console.error("[moderatePrayerRequest] update failed:", error.code ?? "unknown");
      throw new Error("Couldn't update prayer moderation status.");
    }
    return { ok: true };
  });
