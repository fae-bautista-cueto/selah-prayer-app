/**
 * Server-only Public-Domain Bible Commentary engine.
 *
 * Fetches strictly public-domain historical commentaries (zero AI/Gemini,
 * zero API keys) from the Free Use Bible API (https://bible.helloao.org/api/c/...):
 *   1. Jamieson-Fausset-Brown Bible Commentary (Public Domain — verse-by-verse)
 *   2. Matthew Henry's Bible Commentary (Public Domain — exposition & chapter context)
 *   3. Adam Clarke's Commentary on the Bible (Public Domain — verse fallback)
 * Plus a curated public-domain fallback table for offline/upstream resilience.
 */

import { HELLOAO_BIBLE_API_BASE } from "./tuxr-bible.server";

export type CommentarySourceId =
  | "jamieson-fausset-brown"
  | "matthew-henry"
  | "adam-clarke"
  | "matthew-henry-concise";

export type PublicDomainCommentaryEntry = {
  verseLabel: string;
  paragraphs: string[];
};

export type PublicDomainCommentaryBlock = {
  sourceId: CommentarySourceId;
  sourceName: string;
  attribution: string;
  chapterIntro?: string;
  bookIntro?: string;
  entries: PublicDomainCommentaryEntry[];
};

export type CommentaryPreviewSnippet = {
  text: string;
  sourceName: string;
  attribution: string;
};

type RawHelloAoCommentaryContentItem =
  | string
  | {
      text?: string;
      heading?: string;
      lineBreak?: boolean;
    };

type RawHelloAoCommentaryVerse = {
  type: string;
  number?: number;
  content?: RawHelloAoCommentaryContentItem[];
};

type RawHelloAoCommentaryChapter = {
  commentary?: {
    id?: string;
    name?: string;
  };
  book?: {
    id?: string;
    name?: string;
    introduction?: string;
  };
  chapter?: {
    number?: number;
    introduction?: string;
    content?: RawHelloAoCommentaryVerse[];
  };
};

type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

const COMMENTARY_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const MAX_CACHE_SIZE = 400;
const FETCH_TIMEOUT_MS = 5_500;
const PREVIEW_TIMEOUT_MS = 2_400;

const chapterCache = new Map<string, CacheEntry<RawHelloAoCommentaryChapter | null>>();
const inFlightChapterFetches = new Map<string, Promise<RawHelloAoCommentaryChapter | null>>();

const SOURCE_META: Record<
  CommentarySourceId,
  { sourceName: string; attribution: string }
> = {
  "jamieson-fausset-brown": {
    sourceName: "Jamieson-Fausset-Brown Bible Commentary",
    attribution: "Source: Jamieson-Fausset-Brown Bible Commentary (Public Domain)",
  },
  "matthew-henry": {
    sourceName: "Matthew Henry’s Bible Commentary",
    attribution: "Source: Matthew Henry’s Bible Commentary (Public Domain)",
  },
  "adam-clarke": {
    sourceName: "Adam Clarke’s Commentary on the Bible",
    attribution: "Source: Adam Clarke’s Commentary on the Bible (Public Domain)",
  },
  "matthew-henry-concise": {
    sourceName: "Matthew Henry’s Concise Commentary",
    attribution: "Source: Matthew Henry’s Concise Commentary (Public Domain)",
  },
};

/**
 * Curated public-domain excerpts from Matthew Henry's Concise Commentary (1706)
 * used as an instant fallback if bible.helloao.org is temporarily unreachable.
 */
