# Phase 2 — Medium Polish + Contrast Audit

Builds on Phase 1. No DB migrations required except for the password reset email template (auth email infra, if not already configured).

## A. Phase 2 items (from audit)

### 6. Prayer Map "All" chip readable
`src/routes/_authenticated/prayer-map.tsx` — the "All" filter chip uses a gradient bg with `text-primary-foreground` that disappears on the cream surface. Match it to the other chip states: when active use `bg-foreground text-background`; when inactive use `bg-card border-border text-foreground`. Verify hover and focus rings.

### 7. Truth submit button visible at all states
`src/routes/truth.tsx` — raise `disabled:opacity-50` → `disabled:opacity-70`, keep the label rendered on mobile (currently icon-only under 480px). Add `aria-label` so screen readers always announce "Find truth".

### 8. Onboarding "Edit" deep-links to the specific step
`src/routes/_authenticated/profile.tsx` — the onboarding section's Edit buttons all route to `/onboarding/welcome`. Map each section to its step:
- Carrying → `/onboarding/carrying`
- Engage → `/onboarding/engage`
- Denomination → `/onboarding/background`
- Intentions → `/onboarding/intentions`

Pre-seed localStorage from `getOnboardingProfile` so the step pages aren't empty when entered from edit.

### 9. Replace native confirm() in journal close
`src/routes/_authenticated/journal.tsx` — swap `window.confirm("Discard…")` for shadcn `AlertDialog`. Same trigger (close button while dirty), same outcome (discard or keep editing).

### 10. Password reset flow
- New route `src/routes/reset-password.tsx` with two states: (a) "Enter new password" when arriving via recovery link (`supabase.auth.onAuthStateChange` `PASSWORD_RECOVERY`), (b) request form otherwise.
- Add "Forgot password?" link on `src/routes/auth.tsx` that calls `supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + '/reset-password' })`.
- If auth email templates aren't already scaffolded, scaffold them so the recovery email is branded; otherwise the default Supabase template still works.

### 11. Wire SoftSignupModal for guest interactions
Guests (unauthenticated visitors who land on public surfaces) should hit the modal before write actions:
- Prayer Map: share / respond / connect buttons.
- Circles: join button.
- Journal new entry (if reachable as guest).

Add a `useRequireAuth()` hook that returns `{ user, gate(action) }`. `gate` opens the modal if no user, otherwise runs the action. Apply at the three call sites above.

### 12. Circles list: member count + last activity
`src/routes/_authenticated/circles.tsx` + `src/lib/circles.functions.ts` — extend `listMyCircles` server fn to return `{ memberCount, lastActivityAt }` per circle (counts from `circle_members`, max `created_at` from `circle_messages` or equivalent). Replace the "Tap to view" subtitle with `12 members · active 2h ago` (use `formatDistanceToNow`).

## B. Contrast / Readability Audit Pass

Sweep every interactive surface for white-on-light or low-contrast text in any state (default, hover, focus, active, disabled, pressed). Known offenders to verify and fix:

1. **OnboardingLayout Continue button** (`src/components/onboarding/OnboardingLayout.tsx:71`) — uses `bg-[var(--gradient-cta)] text-primary-foreground`. Confirm `--primary-foreground` resolves to a dark token on the cream gradient; if not, switch to `text-background` or solid `bg-foreground`.
2. **`pillButtonClass` active state** (same file) — active pill uses gradient + `text-primary-foreground`. Same check as above.
3. **Truth session "Save to journal" CTA** (`src/routes/_authenticated/truth.$sessionId.tsx`) — same gradient/foreground pair; verify against cream page bg.
4. **Save sheet "Save" button** (same file) — same gradient/foreground.
5. **MoodPicker / TagsEditor** selected pill — verify selected fg vs bg.
6. **AppNav active tab** — Phase 1 set `bg-primary text-primary-foreground`; verify the icon stroke + label both pass AA on `--primary`.
7. **Truth top "The Truth Layer" pill** — gradient bg + `text-primary-foreground` over page bg.
8. **Auth page primary button + provider buttons** (`src/routes/auth.tsx`) — check disabled/loading states.
9. **Skeleton placeholders** added in Phase 1 — ensure visible on both cream and card surfaces.
10. **Empty states** (`src/components/EmptyState.tsx`) action buttons.
11. **SoftSignupModal** CTA.
12. **Welcome page** — Phase 1 fixed Begin button; verify body links, "Skip" affordances.

Method: for each, set a fixed rule — never combine `bg-[var(--gradient-cta)]` with `text-primary-foreground` unless the gradient endpoints are dark. If the gradient is the cream/warm brand gradient, swap to `text-background` (which is the dark token in this theme) or to a solid dark surface.

Where the same fix repeats (CTA button shape), extract a `cta-button` utility class in `src/styles.css` so the contrast decision lives in one place:

```css
.cta-button {
  background: var(--gradient-cta);
  color: var(--background); /* dark token, readable on cream gradient */
}
```

Then replace inline class strings across the codebase. This prevents the same regression in future routes.

## C. Order of execution

1. Contrast audit + `.cta-button` utility (Section B) — touches the most files, do first so subsequent Phase 2 work inherits the fix.
2. Item 6 (All chip), 7 (Truth submit), 9 (journal confirm) — small, isolated.
3. Item 8 (deep-link edit) — needs profile pre-seed.
4. Item 12 (circles list metadata) — adds server fn fields.
5. Item 11 (SoftSignupModal gating) — touches three routes.
6. Item 10 (password reset) — last; new route + auth email scaffold if needed.

## D. Technical notes

- No new tables. Item 12 reads existing tables; if `circle_messages` doesn't exist, fall back to `max(created_at)` from `circle_members` joins.
- Item 10 may require `email_domain--scaffold_auth_email_templates` if not already in place; will check first.
- `useRequireAuth` hook lives in `src/hooks/use-require-auth.ts`.
- Contrast fixes are token swaps; no design system overhaul.

## Out of scope

- World map → real geography
- Inline edit for onboarding chips on Profile (item 8 is deep-link only)
- Truth route consolidation
- Help / Privacy footer links
- `formatDistanceToNow` memoization

Approve to execute in the order above.
