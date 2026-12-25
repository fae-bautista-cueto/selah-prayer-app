/**
 * Server-only Gemini AI integration for Bible Topic Discovery.
 * Uses the @google/genai SDK exclusively on the server with process.env.GEMINI_API_KEY.
 *
 * Safeguard contract:
 * - Gemini interprets user queries and ranks/explains verified Bible passages.
 * - Gemini NEVER generates, alters, or supplies authoritative Scripture text.
 * - Every reference suggested by Gemini is validated via the Tuxr Bible API before display.
 */
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const MODEL_NAME = "gemini-4-hydrogen";

export type GeminiErrorCode =
  | "NOT_CONFIGURED"
  | "AUTH_FAILED"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "UNAVAILABLE";

export class GeminiApiError extends Error {
  code: GeminiErrorCode;

  constructor(code: GeminiErrorCode, message: string) {
    super(message);
    this.name = "GeminiApiError";
    this.code = code;
  }
}

export type TopicAnalysis = {
  mainTopic: string;
  topicSummary: string;
  relatedThemes: string[];
  searchKeywords: string[];
  suggestedReferences: string[];
  highlightTerms: string[];
  relatedExplorations: string[];
};

export type CandidatePassageForRanking = {
  id: string;
  reference: string;
  bookName: string;
  chapter: number;
  text: string;
};

export type RankedPassageAnnotation = {
  id: string;
  addressesMainTopic: boolean;
  subtopic: string;
  explanation: string;
  topicTags: string[];
  highlightPhrases: string[];
};

let cachedClient: GoogleGenAI | null = null;
let cachedKey: string | undefined;

function getGeminiClient(): GoogleGenAI {
  if (typeof window !== "undefined") {
    throw new GeminiApiError("UNAVAILABLE", "Gemini client is server-only.");
  }
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiApiError(
      "NOT_CONFIGURED",
      "Gemini is not configured yet. Add GEMINI_API_KEY in Settings > Secrets to enable AI topic discovery.",
    );
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedKey = apiKey;
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedClient;
}

function scrubSensitiveTokens(raw: string): string {
  return raw
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED_KEY]")
    .replace(/([?&]key=)[^&\s]+/gi, "$1[REDACTED]");
}

function classifyGeminiError(err: unknown): GeminiApiError {
  if (err instanceof GeminiApiError) return err;
  const msg = err instanceof Error ? err.message : String(err);
  console.error("[gemini.server] upstream error:", scrubSensitiveTokens(msg).slice(0, 400));
  const lower = msg.toLowerCase();

  if (
    lower.includes("api_key_invalid") ||
    lower.includes("permission_denied") ||
    lower.includes("403") ||
    lower.includes("invalid api key")
  ) {
    return new GeminiApiError(
      "AUTH_FAILED",
      "The Gemini API key could not be verified. Please check GEMINI_API_KEY in Settings > Secrets.",
    );
  }
  if (lower.includes("resource_exhausted") || lower.includes("429") || lower.includes("quota")) {
    return new GeminiApiError(
      "RATE_LIMITED",
      "AI search reached its temporary usage limit. Please wait a moment and try again.",
    );
  }
  if (
    lower.includes("timeout") ||
    lower.includes("timed out") ||
    lower.includes("deadline_exceeded") ||
    lower.includes("etimedout") ||
    lower.includes("aborted") ||
    lower.includes("504")
  ) {
    return new GeminiApiError(
      "TIMEOUT",
      "AI topic analysis timed out. Please try again in a moment.",
    );
  }
  return new GeminiApiError(
    "UNAVAILABLE",
    "AI topic analysis is temporarily unavailable. Please try again in a moment.",
  );
}

async function callGeminiJson<T>(params: {
  systemInstruction: string;
  contents: string;
  responseSchema: Record<string, unknown>;
}): Promise<T> {
  const ai = getGeminiClient();

  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: params.contents,
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: "application/json",
          responseSchema: params.responseSchema,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const raw = (response.text ?? "").trim();
      if (!raw) {
        throw new GeminiApiError("UNAVAILABLE", "AI returned an empty response.");
      }
      return JSON.parse(raw) as T;
    } catch (err) {
      const classified = classifyGeminiError(err);
      if (
        classified.code === "NOT_CONFIGURED" ||
        classified.code === "AUTH_FAILED" ||
        classified.code === "RATE_LIMITED"
      ) {
        throw classified;
      }
      lastErr = classified;
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 500));
        continue;
      }
      throw classified;
    }
  }

  throw classifyGeminiError(lastErr);
}