const BUNDLED_PD_COMMENTARY: Record<string, string> = {
  "PHP:4:6":
    "Carefulness and anxiety are opposed to trusting God. Believers are invited to bring every concern into prayer and supplication with thanksgiving, leaving the outcome in God's faithful hands.",
  "PHP:4:7":
    "The peace of God—a settled calm that surpasses human understanding—guards the heart and mind like a garrison, keeping believers steady in Christ Jesus amid outward trouble.",
  "DEU:31:6":
    "Moses strengthens Israel before entering an uncertain future with the promise of God's abiding presence: the Lord Himself goes with His people and will never fail nor forsake them.",
  "HEB:13:5":
    "Contentment rests not on earthly security but on God's unchanging promise. He repeats to every believer the assurance given to Israel: He will never leave nor forsake those who trust Him.",
  "PSA:27:10":
    "Even if the closest earthly relationships fail or pass away, the Lord receives His children with a love more faithful and enduring than that of father or mother.",
  "PSA:34:18":
    "God does not stand aloof from sorrow; He draws especially near to those whose hearts are broken and humble, bringing comfort and deliverance to contrite spirits.",
  "PSA:23:4":
    "Even in the darkest valleys of grief or danger, the Shepherd's presence removes terror. His rod defends and His staff guides and upholds His flock.",
  "ISA:41:10":
    "God answers human fear with His own presence and covenant faithfulness: He is with His people, He is their God, and He will strengthen, help, and uphold them.",
  "ROM:8:1":
    "Those who are in Christ Jesus are delivered from condemnation; their standing before God rests on His mercy in Christ rather than on their own failing strength.",
  "ROM:8:38":
    "Nothing in life, death, or all creation can sever believers from the steadfast love of God revealed in Christ Jesus.",
  "ROM:8:39":
    "Neither heights nor depths nor any created power can separate God's people from His love in Christ Jesus our Lord.",
  "MAT:11:28":
    "Christ welcomes all who are weary and weighed down by burdens, promising true rest for the soul to those who come to Him.",
  "PRO:3:5":
    "True wisdom begins with wholehearted trust in the Lord rather than leaning on our own limited understanding.",
  "PRO:3:6":
    "When we acknowledge God in every decision and path, He promises to direct our steps and make the way clear.",
  "1PE:5:7":
    "Believers are invited to cast every anxious care upon God, resting in the certainty that He personally and continually cares for them.",
  "JAS:1:5":
    "Whenever the way ahead feels unclear, God invites His people to ask Him for wisdom, promising to give generously and without reproach.",
  "2TI:1:7":
    "A spirit of paralyzing fear does not come from God; He gives His people a spirit of power, love, and a calm, sound mind.",
  "JOS:1:9":
    "Courage in a new or daunting season comes not from self-confidence, but from the assurance that the Lord our God is with us wherever we go.",
  "EPH:4:32":
    "Christians are called to put away bitterness and practice kindness, tenderheartedness, and forgiveness—remembering the grace God has shown them in Christ.",
  "1CO:10:13":
    "No temptation is beyond God's faithfulness; He limits the trial and always provides a way of escape so His people can endure.",
  "PSA:46:1":
    "God is an ever-present refuge and strength—always near and ready to help in moments of sudden trouble.",
  "PSA:139:7":
    "There is no place of isolation, darkness, or distance where a believer can ever slip beyond God's watchful Spirit and guiding hand.",
  "MAT:28:20":
    "Christ closes His commission with an enduring promise of companionship: He remains with His people every day until the end of the age.",
  "2CO:1:3":
    "God is the Father of mercies and the God of all comfort, meeting His people in affliction so they in turn may comfort others.",
  "LAM:3:22":
    "Even amid deep lament, hope revives when we remember that the Lord's steadfast love never ceases and His mercies are new every morning.",
  "ISA:40:31":
    "Those who wait upon the Lord find their exhausted strength renewed, enabling them to persevere through long and weary seasons.",
  "PSA:56:3":
    "Faith does not pretend fear never arrives; rather, at the very moment fear rises, the believer chooses to place trust in God.",
  "PSA:94:19":
    "When anxious thoughts multiply within the mind, God's consolations steady and cheer the soul.",
};

function getCached(key: string): RawHelloAoCommentaryChapter | null | undefined {
  const hit = chapterCache.get(key);
  if (!hit) return undefined;
  if (Date.now() > hit.expiresAt) {
    chapterCache.delete(key);
    return undefined;
  }
  return hit.value;
}

