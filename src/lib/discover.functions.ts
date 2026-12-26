/**
 * TanStack Start server functions for AI-Powered Bible Topic Discovery.
 *
 * Orchestrates the 4-step pipeline on the server:
 *   Step 1: Gemini understands the user's natural-language query.
 *   Step 2: Tuxr Bible API retrieves real Scripture (/v1/search) and validates
 *           every Gemini-suggested reference (/v1/verses/:reference).
 *   Step 3: Gemini ranks, explains, tags, and groups ONLY verified passages.
 *   Step 4: Returns verbatim Bible API passages with clear AI commentary separation.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type DiscoverTranslation = {
  id: string;
  shortName: string;
  name: string;
  language: string;
  languageName: string;
  nativeLanguageName: string;
  license: string;
  description: string;
  revision: string;
};

export type DiscoverAnalysis = {
  mainTopic: string;
  topicSummary: string;
  relatedThemes: string[];
  searchKeywords: string[];
  relatedExplorations: string[];
};

export type DiscoverPassageItem = {
  id: string;
  reference: string;
  book: string;
  bookName: string;
  chapter: number;
  startVerse: number;
  endVerse: number;
  /** Verbatim Scripture text from the Tuxr Bible API — never altered. */
  text: string;
  translationId: string;
  translationName: string;
  addressesMainTopic: boolean;
  subtopic: string;
  /** Clearly separated public-domain commentary preview note (empty when none exists). */
  explanation: string;
  /** Source kind for the passage note ("commentary" = public-domain Bible commentary). */
  noteKind?: "commentary" | "ai" | "direct";
  /** Display name of the public-domain commentary source (e.g. Matthew Henry's Concise Commentary). */
  commentarySource?: string;
  topicTags: string[];
  /** Verified substrings present in `text` for non-destructive highlighting. */
  highlightPhrases: string[];
  source: "validated-reference" | "keyword-search";
};

export type DiscoverSearchResponse =
  | {
      ok: true;
      query: string;
      translation: DiscoverTranslation;
      analysis: DiscoverAnalysis;
      subtopics: string[];
      subtopicCounts: Record<string, number>;
      activeSubtopic: string | null;
      items: DiscoverPassageItem[];
      page: number;
      pageSize: number;
      total: number;
      hasMore: boolean;
      /** Counts for transparency — never shows unverified references. */
      verifiedPassagesTotal: number;
      /** True when Gemini was unavailable and direct Bible API fallback ran instead. */
      usedFallback: boolean;
      emptyReason?: string;
    }
  | {
      ok: false;
      errorCode:
        | "RATE_LIMITED"
        | "BIBLE_API_UNAVAILABLE"
        | "AI_NOT_CONFIGURED"
        | "AI_AUTH_FAILED"
        | "AI_RATE_LIMITED"
        | "AI_UNAVAILABLE"
        | "INVALID_TRANSLATION"
        | "INVALID_QUERY";
      errorMessage: string;
      retryAfterSeconds?: number;
    };

export type DiscoverChapterResponse =
  | {
      ok: true;
      book: { id: string; name: string; testament: string };
      chapter: number;
      translation: { id: string; shortName?: string; name: string; language: string };
      verses: Array<{ verse: number; text: string }>;
    }
  | {
      ok: false;
      errorCode: string;
      errorMessage: string;
    };

export type DiscoverRelatedResponse =
  | {
      ok: true;
      translation: DiscoverTranslation;
      items: Array<{
        reference: string;
        book: string;
        bookName: string;
        chapter: number;
        verse: number;
        text: string;
        translationId: string;
        translationName: string;
      }>;
    }
  | {
      ok: false;
      errorMessage: string;
    };

// Server-side caches to prevent duplicate Gemini & Bible API calls across
// pagination and translation switching.
type CachedRanking = {
  analysis: DiscoverAnalysis & { highlightTerms: string[] };
  rankedRefs: Array<{
    canonicalKey: string;
    reference: string;
    source: "validated-reference" | "keyword-search";
    addressesMainTopic: boolean;
    subtopic: string;
    explanation: string;
    noteKind?: "commentary" | "ai" | "direct";
    commentarySource?: string;
    topicTags: string[];
    highlightPhrases: string[];
  }>;
  usedFallback: boolean;
  expiresAt: number;
};

type CachedResolvedPool = {
  translation: DiscoverTranslation;
  analysis: DiscoverAnalysis;
  subtopics: string[];
  items: DiscoverPassageItem[];
  usedFallback: boolean;
  expiresAt: number;
};

const RANKING_CACHE_TTL_MS = 25 * 60 * 1000;
const POOL_CACHE_TTL_MS = 15 * 60 * 1000;
const FALLBACK_CACHE_TTL_MS = 2 * 60 * 1000;
const MAX_CACHED_QUERIES = 120;

const rankingCache = new Map<string, CachedRanking>();
const resolvedPoolCache = new Map<string, CachedResolvedPool>();
const inFlightPools = new Map<string, Promise<CachedResolvedPool>>();

function setBounded<T>(map: Map<string, T>, key: string, value: T): void {
  if (map.size >= MAX_CACHED_QUERIES) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
}

/**
 * Verifies highlight phrases exist inside the verbatim Scripture text so
 * highlighting never modifies or hallucinates words.
 */
function verifyHighlightsAgainstText(
  text: string,
  primaryPhrases: string[],
  fallbackTerms: string[],
): string[] {
  const lower = text.toLowerCase();
  const matched: string[] = [];
  const seen = new Set<string>();

  for (const candidate of [...primaryPhrases, ...fallbackTerms]) {
    const clean = candidate.trim();
    if (clean.length < 3) continue;
    const lc = clean.toLowerCase();
    if (seen.has(lc)) continue;
    if (lower.includes(lc)) {
      seen.add(lc);
      matched.push(clean);
      if (matched.length >= 4) break;
    }
  }
  return matched;
}

type FallbackTopicPreset = {
  match: RegExp;
  mainTopic: string;
  topicSummary: string;
  relatedThemes: string[];
  searchKeywords: string[];
  suggestedReferences: string[];
  highlightTerms: string[];
  relatedExplorations: string[];
};

