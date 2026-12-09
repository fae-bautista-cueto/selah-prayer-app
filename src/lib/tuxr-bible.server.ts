/**
 * Server-only client for the publicly hosted Tuxr Bible API.
 * Authoritative source of Bible translations, verse search, passage validation,
 * and full chapter retrieval.
 *
 * Docs: https://tuxr.github.io/bible-api/
 * Base URL: https://bible-api.dws-cloud.com
 */

export const TUXR_BIBLE_API_BASE = "https://bible-api.dws-cloud.com";

export type BibleTranslation = {
  id: string;
  name: string;
  language: string;
  license: string;
  description: string;
  revision: string;
};

export type BibleSearchVerse = {
  book: string;
  book_name: string;
  chapter: number;
  verse: number;
  text: string;
  reference: string;
};

export type BibleSearchResponse = {
  query: string;
  translation: string;
  total: number;
  total_capped: boolean;
  results: BibleSearchVerse[];
};

export type BiblePassage = {
  /** Canonical key for deduplication, e.g. "PSA:34:18-18" */
  canonicalKey: string;
  reference: string;
  book: string;
  bookName: string;
  chapter: number;
  startVerse: number;
  endVerse: number;
  text: string;
  translationId: string;
  translationName: string;
  verses: Array<{
    book: string;
    book_name: string;
    chapter: number;
    verse: number;
    text: string;
  }>;
};

export type BibleChapterData = {
  book: {
    id: string;
    name: string;
    testament: string;
  };
  chapter: number;
  translation: {
    id: string;
    name: string;
    language: string;
  };
  verses: Array<{
    verse: number;
    text: string;
  }>;
};

export type BibleApiErrorCode =
  "RATE_LIMITED" | "UNAVAILABLE" | "NOT_FOUND" | "INVALID_TRANSLATION";

export class BibleApiError extends Error {
  code: BibleApiErrorCode;
  status?: number;
  retryAfterSeconds?: number;

  constructor(
    code: BibleApiErrorCode,
    message: string,
    opts?: { status?: number; retryAfterSeconds?: number },
  ) {
    super(message);
    this.name = "BibleApiError";
    this.code = code;
    this.status = opts?.status;
    this.retryAfterSeconds = opts?.retryAfterSeconds;
  }
}

type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

const MAX_CACHE_ENTRIES = 400;
const TRANSLATIONS_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const SEARCH_TTL_MS = 10 * 60 * 1000; // 10 minutes
const PASSAGE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const CHAPTER_TTL_MS = 30 * 60 * 1000; // 30 minutes
const REQUEST_TIMEOUT_MS = 10_000;

const responseCache = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<unknown>>();

function getCached<T>(key: string): T | undefined {
  const entry = responseCache.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    responseCache.delete(key);
    return undefined;
  }
  return entry.value as T;
}

function setCached<T>(key: string, value: T, ttlMs: number): void {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey !== undefined) responseCache.delete(oldestKey);
  }
  responseCache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function parseRetryAfter(header: string | null): number | undefined {
  if (!header) return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds > 0) return Math.ceil(seconds);
  const dateMs = Date.parse(header);
  if (!Number.isNaN(dateMs)) {
    const diff = Math.ceil((dateMs - Date.now()) / 1000);
    return diff > 0 ? diff : undefined;
  }
  return undefined;
}

async function fetchJsonWithGuard<T>(
  pathWithQuery: string,
  opts?: { allowNotFound?: boolean },
): Promise<T | null> {
  const url = new URL(pathWithQuery, TUXR_BIBLE_API_BASE);
  if (url.origin !== TUXR_BIBLE_API_BASE) {
    throw new BibleApiError("UNAVAILABLE", "Invalid Bible API request path.");
  }

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(url.toString(), {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.status === 429) {
        const retryAfterSeconds = parseRetryAfter(res.headers.get("retry-after"));
        throw new BibleApiError(
          "RATE_LIMITED",
          retryAfterSeconds
            ? `The Bible API rate limit was reached. Please wait about ${retryAfterSeconds} seconds and try again.`
            : "The Bible API rate limit was reached. Please pause a moment and try again.",
          { status: 429, retryAfterSeconds },
        );
      }

      if (res.status === 400 || res.status === 404) {
        if (opts?.allowNotFound) return null;
        throw new BibleApiError(
          "NOT_FOUND",
          "That Bible passage or chapter could not be found in the selected translation.",
          { status: res.status },
        );
      }

      if (res.status >= 500) {
        lastError = new BibleApiError(
          "UNAVAILABLE",
          "The Bible API is temporarily unavailable. Please try again in a moment.",
          { status: res.status },
        );
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 450));
          continue;
        }
        throw lastError;
      }

      if (!res.ok) {
        throw new BibleApiError("UNAVAILABLE", `Unexpected Bible API response (${res.status}).`, {
          status: res.status,
        });
      }

      return (await res.json()) as T;
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof BibleApiError) throw err;
      lastError = err;
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 450));
        continue;
      }
      throw new BibleApiError(
        "UNAVAILABLE",
        "Could not reach the Bible API right now. Please check your connection or try again shortly.",
      );
    }
  }

  throw lastError instanceof BibleApiError
    ? lastError
    : new BibleApiError("UNAVAILABLE", "The Bible API is temporarily unavailable.");
}

