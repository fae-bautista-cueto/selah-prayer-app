import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { z } from "zod";

export type MyCircleRow = {
  id: string;
  name: string;
  owner_id: string;
  created_at: string;
  member_count: number;
  last_activity_at: string;
};

export const listMyCircles = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyCircleRow[]> => {
    const { data, error } = await context.supabase
      .from("circles")
      .select("id, name, owner_id, created_at")
      .order("created_at", { ascending: false });
    if (error) throw new Error("Couldn't load circles.");
    const circles = data ?? [];
    if (circles.length === 0) return [];
    const ids = circles.map((c) => c.id);
    const { data: members } = await context.supabase
      .from("circle_members")
      .select("circle_id, joined_at")
      .in("circle_id", ids);
    const counts = new Map<string, number>();
    const lastJoin = new Map<string, string>();
    for (const m of members ?? []) {
      counts.set(m.circle_id, (counts.get(m.circle_id) ?? 0) + 1);
      const prev = lastJoin.get(m.circle_id);
      if (!prev || m.joined_at > prev) lastJoin.set(m.circle_id, m.joined_at);
    }
    return circles.map((c) => ({
      ...c,
      member_count: counts.get(c.id) ?? 0,
      last_activity_at: lastJoin.get(c.id) ?? c.created_at,
    }));
  });

export const createCircle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { name: string }) =>
    z.object({ name: z.string().trim().min(1).max(60) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    // Use admin client: middleware already verified the user JWT and we
    // pin owner_id to the verified userId, so RLS is enforced in code.
    // This avoids supabase-js dropping the per-request Authorization header
    // during a token refresh and inserting under the anon role.
    const { data: row, error } = await supabaseAdmin
      .from("circles")
      .insert({ name: data.name, owner_id: context.userId })
      .select("id")
      .maybeSingle();
    if (error) {
      console.error("[createCircle] supabase error:", error);
      // Surface the underlying Postgres message (e.g. circle cap, account limited).
      throw new Error(error.message || "Couldn't create circle.");
    }
    if (!row) throw new Error("Couldn't create circle: no row returned.");
    return { id: row.id };
  });

export const getCircle = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const [{ data: circle }, { data: members }, { data: requests }] = await Promise.all([
      context.supabase.from("circles").select("*").eq("id", data.id).maybeSingle(),
      context.supabase.from("circle_members").select("user_id, role, joined_at").eq("circle_id", data.id),
      context.supabase
        .from("prayer_requests")
        .select("id, message, category, anonymous, created_at, user_id")
        .eq("circle_id", data.id)
        .order("created_at", { ascending: false }),
    ]);
    if (!circle) throw new Error("Circle not found.");
    return { circle, members: members ?? [], requests: requests ?? [] };
  });
