/**
 * Server-only unified Bible engine combining:
 * 1. Tuxr Bible API (https://bible-api.dws-cloud.com) — WEB, BSB, KJV + full-text keyword search.
 * 2. Free Use Bible API (https://bible.helloao.org) — 260+ open-licensed full 66-book Bible
 *    translations across 140+ languages (English ASV, NET, LEB, LSV, MSB, BBE, Darby,
 *    Douay-Rheims, Geneva, YLT, FBV, plus Tagalog/Filipino, Spanish, French, Portuguese,
 *    German, Chinese, Korean, Japanese, Indonesian, and more).
 */

export const TUXR_BIBLE_API_BASE = "https://bible-api.dws-cloud.com";
export const HELLOAO_BIBLE_API_BASE = "https://bible.helloao.org";

export type BibleTranslationSource = "tuxr" | "helloao";

export type BibleTranslation = {
  id: string;
  shortName: string;
  name: string;
  language: string;
  languageName: string;
  nativeLanguageName: string;
  license: string;
  description: string;
  revision: string;
  source?: BibleTranslationSource;
  helloaoId?: string;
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
    shortName?: string;
    name: string;
    language: string;
  };
  verses: Array<{
    verse: number;
    text: string;
  }>;
};

export type BibleApiErrorCode =
  | "RATE_LIMITED"
  | "UNAVAILABLE"
  | "NOT_FOUND"
  | "INVALID_TRANSLATION";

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

const MAX_CACHE_ENTRIES = 600;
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

// =============================================================================
// Canonical 66-book USFM lookup table for reference parsing & HelloAO chapters
// =============================================================================

export type CanonicalBookMeta = {
  usfm: string;
  name: string;
  slug: string;
  testament: "OT" | "NT";
  aliases: string[];
};

