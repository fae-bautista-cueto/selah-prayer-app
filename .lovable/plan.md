## Problem

Right now any time something is still loading — first paint, auth gate handshake, a route's data fetch, a brief SSR hiccup — the user sees one of two things:

1. The branded SSR fallback HTML from `src/lib/error-page.ts` that reads **"This page didn't load — Something went wrong on our end"** with a *Try again* button.
2. The root `ErrorComponent` in `src/routes/__root.tsx` that reads **"Something didn't load. Take a breath. Try again."**

Both are *error* screens. They're being shown during ordinary loading because:
- `src/server.ts` treats any 500 with the h3 `{"unhandled":true,"message":"HTTPError"}` body as catastrophic and serves the error page — but this also fires on transient SSR retries, so users see an error during initial load.
- `__root.tsx`'s `errorComponent` is wired as the only fallback. Routes with no `pendingComponent` flash through the error path while suspending.
- Auth gate and several route files render a lone `…` glyph as "loading", which on slow networks is indistinguishable from a broken screen, so users assume they hit the error page.

The user wants loading and error states to be visually distinct: a *quiet, branded loading screen* during normal waits, and the existing error UI reserved for real failures.

## Plan

### 1. New shared `LoadingScreen` component
Create `src/components/LoadingScreen.tsx` — a calm, brand-matching full-viewport loader:
- Centered Selah wordmark / soft pulsing dot in `--primary`.
- Optional small caption ("A quiet moment…") — no "error", no "try again" affordances.
- Variants: `fullscreen` (min-h-screen) and `inline` (min-h-[60vh]) for in-route suspensions.

### 2. New SSR loading HTML (separate from error)
Add `src/lib/loading-page.ts` exporting `renderLoadingPage()` — same visual language as `LoadingScreen`, served as the SSR fallback while the app boots. Pure HTML/CSS, no JS dependency, auto-reloads after ~8s if hydration hasn't kicked in.

### 3. Stop misclassifying transient SSR responses as catastrophic
In `src/server.ts`:
- Keep `normalizeCatastrophicSsrResponse`, but when triggered, distinguish two cases:
  - **First request / hydration race** (no `consumeLastCapturedError()` payload, no logged error) → serve `renderLoadingPage()` with a `Retry-After: 1` header instead of the error page. The browser auto-refreshes once and usually succeeds.
  - **Real captured error** → serve `renderErrorPage()` as today.
- Add a top-level `try/catch` guard that, when `getServerEntry()` is still warming, returns `renderLoadingPage()` instead of the error page.

### 4. Wire `pendingComponent` everywhere
- `src/routes/__root.tsx`: add `pendingComponent: () => <LoadingScreen variant="fullscreen" />` to `createRootRouteWithContext`, leave `errorComponent` for real errors only.
- Set `defaultPendingComponent` in `src/router.tsx` (the router factory) so every route inherits the branded loader without per-file edits.
- Keep `errorComponent` copy in `__root.tsx` but tighten it: title "We couldn't load that screen", body "This is on us, not your connection.", retry button. Make it visually distinct from the loader (icon, muted card) so users can tell error vs loading apart.

### 5. Replace ad-hoc `…` spinners with `LoadingScreen` (inline variant)
Touch only the files already rendering a bare ellipsis as a loader:
- `src/routes/_authenticated.tsx` (auth gate)
- `src/routes/index.tsx` (bootstrap redirect)
- `src/routes/_authenticated/truth.$sessionId.tsx`
- `src/routes/_authenticated/circles.$circleId.tsx`
- `src/routes/_authenticated/prayer-map.tsx` (the inline `…` only — leave map UI alone)

No business-logic changes; pure presentation swap.

### Out of scope
- The underlying causes of any specific SSR 500 (those are handled per-feature already and the user isn't reporting a new one).
- Skeleton states inside individual cards (the existing `Skeleton` component stays).
- Auth flow, prayer map data, profile changes from prior turns.

## Files

**Create**
- `src/components/LoadingScreen.tsx`
- `src/lib/loading-page.ts`

**Edit**
- `src/server.ts` — split catastrophic-vs-loading SSR paths, add boot guard.
- `src/router.tsx` — add `defaultPendingComponent`.
- `src/routes/__root.tsx` — add `pendingComponent`, refine `ErrorComponent` copy.
- `src/routes/_authenticated.tsx`, `src/routes/index.tsx`, `src/routes/_authenticated/truth.$sessionId.tsx`, `src/routes/_authenticated/circles.$circleId.tsx`, `src/routes/_authenticated/prayer-map.tsx` — swap `…` for `<LoadingScreen variant="inline" />`.

## Verification
- Cold-load `/` in the preview at mobile width — should see the new loading screen, never "This page didn't load".
- Throttle network in devtools and navigate `/truth → /circles → /profile` — every transition shows the branded loader, not the error card.
- Force an error (e.g. throw inside a loader in dev) — should still see the *error* UI, clearly different from the loader.