const FALLBACK_TOPIC_PRESETS: FallbackTopicPreset[] = [
  {
    match: /\b(grief|griev\w*|mourn\w*|loss|los(e|ing|t)\b.*love|bereav\w*|death|died|funeral|brokenheart\w*)\b/i,
    mainTopic: "Grief & Comfort in Loss",
    topicSummary:
      "Scripture meets sorrow honestly without rushing past pain, promising God's nearness to the brokenhearted and enduring comfort in seasons of loss.",
    relatedThemes: ["Comfort", "God's Nearness", "Lament", "Hope"],
    searchKeywords: ["comfort", "brokenhearted", "mourn", "weeping"],
    suggestedReferences: [
      "Psalm 34:18",
      "Matthew 5:4",
      "Psalm 23:4",
      "2 Corinthians 1:3-4",
      "Revelation 21:4",
      "Psalm 147:3",
      "John 11:35",
      "Romans 8:38-39",
    ],
    highlightTerms: ["brokenhearted", "comfort", "near", "tears", "mourn", "valley"],
    relatedExplorations: [
      "Hope during difficult times",
      "Feeling abandoned",
      "Learning to trust God",
    ],
  },
  {
    match: /\b(anxi\w*|worr\w*|overthink\w*|stress\w*|overwhelm\w*|panic|nervous|restless)\b/i,
    mainTopic: "Anxiety & Peace of Mind",
    topicSummary:
      "The Bible invites anxious hearts to bring every worry into prayer and rest in the steady care and peace of God.",
    relatedThemes: ["Peace", "Trust", "Prayer", "Rest"],
    searchKeywords: ["anxious", "peace", "worry", "cares"],
    suggestedReferences: [
      "Philippians 4:6-7",
      "1 Peter 5:7",
      "Matthew 6:34",
      "Isaiah 41:10",
      "Psalm 94:19",
      "John 14:27",
      "Matthew 11:28-30",
      "Psalm 55:22",
    ],
    highlightTerms: ["anxious", "peace", "cares", "worry", "rest", "heart"],
    relatedExplorations: [
      "Fear of the future",
      "Learning to trust God",
      "Finding purpose",
    ],
  },
  {
    match: /\b(fear\w*|afraid|scared|terrif\w*|future|uncertain\w*|courage|brave)\b/i,
    mainTopic: "Fear & Courage for the Future",
    topicSummary:
      "Across Old and New Testaments, God repeatedly answers human fear with the assurance of His faithful presence and strength.",
    relatedThemes: ["Courage", "God's Presence", "Trust", "Strength"],
    searchKeywords: ["fear", "afraid", "courage", "strength"],
    suggestedReferences: [
      "Isaiah 41:10",
      "2 Timothy 1:7",
      "Joshua 1:9",
      "Psalm 27:1",
      "Psalm 56:3",
      "Romans 8:31",
      "Jeremiah 29:11",
      "Psalm 23:4",
    ],
    highlightTerms: ["fear", "afraid", "with you", "strength", "courage", "trust"],
    relatedExplorations: [
      "Anxiety and overthinking",
      "Learning to trust God",
      "Hope during difficult times",
    ],
  },
  {
    match: /\b(anger|angry|mad|rage|furious|bitter\w*|resent\w*|wrath|frustrat\w*)\b/i,
    mainTopic: "Anger, Restraint & Peace",
    topicSummary:
      "Scripture acknowledges the reality of anger while calling believers toward patience, gentle speech, and releasing bitterness before it takes root.",
    relatedThemes: ["Patience", "Self-Control", "Forgiveness", "Gentleness"],
    searchKeywords: ["anger", "wrath", "slow to anger", "gentle"],
    suggestedReferences: [
      "James 1:19-20",
      "Ephesians 4:26-27",
      "Proverbs 15:1",
      "Proverbs 16:32",
      "Psalm 37:8",
      "Colossians 3:8",
      "Proverbs 14:29",
      "Ephesians 4:31-32",
    ],
    highlightTerms: ["anger", "slow", "gentle", "wrath", "patient", "kind"],
    relatedExplorations: [
      "Forgiving someone who hurt you",
      "Anxiety and overthinking",
      "Learning to trust God",
    ],
  },
  {
    match: /\b(lust|tempt\w*|purity|pure|desire|addict\w*|sin|self[- ]control)\b/i,
    mainTopic: "Temptation, Purity & Renewal",
    topicSummary:
      "Scripture speaks honestly about temptation and promises both a way of escape and deep mercy for renewal of heart and mind.",
    relatedThemes: ["Self-Control", "Renewal", "Grace", "Purity"],
    searchKeywords: ["temptation", "pure", "clean heart", "flee"],
    suggestedReferences: [
      "1 Corinthians 10:13",
      "Psalm 51:10",
      "2 Timothy 2:22",
      "Romans 12:2",
      "James 4:7",
      "Psalm 119:9-11",
      "Galatians 5:16",
      "1 John 1:9",
    ],
    highlightTerms: ["temptation", "clean heart", "escape", "pure", "Spirit", "forgive"],
    relatedExplorations: [
      "Feeling unworthy of love",
      "Feeling spiritually disconnected",
      "Learning to trust God",
    ],
  },
  {
    match: /\b(confus\w*|wisdom|guid\w*|direct\w*|decid\w*|decision|lost|purpose|calling|meaning)\b/i,
    mainTopic: "Wisdom, Clarity & Purpose",
    topicSummary:
      "When the path ahead feels unclear, Scripture encourages asking God freely for wisdom and trusting Him to direct each step.",
    relatedThemes: ["Wisdom", "Guidance", "Purpose", "Trust"],
    searchKeywords: ["wisdom", "guide", "path", "understanding"],
    suggestedReferences: [
      "James 1:5",
      "Proverbs 3:5-6",
      "Psalm 119:105",
      "Psalm 32:8",
      "1 Corinthians 14:33",
      "Jeremiah 29:11",
      "Ephesians 2:10",
      "Romans 8:28",
    ],
    highlightTerms: ["wisdom", "paths", "trust", "lamp", "peace", "good"],
    relatedExplorations: [
      "Fear of the future",
      "Learning to trust God",
      "Hope during difficult times",
    ],
  },
  {
    match: /\b(abandon\w*|lonel\w*|alone|isolat\w*|forsak\w*|reject\w*)\b/i,
    mainTopic: "Loneliness & God's Unfailing Presence",
    topicSummary:
      "In seasons of isolation or abandonment, Scripture affirms that God neither forgets nor forsakes those who call on Him.",
    relatedThemes: ["Presence", "Belonging", "Comfort", "Faithfulness"],
    searchKeywords: ["forsake", "alone", "with you", "lonely"],
    suggestedReferences: [
      "Deuteronomy 31:6",
      "Hebrews 13:5",
      "Psalm 27:10",
      "Psalm 68:6",
      "Isaiah 41:10",
      "Psalm 139:7-10",
      "Matthew 28:20",
      "Psalm 34:18",
    ],
    highlightTerms: ["forsake", "leave", "with you", "near", "lonely", "never"],
    relatedExplorations: [
      "Feeling unworthy of love",
      "Grief",
      "Hope during difficult times",
    ],
  },
  {
    match: /\b(forgiv\w*|hurt|betray\w*|offen\w*|mercy|reconcil\w*)\b/i,
    mainTopic: "Forgiveness & Healing After Hurt",
    topicSummary:
      "Biblical forgiveness calls believers to release vengeance to God, walk in compassion, and draw strength from the mercy they have received.",
    relatedThemes: ["Forgiveness", "Mercy", "Healing", "Grace"],
    searchKeywords: ["forgive", "forgiveness", "merciful", "compassion"],
    suggestedReferences: [
      "Ephesians 4:32",
      "Colossians 3:13",
      "Matthew 6:14-15",
      "Matthew 18:21-22",
      "Luke 6:37",
      "Romans 12:17-21",
      "Proverbs 17:9",
      "Psalm 147:3",
    ],
    highlightTerms: ["forgive", "forgiving", "kind", "compassion", "peace", "heals"],
    relatedExplorations: [
      "Anger",
      "Feeling unworthy of love",
      "Learning to trust God",
    ],
  },
  {
    match: /\b(disconnect\w*|distant|dry|doubt\w*|spirit\w*|faith|pray\w*|seek\w*)\b/i,
    mainTopic: "Returning to God in Dry Seasons",
    topicSummary:
      "When faith feels distant or dry, the Psalms and Epistles invite honest longing and promise that God draws near to all who seek Him.",
    relatedThemes: ["Drawing Near", "Renewal", "Honest Prayer", "Faith"],
    searchKeywords: ["draw near", "seek", "thirst", "restore"],
    suggestedReferences: [
      "James 4:8",
      "Psalm 42:1-2",
      "Psalm 63:1",
      "Jeremiah 29:13",
      "Psalm 51:10-12",
      "Isaiah 40:31",
      "Psalm 139:1-4",
      "Hebrews 4:16",
    ],
    highlightTerms: ["draw near", "seek", "thirsts", "restore", "renew", "grace"],
    relatedExplorations: [
      "Learning to trust God",
      "Hope during difficult times",
      "Finding purpose",
    ],
  },
  {
    match: /\b(unworth\w*|shame|guilt\w*|love\w*|beloved|worth|identity|enough)\b/i,
    mainTopic: "Beloved & Secure in God's Love",
    topicSummary:
      "Against shame and feelings of unworthiness, Scripture proclaims God's steadfast, unearned love and full acceptance in Christ.",
    relatedThemes: ["God's Love", "Grace", "Identity", "No Condemnation"],
    searchKeywords: ["love", "condemnation", "beloved", "grace"],
    suggestedReferences: [
      "Romans 8:1",
      "Romans 8:38-39",
      "1 John 3:1",
      "Zephaniah 3:17",
      "Psalm 139:13-14",
      "Ephesians 2:8-10",
      "Isaiah 43:1",
      "Romans 5:8",
    ],
    highlightTerms: ["love", "condemnation", "children", "grace", "redeemed", "delight"],
    relatedExplorations: [
      "Loneliness",
      "Forgiving someone who hurt you",
      "Hope during difficult times",
    ],
  },
  {
    match: /\b(hope|difficult|hard|suffer\w*|trial\w*|weary|tired|exhaust\w*|endur\w*|depress\w*|despair|sad)\b/i,
    mainTopic: "Hope & Endurance in Hard Times",
    topicSummary:
      "Scripture offers grounded hope for weary seasons—sustaining strength for today and confidence that present suffering is not the final word.",
    relatedThemes: ["Hope", "Strength", "Perseverance", "Rest"],
    searchKeywords: ["hope", "weary", "strength", "endure"],
    suggestedReferences: [
      "Romans 15:13",
      "Isaiah 40:31",
      "2 Corinthians 4:16-18",
      "Lamentations 3:22-23",
      "Psalm 46:1",
      "Matthew 11:28",
      "Romans 5:3-5",
      "Psalm 30:5",
    ],
    highlightTerms: ["hope", "strength", "weary", "mercies", "refuge", "joy"],
    relatedExplorations: [
      "Learning to trust God",
      "Grief",
      "Anxiety and overthinking",
    ],
  },
  {
    match: /\b(trust\w*|surrender|control|faithfulness|depend\w*)\b/i,
    mainTopic: "Learning to Trust God",
    topicSummary:
      "Trusting God in Scripture means leaning not on fragile certainty, but on His proven character, faithfulness, and steady guidance.",
    relatedThemes: ["Trust", "Faithfulness", "Peace", "Guidance"],
    searchKeywords: ["trust", "faithful", "refuge", "steadfast"],
    suggestedReferences: [
      "Proverbs 3:5-6",
      "Psalm 56:3",
      "Isaiah 26:3",
      "Psalm 9:10",
      "Psalm 37:5",
      "Jeremiah 17:7-8",
      "Nahum 1:7",
      "Romans 8:28",
    ],
    highlightTerms: ["trust", "heart", "peace", "faithful", "refuge", "paths"],
    relatedExplorations: [
      "Fear of the future",
      "Anxiety and overthinking",
      "Finding purpose",
    ],
  },
];