async function cachedRequest<T>(
  cacheKey: string,
  ttlMs: number,
  loader: () => Promise<T>,
): Promise<T> {
  const hit = getCached<T>(cacheKey);
  if (hit !== undefined) return hit;

  const existing = inFlightRequests.get(cacheKey);
  if (existing) return existing as Promise<T>;

  const promise = loader()
    .then((value) => {
      setCached(cacheKey, value, ttlMs);
      return value;
    })
    .finally(() => {
      inFlightRequests.delete(cacheKey);
    });

  inFlightRequests.set(cacheKey, promise);
  return promise;
}

/**
 * Dynamically retrieves available translations from GET /v1/translations.
 * Never hardcoded.
 */
export async function fetchTranslations(): Promise<BibleTranslation[]> {
  return cachedRequest("translations:v1", TRANSLATIONS_TTL_MS, async () => {
    const data = await fetchJsonWithGuard<BibleTranslation[]>("/v1/translations");
    if (!Array.isArray(data) || data.length === 0) {
      throw new BibleApiError(
        "UNAVAILABLE",
        "No Bible translations were returned by the Bible API.",
      );
    }
    return data
      .filter((t) => typeof t?.id === "string" && typeof t?.name === "string")
      .map((t) => ({
        id: t.id.toLowerCase(),
        name: t.name,
        language: t.language ?? "",
        license: t.license ?? "",
        description: t.description ?? "",
        revision: t.revision ?? "",
      }));
  });
}

/**
 * Validates that the requested translation exists in the live API catalog.
 * Never silently substitutes another translation.
 */
export async function assertValidTranslation(translationId: string): Promise<BibleTranslation> {
  const normalized = translationId.trim().toLowerCase();
  const list = await fetchTranslations();
  const match = list.find((t) => t.id === normalized);
  if (!match) {
    throw new BibleApiError(
      "INVALID_TRANSLATION",
      `Translation "${translationId}" is not available in the Bible API.`,
    );
  }
  return match;
}

/**
 * Searches Bible verses via GET /v1/search?q=...&translation=...&limit=...&offset=...
 */
export async function searchBibleVerses(params: {
  query: string;
  translation: string;
  limit?: number;
  offset?: number;
}): Promise<BibleSearchResponse> {
  const cleanQuery = params.query.trim();
  const translation = await assertValidTranslation(params.translation);
  const limit = Math.min(Math.max(Math.trunc(params.limit ?? 15), 1), 50);
  const offset = Math.max(Math.trunc(params.offset ?? 0), 0);

  if (!cleanQuery) {
    return {
      query: "",
      translation: translation.id,
      total: 0,
      total_capped: false,
      results: [],
    };
  }

  const cacheKey = `search:${translation.id}:${limit}:${offset}:${cleanQuery.toLowerCase()}`;
  return cachedRequest(cacheKey, SEARCH_TTL_MS, async () => {
    const qs = new URLSearchParams({
      q: cleanQuery,
      translation: translation.id,
      limit: String(limit),
      offset: String(offset),
    });
    const data = await fetchJsonWithGuard<BibleSearchResponse>(`/v1/search?${qs.toString()}`);
    if (!data || !Array.isArray(data.results)) {
      return {
        query: cleanQuery,
        translation: translation.id,
        total: 0,
        total_capped: false,
        results: [],
      };
    }

    // Strict safeguard: never accept a response claiming a different translation.
    if (data.translation && data.translation.toLowerCase() !== translation.id) {
      throw new BibleApiError(
        "INVALID_TRANSLATION",
        `Bible API returned "${data.translation}" instead of requested "${translation.id}".`,
      );
    }

    return data;
  });
}

