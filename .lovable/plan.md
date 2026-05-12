# Prayer Map → Real Google Maps

Replace the abstract SVG blob map with an interactive Google Maps embed, real-coordinate pins, category color coding, clustering, and a location-aware submission flow.

## 1. Google Maps setup

- Add `VITE_GOOGLE_MAPS_API_KEY` to env (placeholder if missing — I'll prompt you for the key via the secrets flow before merging).
- Install `@vis.gl/react-google-maps` (modern React wrapper, supports Advanced Markers + clustering) and `@googlemaps/markerclusterer`.
- Create `src/components/prayer/PrayerGoogleMap.tsx` rendering `<APIProvider><Map /></APIProvider>` at zoom 2, centered `{lat: 20, lng: 0}`.
- Apply a custom map style (warm desaturated gray; hide POI, transit, business labels).

## 2. Pins on real coordinates

- Custom `AdvancedMarker` per prayer: small filled SVG circle (14px) with white border, color by category:
  - Anxiety = soft purple, Family = warm orange, Faith = teal, Healing = green, Provision = blue, Direction = indigo.
- Cluster nearby pins with `MarkerClusterer`; cluster shows count, expands on zoom.
- Update seed data: re-seed `prayer_requests` so existing seeded pins use real lat/lng for Philippines, USA, Brazil, South Korea, Nigeria, UK, India, Australia (data update via insert tool, not migration).

## 3. Pin interaction

- Click pin → opens detail panel.
  - Mobile (`<md`): bottom Sheet (already used in the page).
  - Desktop (`>=md`): right-side fixed sidebar panel inside the map card.
- Panel shows: category badge (colored), country/region (reverse-geocode lat/lng to country code via a small lookup, no extra API call), message or "A quiet prayer from {Country}" if anonymous, pray count, Respond button (existing gated flow).

## 4. Filter chips

- Add `Anxiety` chip. Selected chip background = its category color (not brand purple).
- Selecting filters markers shown on the map (and the recent list).

## 5. Location-aware submission

- After category step, add a "Where are you praying from?" step:
  - **Use my location** → `navigator.geolocation.getCurrentPosition` with prompt copy "Share your location so others can pray with you from where you are?"
  - **Choose a region** → dropdown of ~30 country/continent presets with hard-coded center coordinates.
- On submit, write `lat`/`lng` to `prayer_requests`; new pin appears on the map and in Recent Prayers.

## 6. Nav icon

- `AppNav.tsx` already imports `Globe2` for Prayer Map; verify icon size + stroke matches Truth, and active state uses the same treatment as Truth.

## Technical notes

- New files: `src/components/prayer/PrayerGoogleMap.tsx`, `src/components/prayer/PinPanel.tsx`, `src/lib/regions.ts` (region presets + country lookup), `src/lib/mapStyle.ts`.
- Edit: `src/routes/_authenticated/prayer-map.tsx` (swap `<RippleMap>` for new component, add region step), `src/components/nav/AppNav.tsx` (icon polish only if needed).
- Data: insert tool to UPDATE seeded prayer rows with realistic coordinates.
- No DB schema changes — `lat`/`lng` columns already exist.
- Country lookup uses an offline lat/lng → ISO bounding-box approximation (no external geocoder, keeps it cheap).
- API key: I'll request `VITE_GOOGLE_MAPS_API_KEY` via the secrets flow; until set, the map renders a "Set your Google Maps key" placeholder card so the rest of the page still works.

Ready to build on approval.
