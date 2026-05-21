# Mobile polish, profile personalization, offline prayer map

Three focused improvements based on your feedback after testing on mobile.

## 1. Truth search bar fits on mobile

On the `/truth` page, the "Find Truth" button currently overlaps the typed text and pushes outside the page on narrow viewports.

Fix:
- Restructure the search card so the input sits on its own row and the "Find Truth" button sits below it on mobile, side-by-side on `sm:` and up.
- Constrain the form to `w-full` with `min-w-0` on the input so it never overflows the card.
- Shrink button label to icon-only on very small screens if needed.

## 2. Profile page: avatar + display name + personalization

Add personality to the Profile tab and surface the user's name across the app.

Changes:
- **Avatar upload** — new "Profile photo" card at the top of `/profile`. Tap to pick an image, uploads to a new `avatars` storage bucket (path `{userId}/avatar.{ext}`), public read, user-only write. Stores the public URL on `profiles.avatar_url`.
- **Display name** — show and inline-edit `profiles.display_name` right next to the avatar. Saves on blur.
- **Greeting** — replace generic copy on the home/index route and the bottom nav header with "Hello, {first name}" when signed in. Falls back to email prefix.
- **Onboarding tweak** — the account step already collects a name; ensure it's written to `profiles.display_name` (today it's only stored on auth metadata).

Database migration (separate approval step):
- Add `avatar_url text` column to `profiles`.
- Create `avatars` storage bucket (public read; insert/update/delete only on own folder).

## 3. Prayer map: realistic 2D world fallback (no Google key)

For now, render a styled SVG world map instead of the "Google Maps key missing" placeholder so we can test pin placement and the full prayer flow.

Changes:
- Build `PrayerWorldMap` — a stylized 2D world SVG (continent silhouettes via a lightweight TopoJSON or a curated path set), zoom/pan disabled, prayer pins drawn as colored dots with category color, click to open the existing prayer dialog.
- Click-on-map to drop a pin for the "share a prayer" form (in addition to "Use my location" and region select).
- Wire `PrayerGoogleMap` to fall back to `PrayerWorldMap` when `VITE_GOOGLE_MAPS_API_KEY` is empty, so swapping in a real key later is a one-line change.
- The existing `src/components/prayer-map/WorldMap.tsx` is a starting point but too sparse; replace its continent paths with a richer set so it looks like a real world map.

## Technical notes

- Avatar bucket needs RLS: `auth.uid()::text = (storage.foldername(name))[1]` for write paths.
- Display name read path: `profiles` already has user-scoped SELECT RLS, so a simple `useQuery` on `profiles` works client-side.
- Truth page: the bug is `<form>` using `flex` with the button as a sibling that doesn't shrink. Use `flex-col sm:flex-row` and `min-w-0` on the input wrapper.
- World map should stay under ~10KB of path data to keep the bundle small.

## Out of scope

- Real Google Maps integration (waiting on your API key).
- Avatar cropping / image processing (just store what's uploaded, capped at 2MB).
