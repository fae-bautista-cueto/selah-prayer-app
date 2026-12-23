import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SelahNotificationItem } from "@/lib/notifications";

export type NotificationFeedResponse = {
  items: SelahNotificationItem[];
};

/**
 * Pure feed assembler so unit tests and the server function share identical
 * copy, ordering, and deep-link routing across all calm notification types.
 */
export function assembleNotificationItems(input: {
  prayersOffered: Array<{
    id: string;
    requestId: string;
    createdAt: string;
    prayerMessage: string | null;
  }>;
  encouragements: Array<{
    id: string;
    requestId: string;
    body: string | null;
    createdAt: string;
    from: string | null;
    prayerMessage: string | null;
  }>;
  incomingConnects: Array<{
    id: string;
    createdAt: string;
    from: string | null;
    prayerMessage: string | null;
  }>;
  acceptedConnects: Array<{
    id: string;
    createdAt: string;
    peerName: string | null;
    prayerMessage: string | null;
  }>;
}): SelahNotificationItem[] {
  const items: SelahNotificationItem[] = [];

  for (const offer of input.prayersOffered) {
    items.push({
      id: `prayer_committed:${offer.id}`,
      kind: "prayer_committed",
      title: "Someone, somewhere, just prayed for you.",
      body: offer.prayerMessage ? `On your prayer: “${truncate(offer.prayerMessage, 96)}”` : null,
      createdAt: offer.createdAt,
      target: { to: "/profile", search: { tab: "prayers", prayerId: offer.requestId } },
      metaLabel: "Prayer lifted",
      nonUrgent: false,
    });
  }

  for (const enc of input.encouragements) {
    items.push({
      id: `encouragement_received:${enc.id}`,
      kind: "encouragement_received",
      title: "Someone left a quiet word of encouragement on your prayer.",
      body: enc.body ? `“${truncate(enc.body, 110)}”` : null,
      createdAt: enc.createdAt,
      target: { to: "/profile", search: { tab: "prayers", prayerId: enc.requestId } },
      metaLabel: enc.from ? `From ${enc.from}` : "Encouragement",
      nonUrgent: false,
    });
  }

  for (const conn of input.incomingConnects) {
    const who = conn.from?.trim() || "A fellow believer";
    items.push({
      id: `connection_request:${conn.id}`,
      kind: "connection_request",
      title: `${who} is open to connect over your prayer.`,
      body: conn.prayerMessage ? `Over prayer: “${truncate(conn.prayerMessage, 90)}”` : null,
      createdAt: conn.createdAt,
      target: { to: "/profile", search: { tab: "connections" } },
      metaLabel: "Connection request",
      nonUrgent: false,
    });
  }

  for (const acc of input.acceptedConnects) {
    const who = acc.peerName?.trim() || "A fellow believer";
    items.push({
      id: `connection_accepted:${acc.id}`,
      kind: "connection_accepted",
      title: `${who} accepted your connection request.`,
      body: acc.prayerMessage ? `Connected over: “${truncate(acc.prayerMessage, 90)}”` : null,
      createdAt: acc.createdAt,
      target: { to: "/profile", search: { tab: "connections" } },
      metaLabel: "Connected",
      nonUrgent: true,
    });
  }

  return items.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

function truncate(text: string, max: number): string {
  const clean = text.trim().replace(/\s+/g, " ");
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/**
 * Fetches the authenticated user's calm in-app notification feed directly from
 * authoritative prayer, encouragement, and connection records.
 * Strict server-side ownership enforcement: only events belonging to context.userId are returned.
 */
export const listMyNotifications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<NotificationFeedResponse> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;

    const [ownPrayersRes, incomingConnRes, acceptedConnRes] = await Promise.all([
      supabaseAdmin
        .from("prayer_requests")
        .select("id, message")
        .eq("user_id", userId)
        .neq("status", "removed")
        .order("created_at", { ascending: false })
        .limit(50),
      supabaseAdmin
        .from("connect_requests")
        .select("id, created_at, request_id, requester_id")
        .eq("recipient_id", userId)
        .eq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(30),
      supabaseAdmin
        .from("connect_requests")
        .select("id, created_at, request_id, recipient_id")
        .eq("requester_id", userId)
        .eq("status", "accepted")
        .order("created_at", { ascending: false })
        .limit(30),
    ]);

    const ownPrayers = ownPrayersRes.data ?? [];
    const ownPrayerIds = ownPrayers.map((p) => p.id);
    const ownPrayerMap = new Map(ownPrayers.map((p) => [p.id, p.message]));

    const incomingRows = incomingConnRes.data ?? [];
    const acceptedRows = acceptedConnRes.data ?? [];

    const extraPrayerIds = Array.from(
      new Set(
        [...incomingRows, ...acceptedRows]
          .map((c) => c.request_id)
          .filter((id): id is string => Boolean(id))
          .filter((id) => !ownPrayerMap.has(id)),
      ),
    );

    const [offeredRes, responsesRes, extraPrayersRes] = await Promise.all([
      ownPrayerIds.length > 0
        ? supabaseAdmin
            .from("prayers_offered")
            .select("id, request_id, user_id, created_at")
            .in("request_id", ownPrayerIds)
            .neq("user_id", userId)
            .order("created_at", { ascending: false })
            .limit(40)
        : Promise.resolve({ data: [] }),
      ownPrayerIds.length > 0
        ? supabaseAdmin
            .from("prayer_responses")
            .select("id, request_id, responder_id, body, status, created_at")
            .in("request_id", ownPrayerIds)
            .neq("status", "declined")
            .neq("responder_id", userId)
            .order("created_at", { ascending: false })
            .limit(40)
        : Promise.resolve({ data: [] }),
      extraPrayerIds.length > 0
        ? supabaseAdmin
            .from("prayer_requests")
            .select("id, message")
            .in("id", extraPrayerIds)
        : Promise.resolve({ data: [] }),
    ]);

    for (const ep of extraPrayersRes.data ?? []) {
      ownPrayerMap.set(ep.id, ep.message);
    }

    const offeredRows = offeredRes.data ?? [];
    const responseRows = responsesRes.data ?? [];

    const profileIds = Array.from(
      new Set([
        ...responseRows.map((r) => r.responder_id),
        ...incomingRows.map((c) => c.requester_id),
        ...acceptedRows.map((c) => c.recipient_id),
      ]),
    );

    const names = new Map<string, string>();
    if (profileIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from("profiles")
        .select("id, display_name")
        .in("id", profileIds);
      for (const p of profiles ?? []) {
        if (p.display_name) names.set(p.id, p.display_name);
      }
    }

    const items = assembleNotificationItems({
      prayersOffered: offeredRows.map((o) => ({
        id: o.id,
        requestId: o.request_id,
        createdAt: o.created_at,
        prayerMessage: ownPrayerMap.get(o.request_id) ?? null,
      })),
      encouragements: responseRows
        .filter((r) => Boolean(r.body))
        .map((r) => ({
          id: r.id,
          requestId: r.request_id,
          body: r.body,
          createdAt: r.created_at,
          from: names.get(r.responder_id) ?? null,
          prayerMessage: ownPrayerMap.get(r.request_id) ?? null,
        })),
      incomingConnects: incomingRows.map((c) => ({
        id: c.id,
        createdAt: c.created_at,
        from: names.get(c.requester_id) ?? null,
        prayerMessage: c.request_id ? (ownPrayerMap.get(c.request_id) ?? null) : null,
      })),
      acceptedConnects: acceptedRows.map((c) => ({
        id: c.id,
        createdAt: c.created_at,
        peerName: names.get(c.recipient_id) ?? null,
        prayerMessage: c.request_id ? (ownPrayerMap.get(c.request_id) ?? null) : null,
      })),
    });

    return { items: items.slice(0, 60) };
  });
