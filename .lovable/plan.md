# Selah App Revision — 5-Module Restructure

Reorganize the existing app (keep backend, AI, auth, RLS as-is) into five distinct spiritual spaces. Strip the search/chat-style flow. Match the landing page's visual system.

## 1. Navigation & Routes

Bottom-fixed nav, 5 items only: **Truth · Prayer Map · Circles · Journal · Profile**. Remove desktop sidebar's extra items so both layouts mirror the same five.

Route changes under `src/routes/_authenticated/`:

```text
truth.tsx                  (NEW — replaces search.tsx + becomes home)
truth.$sessionId.tsx       (RENAMED from flow.$sessionId.tsx)
prayer-map.tsx             (NEW — replaces prayer.tsx list)
prayer-map.new.tsx         (RENAMED from prayer.new.tsx)
circles.tsx                (KEEP, simplify)
circles.$circleId.tsx      (KEEP, strip social bits)
journal.tsx                (KEEP, simplify to timeline only)
profile.tsx                (KEEP, reduce to email/logout/delete)
```

Delete: `search.tsx`, old `flow.$sessionId.tsx`, old `prayer.tsx`, old `prayer.new.tsx`. Public `index.tsx` redirects authenticated users straight to `/truth`; unauthenticated users land on `/auth`.

## 2. Truth Module

Single screen with input field + 6 chips (Lust, Fear, Anxiety, Grief, Anger, Confusion). On submit → call existing `generateGuidance` → navigate to `/truth/$sessionId`.

`/truth/$sessionId` renders a fixed vertical sequence (no tabs, no toggles, no chat bubbles):

1. **Scripture** — largest type, reference above passage
2. **Context** — who wrote it, audience, meaning
3. **Understanding** — connects scripture to the user's situation
4. **Application** — short guidance
5. **Prayer** — short reflective prayer (NEW field — see §6)

Each section is a soft glass card, fade-up entrance, generous spacing, no dividers. Bottom action: "Save to Journal" (writes a `saved_verse` entry). No "Request prayer" CTA here — that lives in Prayer Map.

## 3. Prayer Map Module

Replace the list/feed with a visual world map. Use a lightweight inline SVG world map (equirectangular) with subtle pulsing dots positioned by lat/lng (stored on `prayer_requests`, see §6). Click a dot → small popover/sheet with one prayer card: message, category, and a "Pray" button (calls existing `offerPrayer`). FAB "+" opens `prayer-map.new.tsx` (existing form, lightly restyled, captures optional approximate location via browser geolocation, anonymous toggle stays). No counts, no likes, no list view.

## 4. Circles Module

Simplify existing screens. List view shows each circle as a glass card with name, member count, active prayer count. Inside a circle: simple list of prayer requests only — message, category, who (or "Anonymous"), Pray button. Remove any reactions, comments, ranking, or activity counters that exist.

## 5. Journal Module

Strip to a read-only vertical timeline grouped by month. Each entry shows kind icon (saved verse / reflection / prayer / answered prayer), short body, date. No editing, no formatting, no entry detail page (delete `journal.$entryId.tsx` if present). Single "Mark answered" affordance for prayer entries is the only mutation.

## 6. Backend Adjustments (small migration)

Add to `sessions` table: `prayer text` (the reflective prayer step) — extend `generateGuidance` AI schema + system prompt to also return `prayer`.
Add to `prayer_requests`: `lat double precision`, `lng double precision` (nullable) for the map.
No new tables. RLS unchanged.

## 7. Profile

Email (read-only), Logout button, Delete account button (existing wipe + `auth.admin.deleteUser` server fn). Remove anything else.

## 8. Visual System

Tokens in `src/styles.css` already match the landing page (#FAF8F4 / #1F2937 / #6B7280 / #5B6CFF). Audit components and:
- Replace any `border` usage with spacing/shadow
- Standardize cards on `bg-card/75 backdrop-blur rounded-2xl shadow-soft`
- Remove all hover scale/bounce; keep only `animate-fade-up` (0.4–0.6s)
- Bottom nav: floating pill, 5 icons + tiny labels, active = primary color, no badge counts

## 9. Out of Scope

- No new auth providers
- No changes to RLS policies
- No edits to landing page project
- No new AI models or prompts beyond adding the `prayer` field

## Technical Notes

- Map: inline SVG (no external lib) — file `src/components/prayer-map/WorldMap.tsx` using a public-domain equirectangular path; project lat/lng with simple `(lng+180)/360 * width`, `(90-lat)/180 * height`.
- Auth-on-submit handoff in Truth uses the existing sessionStorage pattern.
- Update `routeTree.gen.ts` is automatic — just create/delete the route files.
- Keep `src/lib/guidance.functions.ts`, `prayer.functions.ts`, `journal.functions.ts`, `circles.functions.ts`; only extend `guidance` schema + add `lat/lng` to `createPrayerRequest`.

## Build Order

1. Migration: add `sessions.prayer`, `prayer_requests.lat/lng`
2. Update `generateGuidance` (schema + prompt) + `createPrayerRequest` (lat/lng)
3. New `truth.tsx` + rename flow → `truth.$sessionId.tsx` (add Prayer block)
4. New `prayer-map.tsx` with WorldMap component + popover; rename `prayer.new.tsx`
5. Simplify `circles.*`, `journal.tsx`, `profile.tsx`
6. New BottomNav (5 items) + remove sidebar extras
7. Delete obsolete routes; verify build