const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "been", "being", "but", "by",
  "can", "could", "do", "does", "did", "feel", "feeling", "for", "from",
  "get", "god", "had", "has", "have", "he", "her", "him", "his", "how",
  "i", "if", "im", "in", "into", "is", "it", "its", "just", "like", "me",
  "my", "not", "of", "on", "or", "our", "out", "really", "she", "should",
  "so", "some", "someone", "that", "the", "their", "them", "they", "this",
  "to", "too", "up", "us", "very", "want", "was", "we", "were", "what",
  "when", "where", "who", "why", "will", "with", "would", "you", "your",
]);

function extractSearchKeywords(query: string): string[] {
  const words = query
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^'+|'+$/g, ""))
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  const unique = Array.from(new Set(words));
  return unique.length > 0 ? unique.slice(0, 4) : [query.trim()];
}

function buildFallbackTopicAnalysis(query: string) {
  const cleaned = query.trim();
  const preset = FALLBACK_TOPIC_PRESETS.find((p) => p.match.test(cleaned));
  if (preset) {
    return {
      mainTopic: preset.mainTopic,
      topicSummary: preset.topicSummary,
      relatedThemes: preset.relatedThemes,
      searchKeywords: preset.searchKeywords,
      suggestedReferences: preset.suggestedReferences,
      highlightTerms: preset.highlightTerms,
      relatedExplorations: preset.relatedExplorations,
    };
  }

  const keywords = extractSearchKeywords(cleaned);
  const directRefMatch = cleaned.match(/^([1-3]?\s*[A-Za-z]+(?:\s+[A-Za-z]+)?)\s+\d+(?::\d+(?:-\d+)?)?$/);
  const title = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);

  return {
    mainTopic: title.length > 72 ? `${title.slice(0, 69)}…` : title,
    topicSummary: `Scripture passages speaking to “${cleaned}”.`,
    relatedThemes: keywords.map((k) => k.charAt(0).toUpperCase() + k.slice(1)),
    searchKeywords: keywords,
    suggestedReferences: directRefMatch ? [cleaned] : [],
    highlightTerms: keywords,
    relatedExplorations: [
      "Hope during difficult times",
      "Learning to trust God",
      "Finding purpose",
    ],
  };
}

