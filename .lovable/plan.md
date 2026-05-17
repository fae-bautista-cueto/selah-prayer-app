# App Audit Fix Plan

Fix in priority order. Phase 1 = trust-breaking. Phase 2 = polish.

## Phase 1 — Critical (ship first)

### 1. Bottom-nav active label hidden
`src/components/nav/AppNav.tsx` — active pill's gradient + padding hides the label text. Reduce icon size on active, ensure label stays visible (both icon + label always rendered), or switch active state to a wider pill that fits both. Verify on 320–414px widths.

### 2. OAuth users skip onboarding
`src/routes/index.tsx` (bootstrapper) — when a session exists, query `onboarding_profiles` for the user. If no row (or empty `carrying`/`engage`/`intentions`), redirect to `/onboarding/welcome` instead of `/truth`. Same check on `/auth` success callback. Use a new server fn `getOnboardingStatus` returning `{ completed: boolean }` to avoid leaking full profile.

### 3. Welcome "Begin" CTA invisible
`src/routes/onboarding.welcome.tsx` — replace `text-primary-foreground` on cream bg with a token that guarantees contrast (e.g. solid `bg-foreground text-background` button, or darken the gradient). Same fix for the Sparkles header icon. Re-check WCAG AA.

### 4. Skeleton loaders for slow pages
Replace `…` placeholders with shadcn `Skeleton` blocks on:
- `src/routes/_authenticated/profile.tsx` (stats grid, onboarding sections)
- `src/routes/_authenticated/journal.tsx` (entry cards)
- `src/routes/_authenticated/circles.tsx` (circle list)
Render page header + shell immediately; only the data sections show skeletons. No server-fn changes needed.

### 5. Journal titles never collected or shown
`src/routes/_authenticated/journal.tsx`:
- Add optional `title` input to ComposeDialog (above body textarea, placeholder "Title (optional)").
- Pass `title` in create/update mutations (server fn already accepts it).
- Render `entry.title` as a heading above body in the list card when present.

## Phase 2 — Medium polish (after Phase 1 verified)

6. Prayer Map "All" chip readable — fix styling parity with other chips.
7. Truth submit button visible at all states — raise `disabled:opacity` to ~70% and show label on mobile.
8. Onboarding "Edit" deep-links to the specific step (`/onboarding/carrying`, etc.) rather than `/welcome`.
9. Replace native `confirm()` in journal close with the existing in-app confirm dialog pattern.
10. Add `/reset-password` route + "Forgot password?" link on `/auth`.
11. Wire `SoftSignupModal` into Prayer Map (share/respond/connect), Circles join, Journal new.
12. Circles list: show member count + last activity instead of "Tap to view".

## Out of scope (acknowledged, not fixing now)
- World map as real geography (would need MapLibre/Mapbox swap — separate task)
- Inline edit for onboarding chips on Profile
- Truth route consolidation onto `searchTruth` server fn
- Help/Privacy links in footer
- `formatDistanceToNow` memoization
- Magic-link error handling polish

## Technical notes
- New server fn: `getOnboardingStatus` in `src/lib/onboarding.functions.ts` — returns `{ completed: boolean }` based on whether `onboarding_profiles` row exists and has any non-empty array field.
- Skeleton component already exists at `src/components/ui/skeleton.tsx`.
- No DB migrations required.

Approve to proceed; I'll execute Phase 1 in order (1 → 5 → 4 → 3 → 2) and stop for review before Phase 2.