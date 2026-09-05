# Bible reader + Prayers Received

Two additions, both styled like the existing Truth and prayer pages (soft cards, uppercase micro-labels, gradient buttons).

## 1. Read the Bible

A new "Bible" area with three levels, using the verses already loaded locally (no outside service).

- **Book list** (`/bible`) — Old Testament and New Testament groups, books in canonical order, each showing its chapter count. Search box filters books by name.
- **Chapter picker** (`/bible/<book>`) — a grid of chapter numbers plus the book's testament and position.
- **Chapter reader** (`/bible/<book>/<chapter>`) — full chapter, verse numbers as small markers, previous/next chapter buttons at the top and bottom.
- **Verse highlighting** — tapping a verse selects it and reveals a small action row:
  - Highlight (colour saved to the person's account, so it persists across devices and shows every time they open the chapter)
  - Save to journal (reuses the existing saved-verse flow)
  - Go deeper (opens the existing Context page for that reference)
  - Copy
- Highlights appear as a soft tinted background behind the verse text, with a "Highlights" count in the chapter header.
- A "Bible" entry is added to the bottom bar and sidebar so it's reachable from anywhere.

Deep links work: sharing `/bible/john/3` opens John 3 directly, with its own page title and description.

## 2. Prayers Received

On a prayer you posted, a "Prayers received" panel shows what has come back:

- **Pray count** — how many people have prayed, with the most recent time.
- **Encouragements waiting** — each note with who sent it (or "someone", if they were anonymous) and Approve / Decline. Approved notes move into an "Encouragements" list you can re-read; declined ones disappear. Nothing is visible to you until you choose to look, and nothing a sender wrote is shown publicly before approval.
- **Connect requests** — Accept or Decline, with the reminder that both people must agree before any messaging opens.
- The panel is reachable two ways: on your own prayer in the map popup, and from a "Mine" section on the Prayer Search page listing your prayers with a badge when something is waiting.

Empty states are gentle: "No one has responded yet — your prayer is still on the map."

## Technical notes

**Bible UI**
- Routes: `src/routes/_authenticated/bible.index.tsx`, `bible.$book.tsx`, `bible.$book.$chapter.tsx`; leaf `head()` metadata on each.
- Reads come from `bible_verses` via public-read policies: distinct book/chapter listing helpers in a new `src/lib/bible-read.ts`, loaded through `ensureQueryData` + `useSuspenseQuery`, keyed on `book_slug`/chapter.
- New table `verse_highlights` (user_id, verse_id, colour, created_at) with GRANTs to `authenticated`/`service_role`, RLS scoped to `auth.uid()`, unique on (user_id, verse_id). Written from the browser client.
- Save-to-journal reuses `journal_entries` (`kind = 'saved_verse'`, `reference`, `verse_text`).

**Prayers Received**
- New server functions in `src/lib/prayer.functions.ts`, all under `requireSupabaseAuth` and all verifying the caller owns the target request:
  - `listReceivedForRequest` — pray count from `prayers_offered`, pending + approved rows from `prayer_responses`, pending rows from `connect_requests`.
  - `approveResponse` / `declineResponse` — set `prayer_responses.status` and `approved_at`.
  - `respondToConnect` — set `connect_requests.status` to accepted/declined.
- Ownership checks read the request through `supabaseAdmin` inside the handler (the base table is owner-only at RLS level), then compare to `context.userId` before returning anything.
- New component `src/components/prayer/PrayersReceived.tsx`, used by the map popup and by the Prayer Search "Mine" list; invalidates `["prayer-requests"]` and its own query on each action.
- No schema change needed for this half — `prayer_responses` and `connect_requests` already carry the needed states.
