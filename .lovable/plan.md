## Goal
Smooth out the first-run experience so the trial actually feels like a guided try, not an instant paywall, and clean up redundant UI.

---

## 1. Loading screen copy (looks like an error)

`src/lib/loading-page.ts` and `src/components/LoadingScreen.tsx` both show `A QUIET MOMENT…` in tracked-out uppercase, which reads like a system warning on a near-blank screen. Also the HTML `<title>` is `Selah — loading`.

Changes:
- Title → `Selah`
- Replace uppercase-tracked caption with a softer sentence-case line: `Just a moment` (default) or the optional `caption` prop, normal weight, not uppercase.
- Keep the three pulsing dots; soften their color to match the cream background tokens.

## 2. One button per verse card (merge Show context + Go deeper)

In `src/routes/truth.tsx`, each result card currently has both `Show context` (inline blurb) and `Go deeper` (gated route). The inline blurb is just a static "Tap Go deeper for…" placeholder — it's redundant.

Changes:
- Remove the `Show context` button and the `expanded` state.
- Keep one primary button per card: **`Go deeper`** with the arrow icon.
- Tapping it consumes a trial action (see #3) for guests, or navigates to the deep-dive session for signed-in users.

## 3. Guests can actually use their 3 free tries on Go deeper

Today, a guest clicking `Go deeper` is sent straight to `SoftSignupModal` / `/auth` — so the very first interaction hits the wall the user just complained about. The 3-action trial only counts search submits, not deep dives.

Changes in `src/routes/truth.tsx` `goDeeper()`:
- For guests with trial remaining: `consumeTrialAction()`, then call `generateGuidance` (already auth-gated → won't work for guests).
- Since `generateGuidance` requires auth, the guest deep-dive needs to render a **read-only preview** of the verse's context inline (expand the card) instead of hitting the server fn. So:
  - For guests: tapping `Go deeper` consumes a trial action and expands the card in place with a short canned context block (`Speaker / Audience / Setting` derived from the verse's `book_category` + `why_applies`, or a friendly "Sign in to unlock full context" teaser of ~2 lines from `why_applies`).
  - For signed-in users: behavior unchanged — navigates to `/truth/$sessionId` with the full AI deep-dive.
- After all 3 actions are used, the forced `SoftSignupModal` kicks in (already wired).

This way the first tap actually does something, and the gate appears only after the user has felt the value.

## 4. Walkthrough feel (light interactivity)

Small, low-risk additions only — no new routes.

- `onboarding.verse.tsx`: stagger the verse lines (reference → verse → subtitle → button) with a 150ms fade-up so it feels like the verse is being offered, not pasted. Change CTA label to `Try it with what's on your heart →`.
- `truth.tsx` (first visit only, gated by `localStorage["selah:tour-truth"]`): show a one-line coachmark under the search bar: `Type a word, or tap a feeling below. You have 3 free tries.` Dismisses on first submit.
- When a guest expands a `Go deeper` preview (#3), add a one-time soft hint at the bottom of the card: `Sign in to see the full context, the prayer behind it, and save this verse.` Only on the most recently expanded card.

---

## Files touched

- `src/lib/loading-page.ts` — copy + title
- `src/components/LoadingScreen.tsx` — copy + style
- `src/routes/truth.tsx` — merge buttons, new `goDeeper` guest path, coachmark, hint
- `src/routes/onboarding.verse.tsx` — staggered fade, CTA copy

No DB / server-fn / route-tree changes.
