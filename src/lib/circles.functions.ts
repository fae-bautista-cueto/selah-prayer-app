import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { z } from "zod";

export const listMyCircles = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("circles")
      .select("id, name, owner_id, created_at")
      .order("created_at", { ascending: false });
    if (error) throw new Error("Couldn't load circles.");
    return data ?? [];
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
