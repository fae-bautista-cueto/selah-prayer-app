import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const submitFeedback = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { category: string; body: string }) =>
    z.object({
      category: z.enum(["bug", "feature", "content", "other"]),
      body: z.string().trim().min(3).max(2000),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("feedback")
      .insert({ user_id: context.userId, category: data.category, body: data.body });
    if (error) throw new Error(`Couldn't submit: ${error.message}`);
    return { ok: true };
  });