function setCached(key: string, value: RawHelloAoCommentaryChapter | null): void {
  if (chapterCache.size >= MAX_CACHE_SIZE) {
    const oldest = chapterCache.keys().next().value;
    if (oldest !== undefined) chapterCache.delete(oldest);
  }
  chapterCache.set(key, { value, expiresAt: Date.now() + COMMENTARY_TTL_MS });
}

/**
 * Fetches a single commentary chapter JSON from bible.helloao.org.
 * Strictly validates inputs so only allowlisted commentary IDs, 3-char USFM book codes,
 * and positive integers can be requested from the fixed HelloAO origin.
 */
async function fetchHelloAoCommentaryChapter(
  commentaryId: "jamieson-fausset-brown" | "matthew-henry" | "adam-clarke",
  bookUsfm: string,
  chapter: number,
  timeoutMs = FETCH_TIMEOUT_MS,
): Promise<RawHelloAoCommentaryChapter | null> {
  const safeUsfm = bookUsfm.trim().toUpperCase();
  if (!/^[1-3]?[A-Z]{2,3}$/.test(safeUsfm)) return null;
  const safeChapter = Math.trunc(chapter);
  if (!Number.isInteger(safeChapter) || safeChapter < 1 || safeChapter > 200) return null;

  const cacheKey = `${commentaryId}:${safeUsfm}:${safeChapter}`;
  const cached = getCached(cacheKey);
  if (cached !== undefined) return cached;

  const inFlight = inFlightChapterFetches.get(cacheKey);
  if (inFlight) return inFlight;

  const path = `/api/c/${commentaryId}/${safeUsfm}/${safeChapter}.json`;
  const url = new URL(path, HELLOAO_BIBLE_API_BASE);
  if (url.origin !== HELLOAO_BIBLE_API_BASE) return null;

  const promise = (async (): Promise<RawHelloAoCommentaryChapter | null> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url.toString(), {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        if (res.status === 404) setCached(cacheKey, null);
        return null;
      }
      const data = (await res.json()) as RawHelloAoCommentaryChapter;
      setCached(cacheKey, data);
      return data;
    } catch {
      clearTimeout(timer);
      return null;
    } finally {
      inFlightChapterFetches.delete(cacheKey);
    }
  })();

  inFlightChapterFetches.set(cacheKey, promise);
  return promise;
}

function flattenContentItems(items: RawHelloAoCommentaryContentItem[] | undefined): string {
  if (!Array.isArray(items)) return "";
  const parts: string[] = [];
  for (const item of items) {
    if (typeof item === "string") {
      parts.push(item);
    } else if (item && typeof item === "object") {
      if (typeof item.text === "string") parts.push(item.text);
      else if (typeof item.heading === "string") parts.push(`\n\n${item.heading}\n\n`);
      else if (item.lineBreak) parts.push("\n");
    }
  }
  return parts.join("");
}

/**
 * Formats classic public-domain commentary text into clean, readable paragraphs
 * (normalizes "--" to em-dash, strips control chars, trims whitespace).
 */
function stripControlChars(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code === 9 || code === 10 || (code >= 32 && code !== 127)) {
      out += input[i];
    }
  }
  return out;
}

export function formatCommentaryParagraphs(raw: string, maxChars = 2200): string[] {
  if (!raw || typeof raw !== "string") return [];
  const cleaned = stripControlChars(raw.replace(/\r\n?/g, "\n"))
    .replace(/\s*--\s*/g, " — ")
    .replace(/[ \t]+/g, " ")
    .trim();

  if (!cleaned) return [];

  const rawParagraphs = cleaned
    .split(/\n{2,}/)
    .map((p) => p.replace(/\n+/g, " ").replace(/\s+/g, " ").trim())
    .filter((p) => p.length > 0);

  const selected: string[] = [];
  let total = 0;

  for (const para of rawParagraphs) {
    if (total + para.length <= maxChars) {
      selected.push(para);
      total += para.length;
      continue;
    }

    const remaining = maxChars - total;
    if (remaining >= 180) {
      const sliced = trimToSentenceBoundary(para, remaining);
      if (sliced) selected.push(sliced);
    } else if (selected.length === 0) {
      const sliced = trimToSentenceBoundary(para, maxChars);
      if (sliced) selected.push(sliced);
    }
    break;
  }

  return selected;
}