/**
 * STEP 1: Understand the user's natural-language query, topic, emotion, or question.
 * Produces structured search keywords (for GET /v1/search) and candidate references
 * (which MUST be validated via GET /v1/verses/:reference before display).
 */
export async function analyzeTopicQuery(
  userQuery: string,
  uiLanguage: "en" | "fi" | "tl" = "en",
): Promise<TopicAnalysis> {
  const outputLangNote =
    uiLanguage === "fi"
      ? `\n\nLANGUAGE REQUIREMENT: Write mainTopic, topicSummary, relatedThemes, and relatedExplorations in natural, warm Finnish (Suomi). Keep searchKeywords and suggestedReferences strictly in standard English so the Bible database lookup succeeds.`
      : uiLanguage === "tl"
        ? `\n\nLANGUAGE REQUIREMENT: Write mainTopic, topicSummary, relatedThemes, and relatedExplorations in natural, warm Tagalog (Filipino). Keep searchKeywords and suggestedReferences strictly in standard English so the Bible database lookup succeeds.`
        : "";

  const systemInstruction = `You are a thoughtful biblical research assistant helping a Bible discovery engine interpret a reader's natural-language topic, emotion, life situation, or personal question (in any language, including English, Finnish, or Tagalog).

Your role in Step 1 is ONLY to analyze the query so the system can search an authoritative Bible database:
1. Identify the concise main topic in natural, empathetic language (3–7 words).
2. Write a calm 1-sentence topicSummary framing what the reader is exploring (do not preach, do not claim definitive theological authority).
3. Identify 3–5 related biblical themes.
4. Provide 3–5 focused searchKeywords (1–2 word biblical terms that actually occur in English Bible translations like WEB, KJV, and BSB — e.g. "grief", "mourning", "comfort", "brokenhearted", "weep", "anxious", "fear not", "forgive", "forsaken", "hope"). If the query is nonsensical or has no genuine connection to human experience or Scripture, return empty arrays for searchKeywords and suggestedReferences.
5. Suggest 6–10 well-known, canonical Protestant Bible references that genuinely address this topic (format examples: "Psalms 34:18", "Matthew 5:4", "2 Corinthians 1:3-4", "Romans 8:38-39", "Isaiah 41:10"). Use standard English book names (Psalms, Isaiah, Matthew, Romans, etc.). Never invent books, chapters, or verses.
6. Provide 4–8 highlightTerms (single words or short phrases relevant to the topic that may appear in retrieved verses).
7. Provide 3–4 relatedExplorations (natural follow-up topics or questions the reader might explore next).${outputLangNote}`;

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      mainTopic: { type: Type.STRING, description: "Concise main topic title." },
      topicSummary: {
        type: Type.STRING,
        description: "Brief 1-sentence framing of the reader's topic.",
      },
      relatedThemes: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: "3 to 5 related biblical themes.",
      },
      searchKeywords: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: "3 to 5 short biblical search keywords for full-text Bible search.",
      },
      suggestedReferences: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          "6 to 10 canonical Bible references (e.g. 'Psalms 34:18', '2 Corinthians 1:3-4').",
      },
      highlightTerms: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: "4 to 8 words/phrases to highlight if present in verses.",
      },
      relatedExplorations: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: "3 to 4 natural follow-up search topics or personal questions.",
      },
    },
    required: [
      "mainTopic",
      "topicSummary",
      "relatedThemes",
      "searchKeywords",
      "suggestedReferences",
      "highlightTerms",
      "relatedExplorations",
    ],
  };

  const result = await callGeminiJson<TopicAnalysis>({
    systemInstruction,
    contents: `Reader's search: "${userQuery.trim()}"`,
    responseSchema,
  });

  const cleanList = (arr: unknown, max: number): string[] =>
    Array.isArray(arr)
      ? Array.from(
          new Set(
            arr
              .filter((x): x is string => typeof x === "string")
              .map((s) => s.trim())
              .filter(Boolean),
          ),
        ).slice(0, max)
      : [];

  return {
    mainTopic: (result.mainTopic || userQuery).trim(),
    topicSummary: (result.topicSummary || "").trim(),
    relatedThemes: cleanList(result.relatedThemes, 5),
    searchKeywords: cleanList(result.searchKeywords, 5),
    suggestedReferences: cleanList(result.suggestedReferences, 10),
    highlightTerms: cleanList(result.highlightTerms, 8),
    relatedExplorations: cleanList(result.relatedExplorations, 4),
  };
}

/**
 * STEP 3: Rank and explain ONLY the verified passages retrieved from the Tuxr Bible API.
 * Gemini returns only passage IDs and AI commentary metadata — never Scripture text.
 */