const CANONICAL_BOOKS: CanonicalBookMeta[] = [
  { usfm: "GEN", name: "Genesis", slug: "genesis", testament: "OT", aliases: ["gen", "ge", "gn"] },
  { usfm: "EXO", name: "Exodus", slug: "exodus", testament: "OT", aliases: ["exo", "ex", "exod"] },
  { usfm: "LEV", name: "Leviticus", slug: "leviticus", testament: "OT", aliases: ["lev", "le", "lv"] },
  { usfm: "NUM", name: "Numbers", slug: "numbers", testament: "OT", aliases: ["num", "nu", "nm", "nb"] },
  { usfm: "DEU", name: "Deuteronomy", slug: "deuteronomy", testament: "OT", aliases: ["deu", "deut", "dt"] },
  { usfm: "JOS", name: "Joshua", slug: "joshua", testament: "OT", aliases: ["jos", "josh"] },
  { usfm: "JDG", name: "Judges", slug: "judges", testament: "OT", aliases: ["jdg", "judg", "jg"] },
  { usfm: "RUT", name: "Ruth", slug: "ruth", testament: "OT", aliases: ["rut", "ru"] },
  { usfm: "1SA", name: "1 Samuel", slug: "1-samuel", testament: "OT", aliases: ["1sa", "1sam", "1 sam", "i samuel", "first samuel"] },
  { usfm: "2SA", name: "2 Samuel", slug: "2-samuel", testament: "OT", aliases: ["2sa", "2sam", "2 sam", "ii samuel", "second samuel"] },
  { usfm: "1KI", name: "1 Kings", slug: "1-kings", testament: "OT", aliases: ["1ki", "1kgs", "1 kgs", "1 king", "i kings"] },
  { usfm: "2KI", name: "2 Kings", slug: "2-kings", testament: "OT", aliases: ["2ki", "2kgs", "2 kgs", "2 king", "ii kings"] },
  { usfm: "1CH", name: "1 Chronicles", slug: "1-chronicles", testament: "OT", aliases: ["1ch", "1chr", "1 chr", "1 chron", "i chronicles"] },
  { usfm: "2CH", name: "2 Chronicles", slug: "2-chronicles", testament: "OT", aliases: ["2ch", "2chr", "2 chr", "2 chron", "ii chronicles"] },
  { usfm: "EZR", name: "Ezra", slug: "ezra", testament: "OT", aliases: ["ezr"] },
  { usfm: "NEH", name: "Nehemiah", slug: "nehemiah", testament: "OT", aliases: ["neh", "ne"] },
  { usfm: "EST", name: "Esther", slug: "esther", testament: "OT", aliases: ["est", "esth"] },
  { usfm: "JOB", name: "Job", slug: "job", testament: "OT", aliases: ["jb"] },
  { usfm: "PSA", name: "Psalms", slug: "psalms", testament: "OT", aliases: ["psa", "ps", "psalm", "pss"] },
  { usfm: "PRO", name: "Proverbs", slug: "proverbs", testament: "OT", aliases: ["pro", "prov", "pr", "prv"] },
  { usfm: "ECC", name: "Ecclesiastes", slug: "ecclesiastes", testament: "OT", aliases: ["ecc", "eccl", "eccles", "qoh"] },
  { usfm: "SNG", name: "Song of Solomon", slug: "song-of-solomon", testament: "OT", aliases: ["sng", "song", "song of songs", "sos", "cant", "canticles"] },
  { usfm: "ISA", name: "Isaiah", slug: "isaiah", testament: "OT", aliases: ["isa", "is"] },
  { usfm: "JER", name: "Jeremiah", slug: "jeremiah", testament: "OT", aliases: ["jer", "je", "jr"] },
  { usfm: "LAM", name: "Lamentations", slug: "lamentations", testament: "OT", aliases: ["lam", "la"] },
  { usfm: "EZK", name: "Ezekiel", slug: "ezekiel", testament: "OT", aliases: ["ezk", "ezek", "eze"] },
  { usfm: "DAN", name: "Daniel", slug: "daniel", testament: "OT", aliases: ["dan", "da", "dn"] },
  { usfm: "HOS", name: "Hosea", slug: "hosea", testament: "OT", aliases: ["hos", "ho"] },
  { usfm: "JOL", name: "Joel", slug: "joel", testament: "OT", aliases: ["jol", "joe", "jl"] },
  { usfm: "AMO", name: "Amos", slug: "amos", testament: "OT", aliases: ["amo", "am"] },
  { usfm: "OBA", name: "Obadiah", slug: "obadiah", testament: "OT", aliases: ["oba", "obad", "ob"] },
  { usfm: "JON", name: "Jonah", slug: "jonah", testament: "OT", aliases: ["jon", "jnh"] },
  { usfm: "MIC", name: "Micah", slug: "micah", testament: "OT", aliases: ["mic", "mi"] },
  { usfm: "NAM", name: "Nahum", slug: "nahum", testament: "OT", aliases: ["nam", "nah", "na"] },
  { usfm: "HAB", name: "Habakkuk", slug: "habakkuk", testament: "OT", aliases: ["hab", "hb"] },
  { usfm: "ZEP", name: "Zephaniah", slug: "zephaniah", testament: "OT", aliases: ["zep", "zeph", "zp"] },
  { usfm: "HAG", name: "Haggai", slug: "haggai", testament: "OT", aliases: ["hag", "hg"] },
  { usfm: "ZEC", name: "Zechariah", slug: "zechariah", testament: "OT", aliases: ["zec", "zech", "zc"] },
  { usfm: "MAL", name: "Malachi", slug: "malachi", testament: "OT", aliases: ["mal", "ml"] },
  { usfm: "MAT", name: "Matthew", slug: "matthew", testament: "NT", aliases: ["mat", "matt", "mt"] },
  { usfm: "MRK", name: "Mark", slug: "mark", testament: "NT", aliases: ["mrk", "mk", "mr"] },
  { usfm: "LUK", name: "Luke", slug: "luke", testament: "NT", aliases: ["luk", "lk", "lu"] },
  { usfm: "JHN", name: "John", slug: "john", testament: "NT", aliases: ["jhn", "jn", "joh"] },
  { usfm: "ACT", name: "Acts", slug: "acts", testament: "NT", aliases: ["act", "ac"] },
  { usfm: "ROM", name: "Romans", slug: "romans", testament: "NT", aliases: ["rom", "ro", "rm"] },
  { usfm: "1CO", name: "1 Corinthians", slug: "1-corinthians", testament: "NT", aliases: ["1co", "1cor", "1 cor", "i corinthians"] },
  { usfm: "2CO", name: "2 Corinthians", slug: "2-corinthians", testament: "NT", aliases: ["2co", "2cor", "2 cor", "ii corinthians"] },
  { usfm: "GAL", name: "Galatians", slug: "galatians", testament: "NT", aliases: ["gal", "ga"] },
  { usfm: "EPH", name: "Ephesians", slug: "ephesians", testament: "NT", aliases: ["eph", "ep"] },
  { usfm: "PHP", name: "Philippians", slug: "philippians", testament: "NT", aliases: ["php", "phil", "pp"] },
  { usfm: "COL", name: "Colossians", slug: "colossians", testament: "NT", aliases: ["col", "co"] },
  { usfm: "1TH", name: "1 Thessalonians", slug: "1-thessalonians", testament: "NT", aliases: ["1th", "1thess", "1 thess", "i thessalonians"] },
  { usfm: "2TH", name: "2 Thessalonians", slug: "2-thessalonians", testament: "NT", aliases: ["2th", "2thess", "2 thess", "ii thessalonians"] },
  { usfm: "1TI", name: "1 Timothy", slug: "1-timothy", testament: "NT", aliases: ["1ti", "1tim", "1 tim", "i timothy"] },
  { usfm: "2TI", name: "2 Timothy", slug: "2-timothy", testament: "NT", aliases: ["2ti", "2tim", "2 tim", "ii timothy"] },
  { usfm: "TIT", name: "Titus", slug: "titus", testament: "NT", aliases: ["tit", "ti"] },
  { usfm: "PHM", name: "Philemon", slug: "philemon", testament: "NT", aliases: ["phm", "phlm", "philem"] },
  { usfm: "HEB", name: "Hebrews", slug: "hebrews", testament: "NT", aliases: ["heb", "he"] },
  { usfm: "JAS", name: "James", slug: "james", testament: "NT", aliases: ["jas", "jam", "jm"] },
  { usfm: "1PE", name: "1 Peter", slug: "1-peter", testament: "NT", aliases: ["1pe", "1pet", "1 pet", "1pt", "i peter"] },
  { usfm: "2PE", name: "2 Peter", slug: "2-peter", testament: "NT", aliases: ["2pe", "2pet", "2 pet", "2pt", "ii peter"] },
  { usfm: "1JN", name: "1 John", slug: "1-john", testament: "NT", aliases: ["1jn", "1jo", "1 jn", "i john"] },
  { usfm: "2JN", name: "2 John", slug: "2-john", testament: "NT", aliases: ["2jn", "2jo", "2 jn", "ii john"] },
  { usfm: "3JN", name: "3 John", slug: "3-john", testament: "NT", aliases: ["3jn", "3jo", "3 jn", "iii john"] },
  { usfm: "JUD", name: "Jude", slug: "jude", testament: "NT", aliases: ["jud", "jd"] },
  { usfm: "REV", name: "Revelation", slug: "revelation", testament: "NT", aliases: ["rev", "re", "revelations", "apoc"] },
];