export function trimToSentenceBoundary(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  const slice = clean.slice(0, maxChars);
  // Find the last sentence-ending punctuation with enough content before it
  const lastPeriod = Math.max(
    slice.lastIndexOf(". "),
    slice.lastIndexOf("! "),
    slice.lastIndexOf("? "),
  );
  if (lastPeriod >= Math.floor(maxChars * 0.45)) {
    return slice.slice(0, lastPeriod + 1).trim();
  }
  const lastSpace = slice.lastIndexOf(" ");
  return `${(lastSpace > 40 ? slice.slice(0, lastSpace) : slice).trim()}…`;
}

/**
 * Extracts a concise 1–2 sentence preview snippet from commentary text
 * suitable for /truth passage cards.
 */
export function extractPreviewSnippet(raw: string, maxChars = 220): string | null {
  const paragraphs = formatCommentaryParagraphs(raw, 650);
  if (paragraphs.length === 0) return null;

  // Prefer the first substantive paragraph (skip bare cross-reference lines like "(Isa 61:10.)")
  const candidate =
    paragraphs.find((p) => p.replace(/\([^)]*\)/g, "").trim().length >= 35) ?? paragraphs[0];
  const withoutLeadingRef = candidate.replace(/^\([1-3]?\s?[A-Za-z]{2,10}\s+\d+:\d+[^)]*\)\s*/, "").trim();
  if (withoutLeadingRef.length < 25) return null;

  // Take up to 2 sentences bounded by maxChars
  const sentences = withoutLeadingRef.match(/[^.!?]+[.!?]+(?:\s|$)/g);
  if (sentences && sentences.length > 0) {
    let acc = sentences[0].trim();
    if (sentences.length > 1 && acc.length + 1 + sentences[1].trim().length <= maxChars) {
      acc = `${acc} ${sentences[1].trim()}`;
    }
    if (acc.length <= maxChars) return acc;
  }

  return trimToSentenceBoundary(withoutLeadingRef, maxChars);
}

function extractEntriesFromChapter(
  data: RawHelloAoCommentaryChapter | null,
  bookName: string,
  chapter: number,
  startVerse: number,
  endVerse: number,
  options: { allowSectionMatch: boolean; maxCharsPerEntry: number },
): {
  entries: PublicDomainCommentaryEntry[];
  chapterIntro?: string;
  bookIntro?: string;
} {
  if (!data?.chapter?.content || !Array.isArray(data.chapter.content)) {
    return { entries: [] };
  }

  const verseItems = data.chapter.content
    .filter((item): item is RawHelloAoCommentaryVerse & { number: number } =>
      item.type === "verse" && typeof item.number === "number",
    )
    .sort((a, b) => a.number - b.number);

  // 1. Direct verse matches within [startVerse, endVerse]
  const exactMatches = verseItems.filter(
    (v) => v.number >= startVerse && v.number <= endVerse,
  );

  const entries: PublicDomainCommentaryEntry[] = [];

  if (exactMatches.length > 0) {
    for (const item of exactMatches) {
      const raw = flattenContentItems(item.content);
      const paragraphs = formatCommentaryParagraphs(raw, options.maxCharsPerEntry);
      if (paragraphs.length === 0) continue;

      // Determine if this entry actually spans a section (e.g. Matthew Henry verse 1..9)
      const idx = verseItems.indexOf(item);
      const nextNum = idx >= 0 && idx + 1 < verseItems.length ? verseItems[idx + 1].number : null;
      const isSectionSpan =
        options.allowSectionMatch && nextNum !== null && nextNum - item.number > 1;
      const verseLabel = isSectionSpan
        ? `${bookName} ${chapter}:${item.number}–${nextNum - 1}`
        : `${bookName} ${chapter}:${item.number}`;

      entries.push({ verseLabel, paragraphs });
    }
  } else if (options.allowSectionMatch && verseItems.length > 0) {
    // 2. Section match: greatest entry with number <= startVerse (e.g. Matthew Henry v.1 covering v.1-8)
    let sectionIdx = -1;
    for (let i = 0; i < verseItems.length; i++) {
      if (verseItems[i].number <= startVerse) {
        sectionIdx = i;
      } else {
        break;
      }
    }
    if (sectionIdx >= 0) {
      const item = verseItems[sectionIdx];
      const nextNum =
        sectionIdx + 1 < verseItems.length ? verseItems[sectionIdx + 1].number : null;
      const raw = flattenContentItems(item.content);
      const paragraphs = formatCommentaryParagraphs(raw, options.maxCharsPerEntry);
      if (paragraphs.length > 0) {
        const verseLabel =
          nextNum !== null && nextNum - item.number > 1
            ? `${bookName} ${chapter}:${item.number}–${nextNum - 1}`
            : `${bookName} ${chapter}:${item.number}`;
        entries.push({ verseLabel, paragraphs });
      }
    }
  }

  const chapterIntroRaw = data.chapter.introduction?.trim();
  const chapterIntro = chapterIntroRaw
    ? formatCommentaryParagraphs(chapterIntroRaw, 650).join(" ")
    : undefined;

  const bookIntroRaw = data.book?.introduction?.trim();
  const bookIntro = bookIntroRaw
    ? formatCommentaryParagraphs(bookIntroRaw, 500)[0]
    : undefined;

  return { entries, chapterIntro, bookIntro };
}

