/**
 * Loads the World English Bible (WEB, public domain) into public.bible_verses.
 *
 * Not part of the app bundle — run deliberately:
 *   bun scripts/load-web-bible.ts [path-or-url-to-web.json]
 *
 * Expected dataset shape (standard WEB JSON exports):
 *   [{ "book_name": "Genesis", "chapter": 1, "verse": 1, "text": "..." }, ...]
 * or { "verses": [ ...same... ] }
 *
 * Re-runnable: rows conflict-skip on (translation, book_slug, chapter, verse).
 */
import { createClient } from "@supabase/supabase-js";

const DEFAULT_SOURCE =
  "https://raw.githubusercontent.com/scrollmapper/bible_databases/master/formats/json/WEB.json";

const OT_BOOKS = [
  "Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy", "Joshua", "Judges", "Ruth",
  "1 Samuel", "2 Samuel", "1 Kings", "2 Kings", "1 Chronicles", "2 Chronicles", "Ezra",
  "Nehemiah", "Esther", "Job", "Psalms", "Proverbs", "Ecclesiastes", "Song of Solomon",
  "Isaiah", "Jeremiah", "Lamentations", "Ezekiel", "Daniel", "Hosea", "Joel", "Amos",
  "Obadiah", "Jonah", "Micah", "Nahum", "Habakkuk", "Zephaniah", "Haggai", "Zechariah", "Malachi",
];

const NT_BOOKS = [
  "Matthew", "Mark", "Luke", "John", "Acts", "Romans", "1 Corinthians", "2 Corinthians",
  "Galatians", "Ephesians", "Philippians", "Colossians", "1 Thessalonians", "2 Thessalonians",
  "1 Timothy", "2 Timothy", "Titus", "Philemon", "Hebrews", "James", "1 Peter", "2 Peter",
  "1 John", "2 John", "3 John", "Jude", "Revelation",
];

const ALIASES: Record<string, string> = {
  psalm: "Psalms",
  psalms: "Psalms",
  "song of songs": "Song of Solomon",
  canticles: "Song of Solomon",
  revelations: "Revelation",
};

const ALL = [...OT_BOOKS, ...NT_BOOKS];
const ORDER = new Map(ALL.map((b, i) => [b, i + 1]));

function slugify(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function normaliseBook(raw: string): string | null {
  const trimmed = raw.trim();
  const direct = ALL.find((b) => b.toLowerCase() === trimmed.toLowerCase());
  if (direct) return direct;
  return ALIASES[trimmed.toLowerCase()] ?? null;
}

type RawVerse = {
  book_name?: string;
  book?: string;
  chapter: number | string;
  verse: number | string;
  text: string;
};

async function loadSource(source: string): Promise<RawVerse[]> {
  const text = source.startsWith("http")
    ? await (await fetch(source)).text()
    : await Bun.file(source).text();
  const parsed = JSON.parse(text);

  // getbible.net v2 shape: { books: [{ name, chapters: [{ chapter, verses: [...] }] }] }
  if (parsed && Array.isArray(parsed.books)) {
    const out: RawVerse[] = [];
    for (const book of parsed.books) {
      for (const ch of book.chapters ?? []) {
        for (const v of ch.verses ?? []) {
          out.push({
            book_name: book.name,
            chapter: v.chapter ?? ch.chapter,
            verse: v.verse,
            text: v.text,
          });
        }
      }
    }
    if (out.length === 0) throw new Error("No verses found in dataset.");
    return out;
  }

  const rows: RawVerse[] = Array.isArray(parsed) ? parsed : (parsed.verses ?? parsed.rows ?? []);
  if (!Array.isArray(rows) || rows.length === 0) throw new Error("No verses found in dataset.");
  return rows;
}

async function main() {
  const source = process.argv[2] ?? DEFAULT_SOURCE;
  const url = process.env["SUPABASE_URL"];
  const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!url || !serviceKey) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

  console.log(`Reading WEB dataset from ${source}`);
  const raw = await loadSource(source);

  const skipped = new Set<string>();
  const rows = raw.flatMap((r) => {
    const bookRaw = r.book_name ?? r.book ?? "";
    const book = normaliseBook(bookRaw);
    if (!book) {
      skipped.add(bookRaw);
      return [];
    }
    return [{
      translation: "WEB",
      book,
      book_slug: slugify(book),
      testament: NT_BOOKS.includes(book) ? "NT" : "OT",
      book_order: ORDER.get(book)!,
      chapter: Number(r.chapter),
      verse: Number(r.verse),
      text: String(r.text).replace(/\s+/g, " ").trim(),
    }];
  });

  if (skipped.size) console.warn(`Skipped unrecognised books: ${[...skipped].join(", ")}`);
  console.log(`Inserting ${rows.length} verses…`);

  const BATCH = 1000;
  for (let i = 0; i < rows.length; i += BATCH) {
    const chunk = rows.slice(i, i + BATCH);
    const { error } = await supabase
      .from("bible_verses")
      .upsert(chunk, { onConflict: "translation,book_slug,chapter,verse", ignoreDuplicates: true });
    if (error) throw new Error(`Batch at ${i} failed: ${error.message}`);
    console.log(`  ${Math.min(i + BATCH, rows.length)}/${rows.length}`);
  }

  console.log("Done. Verse lookups now run entirely from the local database.");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