const BOOK_LOOKUP = new Map<string, CanonicalBookMeta>();
for (const b of CANONICAL_BOOKS) {
  const keys = [
    b.usfm.toLowerCase(),
    b.name.toLowerCase(),
    b.slug.toLowerCase(),
    b.name.toLowerCase().replace(/\s+/g, ""),
    ...b.aliases,
  ];
  for (const k of keys) {
    BOOK_LOOKUP.set(k, b);
  }
}

export function resolveCanonicalBook(raw: string): CanonicalBookMeta | null {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/\s+/g, " ");
  if (!cleaned) return null;
  return (
    BOOK_LOOKUP.get(cleaned) ??
    BOOK_LOOKUP.get(cleaned.replace(/-/g, " ")) ??
    BOOK_LOOKUP.get(cleaned.replace(/[\s-]+/g, "")) ??
    null
  );
}

const SINGLE_CHAPTER_USFM = new Set(["OBA", "PHM", "2JN", "3JN", "JUD"]);

export function parseBibleReference(reference: string): {
  book: CanonicalBookMeta;
  chapter: number;
  startVerse: number;
  endVerse: number;
} | null {
  const cleaned = reference
    .trim()
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ");
  if (!cleaned) return null;

  // Standard "Book Chapter:Start[-End]" (e.g. "Philippians 4:6-7", "1 John 4:18", "Psalm 23:1-4")
  const standard = cleaned.match(/^(.+?)\s+(\d+)\s*:\s*(\d+)(?:\s*-\s*(\d+))?$/);
  if (standard) {
    const book = resolveCanonicalBook(standard[1]);
    const chapter = Number(standard[2]);
    const startVerse = Number(standard[3]);
    const endVerse = standard[4] ? Number(standard[4]) : startVerse;
    if (
      book &&
      Number.isInteger(chapter) &&
      chapter >= 1 &&
      Number.isInteger(startVerse) &&
      startVerse >= 1 &&
      Number.isInteger(endVerse) &&
      endVerse >= startVerse
    ) {
      return { book, chapter, startVerse, endVerse };
    }
  }

  // Single-chapter book shorthand (e.g. "Jude 24-25" or "Philemon 6")
  const singleCh = cleaned.match(/^(.+?)\s+(\d+)(?:\s*-\s*(\d+))?$/);
  if (singleCh) {
    const book = resolveCanonicalBook(singleCh[1]);
    if (book && SINGLE_CHAPTER_USFM.has(book.usfm)) {
      const startVerse = Number(singleCh[2]);
      const endVerse = singleCh[3] ? Number(singleCh[3]) : startVerse;
      if (Number.isInteger(startVerse) && startVerse >= 1 && endVerse >= startVerse) {
        return { book, chapter: 1, startVerse, endVerse };
      }
    }
  }

  return null;
}

// =============================================================================
// HTTP Helpers
// =============================================================================

