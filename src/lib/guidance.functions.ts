import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const ContextSchema = z.object({
  who_wrote_it: z.string(),
  who_it_was_written_to: z.string(),
  what_it_means: z.string(),
  scholarship_note: z.string().nullish(),
});

/** Legacy shape stored on older sessions. */
const LegacyContextSchema = z.object({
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

const SYSTEM_PROMPT = `You are Selah. A user shares what they are going through. Choose ONE passage (1-3 verses) most fitting to their need, then describe its historical background.

Passage selection may be pastoral. The background fields must not be. Write them as a historian of the ancient world would: objective, descriptive, and grounded in mainstream academic biblical scholarship — including where that differs from traditional or denominational attribution (for example: the Pentateuch as composite and post-Mosaic, the Gospels as anonymous first-century Greek compositions, and only the seven undisputed letters treated as written by Paul). Where academic consensus is genuinely split, state the main positions instead of choosing one. No devotional interpretation, no application, no advice, no exclamation marks.`;

const JSON_SYSTEM_PROMPT = `${SYSTEM_PROMPT}

Return only valid JSON with this exact shape:
{
  "scripture": { "reference": "", "text": "", "translation": "ESV" },
  "context": {
    "who_wrote_it": "Authorship and dating per mainstream scholarship, and the circumstances of composition (2-3 sentences).",
    "who_it_was_written_to": "The original community or audience, their circumstances, and what their situation was (2-3 sentences).",
    "what_it_means": "What the passage meant in its original literary and historical setting, before any applied meaning (2-3 sentences).",
    "scholarship_note": "Only when scholarly consensus is genuinely split: the main positions. Otherwise null."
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
    who_wrote_it:
      "The psalm is formally anonymous; the Davidic superscription is a later editorial heading rather than evidence of authorship. It is an alphabetic acrostic, a form associated with scribal circles, and is dated anywhere from the late monarchy to the post-exilic period.",
    who_it_was_written_to:
      "An Israelite worshipping assembly, most plausibly the Second Temple community, including the poor and socially powerless whose position was precarious.",
    what_it_means:
      "The line sits in a thanksgiving-and-instruction sequence. The Hebrew terms rendered \"broken heart\" and \"crushed spirit\" describe affliction and low social standing rather than a modern interior emotional state, and the language of nearness is temple language locating the deity with the afflicted.",
    scholarship_note: "Dating is debated, from the late monarchy through the post-exilic period.",
  },
};

/** Parses the stored `sessions.context` value — supports both new JSON and legacy plain text. */
export function parseStoredContext(raw: string | null | undefined): VerseContext {
  const empty: VerseContext = {
    who_wrote_it: "",
    who_it_was_written_to: "",
    what_it_means: "",
    scholarship_note: null,
  };
  if (!raw) return empty;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ...empty, what_it_means: raw };
  }
  const current = ContextSchema.safeParse(parsed);
  if (current.success) return current.data;
  // Older sessions stored Speaker / Audience / Setting.
  const legacy = LegacyContextSchema.safeParse(parsed);
  if (legacy.success) {
    return {
      who_wrote_it: legacy.data.speaker,
      who_it_was_written_to: legacy.data.audience,
      what_it_means: legacy.data.setting,
      scholarship_note: null,
    };
  }
  return empty;
}

export const generateGuidance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    (data: {
      input: string;
      category?: string;
      reference?: string;
      verseText?: string;
      translation?: string;
    }) => {
      const schema = z.object({
        input: z.string().trim().min(1).max(2000),
        category: z.string().max(64).optional(),
        reference: z.string().trim().max(120).optional(),
        verseText: z.string().trim().max(4000).optional(),
        translation: z.string().trim().min(2).max(32).optional(),
      });
      return schema.parse(data);
    },
  )
  .handler(async ({ data, context }) => {
    const requestedTranslation = (data.translation || "web").toLowerCase();

    // Prefer our own stored historical context when we already have this passage,
    // while preserving the verbatim Bible API verse text in the user's selected translation.
    if (data.reference) {
      const { findLocalPassage } = await import("./bible.server");
      const local = await findLocalPassage(data.reference);
      if (local) {
        let finalRef = local.reference;
        let finalText = data.verseText?.trim() || local.text;
        if (!data.verseText && requestedTranslation) {
          try {
            const { fetchValidatedPassage } = await import("./tuxr-bible.server");
            const verified = await fetchValidatedPassage(data.reference, requestedTranslation);
            if (verified) {
              finalRef = verified.reference;
              finalText = verified.text;
            }
          } catch {
            // Fall back to local WEB text if Bible API is momentarily unreachable
          }
        }
        const { supabase, userId } = context;
        const { data: session, error } = await supabase
          .from("sessions")
          .insert({
            user_id: userId,
            input_text: data.input,
            category: data.category ?? null,
            scripture_ref: finalRef,
            scripture_text: finalText,
            context: JSON.stringify(local.context),
            understanding: "",
            application: "",
            prayer: "",
          })
          .select("id")
          .single();
        if (error) throw new Error("Couldn't save your session. Please try again.");
        return { sessionId: session.id };
      }
    }

    const { checkGuidanceLimit } = await import("./rate-limit.server");
    const gate = checkGuidanceLimit(context.userId);
    if (!gate.allowed) {
      throw new Error(
        `You've requested several reflections in a short time. Please wait about ${gate.retryAfterSeconds} seconds and try again.`,
      );
    }

    const lovableKey = process.env.LOVABLE_API_KEY?.trim();
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (!lovableKey && !geminiKey) {
      throw new Error("AI is not configured. Please try again later.");
    }

    const userPrompt = `The person shares: "${data.input}"${data.category ? `\nCategory hint: ${data.category}` : ""}${data.reference ? `\nPreferred passage reference: ${data.reference}` : ""}`;

    let output: z.infer<typeof GuidanceSchema>;
    if (lovableKey) {
      const [{ createLovableAiGatewayProvider }, { generateText }] = await Promise.all([
        import("./ai-gateway"),
        import("ai"),
      ]);
      const gateway = createLovableAiGatewayProvider(lovableKey);
      const model = gateway("openai/gpt-5-mini");

      async function callOnce(extraSystem?: string) {
        const result = await generateText({
          model,
          system: extraSystem ? `${JSON_SYSTEM_PROMPT}\n\n${extraSystem}` : JSON_SYSTEM_PROMPT,
          prompt: userPrompt,
          temperature: 0.35,
        });
        return parseGuidance(result.text);
      }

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
    } else {
      const [{ GoogleGenAI, ThinkingLevel, Type }, { fetchValidatedPassage }] = await Promise.all([
        import("@google/genai"),
        import("./tuxr-bible.server"),
      ]);
      const ai = new GoogleGenAI({
        apiKey: geminiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      });

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: userPrompt,
        config: {
          systemInstruction: SYSTEM_PROMPT,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              scripture: {
                type: Type.OBJECT,
                properties: {
                  reference: { type: Type.STRING },
                  text: { type: Type.STRING },
                  translation: { type: Type.STRING },
                },
                required: ["reference", "text"],
              },
              context: {
                type: Type.OBJECT,
                properties: {
                  who_wrote_it: { type: Type.STRING },
                  who_it_was_written_to: { type: Type.STRING },
                  what_it_means: { type: Type.STRING },
                  scholarship_note: { type: Type.STRING, nullable: true },
                },
                required: ["who_wrote_it", "who_it_was_written_to", "what_it_means"],
              },
            },
            required: ["scripture", "context"],
          },
        },
      });

      const rawText = response.text?.trim() ?? "";
      output = parseGuidance(rawText);

      // Verify Scripture verbatim against Tuxr Bible API so verse text is never altered or fabricated.
      const refToVerify = data.reference || output.scripture.reference;
      if (data.reference && data.verseText?.trim()) {
        output = {
          ...output,
          scripture: {
            reference: data.reference,
            text: data.verseText.trim(),
            translation: requestedTranslation.toUpperCase(),
          },
        };
      } else {
        try {
          const verified = await fetchValidatedPassage(refToVerify, requestedTranslation);
          if (verified) {
            output = {
              ...output,
              scripture: {
                reference: verified.reference,
                text: verified.text,
                translation: verified.translationId.toUpperCase(),
              },
            };
          }
        } catch {
          // Keep parsed output if Tuxr API is momentarily unreachable
        }
      }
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
  .validator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("sessions")
      .select("*")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error || !row) throw new Error("Session not found.");
    return row;
  });
