import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createLovableAiGatewayProvider } from "./ai-gateway";
import { generateText } from "ai";
import { z } from "zod";

const ContextSchema = z.object({
  speaker: z.string(),
  audience: z.string(),
  setting: z.string(),
});

const GuidanceSchema = z.object({
  scripture: z.object({
    reference: z.string(),
    text: z.string(),
    translation: z.string().default("ESV"),
  }),
  context: ContextSchema,
});

export type VerseContext = z.infer<typeof ContextSchema>;

const SYSTEM_PROMPT = `You are Selah, a gentle biblical companion. A user shares what they are going through. Choose ONE passage (1-3 verses) most fitting to their need and describe its original context.

Tone: calm, intentional, emotionally safe. Never use exclamation marks. Never quote the user back verbatim.`;

const JSON_SYSTEM_PROMPT = `${SYSTEM_PROMPT}

Return only valid JSON with this exact shape:
{
  "scripture": { "reference": "", "text": "", "translation": "ESV" },
  "context": {
    "speaker": "Who spoke or wrote these words (1 short sentence).",
    "audience": "Who it was originally addressed to (1 short sentence).",
    "setting": "When and where, and what was happening (1-2 short sentences)."
  }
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
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  let jsonText: string | undefined;
  if (cleaned.startsWith("{")) jsonText = cleaned;
  else {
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
  context: {
    speaker: "King David, while hiding from danger.",
    audience: "Worshipers gathered to sing — anyone weary or afraid.",
    setting: "Likely composed after David escaped from Abimelech; a song of deliverance reminding the lowly that God draws close.",
  },
};

/** Parses the stored `sessions.context` value — supports both new JSON and legacy plain text. */
export function parseStoredContext(raw: string | null | undefined): VerseContext {
  if (!raw) return { speaker: "", audience: "", setting: "" };
  try {
    const parsed = JSON.parse(raw);
    return ContextSchema.parse(parsed);
  } catch {
    return { speaker: "", audience: "", setting: raw };
  }
}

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
        context: JSON.stringify(output.context),
        understanding: "",
        application: "",
        prayer: "",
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
