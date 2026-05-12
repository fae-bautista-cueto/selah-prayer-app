## Selah — Master Build Plan (App Only, No Landing Page Changes)

11 sections, implemented in order. Each builds on the last.

---

### 1. Onboarding flow — new entry point

New public route group `src/routes/onboarding.*.tsx` (NOT under `_authenticated`).

`/` becomes a small bootstrapper: checks `localStorage.selah:onboarded` + auth state. First-time → `/onboarding/welcome`. Returning/authed → `/truth`. Current home search content moves to `/truth` (see §2).

Screens:
- `onboarding.welcome.tsx` — Logo, "A quiet place for honest faith," `Begin` button.
- `onboarding.carrying.tsx` — Multi-select pills: Anxiety, Fear, Grief, Anger, Lust, Confusion, Doubt, Loneliness, Temptation, Loss, Burnout, Relationship struggle. Plus "Something else?" text input.
- `onboarding.engage.tsx` — Multi-select cards w/ icons: Scripture & Truth, Prayer, Community, Journaling. Determines landing tab.
- `onboarding.background.tsx` — Single-select scrollable list: Non-denominational, Catholic, Baptist, Pentecostal, Anglican/Episcopal, Methodist, Presbyterian, Lutheran, Orthodox, Other Christian, Still figuring it out, Prefer not to say.
- `onboarding.intentions.tsx` — Multi-select pills: Peace in hard times, Grow closer to God, Find answers in scripture, Pray for others, Be prayed for, Break a pattern or habit, Reconnect with faith, Stay consistent in prayer.
- `onboarding.account.tsx` — "Save your journey." Email/password + Google. Soft "Continue without saving for now" → sets `localStorage.selah:guest = true`.
- `onboarding.ready.tsx` — Echo selections back, single `Enter Selah` button → routes to chosen engagement tab.

Shared shell `src/components/onboarding/OnboardingLayout.tsx`: top progress bar (step/7), top-right `Skip`, bottom `Continue`. State in `localStorage.selah:onboarding`. Flushed to DB after signup.

DB migration:
- `onboarding_profiles` (user_id PK, `carrying text[]`, `carrying_other text`, `engage text[]`, `denomination text`, `intentions text[]`). RLS: own row only.

`useAuth` extended with `isGuest`. New `<SoftSignupModal>` triggered at gated actions (join circle, save public prayer).

---

### 2. Truth screen — `/truth`

Move current home content to `src/routes/truth.tsx`.

- **Functional emotion chips** (Anxiety, Fear, Grief, Anger, Lust, Confusion): outlined unselected, filled brand purple selected, `active:scale-[0.98]` pressed. Tapping calls new server fn `searchTruth({ query?, emotion? })` in `src/lib/truth.functions.ts`.
- **Visible submit affordance**: arrow icon button on right side of input, plus "Find Truth" label on `md+`. Submits same fn. Emotion chip narrows the query.
- **Multi-verse results (3–5)** from across the whole Bible (e.g., anxiety → Phil 4:6-7, Matt 6:34, Ps 34:18, Isa 41:10, 1 Pet 5:7). Each card: reference, one-line "why it applies," expand → existing Context/Understanding/Application/Prayer layout.
- **"Go deeper"** on a result still routes to `/truth/$sessionId` via `generateGuidance`.

Tagging algorithm:
- New table `verses` (`reference text`, `text text`, `book_category text` — psalm/proverb/gospel/epistle/ot-history/prophet, `tags text[]`).
- New table `verse_tags` is implicit (use `tags text[]` + GIN index).
- `searchTruth`: filter by tag, rank by `text_search` similarity to free-text query, then enforce diversity by `book_category` so a single result set spans Psalms + Proverbs + Gospels + Epistles when possible.
- Seed migration with ~80–120 hand-curated verses tagged across the 12 struggle categories.

New server fns: `searchTruth` (`src/lib/truth.functions.ts`), `getOnboardingProfile` / `upsertOnboardingProfile` (`src/lib/onboarding.functions.ts`).

---

### 3. Card & button layout audit

