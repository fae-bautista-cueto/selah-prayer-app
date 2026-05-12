import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createLovableAiGatewayProvider } from "./ai-gateway";
import { generateText, Output } from "ai";
import { z } from "zod";

const GuidanceSchema = z.object({
  scripture: z.object({
    reference: z.string(),
    text: z.string(),
    translation: z.string().default("ESV"),
  }),
  context: z.string(),
  understanding: z.string(),
  application: z.string(),
  prayer: z.string(),
});

const SYSTEM_PROMPT = `You are Selah, a gentle biblical companion. A user shares what they are going through. Respond with five fields, in this order, no more:
- scripture: ONE passage (1-3 verses) most fitting to their need. Provide reference and full text.
- context: who wrote it, to whom, when, and the meaning of the passage in its original setting. At most 4 short sentences.
- understanding: a warm paragraph that connects the verse to the user's specific situation. Never preachy.
- application: 2-3 sentences of soft, practical guidance. No bullet lists, no commands.
- prayer: a short reflective prayer (3-5 sentences) the user can pray quietly, in first person ("I", "me"). Calm, intimate, never performative.

Tone everywhere: calm, intentional, emotionally safe. Never use exclamation marks. Never quote the user back verbatim.`;

export const generateGuidance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { input: string; category?: string }) => {
    const schema = z.object({
      input: z.string().trim().min(1).max(2000),
      category: z.string().max(64).optional(),
    });
    return schema.parse(data);
  })
  .handler(async ({ data, context }) => {
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("AI is not configured. Please try again later.");

    const gateway = createLovableAiGatewayProvider(apiKey);
    const model = gateway("google/gemini-2.5-flash");

    const userPrompt = `The person shares: "${data.input}"${data.category ? `\nCategory hint: ${data.category}` : ""}`;

    let result;
    try {
      result = await generateText({
        model,
        system: SYSTEM_PROMPT,
        prompt: userPrompt,
        experimental_output: Output.object({ schema: GuidanceSchema }),
      });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error("[generateGuidance] AI call failed:", msg);
      if (msg.includes("429")) throw new Error("Too many requests right now. Please wait a moment and try again.");
      if (msg.includes("402")) throw new Error("AI credits exhausted. Please add credits in workspace settings.");
      throw new Error("Couldn't reach the guidance service. Please try again.");
    }

    const output = result.experimental_output;

    const { supabase, userId } = context;
    const { data: session, error } = await supabase
      .from("sessions")
      .insert({
        user_id: userId,
        input_text: data.input,
        category: data.category ?? null,
        scripture_ref: output.scripture.reference,
        scripture_text: output.scripture.text,
        context: output.context,
        understanding: output.understanding,
        application: output.application,
        prayer: output.prayer,
      })
      .select("id")
      .single();

    if (error) throw new Error("Couldn't save your session. Please try again.");
    return { sessionId: session.id };
  });

export const getSession = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("sessions")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error || !row) throw new Error("Session not found.");
    return row;
  });
