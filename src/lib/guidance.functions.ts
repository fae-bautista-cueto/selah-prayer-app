import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createLovableAiGatewayProvider } from "./ai-gateway";
import { generateText } from "ai";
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

const JSON_SYSTEM_PROMPT = `${SYSTEM_PROMPT}

Return only valid JSON with this exact shape:
{
  "scripture": { "reference": "", "text": "", "translation": "ESV" },
  "context": "",
  "understanding": "",
  "application": "",
  "prayer": ""
}
Do not wrap the JSON in markdown. Do not add any text outside the JSON.`;

class ParseFailed extends Error {
  preview: string;
  constructor(preview: string) {
    super(`PARSE_FAILED preview=${preview}`);
    this.name = "ParseFailed";
    this.preview = preview;
  }
}

function parseGuidance(text: string) {
  let cleaned = text.trim();
  // strip ```json ... ``` or ``` ... ``` fences
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();

  let jsonText: string | undefined;
  if (cleaned.startsWith("{")) {
    jsonText = cleaned;
  } else {
    // greedy match — first { to last }
    const first = cleaned.indexOf("{");
    const last = cleaned.lastIndexOf("}");
    if (first !== -1 && last > first) jsonText = cleaned.slice(first, last + 1);
  }

  if (!jsonText) throw new ParseFailed(text.slice(0, 200));

  try {
    return GuidanceSchema.parse(JSON.parse(jsonText));
  } catch {
    throw new ParseFailed(text.slice(0, 200));
  }
}

const FALLBACK_GUIDANCE: z.infer<typeof GuidanceSchema> = {
  scripture: {
    reference: "Psalm 34:18",
    text: "The Lord is near to the brokenhearted and saves the crushed in spirit.",
    translation: "ESV",
  },
  context: "Psalm 34 is David's song of deliverance, written when he was hiding from danger and felt undone. He addresses people who are weary and afraid, reminding them that God draws close in their lowest moments.",
  understanding: "Whatever you are carrying, this verse meets you where you are. Nearness is not a reward for getting it together; it is offered when the spirit feels crushed. You are not alone in this.",
  application: "Let yourself be still for a moment instead of fixing. Name what hurts honestly, and trust that being heard is the first kind of help.",
  prayer: "Lord, I bring You what I cannot carry alone. Be near in the places I have hidden. Quiet what is loud in me, and remind me that I am held. Amen.",
};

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
    const model = gateway("openai/gpt-5-mini");

    const userPrompt = `The person shares: "${data.input}"${data.category ? `\nCategory hint: ${data.category}` : ""}`;

    async function callOnce(extraSystem?: string) {
      const result = await generateText({
        model,
        system: extraSystem ? `${JSON_SYSTEM_PROMPT}\n\n${extraSystem}` : JSON_SYSTEM_PROMPT,
        prompt: userPrompt,
        temperature: 0.35,
      });
      return parseGuidance(result.text);
    }

    let output: z.infer<typeof GuidanceSchema>;
    try {
      try {
        output = await callOnce();
      } catch (e) {
        if (e instanceof ParseFailed) {
          console.warn(`[generateGuidance] PARSE_FAILED preview=${e.preview} — retrying`);
          output = await callOnce("Reminder: respond with JSON only. No prose, no markdown, no code fences.");
        } else {
          throw e;
        }
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error("[generateGuidance] AI call failed:", msg);
      if (msg.includes("429")) throw new Error("Too many requests right now. Please wait a moment and try again.");
      if (msg.includes("402")) throw new Error("AI credits exhausted. Please add credits in workspace settings.");
      // Deterministic safety net so the flow never deadends.
      output = FALLBACK_GUIDANCE;
    }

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