Sweep `src/routes/_authenticated/circles.tsx`, `circles.$circleId.tsx`, `journal.tsx`, `prayer-map.tsx`, `truth.$sessionId.tsx`, new `truth.tsx`.

- Standardize: `selah-card`, `p-4 md:p-5`, `rounded-2xl`.
- Action buttons inside `flex flex-wrap gap-2` row, never overflowing the padding box.
- Long content: `line-clamp-3` + inline "Read more" toggle (no pushing buttons out).
- Project-wide: `rounded-2xl` for cards, `rounded-full` for pill buttons.

---

### 4. Prayer Map fixes

- **Seed migration**: ~12 sample `prayer_requests` rows across regions with `lat`/`lng` + category, marked `anonymous = true`. Map never empty on first load.
- **Tappable pins**: extend `WorldMap` `onSelect` → bottom sheet showing category, count of prayers offered in that region (group by lat/lng buckets), and the message. Hover tooltip on `md+`.
- **Inline submission form** on `/prayer-map` (replace separate `/prayer-map/new` redirect): category select + optional location. Submit appends a pin and prepends to Recent Prayers.
- **Category filter chips** (Anxiety, Family, Faith, Healing, Provision, Direction): client-side filter on both pins and the Recent Prayers list.

---

### 5. Prayer requests — gated responses, connect, manage

DB migration:
- `prayer_responses` (`request_id`, `responder_id`, `status` enum: pending/approved/declined, `body text` nullable until approved).
- `connect_requests` (`request_id`, `requester_id`, `recipient_id`, `status`).
- `messages` (`thread_id`, `sender_id`, `body`, `created_at`) — only between accepted-connect pairs.
- `reports` (`subject_type` enum: prayer/comment, `subject_id`, `reporter_id`, `reason`, `status`).
- `prayer_requests`: add `status` enum (open/answered/removed), `hidden_by_reports boolean`.
- `circles`: add `comments_open boolean` (admin-toggled per circle, with per-request override).

UI:
- "Respond" button on every prayer card → creates pending `prayer_responses` row + notifies poster. Poster approves/declines from their notifications panel; only after approval can responder type and post the comment body.
- "Request to Connect" button → creates `connect_requests` row. Recipient accepts/ignores. Accepted → opens private 1:1 message thread within the app. Declined → no further contact possible from that user on that request.
- Circle admins: per-circle and per-request toggle for `comments_open`.
- "Report" button on every prayer card and comment. Hidden from public view immediately on first report; flagged for admin review.
- Three-dot menu on own prayer requests: Edit (pre-filled), Mark as Answered (moves to Answered section in profile, celebratory state), Remove (confirmation; cascades to comments + map pin). Cannot edit/delete others'.

New server fns in `src/lib/prayer.functions.ts`: `respondToRequest`, `approveResponse`, `declineResponse`, `requestConnect`, `acceptConnect`, `declineConnect`, `sendMessage`, `reportContent`, `editPrayerRequest`, `markAnswered`, `removePrayerRequest`.

---

### 6. Journal — edit, delete, draft

- Three-dot menu on every entry card: Edit (open writable, pre-filled), Delete (confirmation dialog: "Permanently gone, no recovery").
- Draft state: closing journal mid-entry prompts Save as draft / Discard. Add `is_draft boolean default false` to `journal_entries`.
- New server fns: `updateJournalEntry`, `deleteJournalEntry`, `saveDraft`.

---

### 7. Contrast & interactive state audit

- Replace raw color classes failing AA with semantic tokens.
- Explicit `hover:`, `active:`, `aria-selected`/`data-state` on every chip, tab, card.
- Disabled: `opacity-60` + `cursor-not-allowed`, never invisible text.
- Specific fixes: selected emotion chip on white (`text-primary-foreground` on filled gradient), light-gray meta text on white cards (token bumped to AA), bottom-nav inactive icons (≥4.5:1).
- Document each fix in `.lovable/contrast-audit.md`.

---

### 8. Bottom navigation