export async function rankAndExplainPassages(params: {
  userQuery: string;
  analysis: TopicAnalysis;
  candidates: CandidatePassageForRanking[];
  uiLanguage?: "en" | "fi" | "tl";
}): Promise<RankedPassageAnnotation[]> {
  if (params.candidates.length === 0) return [];

  const outputLangNote =
    params.uiLanguage === "fi"
      ? `\n- Write subtopic, explanation, and topicTags in natural, warm Finnish (Suomi). Still copy highlightPhrases verbatim from each candidate's exact text.`
      : params.uiLanguage === "tl"
        ? `\n- Write subtopic, explanation, and topicTags in natural, warm Tagalog (Filipino). Still copy highlightPhrases verbatim from each candidate's exact text.`
        : "";

  const systemInstruction = `You are a careful, humble biblical research assistant ranking verified Bible passages for a reader's search.

CRITICAL RULES:
- You are given a numbered list of VERIFIED Bible passages retrieved from an authoritative Bible database.
- ONLY select from the exact candidate IDs provided (e.g. "p0", "p1", ...). Never invent IDs or references.
- Never alter, rewrite, or fabricate Scripture. You only provide ranking, subtopic grouping, tags, and a short relevance note.
- Rank passages from most directly relevant to least relevant (select up to 18 genuinely relevant passages).
- Exclude superficial keyword matches that are clearly unrelated to the reader's topic (for instance, an incidental narrative line that merely shares a word). If NONE of the candidates genuinely relate to the reader's search, return an empty array [].
- Group passages into 2 to 4 clear, reusable subtopic headings (2–5 words each, e.g. "God's Presence in Sorrow", "Honest Lament", "Hope and Comfort") so related passages appear together cleanly.
- Write each explanation in 1–2 calm, respectful sentences explaining why this passage connects to the reader's question. Frame it as a reflection aid, not as the single definitive meaning of Scripture. Avoid exclamation marks and preachiness.
- Provide 2–3 short title-case topicTags per passage.
- Provide 1–3 highlightPhrases copied verbatim (exact word or short 2–3 word phrase) from that specific candidate's text that relate to the search.${outputLangNote}`;

  const passageListText = params.candidates
    .map((c) => `[${c.id}] ${c.reference}: ${c.text}`)
    .join("\n");

  const contents = `Reader's search: "${params.userQuery}"
Main topic identified: ${params.analysis.mainTopic}
Related themes: ${params.analysis.relatedThemes.join(", ")}

Verified candidate passages from the Bible API:
${passageListText}`;

  const responseSchema = {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        id: {
          type: Type.STRING,
          description: "Exact candidate ID from the list (e.g. 'p0').",
        },
        addressesMainTopic: {
          type: Type.BOOLEAN,
          description: "True if this passage directly addresses the main topic.",
        },
        subtopic: {
          type: Type.STRING,
          description: "Short reusable subtopic grouping label (2-5 words).",
        },
        explanation: {
          type: Type.STRING,
          description: "1-2 concise, humble sentences explaining relevance to the reader's search.",
        },
        topicTags: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "2-3 concise related topic tags.",
        },
        highlightPhrases: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "1-3 exact words or short phrases appearing in this passage's text.",
        },
      },
      required: [
        "id",
        "addressesMainTopic",
        "subtopic",
        "explanation",
        "topicTags",
        "highlightPhrases",
      ],
    },
  };

  const raw = await callGeminiJson<RankedPassageAnnotation[]>({
    systemInstruction,
    contents,
    responseSchema,
  });

  if (!Array.isArray(raw)) return [];

  const validIds = new Set(params.candidates.map((c) => c.id));
  const seen = new Set<string>();
  const cleaned: RankedPassageAnnotation[] = [];

  for (const item of raw) {
    if (!item || typeof item.id !== "string" || !validIds.has(item.id) || seen.has(item.id)) {
      continue;
    }
    seen.add(item.id);
    cleaned.push({
      id: item.id,
      addressesMainTopic: Boolean(item.addressesMainTopic),
      subtopic: (item.subtopic || params.analysis.mainTopic || "Key Passages").trim(),
      explanation: (item.explanation || "").trim(),
      topicTags: Array.isArray(item.topicTags)
        ? item.topicTags
            .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
            .map((t) => t.trim())
            .slice(0, 4)
        : [],
      highlightPhrases: Array.isArray(item.highlightPhrases)
        ? item.highlightPhrases
            .filter((p): p is string => typeof p === "string" && p.trim().length > 1)
            .map((p) => p.trim())
            .slice(0, 4)
        : [],
    });
  }

  return cleaned;
}
