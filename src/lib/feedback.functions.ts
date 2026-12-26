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
    const authenticatedUserId = typeof context.userId === "string" ? context.userId.trim() : "";
    if (!authenticatedUserId) {
      throw new Response("Unauthorized: Please sign in to submit feedback.", { status: 401 });
    }
    const { checkFeedbackLimit, sanitizeMultilineInput } = await import("./rate-limit.server");
    const gate = checkFeedbackLimit(authenticatedUserId);
    if (!gate.allowed) {
      throw new Error("Please wait a moment before sending another note.");
    }
    const cleanBody = sanitizeMultilineInput(data.body, 2000);
    if (cleanBody.length < 3) {
      throw new Error("Please write a short note before sending.");
    }
    // Always overwrite/attach user_id strictly from the verified server session.
    const { error } = await context.supabase
      .from("feedback")
      .insert({ user_id: authenticatedUserId, category: data.category, body: cleanBody });
    if (error) {
      console.error("[submitFeedback] insert failed:", error.code ?? "unknown");
      throw new Error("Couldn't send your feedback right now. Please try again.");
    }
    return { ok: true };
  });