- Move `BottomNav` + `DesktopSidebar` from `_authenticated.tsx` into `__root.tsx` so every screen shows it.
- Hide on `/onboarding/*` and `/auth` only.
- Same 5 tabs, same order: Truth, Prayer Map, Circles, Journal, Profile.
- Update `isActive` so `/truth` matches the Truth tab.

---

### 9. Profile — onboarding + stats

Top: load `onboarding_profiles` row → render four sections (What you're carrying / How you engage / Faith background / What you hope to find). Each: chips + Edit button → compact inline editor reusing onboarding step components.

Middle: **My Journey** stats grid (private, user-only):
- Total prayers requested, Prayers marked answered, People who prayed for me, Verses saved, Journal entries written, Day streak, Circles joined, People I've prayed for.

New server fn: `getMyStats` aggregating across `prayer_requests`, `prayers_offered`, `journal_entries`, `circle_members`, `verses_saved` (new tiny table).

Bottom: keep email + sign out + delete account.

---

### 10. Profile — Support section

Add at bottom:
- **What's New** — plain-language changelog (markdown file `src/content/changelog.md` rendered).
- **Submit Feedback** — category dropdown (Bug / Feature Request / Content Issue / Other) + text field + submit. New table `feedback` (`user_id nullable`, `category`, `body`, `created_at`). Admin-only RLS for select; insert open to all.
- **Help & FAQ** — scrollable static content.
- **Privacy Policy**, **Terms of Use**, **About Selah** (mission + version).

Standard settings list styling (full-width rows, chevron right, dividers).

---

### 11. Cult & manipulation prevention guardrails

Enforced at DB layer via triggers + checked in server fns:

- Max **3 circles** per user (trigger on `circles` insert checking `count(*) where owner_id = NEW.owner_id`).
- Max **50 members** per circle (trigger on `circle_members` insert).
- Max **20 connect requests** per calendar month per user.
- Max **5 public prayer requests** per day per user.
- **Auto-limited state**: if user accumulates ≥3 reports in 30-day window, set `users_limited` row with `expires_at = now() + 30 days`. While limited:
  - new public prayer requests require admin approval (insert with `pending_review = true`, hidden from feed).
  - cannot create new circles.
  - state lifts automatically after 30 days with no new reports.
- Circle admins **cannot push required content** to members. Do not build any "broadcast required prayer/verse/response" feature. Existing circle features remain support/sharing only.
- **Community Guidelines** link visible on Prayer Map, Circles screen, every comment/response input. Short plain-language copy at `src/content/community-guidelines.md`: Selah is a support space — not a platform for doctrine, debate, or recruitment.

DB additions: `users_limited` (`user_id`, `started_at`, `expires_at`), `pending_review boolean` on `prayer_requests`. Triggers for each cap, raising clean errors that the UI surfaces.

---

## Out of scope
- Replacing the SVG world map with a tile-based map.
- Realtime updates on the map.
- Email verification flow changes.
- Landing page (untouched per instruction).

## Validation checklist
- Fresh browser → `/onboarding/welcome`; choices persist on refresh.
- Skip signup → Truth + Journal usable locally; "Join circle" → soft signup modal.
- Sign up → onboarding values flushed to DB; appear as editable chips in Profile.
- Truth: tap "Anxiety" chip → multi-verse panel renders 3–5 results spanning Psalms/Proverbs/Gospels/Epistles.
- Prayer Map: pins visible on first load; pin tap opens sheet; category chips filter pins + list; inline submit adds a pin.
- "Respond" button creates pending response; poster approves before comment becomes visible.
- Three-dot menu on own prayer request shows Edit / Mark Answered / Remove.
- Journal entry edit/delete/draft all functional.
- Profile shows stats grid + onboarding chips + Support section.
- Bottom nav present on every authed screen, same 5 tabs same order, correct active state.
- Trying to create a 4th circle, 6th daily prayer, or 21st monthly connect request → blocked with friendly error.
- 3 reports in 30 days → user moves to limited state automatically.
- All chips/buttons/text meet WCAG AA in default + selected + hover + disabled.
