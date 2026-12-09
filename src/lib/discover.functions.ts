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
  name: string;
  language: string;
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
  /** Clearly separated AI-generated reflection on relevance. */
  explanation: string;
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
      translation: { id: string; name: string; language: string };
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
    topicTags: string[];
    highlightPhrases: string[];
  }>;
  expiresAt: number;
};

type CachedResolvedPool = {
  translation: DiscoverTranslation;
  analysis: DiscoverAnalysis;
  subtopics: string[];
  items: DiscoverPassageItem[];
  expiresAt: number;
};

const RANKING_CACHE_TTL_MS = 25 * 60 * 1000;
const POOL_CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHED_QUERIES = 120;

const rankingCache = new Map<string, CachedRanking>();
const resolvedPoolCache = new Map<string, CachedResolvedPool>();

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
      // Prioritize English translations (WEB default, then BSB, KJV, and any others returned).
      const preferredOrder: Record<string, number> = { web: 0, bsb: 1, kjv: 2 };
      const english = all
        .filter((t) => t.language.toLowerCase() === "en")
        .sort((a, b) => (preferredOrder[a.id] ?? 99) - (preferredOrder[b.id] ?? 99));
      const translations = english.length > 0 ? english : all;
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
      subtopic?: string;
      page?: number;
      pageSize?: number;
    }) =>
      z
        .object({
          query: z.string().trim().min(2, "Please enter at least 2 characters.").max(500),
          translation: z.string().trim().min(2).max(16).default("web"),
          subtopic: z.string().trim().max(80).optional(),
          page: z.number().int().min(1).max(20).default(1),
          pageSize: z.number().int().min(4).max(20).default(6),
        })
        .parse(data),
  )
  .handler(async ({ data }): Promise<DiscoverSearchResponse> => {
    const query = data.query.trim();
    const normalizedQuery = query.toLowerCase().replace(/\s+/g, " ");
    const requestedTranslation = (data.translation || "web").toLowerCase();
    const requestedSubtopic = data.subtopic?.trim() || undefined;
    const page = data.page ?? 1;
    const pageSize = data.pageSize ?? 6;

    const {
      assertValidTranslation,
      fetchValidatedPassage,
      searchBibleVerses,
      searchVerseToPassage,
      BibleApiError,
    } = await import("./tuxr-bible.server");
    const { analyzeTopicQuery, rankAndExplainPassages, GeminiApiError } =
      await import("./gemini.server");

    try {
      // Strictly validate the selected translation against live GET /v1/translations.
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
          emptyReasonWhenZero:
            "No verified Bible passages closely matched this search. Try phrasing your question around a theme, emotion, or situation.",
        });
      }

      // Fast path 2: Translation switch! Reuse Step 1 & Step 3 rankings, and re-fetch
      // EVERY single verse fresh from the Tuxr Bible API in the newly selected translation.
      const cachedRank = rankingCache.get(normalizedQuery);
      if (cachedRank && Date.now() <= cachedRank.expiresAt && cachedRank.rankedRefs.length > 0) {
        const refetched = await Promise.all(
          cachedRank.rankedRefs.map(async (entry) => {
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
              topicTags: entry.topicTags,
              highlightPhrases: verifyHighlightsAgainstText(
                verified.text,
                entry.highlightPhrases,
                cachedRank.analysis.highlightTerms,
              ),
              source: entry.source,
            } satisfies DiscoverPassageItem;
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
          expiresAt: Date.now() + POOL_CACHE_TTL_MS,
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
          emptyReasonWhenZero: `None of the matched passages were available in ${translation.name}. Try another translation or search term.`,
        });
      }

      // =========================================================================
      // STEP 1 — Understand the user's natural-language search using Gemini
      // =========================================================================
      const analysis = await analyzeTopicQuery(query);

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
        setBounded(resolvedPoolCache, poolKey, {
          translation,
          analysis: publicAnalysis,
          subtopics: [],
          items: [],
          expiresAt: Date.now() + POOL_CACHE_TTL_MS,
        });
        return buildPaginatedResponse({
          query,
          translation,
          analysis: publicAnalysis,
          subtopics: [],
          allItems: [],
          subtopic: requestedSubtopic,
          page: 1,
          pageSize,
          emptyReasonWhenZero: `No verified Bible passages were found for "${query}" in ${translation.name}. Try phrasing your search around a feeling, relationship, or biblical theme.`,
        });
      }

      // =========================================================================
      // STEP 3 — Gemini relevance ranking, explanations & subtopic grouping
      // =========================================================================
      const indexedCandidates = candidates.map((c, idx) => ({
        id: `p${idx}`,
        entry: c,
      }));

      const rankings = await rankAndExplainPassages({
        userQuery: query,
        analysis,
        candidates: indexedCandidates.map(({ id, entry }) => ({
          id,
          reference: entry.passage.reference,
          bookName: entry.passage.bookName,
          chapter: entry.passage.chapter,
          text: entry.passage.text,
        })),
      });

      const byId = new Map(indexedCandidates.map((x) => [x.id, x.entry]));

      // =========================================================================
      // STEP 4 — Map rankings strictly back to verbatim Tuxr Bible API passages
      // =========================================================================
      const items: DiscoverPassageItem[] = [];
      const rankedRefsForCache: CachedRanking["rankedRefs"] = [];

      for (const r of rankings) {
        const match = byId.get(r.id);
        if (!match) continue;
        const { passage, source } = match;
        const verifiedHighlights = verifyHighlightsAgainstText(
          passage.text,
          r.highlightPhrases,
          analysis.highlightTerms,
        );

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
          explanation: r.explanation,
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
          explanation: r.explanation,
          topicTags: r.topicTags,
          highlightPhrases: r.highlightPhrases,
        });
      }

      const subtopics = Array.from(new Set(items.map((it) => it.subtopic)));

      setBounded(rankingCache, normalizedQuery, {
        analysis: { ...publicAnalysis, highlightTerms: analysis.highlightTerms },
        rankedRefs: rankedRefsForCache,
        expiresAt: Date.now() + RANKING_CACHE_TTL_MS,
      });

      setBounded(resolvedPoolCache, poolKey, {
        translation,
        analysis: publicAnalysis,
        subtopics,
        items,
        expiresAt: Date.now() + POOL_CACHE_TTL_MS,
      });

      return buildPaginatedResponse({
        query,
        translation,
        analysis: publicAnalysis,
        subtopics,
        allItems: items,
        subtopic: requestedSubtopic,
        page,
        pageSize,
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
          UNAVAILABLE: "AI_UNAVAILABLE",
        } as const;
        return {
          ok: false,
          errorCode: codeMap[err.code],
          errorMessage: err.message,
        };
      }
      console.error("[discoverBibleTopics] unexpected error:", err);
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
        book: z.string().trim().min(1).max(60),
        chapter: z.number().int().min(1).max(200),
        translation: z.string().trim().min(2).max(16).default("web"),
      })
      .parse(data),
  )
  .handler(async ({ data }): Promise<DiscoverChapterResponse> => {
    const { fetchBibleChapter, BibleApiError } = await import("./tuxr-bible.server");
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
        translation: z.string().trim().min(2).max(16).default("web"),
      })
      .parse(data),
  )
  .handler(async ({ data }): Promise<DiscoverRelatedResponse> => {
    const { assertValidTranslation, searchBibleVerses } = await import("./tuxr-bible.server");
    try {
      const translation = await assertValidTranslation(data.translation);
      const responses = await Promise.all(
        data.keywords.slice(0, 2).map((kw) =>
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