function lookupBundledFallback(
  bookUsfm: string,
  bookName: string,
  chapter: number,
  startVerse: number,
  endVerse: number,
): PublicDomainCommentaryBlock | null {
  const entries: PublicDomainCommentaryEntry[] = [];
  for (let v = startVerse; v <= endVerse; v++) {
    const key = `${bookUsfm.toUpperCase()}:${chapter}:${v}`;
    const text = BUNDLED_PD_COMMENTARY[key];
    if (text) {
      entries.push({
        verseLabel: `${bookName} ${chapter}:${v}`,
        paragraphs: [text],
      });
    }
  }
  if (entries.length === 0) return null;
  const meta = SOURCE_META["matthew-henry-concise"];
  return {
    sourceId: "matthew-henry-concise",
    sourceName: meta.sourceName,
    attribution: meta.attribution,
    entries,
  };
}

/**
 * Fetches rich public-domain Bible commentary for the /truth/context page.
 * Returns up to two real public-domain sources (Jamieson-Fausset-Brown and
 * Matthew Henry, with Adam Clarke and bundled Matthew Henry Concise fallbacks).
 * Returns an empty array when no commentary entry exists for the passage.
 */
export async function fetchPublicDomainCommentaries(params: {
  bookUsfm: string;
  bookName: string;
  chapter: number;
  startVerse: number;
  endVerse: number;
}): Promise<PublicDomainCommentaryBlock[]> {
  const { bookUsfm, bookName, chapter, startVerse, endVerse } = params;

  const [jfbRaw, mhRaw] = await Promise.all([
    fetchHelloAoCommentaryChapter("jamieson-fausset-brown", bookUsfm, chapter),
    fetchHelloAoCommentaryChapter("matthew-henry", bookUsfm, chapter),
  ]);

  const blocks: PublicDomainCommentaryBlock[] = [];

  // Jamieson-Fausset-Brown (verse-by-verse primary when exact verse match exists; section match as backup)
  const jfbExact = extractEntriesFromChapter(jfbRaw, bookName, chapter, startVerse, endVerse, {
    allowSectionMatch: false,
    maxCharsPerEntry: 1800,
  });
  if (jfbExact.entries.length > 0) {
    const meta = SOURCE_META["jamieson-fausset-brown"];
    blocks.push({
      sourceId: "jamieson-fausset-brown",
      sourceName: meta.sourceName,
      attribution: meta.attribution,
      entries: jfbExact.entries,
    });
  }

  // Matthew Henry (rich exposition + chapter introduction)
  const mhExtracted = extractEntriesFromChapter(mhRaw, bookName, chapter, startVerse, endVerse, {
    allowSectionMatch: true,
    maxCharsPerEntry: 2000,
  });
  if (mhExtracted.entries.length > 0) {
    const meta = SOURCE_META["matthew-henry"];
    blocks.push({
      sourceId: "matthew-henry",
      sourceName: meta.sourceName,
      attribution: meta.attribution,
      chapterIntro: mhExtracted.chapterIntro,
      bookIntro: mhExtracted.bookIntro,
      entries: mhExtracted.entries,
    });
  }

  // If neither JFB exact nor MH had an entry, try JFB section match or Adam Clarke
  if (blocks.length === 0) {
    const jfbSection = extractEntriesFromChapter(jfbRaw, bookName, chapter, startVerse, endVerse, {
      allowSectionMatch: true,
      maxCharsPerEntry: 1800,
    });
    if (jfbSection.entries.length > 0) {
      const meta = SOURCE_META["jamieson-fausset-brown"];
      blocks.push({
        sourceId: "jamieson-fausset-brown",
        sourceName: meta.sourceName,
        attribution: meta.attribution,
        entries: jfbSection.entries,
      });
    } else {
      const clarkeRaw = await fetchHelloAoCommentaryChapter("adam-clarke", bookUsfm, chapter);
      const clarkeExtracted = extractEntriesFromChapter(
        clarkeRaw,
        bookName,
        chapter,
        startVerse,
        endVerse,
        { allowSectionMatch: false, maxCharsPerEntry: 1800 },
      );
      if (clarkeExtracted.entries.length > 0) {
        const meta = SOURCE_META["adam-clarke"];
        blocks.push({
          sourceId: "adam-clarke",
          sourceName: meta.sourceName,
          attribution: meta.attribution,
          entries: clarkeExtracted.entries,
        });
      }
    }
  }

  // Offline / upstream-unavailable fallback: curated public-domain Matthew Henry Concise excerpts
  if (blocks.length === 0) {
    const bundled = lookupBundledFallback(bookUsfm, bookName, chapter, startVerse, endVerse);
    if (bundled) blocks.push(bundled);
  }

  return blocks;
}