type RawVerseResponse = {
  reference: string;
  translation: {
    id: string;
    name: string;
    language: string;
  };
  verses: Array<{
    book: string;
    book_name: string;
    chapter: number;
    verse: number;
    text: string;
  }>;
  text: string;
};

/**
 * Authoritatively validates a Bible reference (single verse or range) against
 * GET /v1/verses/:reference?translation=...
 * Returns null if the reference does not exist in the requested translation.
 */
export async function fetchValidatedPassage(
  reference: string,
  translationId: string,
): Promise<BiblePassage | null> {
  const cleanRef = reference.trim().replace(/\s+/g, " ");
  if (!cleanRef) return null;

  const translation = await assertValidTranslation(translationId);
  const cacheKey = `passage:${translation.id}:${cleanRef.toLowerCase()}`;

  return cachedRequest(cacheKey, PASSAGE_TTL_MS, async () => {
    const qs = new URLSearchParams({ translation: translation.id });
    const data = await fetchJsonWithGuard<RawVerseResponse>(
      `/v1/verses/${encodeURIComponent(cleanRef)}?${qs.toString()}`,
      { allowNotFound: true },
    );

    if (!data || !Array.isArray(data.verses) || data.verses.length === 0 || !data.text?.trim()) {
      return null;
    }

    // Never silently substitute a different translation.
    if (data.translation?.id?.toLowerCase() !== translation.id) {
      return null;
    }

    const first = data.verses[0];
    const last = data.verses[data.verses.length - 1];
    const canonicalKey = `${first.book}:${first.chapter}:${first.verse}-${last.verse}`;

    return {
      canonicalKey,
      reference: data.reference,
      book: first.book,
      bookName: first.book_name,
      chapter: first.chapter,
      startVerse: first.verse,
      endVerse: last.verse,
      text: data.text.trim(),
      translationId: translation.id,
      translationName: data.translation.name || translation.name,
      verses: data.verses,
    };
  });
}

/**
 * Converts a single verified search hit from /v1/search into a normalized BiblePassage.
 */
export function searchVerseToPassage(
  hit: BibleSearchVerse,
  translation: BibleTranslation,
): BiblePassage {
  return {
    canonicalKey: `${hit.book}:${hit.chapter}:${hit.verse}-${hit.verse}`,
    reference: hit.reference,
    book: hit.book,
    bookName: hit.book_name,
    chapter: hit.chapter,
    startVerse: hit.verse,
    endVerse: hit.verse,
    text: hit.text.trim(),
    translationId: translation.id,
    translationName: translation.name,
    verses: [
      {
        book: hit.book,
        book_name: hit.book_name,
        chapter: hit.chapter,
        verse: hit.verse,
        text: hit.text.trim(),
      },
    ],
  };
}

/**
 * Retrieves an entire Bible chapter via GET /v1/chapters/:book/:chapter?translation=...
 */
export async function fetchBibleChapter(
  book: string,
  chapter: number,
  translationId: string,
): Promise<BibleChapterData> {
  const cleanBook = book.trim();
  const cleanChapter = Math.trunc(chapter);
  if (!cleanBook || !Number.isInteger(cleanChapter) || cleanChapter < 1) {
    throw new BibleApiError("NOT_FOUND", "Invalid Bible book or chapter.");
  }

  const translation = await assertValidTranslation(translationId);
  const cacheKey = `chapter:${translation.id}:${cleanBook.toLowerCase()}:${cleanChapter}`;

  return cachedRequest(cacheKey, CHAPTER_TTL_MS, async () => {
    const qs = new URLSearchParams({ translation: translation.id });
    const data = await fetchJsonWithGuard<BibleChapterData>(
      `/v1/chapters/${encodeURIComponent(cleanBook)}/${cleanChapter}?${qs.toString()}`,
    );

    if (!data || !Array.isArray(data.verses) || data.verses.length === 0) {
      throw new BibleApiError(
        "NOT_FOUND",
        `Chapter ${cleanChapter} of ${cleanBook} could not be found in ${translation.name}.`,
      );
    }

    if (data.translation?.id?.toLowerCase() !== translation.id) {
      throw new BibleApiError(
        "INVALID_TRANSLATION",
        `Bible API returned "${data.translation?.id}" instead of requested "${translation.id}".`,
      );
    }

    return data;
  });
}
