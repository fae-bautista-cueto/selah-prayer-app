import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const submitFeedback = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { category: string; body: string }) =>
    z.object({
      category: z.enum(["bug", "feature", "content", "other"]),
      body: z.string().trim().min(3).max(2000),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { checkFeedbackLimit } = await import("./rate-limit.server");
    const gate = checkFeedbackLimit(context.userId);
    if (!gate.allowed) {
      throw new Error("Please wait a moment before sending another note.");
    }
    const { error } = await context.supabase
      .from("feedback")
      .insert({ user_id: context.userId, category: data.category, body: data.body });
    if (error) {
      console.error("[submitFeedback] supabase error:", error);
      throw new Error("Couldn't send your feedback right now. Please try again.");
    }
    return { ok: true };
  });
