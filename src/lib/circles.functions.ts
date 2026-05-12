import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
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
    const { data: row, error } = await context.supabase
      .from("circles")
      .insert({ name: data.name, owner_id: context.userId })
      .select("id")
      .maybeSingle();
    if (error) {
      console.error("[createCircle] supabase error:", error);
      throw new Error(`Couldn't create circle: ${error.message}`);
    }
    if (!row) throw new Error("Couldn't create circle: no row returned.");
    return { id: row.id };
  });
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
