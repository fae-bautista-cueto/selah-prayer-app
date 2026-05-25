## Add Notification Preferences Onboarding Step

### Overview
Insert a new onboarding step labeled "Step 6.5 of 7" between account creation (`/onboarding/account`) and the ready screen (`/onboarding/ready`). The step asks "How do you want to be reached?" with three toggle options defaulting to ON, styled as a calm preference conversation rather than a settings panel. Persist choices to the database and allow users to change them later in Profile settings.

----

### 1. Database Migration

Create a `notification_preferences` table:
- `user_id` — links to the authenticated user
- `notify_prayer_commitment` — "Someone commits to pray for me" (default true)
- `notify_encouragement` — "My prayer receives encouragement" (default true)
- `notify_circle_activity` — "A circle has new activity" (default true)
- Standard `created_at` / `updated_at` timestamps

RLS policies: users can only view and update their own row.

----

### 2. Update OnboardingLayout State Helpers

Extend `OnboardingState` in `src/components/onboarding/OnboardingLayout.tsx`:
- Add `notifications` object with the three boolean fields
- Update `defaultOnboarding()` to default all three to `true`
- `readOnboarding()` / `writeOnboarding()` handle the new shape automatically via spread

----

### 3. Create Notification Preferences Route

New file: `src/routes/onboarding.notifications.tsx`

Uses `OnboardingLayout` with:
- `step={6.5}`, `total={7}`
- Title: "How do you want to be reached?"
- Subtitle: "Selah won't flood you. Set this once — change it anytime in settings."

Content:
- Three card-style toggle rows (not a raw settings list). Each row is a clickable card with:
  - A `<Switch>` on the right
  - Primary label in calm text
  - Subtext in `text-muted-foreground`
- Option 1: "Someone commits to pray for me" / "A quiet nudge when a believer joins your prayer"
- Option 2: "My prayer receives encouragement" / "When someone sends you a word of support"
- Option 3: "A circle has new activity" / "Weekly digest only — never daily noise."
- Bottom note in small muted text: "We will never notify you of comments unless you have approved them first."

Continue button writes choices to localStorage via `writeOnboarding()` and navigates to `/onboarding/ready`.

----

### 4. Update Account Step Navigation

In `src/routes/onboarding.account.tsx`:
- After successful signup, login, or Google OAuth → navigate to `/onboarding/notifications` instead of `/onboarding/ready`
- Guest "Continue without saving" also navigates to `/onboarding/notifications` (prefs stored in localStorage only for guests)

----

### 5. Update Ready Step to Persist Preferences

In `src/routes/onboarding.ready.tsx`:
- Read `notifications` from onboarding state
- When flushing onboarding data to DB (inside the existing `upsertOnboardingProfile` call path), also call a new server function `upsertNotificationPreferences` to persist the three boolean flags to the `notification_preferences` table
- If user is a guest (no `user`), skip the DB persist — localStorage already holds the values

----

### 6. Add Server Function for Preferences

In `src/lib/onboarding.functions.ts`:
- Add `upsertNotificationPreferences` server function (POST, auth-protected)
- Input validator: Zod schema with the three boolean fields
- Handler: upserts into `notification_preferences` on `user_id` conflict

----

### 7. Add Notification Settings to Profile Page

In `src/routes/_authenticated/profile.tsx`:
- Add a new "Notifications" section below "Your space"
- Fetch current preferences via a new `getNotificationPreferences` server function
- Display the same three toggles as on the onboarding step, synced to DB state
- Changes save immediately via `upsertNotificationPreferences`
- Uses the same calm card + Switch visual style as the onboarding step

----

### Files Changed
- **Create:** `src/routes/onboarding.notifications.tsx`
- **Create:** DB migration for `notification_preferences`
- **Edit:** `src/components/onboarding/OnboardingLayout.tsx` — extend `OnboardingState`
- **Edit:** `src/routes/onboarding.account.tsx` — redirect target
- **Edit:** `src/routes/onboarding.ready.tsx` — persist notification prefs
- **Edit:** `src/lib/onboarding.functions.ts` — add server function
- **Edit:** `src/routes/_authenticated/profile.tsx` — notification settings section