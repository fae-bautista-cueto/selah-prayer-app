# Local WEB Bible + rebuilt context fields

## One technical note up front

The app's backend runs in an edge runtime with no filesystem, so a bundled SQLite file can't actually be read at runtime (native SQLite drivers don't run there). To get the same outcome — verse lookup and search served entirely from our own data, with zero external Bible API calls — the Bible ships in the project's own Postgres database instead. Same schema, same offline behaviour, no third-party requests at read time.

## Phase 1 — schema + 3 sample verses (this plan)

### Tables

`bible_verses`
- translation code (`WEB`), book, book_slug, testament (`OT`/`NT`), book_order, chapter, verse, text
- unique on (translation, book_slug, chapter, verse), indexes for reference lookup and full-text search on text

`verse_context`
- links to a verse (start verse id) plus optional `end_verse` for ranges like Philippians 4:6-7
- `who_wrote_it`, `who_it_was_written_to`, `what_it_means`
- optional `scholarship_note` for genuinely split cases (e.g. authorship debates)
- read-only to everyone, writes limited to service role

Both tables get GRANTs and RLS with public SELECT (Scripture and historical context are public content).

### Seed data (in the migration itself)

WEB text plus context entries for:
- Psalm 34:18
- Philippians 4:6-7 (as one range entry)
- Matthew 6:34

Context written in objective historical register following mainstream scholarship — e.g. Psalm 34 as a post-exilic-edited acrostic with a secondary Davidic superscription; Philippians as a genuine Pauline letter from imprisonment (Rome or Ephesus, both positions noted); Matthew as an anonymous Greek gospel from c. 80-90 CE addressed to a mixed Jewish-Christian community. No devotional or prescriptive language.

### Renaming the context fields

Currently the app stores and displays Speaker / Audience / Setting. Replacing with:
- Who wrote it
- Who it was written to
- What it means

Changes:
- `src/lib/guidance.functions.ts` — context schema and AI prompt rewritten to the three fields with a scholarly, non-devotional instruction; fallback content updated; `parseStoredContext` maps existing stored Speaker/Audience/Setting sessions onto the new fields so old sessions still render.
- `src/routes/_authenticated/truth.$sessionId.tsx` — Context card shows the three new labelled sections.
- Go deeper first looks up `verse_context` for the passage in our own database; only when there's no stored entry does it fall back to the AI-generated context. For the three sample verses it will always be the local record.

### Data loading script (Phase 2, written now, run later)

`scripts/load-web-bible.ts` reads a standard public-domain WEB dataset (book/chapter/verse/text JSON), normalises book names and testament, and inserts in batches into `bible_verses`, skipping duplicates so it can be re-run safely. It stays out of the app bundle and is run deliberately, not on page load.

## What you'll be able to confirm after this phase

Search on Truth still returns the curated verse cards; opening Go deeper on Psalm 34:18, Philippians 4:6-7, or Matthew 6:34 shows the three renamed context sections filled from the local database rather than the model.

## Phase 2 (after your confirmation)

Run the loader for the full WEB text, then move Truth search onto the local Bible table (tag/emotion mapping kept, verse text resolved from `bible_verses`) and backfill context entries for the passages the app surfaces most.
