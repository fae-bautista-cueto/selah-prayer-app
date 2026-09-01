/**
 * Keyword search over the locally stored World English Bible (public.bible_verses).
 * Used to top up Truth results when the curated verse set doesn't fill the page.
 * Browser-safe: bible_verses is public-readable, so any Supabase client works.
 */
export type BibleSearchRow = {
  id: string;
  reference: string;
  text: string;
  book_category: string;
  tags: string[];
  why_applies: string | null;
};

type MinimalClient = {
  from: (table: string) => any;
};

const GOSPELS = ["Matthew", "Mark", "Luke", "John"];
const EPISTLES = [
  "Romans", "1 Corinthians", "2 Corinthians", "Galatians", "Ephesians", "Philippians",
  "Colossians", "1 Thessalonians", "2 Thessalonians", "1 Timothy", "2 Timothy", "Titus",
  "Philemon", "Hebrews", "James", "1 Peter", "2 Peter", "1 John", "2 John", "3 John", "Jude",
];
const PROPHETS = [
  "Isaiah", "Jeremiah", "Lamentations", "Ezekiel", "Daniel", "Hosea", "Joel", "Amos",
  "Obadiah", "Jonah", "Micah", "Nahum", "Habakkuk", "Zephaniah", "Haggai", "Zechariah", "Malachi",
];

/** Buckets a book into the same categories the curated `verses` table uses. */
export function bookCategory(book: string): string {
  if (book === "Psalms") return "psalm";
  if (book === "Proverbs" || book === "Ecclesiastes" || book === "Job") return "proverb";
  if (GOSPELS.includes(book)) return "gospel";
  if (EPISTLES.includes(book)) return "epistle";
  if (PROPHETS.includes(book)) return "prophet";
  return "ot-history";
}

/** Emotion words expanded into wording that actually appears in the text. */
const EMOTION_TERMS: Record<string, string[]> = {
  anxiety: ["anxious", "worry", "be careful for nothing", "cast all your"],
  fear: ["fear not", "afraid", "be strong and courageous"],
  grief: ["mourn", "brokenhearted", "comfort", "tears"],
  anger: ["slow to anger", "wrath", "be angry"],
  lust: ["flee sexual", "purity", "lust"],
  confusion: ["understanding", "wisdom", "guide"],
  doubt: ["believe", "unbelief", "faith"],
  loneliness: ["forsake", "alone", "with you"],
  temptation: ["temptation", "tempted", "resist"],
  loss: ["death", "shadow of death", "everlasting"],
  burnout: ["weary", "rest", "renew"],
  relationship: ["love one another", "forgive", "kindness"],
};

/**
 * Searches the local Bible for up to `limit` verses matching a free-text query
 * and/or an emotion tag. Never calls an external Bible API.
 */
export async function searchLocalBible(
  supabase: MinimalClient,
  opts: { query?: string; tag?: string | null; limit?: number },
): Promise<BibleSearchRow[]> {
  const limit = opts.limit ?? 5;
  const terms: string[] = [];
  const q = (opts.query ?? "").trim();
  if (q.length > 2) terms.push(q);
  if (opts.tag && EMOTION_TERMS[opts.tag]) terms.push(...EMOTION_TERMS[opts.tag]);
  if (terms.length === 0) return [];

  const filter = terms.map((t) => `text.ilike.%${t.replace(/[%,()]/g, " ")}%`).join(",");

  const { data, error } = await supabase
    .from("bible_verses")
    .select("id, book, chapter, verse, text")
    .or(filter)
    .order("book_order", { ascending: true })
    .limit(limit * 6);

  if (error || !data) return [];

  const CATEGORY_RANK: Record<string, number> = {
    psalm: 0, gospel: 1, epistle: 2, proverb: 3, prophet: 4, "ot-history": 5,
  };
  const needle = q.toLowerCase();

  const rows = (data as Array<{ id: string; book: string; chapter: number; verse: number; text: string }>)
    .filter((r) => r.text.length >= 40 && r.text.length <= 320)
    .sort((a, b) => {
      const direct = (b.text.toLowerCase().includes(needle) ? 1 : 0) - (a.text.toLowerCase().includes(needle) ? 1 : 0);
      if (needle.length > 2 && direct !== 0) return direct;
      return CATEGORY_RANK[bookCategory(a.book)] - CATEGORY_RANK[bookCategory(b.book)];
    });

  // One verse per book keeps results from clustering in a single chapter.
  const seenBooks = new Set<string>();
  const picked: typeof rows = [];
  for (const r of rows) {
    if (seenBooks.has(r.book)) continue;
    seenBooks.add(r.book);
    picked.push(r);
    if (picked.length >= limit) break;
  }
  for (const r of rows) {
    if (picked.length >= limit) break;
    if (!picked.includes(r)) picked.push(r);
  }

  return picked.slice(0, limit).map((r) => ({
    id: r.id,
    reference: `${r.book} ${r.chapter}:${r.verse}`,
    text: r.text,
    book_category: bookCategory(r.book),
    tags: opts.tag ? [opts.tag] : [],
    why_applies: null,
  }));
}
