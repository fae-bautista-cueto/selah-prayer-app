/**
 * Canonical book list for the locally stored World English Bible.
 * Slugs match `bible_verses.book_slug`, so no round-trip is needed to render
 * the book list or the chapter grid.
 */
export type BibleBook = {
  name: string;
  slug: string;
  testament: "OT" | "NT";
  order: number;
  chapters: number;
};

export const BIBLE_BOOKS: BibleBook[] = [
  { name: "Genesis", slug: "genesis", testament: "OT", order: 1, chapters: 50 },
  { name: "Exodus", slug: "exodus", testament: "OT", order: 2, chapters: 40 },
  { name: "Leviticus", slug: "leviticus", testament: "OT", order: 3, chapters: 27 },
  { name: "Numbers", slug: "numbers", testament: "OT", order: 4, chapters: 36 },
  { name: "Deuteronomy", slug: "deuteronomy", testament: "OT", order: 5, chapters: 34 },
  { name: "Joshua", slug: "joshua", testament: "OT", order: 6, chapters: 24 },
  { name: "Judges", slug: "judges", testament: "OT", order: 7, chapters: 21 },
  { name: "Ruth", slug: "ruth", testament: "OT", order: 8, chapters: 4 },
  { name: "1 Samuel", slug: "1-samuel", testament: "OT", order: 9, chapters: 31 },
  { name: "2 Samuel", slug: "2-samuel", testament: "OT", order: 10, chapters: 24 },
  { name: "1 Kings", slug: "1-kings", testament: "OT", order: 11, chapters: 22 },
  { name: "2 Kings", slug: "2-kings", testament: "OT", order: 12, chapters: 25 },
  { name: "1 Chronicles", slug: "1-chronicles", testament: "OT", order: 13, chapters: 29 },
  { name: "2 Chronicles", slug: "2-chronicles", testament: "OT", order: 14, chapters: 36 },
  { name: "Ezra", slug: "ezra", testament: "OT", order: 15, chapters: 10 },
  { name: "Nehemiah", slug: "nehemiah", testament: "OT", order: 16, chapters: 13 },
  { name: "Esther", slug: "esther", testament: "OT", order: 17, chapters: 10 },
  { name: "Job", slug: "job", testament: "OT", order: 18, chapters: 42 },
  { name: "Psalms", slug: "psalms", testament: "OT", order: 19, chapters: 150 },
  { name: "Proverbs", slug: "proverbs", testament: "OT", order: 20, chapters: 31 },
  { name: "Ecclesiastes", slug: "ecclesiastes", testament: "OT", order: 21, chapters: 12 },
  { name: "Song of Solomon", slug: "song-of-solomon", testament: "OT", order: 22, chapters: 8 },
  { name: "Isaiah", slug: "isaiah", testament: "OT", order: 23, chapters: 66 },
  { name: "Jeremiah", slug: "jeremiah", testament: "OT", order: 24, chapters: 52 },
  { name: "Lamentations", slug: "lamentations", testament: "OT", order: 25, chapters: 5 },
  { name: "Ezekiel", slug: "ezekiel", testament: "OT", order: 26, chapters: 48 },
  { name: "Daniel", slug: "daniel", testament: "OT", order: 27, chapters: 12 },
  { name: "Hosea", slug: "hosea", testament: "OT", order: 28, chapters: 14 },
  { name: "Joel", slug: "joel", testament: "OT", order: 29, chapters: 3 },
  { name: "Amos", slug: "amos", testament: "OT", order: 30, chapters: 9 },
  { name: "Obadiah", slug: "obadiah", testament: "OT", order: 31, chapters: 1 },
  { name: "Jonah", slug: "jonah", testament: "OT", order: 32, chapters: 4 },
  { name: "Micah", slug: "micah", testament: "OT", order: 33, chapters: 7 },
  { name: "Nahum", slug: "nahum", testament: "OT", order: 34, chapters: 3 },
  { name: "Habakkuk", slug: "habakkuk", testament: "OT", order: 35, chapters: 3 },
  { name: "Zephaniah", slug: "zephaniah", testament: "OT", order: 36, chapters: 3 },
  { name: "Haggai", slug: "haggai", testament: "OT", order: 37, chapters: 2 },
  { name: "Zechariah", slug: "zechariah", testament: "OT", order: 38, chapters: 14 },
  { name: "Malachi", slug: "malachi", testament: "OT", order: 39, chapters: 4 },
  { name: "Matthew", slug: "matthew", testament: "NT", order: 40, chapters: 28 },
  { name: "Mark", slug: "mark", testament: "NT", order: 41, chapters: 16 },
  { name: "Luke", slug: "luke", testament: "NT", order: 42, chapters: 24 },
  { name: "John", slug: "john", testament: "NT", order: 43, chapters: 21 },
  { name: "Acts", slug: "acts", testament: "NT", order: 44, chapters: 28 },
  { name: "Romans", slug: "romans", testament: "NT", order: 45, chapters: 16 },
  { name: "1 Corinthians", slug: "1-corinthians", testament: "NT", order: 46, chapters: 16 },
  { name: "2 Corinthians", slug: "2-corinthians", testament: "NT", order: 47, chapters: 13 },
  { name: "Galatians", slug: "galatians", testament: "NT", order: 48, chapters: 6 },
  { name: "Ephesians", slug: "ephesians", testament: "NT", order: 49, chapters: 6 },
  { name: "Philippians", slug: "philippians", testament: "NT", order: 50, chapters: 4 },
  { name: "Colossians", slug: "colossians", testament: "NT", order: 51, chapters: 4 },
  { name: "1 Thessalonians", slug: "1-thessalonians", testament: "NT", order: 52, chapters: 5 },
  { name: "2 Thessalonians", slug: "2-thessalonians", testament: "NT", order: 53, chapters: 3 },
  { name: "1 Timothy", slug: "1-timothy", testament: "NT", order: 54, chapters: 6 },
  { name: "2 Timothy", slug: "2-timothy", testament: "NT", order: 55, chapters: 4 },
  { name: "Titus", slug: "titus", testament: "NT", order: 56, chapters: 3 },
  { name: "Philemon", slug: "philemon", testament: "NT", order: 57, chapters: 1 },
  { name: "Hebrews", slug: "hebrews", testament: "NT", order: 58, chapters: 13 },
  { name: "James", slug: "james", testament: "NT", order: 59, chapters: 5 },
  { name: "1 Peter", slug: "1-peter", testament: "NT", order: 60, chapters: 5 },
  { name: "2 Peter", slug: "2-peter", testament: "NT", order: 61, chapters: 3 },
  { name: "1 John", slug: "1-john", testament: "NT", order: 62, chapters: 5 },
  { name: "2 John", slug: "2-john", testament: "NT", order: 63, chapters: 1 },
  { name: "3 John", slug: "3-john", testament: "NT", order: 64, chapters: 1 },
  { name: "Jude", slug: "jude", testament: "NT", order: 65, chapters: 1 },
  { name: "Revelation", slug: "revelation", testament: "NT", order: 66, chapters: 22 },
];

export function findBook(slug: string): BibleBook | undefined {
  return BIBLE_BOOKS.find((b) => b.slug === slug.toLowerCase());
}

/** Previous/next book in canonical order, for chapter-to-chapter reading. */
export function bookAtOrder(order: number): BibleBook | undefined {
  return BIBLE_BOOKS.find((b) => b.order === order);
}
