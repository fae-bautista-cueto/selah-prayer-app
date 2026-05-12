## Goal

Make the Prayer Map (and the surrounding flows it depends on) reliable and fast. Today it loads empty, sometimes errors, and the rest of the app inherits the same auth-race / single() / fragile-error patterns.

## What's actually wrong

1. **The map is empty because the query hides almost everything.**
   `listPrayerRequests` filters `.is("circle_id", null)` — it only ever returns *global* requests. Anything posted from a Circle is invisible. Combined with currently zero rows in `prayer_requests`, the map looks broken even when it's working.

2. **Pins never appear** even when a request exists, because `WorldMap` only renders points that have `lat`/`lng`, and the "new request" form makes location optional with no default. So most requests are invisible on the map.

3. **First paint races the auth token.**
   `_authenticated.tsx` only redirects in a `useEffect`. Server functions fire from `useQuery` before the Supabase session is hydrated, returning 401. That 401 currently surfaces as a toast and an empty list — feels like "broken map".

4. **`.single()` after insert is fragile.**
   `createCircle` and `createPrayerRequest` use `.select("id").single()`. If RLS hides the returned row for any reason, `.single()` throws a generic "Couldn't…" error with no diagnostics.

5. **Errors are swallowed.**
   `listPrayerRequests` returns `[]` on error and only `console.error`s — the user sees an empty map and no signal to retry. Same pattern in a few other places.

6. **Small perf issues.**
   - `useAuth` calls `supabase.auth.getSession()` inside the patched `fetch` on every server-fn call (network round trip per call).
   - `WorldMap`'s SVG re-renders on every parent state change.
   - Auth gate shows "…" full-screen on every navigation while `loading` flips.

## Changes

### Prayer Map data + UX
- `src/lib/prayer.functions.ts`
  - Drop the `.is("circle_id", null)` filter; rely on the existing RLS policy (`circle_id IS NULL OR private.is_circle_member(...)`). The user will see global + their circles.
  - Stop returning `[]` on error — return `{ items, error }` so the UI can show a real "Couldn't load — Retry" state.
  - Switch insert returns to `.maybeSingle()` and surface the underlying Supabase error message.
- `src/routes/_authenticated/prayer-map.tsx`
  - Render a "Couldn't load — Retry" banner instead of silently empty.
  - Show a separate "Recent prayers" list under the map for requests without coordinates so they aren't invisible.
  - Memoize `WorldMap` props; wrap `WorldMap` in `React.memo`.
- `src/routes/_authenticated/prayer-map.new.tsx`
  - Auto-prompt for geolocation when the map opens (still optional, still skippable). Default to a soft "global" pin (centered on user's locale) when they choose not to share location, so the request still shows on the map.

### Auth race / SSR
- `src/routes/_authenticated.tsx`
  - Add a `beforeLoad` that awaits `supabase.auth.getUser()` and `throw redirect({ to: "/auth" })` if not signed in. Keeps the runtime gate as a fallback. This stops the 401-on-first-paint pattern across every authenticated route (map, circles, journal, truth).
- `src/hooks/use-auth.ts`
  - Cache the access token in module scope and refresh it from `onAuthStateChange` instead of calling `supabase.auth.getSession()` inside every patched `fetch`. Cuts a network round-trip per server-fn call.

### Circles + Truth resilience (same root causes)
- `src/lib/circles.functions.ts`: `.maybeSingle()` + surface real error (already partly done — finish it).
- `src/routes/_authenticated/truth.$sessionId.tsx`: add `errorComponent` and a "Try again" button instead of bare "Couldn't load this moment."
- `src/routes/_authenticated/circles.tsx`: show the underlying error in the toast.

### Small perf pass
- Wrap `WorldMap` in `React.memo` and stabilize the `points` array reference (already memoized; verify dependency).
- Replace the auth-gate full-screen "…" with a lightweight skeleton so route transitions don't blank the page.
- Add `staleTime: 30_000` to `useQuery(["prayer-requests"])` and `["circles"]` to avoid refetch storms on re-mount.

## Out of scope
- Replacing the hand-drawn SVG map with a real tiling library.
- Real-time updates on the map (can be a follow-up using Supabase Realtime on `prayer_requests`).
- Reworking the AI guidance fallback (already handled in a previous pass).

## Validation
- After changes, create a test prayer request from `/prayer-map/new` with location → it shows as a pin on `/prayer-map`.
- Create one *without* location → it shows in the "Recent prayers" list under the map.
- Hard-refresh `/prayer-map` while signed in → no 401 toast, no empty flicker.
- Force an error (temporarily break the query) → user sees a "Retry" banner, not a blank map.
- `psql` row count for `prayer_requests` matches what the page shows.