/**
 * Dynamically retrieves available translations from GET /v1/translations.
 */
export const getBibleTranslations = createServerFn({ method: "GET" }).handler(
  async (): Promise<
    | {
        ok: true;
        translations: DiscoverTranslation[];
        defaultTranslation: string;
      }
    | {
        ok: false;
        errorMessage: string;
      }
  > => {
    try {
      const { fetchTranslations } = await import("./tuxr-bible.server");
      const all = await fetchTranslations();
      const translations: DiscoverTranslation[] = all.map((t) => ({
        id: t.id,
        shortName: t.shortName,
        name: t.name,
        language: t.language,
        languageName: t.languageName,
        nativeLanguageName: t.nativeLanguageName,
        license: t.license,
        description: t.description,
        revision: t.revision,
      }));
      const defaultTranslation =
        translations.find((t) => t.id === "web")?.id ?? translations[0]?.id ?? "web";

      return { ok: true, translations, defaultTranslation };
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Could not load available Bible translations right now.";
      return { ok: false, errorMessage: message };
    }
  },
);

function buildPaginatedResponse(params: {
  query: string;
  translation: DiscoverTranslation;
  analysis: DiscoverAnalysis;
  subtopics: string[];
  allItems: DiscoverPassageItem[];
  subtopic?: string;
  page: number;
  pageSize: number;
  usedFallback: boolean;
  emptyReasonWhenZero: string;
}): Extract<DiscoverSearchResponse, { ok: true }> {
  const subtopicCounts: Record<string, number> = {};
  for (const item of params.allItems) {
    if (item.subtopic) {
      subtopicCounts[item.subtopic] = (subtopicCounts[item.subtopic] ?? 0) + 1;
    }
  }

  const requestedSubtopic = params.subtopic?.trim() || null;
  const activeSubtopic =
    requestedSubtopic && params.subtopics.includes(requestedSubtopic) ? requestedSubtopic : null;
  const filtered = activeSubtopic
    ? params.allItems.filter((item) => item.subtopic === activeSubtopic)
    : params.allItems;

  const start = (params.page - 1) * params.pageSize;
  const slice = filtered.slice(start, start + params.pageSize);

  return {
    ok: true,
    query: params.query,
    translation: params.translation,
    analysis: params.analysis,
    subtopics: params.subtopics,
    subtopicCounts,
    activeSubtopic,
    items: slice,
    page: params.page,
    pageSize: params.pageSize,
    total: filtered.length,
    hasMore: start + params.pageSize < filtered.length,
    verifiedPassagesTotal: params.allItems.length,
    usedFallback: params.usedFallback,
    emptyReason: params.allItems.length === 0 ? params.emptyReasonWhenZero : undefined,
  };
}

/**
 * Executes the 4-step AI-Powered Bible Topic Discovery pipeline with
 * translation-aware caching and pagination.
 */