async function fetchJsonWithGuard<T>(
  baseUrl: string,
  pathWithQuery: string,
  opts?: { allowNotFound?: boolean },
): Promise<T | null> {
  const url = new URL(pathWithQuery, baseUrl);
  if (url.origin !== baseUrl) {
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

// =============================================================================
// Translation Catalog (Tuxr + HelloAO Free Use Bible API)
// =============================================================================

type RawTuxrTranslation = {
  id: string;
  name: string;
  language?: string;
  license?: string;
  description?: string;
  revision?: string;
};

type RawHelloAoTranslation = {
  id: string;
  name: string;
  englishName?: string;
  shortName?: string;
  language: string;
  languageName?: string;
  languageEnglishName?: string;
  textDirection?: string;
  numberOfBooks?: number;
  licenseNotice?: string;
  license?: {
    publicDomain?: boolean;
  };
  sha256?: string;
};

const FEATURED_ENGLISH_ORDER: Record<string, number> = {
  web: 0,
  bsb: 1,
  kjv: 2,
  eng_net: 3,
  eng_asv: 4,
  eng_leb: 5,
  eng_lsv: 6,
  eng_msb: 7,
  eng_bbe: 8,
  eng_fbv: 9,
  eng_ev: 10,
  eng_ylt: 11,
  eng_dby: 12,
  eng_dra: 13,
  eng_gnv: 14,
  eng_webpb: 15,
  eng_wmb: 16,
  eng_ojb: 17,
  eng_wbs: 18,
  eng_ulb: 19,
  eng_rv5: 20,
  eng_wyc2017: 21,
  eng_t4t: 22,
};

const CURATED_DESCRIPTIONS: Record<string, string> = {
  web: "Clear modern English in the public domain.",
  bsb: "Readable modern English based on the best manuscripts.",
  kjv: "The classic 1769 King James Bible.",
  eng_net: "Scholarly modern English translation (NET Bible).",
  eng_asv: "Classic 1901 literal English translation.",
  eng_leb: "Transparent, modern English translation from Logos.",
  eng_lsv: "Modern literal word-for-word English translation.",
  eng_msb: "Modern English based on the Majority Text.",
  eng_bbe: "Simple, accessible Basic English (1,000-word vocabulary).",
  eng_fbv: "Clear, everyday modern English translation.",
  eng_ev: "Plain, conversational everyday English.",
  eng_ylt: "Strictly literal 1898 translation preserving verb tenses.",
  eng_dby: "Classic 1890 literal translation by J.N. Darby.",
  eng_dra: "Classic Catholic English translation (1899 edition).",
  eng_gnv: "Historic 1599 Reformation English Bible.",
  eng_webpb: "World English Bible with British spelling.",
  eng_wmb: "World English Bible using Hebrew Messianic names.",
  eng_ojb: "Messianic English translation with Hebrew vocabulary.",
  fin_wp: "Perinteinen suomalainen Raamattu (1933/38).",
  tgl_bib: "Open Tagalog Contemporary Bible (Biblica).",
  tgl_wp: "Ang Dating Biblia 1905 (Tagalog).",
  tgl_ulb: "Banal na Bibliya (Tagalog literal).",
  swe_fol: "Svenska Folkbibeln — modern svensk översättning.",
  swe_wp: "1917 års kyrkobibel (svenska).",
  deu_l12: "Klassische Lutherbibel (1912).",
  deu_sch: "Schlachter-Bibel (1951).",
  spa_onbv: "Nueva Biblia Viva (Biblica Open).",
  spa_bes: "La Biblia en Español Sencillo.",
  fra_lsg: "Bible Louis Segond (1910).",
  ita_riv: "Bibbia Riveduta (1927).",
  cmn_cu1: "新标点和合本 (Chinese Union Version).",
  cmn_cbs: "圣经当代译本 简体 (Chinese Contemporary, Simplified).",
  cmn_cbt: "聖經當代譯本 繁體 (Chinese Contemporary, Traditional).",
  kor_old: "한국어 성경 (Korean Bible).",
};

const SHORT_NAME_OVERRIDES: Record<string, string> = {
  web: "WEB",
  bsb: "BSB",
  kjv: "KJV",
  eng_net: "NET",
  eng_asv: "ASV",
  eng_leb: "LEB",
  eng_lsv: "LSV",
  eng_msb: "MSB",
  eng_bbe: "BBE",
  eng_fbv: "FBV",
  eng_ev: "EV",
  eng_ylt: "YLT",
  eng_dby: "DBY",
  eng_dra: "DRA",
  eng_gnv: "GNV",
  eng_webpb: "WEB-UK",
  eng_wmb: "WMB",
  eng_ojb: "OJB",
  eng_wbs: "WBS",
  eng_ulb: "ULB",
  eng_rv5: "RV",
  eng_wyc2017: "WYC",
  fin_wp: "R38",
  tgl_bib: "ASD",
  tgl_wp: "ADB",
  tgl_ulb: "ULB",
  swe_fol: "SFB",
  swe_wp: "B1917",
  swe_srb: "SRB",
  swe_svk: "SVK",
  deu_l12: "LUT12",
  deu_sch: "SCH51",
  deu_elbbk: "ELB",
  deu_elo: "ELO",
  spa_onbv: "NBV",
  spa_bes: "BES",
  spa_pdt: "PDT",
  spa_blm: "BLM",
  spa_bll: "BLL",
  fra_lsg: "LSG",
  fra_jnd: "JND",
  fra_ost: "OST",
  fra_ncl: "NCL",
  ita_riv: "RIV",
  ita_dio: "DIO",
  ita_fbe: "FBE",
  cmn_cu1: "CUV",
  cmn_cbs: "CCB-S",
  cmn_cbt: "CCB-T",
  cmn_csbs: "CSB-S",
  cmn_csbt: "CSB-T",
  kor_old: "KOR",
};

const NAME_OVERRIDES: Record<string, string> = {
  fin_wp: "Raamattu (1933/38)",
  tgl_wp: "Ang Dating Biblia (1905)",
  tgl_ulb: "Banal na Bibliya",
  swe_wp: "Bibeln 1917",
  deu_elbbk: "Elberfelder Übersetzung",
  spa_onbv: "Nueva Biblia Viva",
  cmn_cbs: "圣经当代译本 (简体)",
  cmn_cbt: "聖經當代譯本 (繁體)",
};

// Exact 10 curated Bible API languages in display order
const CURATED_BIBLE_LANGUAGES: Record<
  string,
  { order: number; englishName: string; nativeName: string; preferredIds?: string[] }
> = {
  en: { order: 0, englishName: "English", nativeName: "English" },
  fin: { order: 1, englishName: "Finnish", nativeName: "Suomi", preferredIds: ["fin_wp"] },
  tgl: {
    order: 2,
    englishName: "Filipino",
    nativeName: "Tagalog",
    preferredIds: ["tgl_bib", "tgl_wp", "tgl_ulb"],
  },
  swe: {
    order: 3,
    englishName: "Swedish",
    nativeName: "Svenska",
    preferredIds: ["swe_fol", "swe_wp", "swe_srb", "swe_svk"],
  },
  deu: {
    order: 4,
    englishName: "German",
    nativeName: "Deutsch",
    preferredIds: ["deu_l12", "deu_sch", "deu_elbbk", "deu_elo"],
  },
  spa: {
    order: 5,
    englishName: "Spanish",
    nativeName: "Español",
    preferredIds: ["spa_onbv", "spa_bes", "spa_pdt", "spa_blm", "spa_bll"],
  },
  fra: {
    order: 6,
    englishName: "French",
    nativeName: "Français",
    preferredIds: ["fra_lsg", "fra_jnd", "fra_ost", "fra_ncl"],
  },
  ita: {
    order: 7,
    englishName: "Italian",
    nativeName: "Italiano",
    preferredIds: ["ita_riv", "ita_dio", "ita_fbe"],
  },
  cmn: {
    order: 8,
    englishName: "Chinese",
    nativeName: "中文",
    preferredIds: ["cmn_cu1", "cmn_cbs", "cmn_cbt", "cmn_csbs", "cmn_csbt"],
  },
  kor: { order: 9, englishName: "Korean", nativeName: "한국어", preferredIds: ["kor_old"] },
};

// Duplicate IDs on HelloAO already served natively by Tuxr (avoid duplicate rows)
const HELLOAO_DUPLICATES_OF_TUXR = new Set([
  "bsb",
  "engwebp",
  "eng_web",
  "eng_webu",
  "eng_kjv",
  "eng_kja",
  "eng_cpb",
  "eng_weu",
  "eng_wmu",
  "eng_wyc2018",
]);

function normalizeLanguageCode(lang: string): string {
  const lower = lang.trim().toLowerCase();
  if (lower === "eng" || lower === "en") return "en";
  return lower;
}

/**
 * Dynamically retrieves available complete Bible translations across the 10 curated
 * languages from Tuxr Bible API and the Free Use Bible API (bible.helloao.org).
 */
export async function fetchTranslations(): Promise<BibleTranslation[]> {
  return cachedRequest("translations:v3-curated10", TRANSLATIONS_TTL_MS, async () => {
    const [tuxrSettled, helloaoSettled] = await Promise.allSettled([
      fetchJsonWithGuard<RawTuxrTranslation[]>(TUXR_BIBLE_API_BASE, "/v1/translations"),
      fetchJsonWithGuard<{ translations: RawHelloAoTranslation[] }>(
        HELLOAO_BIBLE_API_BASE,
        "/api/available_translations.json",
      ),
    ]);

    const merged = new Map<string, BibleTranslation>();

    // 1. Add Tuxr English translations (WEB, BSB, KJV)
    if (tuxrSettled.status === "fulfilled" && Array.isArray(tuxrSettled.value)) {
      for (const t of tuxrSettled.value) {
        if (typeof t?.id !== "string" || typeof t?.name !== "string") continue;
        const id = t.id.toLowerCase();
        const lang = normalizeLanguageCode(t.language ?? "");
        if (lang !== "en") continue;
        merged.set(id, {
          id,
          shortName: SHORT_NAME_OVERRIDES[id] ?? id.toUpperCase(),
          name: t.name,
          language: lang,
          languageName: "English",
          nativeLanguageName: "English",
          license: t.license ?? "Public Domain",
          description: CURATED_DESCRIPTIONS[id] ?? t.description ?? "",
          revision: t.revision ?? "",
          source: "tuxr",
        });
      }
    }

    // 2. Add HelloAO full 66-book open-licensed Bibles for the 10 curated languages
    if (
      helloaoSettled.status === "fulfilled" &&
      Array.isArray(helloaoSettled.value?.translations)
    ) {
      for (const t of helloaoSettled.value.translations) {
        if (typeof t?.id !== "string" || typeof t?.name !== "string") continue;
        if ((t.numberOfBooks ?? 0) < 66) continue;

        const lang = normalizeLanguageCode(t.language ?? "");
        const langMeta = CURATED_BIBLE_LANGUAGES[lang];
        if (!langMeta) continue;

        const id = t.id.toLowerCase();
        if (merged.size > 0 && HELLOAO_DUPLICATES_OF_TUXR.has(id)) continue;
        if (merged.has(id)) continue;

        const rawShort = (SHORT_NAME_OVERRIDES[id] ?? t.shortName ?? t.id).trim();
        const shortName = rawShort.length > 8 ? rawShort.slice(0, 8) : rawShort;
        const displayName = NAME_OVERRIDES[id] ?? t.name.trim();

        const englishLabel = t.englishName?.trim() ?? "";
        const description =
          CURATED_DESCRIPTIONS[id] ??
          (englishLabel && englishLabel.toLowerCase() !== displayName.toLowerCase()
            ? englishLabel
            : `${langMeta.englishName} Bible`);

        merged.set(id, {
          id,
          shortName,
          name: displayName,
          language: lang,
          languageName: langMeta.englishName,
          nativeLanguageName: langMeta.nativeName,
          license: t.license?.publicDomain
            ? "Public Domain"
            : t.licenseNotice?.trim() || "Open License",
          description,
          revision: t.sha256 ? t.sha256.slice(0, 8) : "",
          source: "helloao",
          helloaoId: t.id,
        });
      }
    }

    const list = Array.from(merged.values());
    if (list.length === 0) {
      throw new BibleApiError(
        "UNAVAILABLE",
        "No Bible translations were returned by the Bible API.",
      );
    }

    list.sort((a, b) => {
      const aLang = CURATED_BIBLE_LANGUAGES[a.language];
      const bLang = CURATED_BIBLE_LANGUAGES[b.language];
      const aLangRank = aLang?.order ?? 999;
      const bLangRank = bLang?.order ?? 999;
      if (aLangRank !== bLangRank) return aLangRank - bLangRank;

      if (a.language === "en" && b.language === "en") {
        const aEnRank = FEATURED_ENGLISH_ORDER[a.id] ?? 999;
        const bEnRank = FEATURED_ENGLISH_ORDER[b.id] ?? 999;
        if (aEnRank !== bEnRank) return aEnRank - bEnRank;
      } else if (aLang?.preferredIds) {
        const aIdx = aLang.preferredIds.indexOf(a.id);
        const bIdx = aLang.preferredIds.indexOf(b.id);
        const aPos = aIdx === -1 ? 999 : aIdx;
        const bPos = bIdx === -1 ? 999 : bIdx;
        if (aPos !== bPos) return aPos - bPos;
      }

      return a.name.localeCompare(b.name);
    });

    return list;
  });
}

/**
 * Validates that the requested translation exists in the live catalog.
 * Never silently substitutes another translation.
 */
export async function assertValidTranslation(translationId: string): Promise<BibleTranslation> {
  const normalized = translationId.trim().toLowerCase();
  const list = await fetchTranslations();
  const match = list.find((t) => t.id === normalized);
  if (!match) {
    throw new BibleApiError(
      "INVALID_TRANSLATION",
      `Translation "${translationId}" is not available right now.`,
    );
  }
  return match;
}

// =============================================================================
// HelloAO Chapter & Verse Extraction
// =============================================================================

type HelloAoVerseContentItem =
  | string
  | {
      text?: string;
      poem?: number;
      wordsOfJesus?: boolean;
      lineBreak?: boolean;
      noteId?: number;
      heading?: string;
    };

type HelloAoChapterItem = {
  type: string;
  number?: number;
  content?: HelloAoVerseContentItem[];
};

type RawHelloAoChapterResponse = {
  translation: {
    id: string;
    name: string;
    shortName?: string;
    language?: string;
  };
  book: {
    id: string;
    name: string;
  };
  chapter: {
    number: number;
    content: HelloAoChapterItem[];
  };
};

function extractHelloAoVerseText(content: HelloAoVerseContentItem[] | undefined): string {
  if (!Array.isArray(content)) return "";
  const chunks: string[] = [];
  for (const part of content) {
    if (typeof part === "string") {
      if (part) chunks.push(part);
    } else if (part && typeof part === "object") {
      if (typeof part.text === "string" && part.text) {
        chunks.push(part.text);
      } else if (part.lineBreak) {
        chunks.push(" ");
      }
      // Footnotes ({ noteId }) and inline headings are omitted cleanly
    }
  }

  return chunks
    .join(" ")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:!?)\]”’])/g, "$1")
    .replace(/([(“‘[])\s+/g, "$1")
    .trim();
}

async function fetchHelloAoChapter(
  bookMeta: CanonicalBookMeta,
  chapter: number,
  translation: BibleTranslation,
): Promise<BibleChapterData> {
  const upstreamId = translation.helloaoId ?? translation.id;
  const data = await fetchJsonWithGuard<RawHelloAoChapterResponse>(
    HELLOAO_BIBLE_API_BASE,
    `/api/${encodeURIComponent(upstreamId)}/${bookMeta.usfm}/${chapter}.json`,
  );

  if (!data || !Array.isArray(data.chapter?.content)) {
    throw new BibleApiError(
      "NOT_FOUND",
      `Chapter ${chapter} of ${bookMeta.name} could not be found in ${translation.name}.`,
    );
  }

  const verses: Array<{ verse: number; text: string }> = [];
  for (const item of data.chapter.content) {
    if (item.type !== "verse" || typeof item.number !== "number") continue;
    const text = extractHelloAoVerseText(item.content);
    if (!text) continue;
    verses.push({ verse: item.number, text });
  }

  if (verses.length === 0) {
    throw new BibleApiError(
      "NOT_FOUND",
      `Chapter ${chapter} of ${bookMeta.name} could not be found in ${translation.name}.`,
    );
  }

  return {
    book: {
      id: bookMeta.usfm,
      name: data.book?.name?.trim() || bookMeta.name,
      testament: bookMeta.testament,
    },
    chapter,
    translation: {
      id: translation.id,
      shortName: translation.shortName,
      name: translation.name,
      language: translation.language,
    },
    verses,
  };
}

// =============================================================================
// Search, Passage Validation & Full Chapter Retrieval
// =============================================================================

/**
 * Searches Bible verses. Uses Tuxr /v1/search directly for Tuxr translations,
 * and resolves verbatim matched verses from HelloAO for HelloAO translations.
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
    if (translation.source !== "helloao") {
      const qs = new URLSearchParams({
        q: cleanQuery,
        translation: translation.id,
        limit: String(limit),
        offset: String(offset),
      });
      const data = await fetchJsonWithGuard<BibleSearchResponse>(
        TUXR_BIBLE_API_BASE,
        `/v1/search?${qs.toString()}`,
      );
      if (!data || !Array.isArray(data.results)) {
        return {
          query: cleanQuery,
          translation: translation.id,
          total: 0,
          total_capped: false,
          results: [],
        };
      }

      if (data.translation && data.translation.toLowerCase() !== translation.id) {
        throw new BibleApiError(
          "INVALID_TRANSLATION",
          `Bible API returned "${data.translation}" instead of requested "${translation.id}".`,
        );
      }

      return data;
    }

    // For HelloAO translations: discover matching canonical coordinates via Tuxr WEB index,
    // then fetch every single matched verse verbatim from the chosen HelloAO translation.
    const qs = new URLSearchParams({
      q: cleanQuery,
      translation: "web",
      limit: String(limit),
      offset: String(offset),
    });
    const indexHits = await fetchJsonWithGuard<BibleSearchResponse>(
      TUXR_BIBLE_API_BASE,
      `/v1/search?${qs.toString()}`,
      { allowNotFound: true },
    );

    if (!indexHits || !Array.isArray(indexHits.results) || indexHits.results.length === 0) {
      return {
        query: cleanQuery,
        translation: translation.id,
        total: 0,
        total_capped: false,
        results: [],
      };
    }

    // Batch-fetch unique chapters in the chosen HelloAO translation (cached 30 min each)
    const uniqueChapterKeys = new Map<string, { book: string; chapter: number }>();
    for (const hit of indexHits.results) {
      const key = `${hit.book.toUpperCase()}:${hit.chapter}`;
      if (!uniqueChapterKeys.has(key)) {
        uniqueChapterKeys.set(key, { book: hit.book, chapter: hit.chapter });
      }
    }

    const chapterMap = new Map<string, BibleChapterData>();
    await Promise.all(
      Array.from(uniqueChapterKeys.entries()).map(async ([key, target]) => {
        try {
          const ch = await fetchBibleChapter(target.book, target.chapter, translation.id);
          chapterMap.set(key, ch);
        } catch {
          // Skip unavailable chapter without substituting another translation
        }
      }),
    );

    const resolvedResults: BibleSearchVerse[] = [];
    for (const hit of indexHits.results) {
      const ch = chapterMap.get(`${hit.book.toUpperCase()}:${hit.chapter}`);
      const verseObj = ch?.verses.find((v) => v.verse === hit.verse);
      if (!ch || !verseObj?.text) continue;
      resolvedResults.push({
        book: ch.book.id,
        book_name: ch.book.name,
        chapter: hit.chapter,
        verse: hit.verse,
        text: verseObj.text,
        reference: `${ch.book.name} ${hit.chapter}:${hit.verse}`,
      });
    }

    return {
      query: cleanQuery,
      translation: translation.id,
      total: resolvedResults.length,
      total_capped: indexHits.total_capped,
      results: resolvedResults,
    };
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
 * Authoritatively validates a Bible reference (single verse or range) in the
 * requested translation. Returns null if not available in that translation.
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
    if (translation.source !== "helloao") {
      const qs = new URLSearchParams({ translation: translation.id });
      const data = await fetchJsonWithGuard<RawVerseResponse>(
        TUXR_BIBLE_API_BASE,
        `/v1/verses/${encodeURIComponent(cleanRef)}?${qs.toString()}`,
        { allowNotFound: true },
      );

      if (!data || !Array.isArray(data.verses) || data.verses.length === 0 || !data.text?.trim()) {
        return null;
      }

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
    }

    // HelloAO verbatim passage resolution via cached chapter fetch
    const parsed = parseBibleReference(cleanRef);
    if (!parsed) return null;

    let chapterData: BibleChapterData;
    try {
      chapterData = await fetchBibleChapter(parsed.book.usfm, parsed.chapter, translation.id);
    } catch {
      return null;
    }

    const matchedVerses = chapterData.verses.filter(
      (v) => v.verse >= parsed.startVerse && v.verse <= parsed.endVerse,
    );
    if (matchedVerses.length === 0) return null;

    const first = matchedVerses[0];
    const last = matchedVerses[matchedVerses.length - 1];
    const verseRangeLabel =
      first.verse === last.verse ? `${first.verse}` : `${first.verse}-${last.verse}`;

    return {
      canonicalKey: `${parsed.book.usfm}:${parsed.chapter}:${first.verse}-${last.verse}`,
      reference: `${chapterData.book.name} ${parsed.chapter}:${verseRangeLabel}`,
      book: parsed.book.usfm,
      bookName: chapterData.book.name,
      chapter: parsed.chapter,
      startVerse: first.verse,
      endVerse: last.verse,
      text: matchedVerses.map((v) => v.text).join(" "),
      translationId: translation.id,
      translationName: translation.name,
      verses: matchedVerses.map((v) => ({
        book: parsed.book.usfm,
        book_name: chapterData.book.name,
        chapter: parsed.chapter,
        verse: v.verse,
        text: v.text,
      })),
    };
  });
}

/**
 * Converts a single verified search hit into a normalized BiblePassage.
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
 * Retrieves an entire Bible chapter verbatim in the chosen translation.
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
  const canonical = resolveCanonicalBook(cleanBook);
  const cacheBookKey = canonical ? canonical.usfm.toLowerCase() : cleanBook.toLowerCase();
  const cacheKey = `chapter:${translation.id}:${cacheBookKey}:${cleanChapter}`;

  return cachedRequest(cacheKey, CHAPTER_TTL_MS, async () => {
    if (translation.source === "helloao") {
      if (!canonical) {
        throw new BibleApiError("NOT_FOUND", `Book "${cleanBook}" was not recognized.`);
      }
      return fetchHelloAoChapter(canonical, cleanChapter, translation);
    }

    const qs = new URLSearchParams({ translation: translation.id });
    const bookSegment = canonical ? canonical.usfm : cleanBook;
    const data = await fetchJsonWithGuard<BibleChapterData>(
      TUXR_BIBLE_API_BASE,
      `/v1/chapters/${encodeURIComponent(bookSegment)}/${cleanChapter}?${qs.toString()}`,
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

    return {
      ...data,
      translation: {
        ...data.translation,
        shortName: translation.shortName,
      },
    };
  });
}
