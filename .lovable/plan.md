## Goal

Make Selah's first run simple and friendly: welcome → John 3:16 → try the app 3x free → signup → tour → home. Replace Circles with a "Prayer Search" view linked to the prayer map. Slim the verse deep-dive to a single richer Context section.

## 1. New onboarding flow (replaces current 7-step flow)

Reduce from 7 steps to 3 screens before the app, with a soft-gate after trial.

```
/onboarding/welcome    → existing screen, "Begin" button
/onboarding/verse      → NEW: John 3:16 displayed as the app's first impression
/onboarding/tour       → NEW: 3-card guided tour of core features (after signup)
```

Delete (or stop routing to) the question screens: `carrying`, `engage`, `background`, `intentions`, `notifications`, `account` (account becomes a modal trigger, see §3). Routes stay on disk to avoid breaking the route tree but are unlinked and `redirect()` to `/onboarding/welcome`.

### /onboarding/verse (new)
- Centered, calm: small "Selah" eyebrow, then John 3:16 reference + verse text rendered in the same hero typography as the deep-dive page.
- One CTA: "See how it works" → goes to `/truth` (the trial begins).
- A muted line below: "Try it free — no account needed yet."

### /onboarding/tour (new, post-signup)
- Heading: "Welcome, {firstName}. Here's what's inside."
- Three cards: **Truth Search**, **Prayer Map**, **Prayer Search** (one sentence each).
- CTA: "Enter Selah" → routes to `/truth`.
- Reached only after account creation completes (replaces `/onboarding/ready`).

## 2. 3-action free trial (any mix)

A single shared counter across Truth Search and Prayer Map. After 3 actions, a blocking signup modal appears.

- Counter key: `selah:trial-actions` in `localStorage`, integer 0–3.
- Counted actions:
  - Submitting a Truth search (`submit()` in `truth.tsx`)
  - "Pray for this" or "Share prayer" on Prayer Map
  - Opening a prayer detail card on Prayer Map
- Helper module `src/lib/trial.ts` exposes `consumeTrialAction()` → returns `{ allowed: boolean, remaining: number }`.
- Bypass: if `useAuth().user` exists, never count or block.
- When `remaining === 0` and user is guest → open existing `SoftSignupModal` with copy: "Create an account to keep going." Modal becomes non-dismissable (remove close X) once trial is exhausted.
- Small persistent chip on Truth + Prayer Map for guests: "Free uses left: N/3".

## 3. Account creation as a soft moment, not a step

- Remove `/onboarding/account` from the linear flow.
- Trial-exhausted modal is now the primary signup entry, with Google + email/password (same fields as today's `account.tsx`). On success → `/onboarding/tour`.
- Also reachable via existing `/auth` route untouched.

## 4. Truth deep-dive: Context only

File: `src/routes/_authenticated/truth.$sessionId.tsx`

- Remove the **Understanding**, **Application**, and **Prayer** sections from the rendered page.
- Keep the hero verse + reference.
- Replace the 3-column grid with a single richer **Context** card containing:
  - **Speaker** — who spoke / wrote the verse
  - **Audience** — who it was for
  - **Setting** — short background (existing `data.context`)
- Save-to-journal button stays.

Backend: `sessions` table already stores `context`; no schema change. Speaker/audience are derived on the fly. Update `generateGuidance` server fn (`src/lib/guidance.functions.ts`) so the AI prompt returns a structured `context` with `speaker`, `audience`, `setting` fields, stored as a JSON-encoded string in the existing `context` column (back-compat: if parse fails, fall back to plain text in Setting).

## 5. Replace Circles with Prayer Search

- Delete nav entry for Circles in `src/components/nav/AppNav.tsx`; add **Prayer Search** entry.
- Delete routes: `src/routes/_authenticated/circles.tsx`, `src/routes/_authenticated/circles.$circleId.tsx`.
- New route: `src/routes/_authenticated/prayer-search.tsx`.
- DB: drop `circles` and `circle_members` tables and the circle-related db functions/triggers (`add_owner_to_circle`, `enforce_circle_cap`, `enforce_member_cap`, `is_circle_member`). Also drop the `circle_id` column on `prayer_requests` and the policy `View global or circle requests` (replace with a simpler `not removed AND not hidden AND not pending` policy).
- Remove `circle_id` handling from `src/lib/prayer.functions.ts`.

### Prayer Search page
- Filters: **Country** dropdown (uses `REGIONS`) + **Category** chips (same set as prayer map).
- List of prayer requests matching filters, newest first, paginated 20 at a time.
- Each row: category badge, country flag/name, message snippet, time ago.
- Row actions match Selah Landing language: **Commit to pray**, **Encourage**.
  - "Commit to pray" → calls existing `offerPrayer` server fn (records in `prayers_offered`). Toast: "You committed to pray."
  - "Encourage" → calls existing `respondToRequest` server fn with an optional short text. Toast: "Sent. Waiting for approval."

## 6. Landing page (`src/routes/truth.tsx`) — small tweaks

- Hide / remove the "Go deeper" CTA description that mentions "application and prayer". Update the inline hint copy to: "Tap 'Go deeper' for the verse's context, speaker, and audience."

## Technical notes

- No new tables. One migration drops circles + alters `prayer_requests`.
- `src/components/onboarding/OnboardingLayout.tsx` stays available but unused by the new flow; can be left in place.
- Route tree regenerates automatically; we'll delete the obsolete route files so they disappear from `routeTree.gen.ts`.
- Trial counter is client-side only; this is intentional (low-risk, no abuse vector for free reads).

## Files to add / edit / delete

**Add**
- `src/routes/onboarding.verse.tsx`
- `src/routes/onboarding.tour.tsx`
- `src/routes/_authenticated/prayer-search.tsx`
- `src/lib/trial.ts`

**Edit**
- `src/routes/onboarding.welcome.tsx` (button → `/onboarding/verse`)
- `src/routes/onboarding.account.tsx` (redirect on success → `/onboarding/tour`)
- `src/routes/truth.tsx` (trial counter + chip + signup gate, copy tweak)
- `src/routes/_authenticated/prayer-map.tsx` (trial counter for guests if reachable; remove circle_id usage)
- `src/routes/_authenticated/truth.$sessionId.tsx` (Context-only layout)
- `src/lib/guidance.functions.ts` (structured context output: speaker/audience/setting)
- `src/lib/prayer.functions.ts` (drop circle_id)
- `src/components/nav/AppNav.tsx` (swap Circles → Prayer Search)
- `src/components/SoftSignupModal.tsx` (support `forced` mode that hides close X)
- `src/routes/onboarding.{carrying,engage,background,intentions,notifications,ready}.tsx` → redirect to `/onboarding/welcome`

**Delete**
- `src/routes/_authenticated/circles.tsx`
- `src/routes/_authenticated/circles.$circleId.tsx`

**Migration**
- Drop `circles`, `circle_members`, related triggers/functions
- Drop `circle_id` from `prayer_requests` and replace its RLS select policy
