# Fix: Journal entry should be the user's reflection, not the raw verse

## Problem

Today, when a user taps **Save to journal** on a Truth session, we dump `"{reference}\n\n{verse text}"` into `journal_entries.body`. So the journal page (and the Edit dialog) shows the verse itself as if it were the entry. The user's actual reflection has nowhere to live.

The landing page (`Selah Landing Page` → `journal-section.tsx` + `mock-data.ts`) shows the intended model:

- Each entry has a **kind** (`verse` / `prayer` / `answered` / `reflection`)
- A **mood** chip (peaceful, anxious, grateful, hopeful, weary, joyful)
- **Tags** (e.g. `#scripture`, `#family`, `#answered`)
- A short **label** ("Saved verse", "Prayer", "Answered", "Reflection")
- A **body** that is the user's own words
- A **meta** line for the reference / timestamp (e.g. `Psalm 23:4 · ESV`)

The verse is the *anchor*, not the entry. The entry is what the user wrote in response.

## Plan

### 1. Database: extend `journal_entries`

New migration (additive — no destructive changes):

- Add `reference text null` — scripture reference for `saved_verse` entries (e.g. `Psalm 23:4`).
- Add `verse_text text null` — the verse text quoted on the card.
- Add `mood text null` — one of `peaceful | anxious | grateful | hopeful | weary | joyful` (validated by trigger so future moods are easy to add).
- Add `tags text[] not null default '{}'`.
- Allow `body` to be empty for `saved_verse` (drop NOT-NULL on `body` OR keep NOT NULL and store `''`). Prefer: change `body` to nullable so an empty reflection reads as "no note yet".

RLS unchanged. Indices: `gin (tags)` for future filtering.

### 2. Server functions (`src/lib/journal.functions.ts`)

- `createJournalEntry` input: add optional `reference`, `verseText`, `mood`, `tags`.
- `updateJournalEntry` input: same optional fields, plus the existing `body`/`title`.
- `listJournal` select: include the new columns.

### 3. Truth → Journal save flow (`truth.$sessionId.tsx`)

Replace the one-click save with a small "Save verse" sheet:

- Pre-fills `reference` = `data.scripture_ref`, `verseText` = `data.scripture_text`, `kind = "saved_verse"`.
- Textarea for the user's reflection (optional, becomes `body`).
- Mood selector (6 chips from landing) — optional.
- Tag chips (free-text or suggested: `scripture`, plus session struggle if available).
- Save → `createJournalEntry({ reference, verseText, body, mood, tags, sessionId, kind: "saved_verse" })` → toast + navigate to `/journal`.

### 4. Journal page (`src/routes/_authenticated/journal.tsx`)

Render entries to match the landing card:

- **Header row**: kind icon + label (left), mood chip + date (right), kebab menu (edit / delete).
- **Verse block** (only when `reference` + `verseText` present): quoted verse text in a tinted card with the reference as `meta` underneath.
- **Body**: user's reflection, in `whitespace-pre-wrap`. If empty for a saved_verse, show muted "Add a reflection…" affordance that opens edit.
- **Tags row**: `#tag` pills.

Use the same color tokens as landing: `text-truth` for verse, `text-prayer` for prayer, `text-success` for answered, `text-journal` for reflection — already in the file's `KIND_META`.

### Edit dialog
- Show the verse block as **read-only context** (so the user knows what they're reflecting on).
- The textarea edits **`body` only** (the reflection), never the verse.
- Mood + tag editors below the textarea.

### New entry dialog
- Default `kind` = `reflection`.
- Kind selector (Reflection / Prayer / Answered / Verse). Verse opens a reference + verse-text input; the others just show the textarea.
- Mood + tags below.

### 5. Out of scope (not changing this round)

- Mood filter bar on Journal (landing has it; can add next).
- Continuing a reflection from saved verse (the "Continue reflection" button on landing).
- Streak / stats summary above the timeline.

## Technical notes

- `journal_kind` enum already has `saved_verse`, `reflection`, `answered_prayer`. Add `prayer` to the enum (`ALTER TYPE journal_kind ADD VALUE 'prayer'`) so prayers are first-class instead of misfiled as reflection.
- Landing uses `verse | prayer | answered | reflection`. Map our enum values: `saved_verse → verse`, `answered_prayer → answered`, plus new `prayer` and existing `reflection`.
- Mood validation via `BEFORE INSERT/UPDATE` trigger that checks `mood = ANY(ARRAY[...])` — avoids `CHECK` constraint immutability surprises.
- All UI changes stay within the two route files plus a small `JournalEntryCard` component to keep `journal.tsx` readable.

## Files touched

- `supabase/migrations/<new>.sql` (additive columns + enum value + trigger + index)
- `src/lib/journal.functions.ts` (input schemas, select list)
- `src/routes/_authenticated/journal.tsx` (card layout, edit/new dialogs)
- `src/routes/_authenticated/truth.$sessionId.tsx` (save sheet instead of one-click)
- `src/components/journal/JournalEntryCard.tsx` *(new)*
- `src/components/journal/SaveVerseSheet.tsx` *(new)*