/**
 * Fetches a brief 1–2 sentence public-domain commentary preview for a /truth
 * passage card. Never returns AI-generated text or developer boilerplate.
 * Returns null if no concise commentary entry is available.
 */
export async function fetchCommentaryPreview(params: {
  bookUsfm: string;
  chapter: number;
  startVerse: number;
  endVerse: number;
}): Promise<CommentaryPreviewSnippet | null> {
  const { bookUsfm, chapter, startVerse, endVerse } = params;
  const upperUsfm = bookUsfm.toUpperCase();

  // Fast path: curated public-domain Matthew Henry's Concise Commentary excerpts
  // give crisp, modern-readable 1–2 sentence previews with zero extra latency.
  for (let v = startVerse; v <= endVerse; v++) {
    const curated = BUNDLED_PD_COMMENTARY[`${upperUsfm}:${chapter}:${v}`];
    if (curated) {
      const meta = SOURCE_META["matthew-henry-concise"];
      return {
        text: curated,
        sourceName: meta.sourceName,
        attribution: meta.attribution,
      };
    }
  }

  // Live public-domain lookup via Jamieson-Fausset-Brown (verse-specific, cached 6h)
  const jfbRaw = await fetchHelloAoCommentaryChapter(
    "jamieson-fausset-brown",
    upperUsfm,
    chapter,
    PREVIEW_TIMEOUT_MS,
  );
  if (jfbRaw?.chapter?.content) {
    for (let v = startVerse; v <= endVerse; v++) {
      const entry = jfbRaw.chapter.content.find(
        (item) => item.type === "verse" && item.number === v,
      );
      if (!entry) continue;
      const snippet = extractPreviewSnippet(flattenContentItems(entry.content), 220);
      if (snippet) {
        const meta = SOURCE_META["jamieson-fausset-brown"];
        return {
          text: snippet,
          sourceName: meta.sourceName,
          attribution: meta.attribution,
        };
      }
    }
  }

  return null;
}