export const discoverBibleTopics = createServerFn({ method: "POST" })
  .validator(
    (data: {
      query: string;
      translation?: string;
      uiLanguage?: "en" | "fi" | "tl";
      subtopic?: string;
      page?: number;
      pageSize?: number;
    }) =>
      z
        .object({
          query: z.string().trim().min(2, "Please enter at least 2 characters.").max(300),
          translation: z
            .string()
            .trim()
            .regex(/^[a-z0-9_-]{2,32}$/i, "Invalid Bible translation identifier.")
            .default("web"),
          uiLanguage: z.enum(["en", "fi", "tl"]).default("en"),
          subtopic: z.string().trim().max(80).optional(),
          page: z.number().int().min(1).max(20).default(1),
          pageSize: z.number().int().min(4).max(20).default(6),
        })
        .parse(data),
  )
  .handler(async ({ data }): Promise<DiscoverSearchResponse> => {
    const [{ getRequest, setResponseHeader, setResponseStatus }, rateLimit] = await Promise.all([
      import("@tanstack/react-start/server"),
      import("./rate-limit.server"),
    ]);

    const request = getRequest();

    const respondRateLimited = (
      errorMessage: string,
      retryAfterSeconds: number,
    ): DiscoverSearchResponse => {
      setResponseStatus(429);
      setResponseHeader("Retry-After", String(Math.max(1, Math.ceil(retryAfterSeconds))));
      return {
        ok: false,
        errorCode: "RATE_LIMITED",
        errorMessage,
        retryAfterSeconds,
      };
    };

    // If an Authorization header is sent, verify the session server-side so
    // forged/expired tokens are rejected with 401 and valid users get per-user rate limits.
    let verifiedUserId: string | null = null;
    const authHeader = request?.headers?.get("authorization")?.trim();
    if (authHeader) {
      if (!authHeader.startsWith("Bearer ")) {
        setResponseStatus(401);
        return {
          ok: false,
          errorCode: "AI_AUTH_FAILED",
          errorMessage: "Unauthorized: Invalid authorization header.",
        };
      }
      const token = authHeader.slice("Bearer ".length).trim();
      if (!token) {
        setResponseStatus(401);
        return {
          ok: false,
          errorCode: "AI_AUTH_FAILED",
          errorMessage: "Unauthorized: Missing authentication token.",
        };
      }
      const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
      const supabaseAnon =
        process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
      if (supabaseUrl && supabaseAnon) {
        try {
          const { createClient } = await import("@supabase/supabase-js");
          const authClient = createClient(supabaseUrl, supabaseAnon, {
            global: { headers: { Authorization: `Bearer ${token}` } },
            auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
          });
          const { data: claimsData, error: claimsErr } = await authClient.auth.getClaims(token);
          if (claimsErr || !claimsData?.claims?.sub) {
            setResponseStatus(401);
            return {
              ok: false,
              errorCode: "AI_AUTH_FAILED",
              errorMessage: "Unauthorized: Session expired or invalid. Please sign in again.",
            };
          }
          verifiedUserId = String(claimsData.claims.sub);
        } catch {
          setResponseStatus(401);
          return {
            ok: false,
            errorCode: "AI_AUTH_FAILED",
            errorMessage: "Unauthorized: Could not verify session.",
          };
        }
      }
    }

    const query = rateLimit.sanitizeSearchInput(data.query, 300);
    if (query.length < 2 || !/[a-zA-Z0-9\u00C0-\u024F]/.test(query)) {
      return {
        ok: false,
        errorCode: "INVALID_QUERY",
        errorMessage: "Please enter a short word, question, or feeling to search Scripture.",
      };
    }

    const clientInfo = rateLimit.extractClientIpInfo(request);
    const clientIp = clientInfo.ip;
    const cachedGate = rateLimit.checkDiscoverCachedLimit(clientIp);
    if (!cachedGate.allowed) {
      return respondRateLimited(
        "You've made several searches in a row. Please pause for a moment and try again.",
        cachedGate.retryAfterSeconds,
      );
    }

    const uiLanguage = data.uiLanguage ?? "en";
    const normalizedQuery = `${uiLanguage}::${query.toLowerCase().replace(/\s+/g, " ")}`;
    const requestedTranslation = (data.translation || "web").toLowerCase();
    const requestedSubtopic = data.subtopic?.trim() || undefined;
    const page = data.page ?? 1;
    const pageSize = data.pageSize ?? 6;

    const {
      assertValidTranslation,
      fetchValidatedPassage,
      resolveCanonicalBook,
      searchBibleVerses,
      searchVerseToPassage,
      BibleApiError,
    } = await import("./tuxr-bible.server");
    const { analyzeTopicQuery, rankAndExplainPassages, GeminiApiError } =
      await import("./gemini.server");
    const { fetchCommentaryPreview } = await import("./commentary.server");

    try {
      // Strictly validate the selected translation against the live catalog.
      const translation = await assertValidTranslation(requestedTranslation);
      const poolKey = `${normalizedQuery}::${translation.id}`;

      // Fast path 1: Full resolved pool cached for this exact (query, translation).
      const cachedPool = resolvedPoolCache.get(poolKey);
      if (cachedPool && Date.now() <= cachedPool.expiresAt) {
        return buildPaginatedResponse({
          query,
          translation: cachedPool.translation,
          analysis: cachedPool.analysis,
          subtopics: cachedPool.subtopics,
          allItems: cachedPool.items,
          subtopic: requestedSubtopic,
          page,
          pageSize,
          usedFallback: cachedPool.usedFallback,
          emptyReasonWhenZero:
            "No verified Bible passages closely matched this search. Try phrasing your question around a theme, emotion, or situation.",
        });
      }

      // Fast path 2: Translation switch! Reuse Step 1 & Step 3 rankings, and re-fetch
      // EVERY single verse fresh from the Tuxr Bible API in the newly selected translation.
      const cachedRank = rankingCache.get(normalizedQuery);
      if (cachedRank && Date.now() <= cachedRank.expiresAt && cachedRank.rankedRefs.length > 0) {
        const refetched = await Promise.all(
          cachedRank.rankedRefs.map(async (entry): Promise<DiscoverPassageItem | null> => {
            const verified = await fetchValidatedPassage(entry.reference, translation.id);
            if (!verified) return null; // Never substitute another translation!
            return {
              id: `${translation.id}:${verified.canonicalKey}`,
              reference: verified.reference,
              book: verified.book,
              bookName: verified.bookName,
              chapter: verified.chapter,
              startVerse: verified.startVerse,
              endVerse: verified.endVerse,
              text: verified.text,
              translationId: verified.translationId,
              translationName: verified.translationName,
              addressesMainTopic: entry.addressesMainTopic,
              subtopic: entry.subtopic,
              explanation: entry.explanation,
              noteKind: entry.noteKind,
              commentarySource: entry.commentarySource,
              topicTags: entry.topicTags,
              highlightPhrases: verifyHighlightsAgainstText(
                verified.text,
                entry.highlightPhrases,
                cachedRank.analysis.highlightTerms,
              ),
              source: entry.source,
            };
          }),
        );

        const validItems = refetched.filter((x): x is DiscoverPassageItem => x !== null);
        const subtopics = Array.from(new Set(validItems.map((it) => it.subtopic)));
        const analysis: DiscoverAnalysis = {
          mainTopic: cachedRank.analysis.mainTopic,
          topicSummary: cachedRank.analysis.topicSummary,
          relatedThemes: cachedRank.analysis.relatedThemes,
          searchKeywords: cachedRank.analysis.searchKeywords,
          relatedExplorations: cachedRank.analysis.relatedExplorations,
        };

        setBounded(resolvedPoolCache, poolKey, {
          translation,
          analysis,
          subtopics,
          items: validItems,
          usedFallback: cachedRank.usedFallback,
          expiresAt:
            Date.now() + (cachedRank.usedFallback ? FALLBACK_CACHE_TTL_MS : POOL_CACHE_TTL_MS),
        });

        return buildPaginatedResponse({
          query,
          translation,
          analysis,
          subtopics,
          allItems: validItems,
          subtopic: requestedSubtopic,
          page,
          pageSize,
          usedFallback: cachedRank.usedFallback,
          emptyReasonWhenZero: `None of the matched passages were available in ${translation.name}. Try another translation or search term.`,
        });
      }

      // Coalesce concurrent identical uncached queries so parallel requests never
      // fire duplicate paid Gemini API calls.
      const existingInFlight = inFlightPools.get(poolKey);
      if (existingInFlight) {
        const sharedPool = await existingInFlight;
        return buildPaginatedResponse({
          query,
          translation: sharedPool.translation,
          analysis: sharedPool.analysis,
          subtopics: sharedPool.subtopics,
          allItems: sharedPool.items,
          subtopic: requestedSubtopic,
          page,
          pageSize,
          usedFallback: sharedPool.usedFallback,
          emptyReasonWhenZero: `No verified passages in ${translation.name} closely addressed "${query}". Try searching with different words or exploring one of the suggested topics below.`,
        });
      }

      // Enforce strict multi-window per-IP and per-user rate limits (returning HTTP 429)
      // before invoking any uncached paid Gemini AI call.
      if (verifiedUserId) {
        const userGate = rateLimit.checkDiscoverAiUserLimit(verifiedUserId);
        if (!userGate.allowed) {
          return respondRateLimited(
            "Too many new Truth Searches in a short time. Please pause for a moment and try again.",
            userGate.retryAfterSeconds,
          );
        }
      }

      const burstGate = rateLimit.checkDiscoverAiBurstLimit(clientIp);
      if (!burstGate.allowed) {
        return respondRateLimited(
          "You're searching a little faster than usual. Please pause a few seconds and try again.",
          burstGate.retryAfterSeconds,
        );
      }

      const aiGate = rateLimit.checkDiscoverAiLimit(clientIp);
      if (!aiGate.allowed) {
        return respondRateLimited(
          "Too many new Truth Searches in a short time. Please pause for a moment and try again.",
          aiGate.retryAfterSeconds,
        );
      }

      const hourlyGate = rateLimit.checkDiscoverAiHourlyLimit(clientIp);
      if (!hourlyGate.allowed) {
        return respondRateLimited(
          "You've reached the hourly limit for new Truth Searches. Please try again later.",
          hourlyGate.retryAfterSeconds,
        );
      }

      if (!clientInfo.trustedEdge) {
        const untrustedGate = rateLimit.checkUntrustedDiscoverAiLimit();
        if (!untrustedGate.allowed) {
          return respondRateLimited(
            "Truth Search is resting for a brief moment due to high demand. Please try again shortly.",
            untrustedGate.retryAfterSeconds,
          );
        }
      }

      const globalAiGate = rateLimit.checkGlobalAiLimit();
      if (!globalAiGate.allowed) {
        return respondRateLimited(
          "Truth Search is resting for a brief moment due to high demand. Please try again shortly.",
          globalAiGate.retryAfterSeconds,
        );
      }

      const computePool = async (): Promise<CachedResolvedPool> => {
      // =========================================================================
      // STEP 1 — Understand the user's natural-language search using Gemini
      // (Falls back cleanly to direct Bible API topic expansion if Gemini is unavailable)
      // =========================================================================
      let geminiAvailable = true;
      let analysis: Awaited<ReturnType<typeof analyzeTopicQuery>>;
      try {
        analysis = await analyzeTopicQuery(query, uiLanguage);
      } catch (err) {
        if (err instanceof GeminiApiError) {
          geminiAvailable = false;
          console.warn(
            `[discoverBibleTopics] Gemini analysis unavailable (reason=${err.code}); using direct Bible API fallback.`,
          );
          analysis = buildFallbackTopicAnalysis(query);
        } else {
          throw err;
        }
      }

      // =========================================================================
      // STEP 2 — Retrieve actual Scripture from Tuxr Bible API & validate refs
      // =========================================================================
      const candidateMap = new Map<
        string,
        {
          passage: Awaited<ReturnType<typeof fetchValidatedPassage>> & {};
          source: "validated-reference" | "keyword-search";
        }
      >();

      // 2a. Validate Gemini's suggested Bible references via GET /v1/verses/:ref
      const refPromises = analysis.suggestedReferences.slice(0, 10).map(async (ref) => {
        try {
          return await fetchValidatedPassage(ref, translation.id);
        } catch (err) {
          if (err instanceof BibleApiError && err.code === "RATE_LIMITED") throw err;
          return null;
        }
      });

      // 2b. Search expanded keywords via GET /v1/search
      const keywordsToSearch = analysis.searchKeywords.slice(0, 4);
      // If Gemini didn't produce keywords for a short single-word query, try the raw query itself.
      if (keywordsToSearch.length === 0 && query.split(/\s+/).length <= 3) {
        keywordsToSearch.push(query);
      }

      const searchPromises = keywordsToSearch.map((kw) =>
        searchBibleVerses({
          query: kw,
          translation: translation.id,
          limit: 8,
          offset: 0,
        }).catch((err) => {
          if (err instanceof BibleApiError && err.code === "RATE_LIMITED") throw err;
          return null;
        }),
      );

      const [validatedRefs, searchResponses] = await Promise.all([
        Promise.all(refPromises),
        Promise.all(searchPromises),
      ]);

      for (const passage of validatedRefs) {
        if (!passage) continue;
        if (!candidateMap.has(passage.canonicalKey)) {
          candidateMap.set(passage.canonicalKey, {
            passage,
            source: "validated-reference",
          });
        }
      }

      for (const res of searchResponses) {
        if (!res) continue;
        for (const hit of res.results) {
          const passage = searchVerseToPassage(hit, translation);
          // Skip single-verse duplicates already covered by a validated multi-verse passage
          const alreadyCovered = Array.from(candidateMap.values()).some(
            ({ passage: existing }) =>
              existing.book === passage.book &&
              existing.chapter === passage.chapter &&
              passage.startVerse >= existing.startVerse &&
              passage.endVerse <= existing.endVerse,
          );
          if (!alreadyCovered && !candidateMap.has(passage.canonicalKey)) {
            candidateMap.set(passage.canonicalKey, {
              passage,
              source: "keyword-search",
            });
          }
          if (candidateMap.size >= 30) break;
        }
        if (candidateMap.size >= 30) break;
      }

      const candidates = Array.from(candidateMap.values()).slice(0, 28);

      const publicAnalysis: DiscoverAnalysis = {
        mainTopic: analysis.mainTopic,
        topicSummary: analysis.topicSummary,
        relatedThemes: analysis.relatedThemes,
        searchKeywords: analysis.searchKeywords,
        relatedExplorations: analysis.relatedExplorations,
      };

      if (candidates.length === 0) {
        const usedFallback = !geminiAvailable;
        const emptyPool: CachedResolvedPool = {
          translation,
          analysis: publicAnalysis,
          subtopics: [],
          items: [],
          usedFallback,
          expiresAt: Date.now() + (usedFallback ? FALLBACK_CACHE_TTL_MS : POOL_CACHE_TTL_MS),
        };
        setBounded(resolvedPoolCache, poolKey, emptyPool);
        return emptyPool;
      }

      // =========================================================================
      // STEP 3 — Gemini relevance ranking, explanations & subtopic grouping
      // (Falls back cleanly to direct verified Bible API ordering if Gemini is unavailable)
      // =========================================================================
      const indexedCandidates = candidates.map((c, idx) => ({
        id: `p${idx}`,
        entry: c,
      }));

      let rankings: Array<{
        id: string;
        addressesMainTopic: boolean;
        subtopic: string;
        topicTags: string[];
        highlightPhrases: string[];
      }>;

      if (geminiAvailable) {
        try {
          const aiRankings = await rankAndExplainPassages({
            userQuery: query,
            analysis,
            uiLanguage,
            candidates: indexedCandidates.map(({ id, entry }) => ({
              id,
              reference: entry.passage.reference,
              bookName: entry.passage.bookName,
              chapter: entry.passage.chapter,
              text: entry.passage.text,
            })),
          });
          rankings = aiRankings.map((r) => ({
            id: r.id,
            addressesMainTopic: r.addressesMainTopic,
            subtopic: r.subtopic,
            topicTags: r.topicTags,
            highlightPhrases: r.highlightPhrases,
          }));
        } catch (err) {
          if (err instanceof GeminiApiError) {
            geminiAvailable = false;
            console.warn(
              `[discoverBibleTopics] Gemini ranking unavailable (reason=${err.code}); falling back to direct Bible API ordering.`,
            );
            rankings = [];
          } else {
            throw err;
          }
        }
      } else {
        rankings = [];
      }

      if (!geminiAvailable || rankings.length === 0) {
        rankings = indexedCandidates.map(({ id, entry }) => {
          const isValidated = entry.source === "validated-reference";
          return {
            id,
            addressesMainTopic: isValidated,
            subtopic: isValidated ? "Core Passages" : "Matching Scripture",
            topicTags: analysis.relatedThemes.slice(0, 3),
            highlightPhrases: analysis.highlightTerms,
          };
        });
      }

      const byId = new Map(indexedCandidates.map((x) => [x.id, x.entry]));

      // =========================================================================
      // STEP 4 — Map rankings back to verbatim Scripture + public-domain commentary previews
      // (Never uses AI/Gemini-generated commentary or developer boilerplate)
      // =========================================================================
      const matchedRankings = rankings
        .map((r) => {
          const match = byId.get(r.id);
          return match ? { ranking: r, match } : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const COMMENTARY_PREVIEW_CAP = 16;
      const commentaryPreviews = await Promise.all(
        matchedRankings.map(async ({ match }, idx) => {
          if (idx >= COMMENTARY_PREVIEW_CAP) return null;
          const { passage } = match;
          const canonical =
            resolveCanonicalBook(passage.book) ?? resolveCanonicalBook(passage.bookName);
          if (!canonical) return null;
          return fetchCommentaryPreview({
            bookUsfm: canonical.usfm,
            chapter: passage.chapter,
            startVerse: passage.startVerse,
            endVerse: passage.endVerse,
          }).catch(() => null);
        }),
      );

      const items: DiscoverPassageItem[] = [];
      const rankedRefsForCache: CachedRanking["rankedRefs"] = [];

      matchedRankings.forEach(({ ranking: r, match }, idx) => {
        const { passage, source } = match;
        const verifiedHighlights = verifyHighlightsAgainstText(
          passage.text,
          r.highlightPhrases,
          analysis.highlightTerms,
        );
        const preview = commentaryPreviews[idx];
        const explanation = preview?.text ?? "";
        const commentarySource = preview?.sourceName;
        const noteKind = preview ? ("commentary" as const) : undefined;

        items.push({
          id: `${translation.id}:${passage.canonicalKey}`,
          reference: passage.reference,
          book: passage.book,
          bookName: passage.bookName,
          chapter: passage.chapter,
          startVerse: passage.startVerse,
          endVerse: passage.endVerse,
          text: passage.text,
          translationId: passage.translationId,
          translationName: passage.translationName,
          addressesMainTopic: r.addressesMainTopic,
          subtopic: r.subtopic,
          explanation,
          noteKind,
          commentarySource,
          topicTags: r.topicTags,
          highlightPhrases: verifiedHighlights,
          source,
        });

        rankedRefsForCache.push({
          canonicalKey: passage.canonicalKey,
          reference: passage.reference,
          source,
          addressesMainTopic: r.addressesMainTopic,
          subtopic: r.subtopic,
          explanation,
          noteKind,
          commentarySource,
          topicTags: r.topicTags,
          highlightPhrases: r.highlightPhrases,
        });
      });

      const subtopics = Array.from(new Set(items.map((it) => it.subtopic)));
      const usedFallback = !geminiAvailable;

      setBounded(rankingCache, normalizedQuery, {
        analysis: { ...publicAnalysis, highlightTerms: analysis.highlightTerms },
        rankedRefs: rankedRefsForCache,
        usedFallback,
        expiresAt: Date.now() + (usedFallback ? FALLBACK_CACHE_TTL_MS : RANKING_CACHE_TTL_MS),
      });

      const resolvedPool: CachedResolvedPool = {
        translation,
        analysis: publicAnalysis,
        subtopics,
        items,
        usedFallback,
        expiresAt: Date.now() + (usedFallback ? FALLBACK_CACHE_TTL_MS : POOL_CACHE_TTL_MS),
      };
      setBounded(resolvedPoolCache, poolKey, resolvedPool);
      return resolvedPool;
      };

      const inFlightPromise = computePool();
      inFlightPools.set(poolKey, inFlightPromise);
      let computedPool: CachedResolvedPool;
      try {
        computedPool = await inFlightPromise;
      } finally {
        inFlightPools.delete(poolKey);
      }

      return buildPaginatedResponse({
        query,
        translation: computedPool.translation,
        analysis: computedPool.analysis,
        subtopics: computedPool.subtopics,
        allItems: computedPool.items,
        subtopic: requestedSubtopic,
        page: computedPool.items.length === 0 ? 1 : page,
        pageSize,
        usedFallback: computedPool.usedFallback,
        emptyReasonWhenZero: `No verified passages in ${translation.name} closely addressed "${query}". Try searching with different words or exploring one of the suggested topics below.`,
      });
    } catch (err) {
      if (err instanceof BibleApiError) {
        const codeMap = {
          RATE_LIMITED: "RATE_LIMITED",
          UNAVAILABLE: "BIBLE_API_UNAVAILABLE",
          NOT_FOUND: "BIBLE_API_UNAVAILABLE",
          INVALID_TRANSLATION: "INVALID_TRANSLATION",
        } as const;
        return {
          ok: false,
          errorCode: codeMap[err.code],
          errorMessage: err.message,
          retryAfterSeconds: err.retryAfterSeconds,
        };
      }
      if (err instanceof GeminiApiError) {
        const codeMap = {
          NOT_CONFIGURED: "AI_NOT_CONFIGURED",
          AUTH_FAILED: "AI_AUTH_FAILED",
          RATE_LIMITED: "AI_RATE_LIMITED",
          TIMEOUT: "AI_UNAVAILABLE",
          UNAVAILABLE: "AI_UNAVAILABLE",
        } as const;
        return {
          ok: false,
          errorCode: codeMap[err.code],
          errorMessage: err.message,
        };
      }
      console.error(
        "[discoverBibleTopics] unexpected error:",
        err instanceof Error ? err.name : "unknown",
      );
      return {
        ok: false,
        errorCode: "BIBLE_API_UNAVAILABLE",
        errorMessage: "Something went wrong while searching Scripture. Please try again.",
      };
    }
  });

/**
 * Fetches a full verified Bible chapter from Tuxr Bible API in the chosen translation.
 */
export const getBibleChapter = createServerFn({ method: "GET" })
  .validator((data: { book: string; chapter: number; translation: string }) =>
    z
      .object({
        book: z
          .string()
          .trim()
          .regex(/^[1-3]?\s?[a-zA-Z][a-zA-Z0-9\s'-]{0,58}$/, "Invalid Bible book name."),
        chapter: z.number().int().min(1).max(200),
        translation: z
          .string()
          .trim()
          .regex(/^[a-z0-9_-]{2,32}$/i, "Invalid Bible translation identifier.")
          .default("web"),
      })
      .parse(data),
  )
  .handler(async ({ data }): Promise<DiscoverChapterResponse> => {
    const [{ getRequest }, rateLimit, { fetchBibleChapter, BibleApiError }] = await Promise.all([
      import("@tanstack/react-start/server"),
      import("./rate-limit.server"),
      import("./tuxr-bible.server"),
    ]);

    const gate = rateLimit.checkChapterReadLimit(rateLimit.extractClientIp(getRequest()));
    if (!gate.allowed) {
      return {
        ok: false,
        errorCode: "RATE_LIMITED",
        errorMessage: `Too many chapter requests right now. Please wait about ${gate.retryAfterSeconds} seconds and try again.`,
      };
    }

    try {
      const chapter = await fetchBibleChapter(data.book, data.chapter, data.translation);
      return { ok: true, ...chapter };
    } catch (err) {
      if (err instanceof BibleApiError) {
        return { ok: false, errorCode: err.code, errorMessage: err.message };
      }
      return {
        ok: false,
        errorCode: "UNAVAILABLE",
        errorMessage: "Could not load this chapter right now. Please try again.",
      };
    }
  });

/**
 * Explores related verified passages from Tuxr Bible API based on a passage's
 * topic tags — zero extra Gemini calls.
 */
export const getRelatedPassages = createServerFn({ method: "POST" })
  .validator((data: { excludeReference: string; keywords: string[]; translation: string }) =>
    z
      .object({
        excludeReference: z.string().trim().max(100),
        keywords: z.array(z.string().trim().min(2).max(40)).min(1).max(3),
        translation: z
          .string()
          .trim()
          .regex(/^[a-z0-9_-]{2,32}$/i, "Invalid Bible translation identifier.")
          .default("web"),
      })
      .parse(data),
  )
  .handler(async ({ data }): Promise<DiscoverRelatedResponse> => {
    const [{ getRequest }, rateLimit, { assertValidTranslation, searchBibleVerses }] =
      await Promise.all([
        import("@tanstack/react-start/server"),
        import("./rate-limit.server"),
        import("./tuxr-bible.server"),
      ]);

    const gate = rateLimit.checkRelatedPassagesLimit(rateLimit.extractClientIp(getRequest()));
    if (!gate.allowed) {
      return {
        ok: false,
        errorMessage: `Too many requests in a short time. Please wait about ${gate.retryAfterSeconds} seconds and try again.`,
      };
    }

    try {
      const translation = await assertValidTranslation(data.translation);
      const cleanedKeywords = Array.from(
        new Set(
          data.keywords
            .slice(0, 3)
            .map((kw) =>
              rateLimit
                .sanitizeSearchInput(kw, 40)
                .replace(/['’]s\b/gi, "")
                .replace(/[^a-zA-Z0-9\s-]/g, " ")
                .replace(/\s+/g, " ")
                .trim(),
            )
            .filter((kw) => kw.length >= 2),
        ),
      ).slice(0, 2);

      const responses = await Promise.all(
        cleanedKeywords.map((kw) =>
          searchBibleVerses({
            query: kw,
            translation: translation.id,
            limit: 6,
            offset: 0,
          }).catch(() => null),
        ),
      );

      const excludeLower = data.excludeReference.toLowerCase();
      const seen = new Set<string>();
      const items: Array<{
        reference: string;
        book: string;
        bookName: string;
        chapter: number;
        verse: number;
        text: string;
        translationId: string;
        translationName: string;
      }> = [];

      for (const res of responses) {
        if (!res) continue;
        for (const hit of res.results) {
          if (hit.reference.toLowerCase() === excludeLower) continue;
          const key = `${hit.book}:${hit.chapter}:${hit.verse}`;
          if (seen.has(key)) continue;
          seen.add(key);
          items.push({
            reference: hit.reference,
            book: hit.book,
            bookName: hit.book_name,
            chapter: hit.chapter,
            verse: hit.verse,
            text: hit.text.trim(),
            translationId: translation.id,
            translationName: translation.name,
          });
          if (items.length >= 4) break;
        }
        if (items.length >= 4) break;
      }

      return { ok: true, translation, items };
    } catch (err) {
      return {
        ok: false,
        errorMessage:
          err instanceof Error ? err.message : "Could not load related passages right now.",
      };
    }
  });
