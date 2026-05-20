# Contrast Fix Plan

## Problem

The app still has multiple selected, active, pressed, and CTA states using white text on light or mid-tone backgrounds. The earlier audit checked a few endpoints, but it did not remove the repeated risky pattern across the UI.

## What I will change

1. Add shared high-contrast UI utilities in `src/styles.css`:
   - A dark solid CTA style for important buttons.
   - A selected-pill style for toggles/chips.
   - Safe hover, active, focus, and disabled behavior.

2. Replace unsafe active/selected states across the app:
   - Onboarding option pills and cards.
   - Truth emotion chips and action buttons.
   - Prayer Map filter chips, category badges, retry/share buttons.
   - Journal create/save buttons and selected mood/tag controls.
   - Circles, Profile, SoftSignupModal, Auth, and password reset CTAs.
   - Bottom nav and desktop sidebar active states.

3. Remove hard-coded white text where it can fail:
   - Replace `text-white`, `color: "#fff"`, and repeated `text-primary-foreground` on gradients with token-based readable foreground/background pairs.
   - Keep white only where the background is guaranteed dark enough, otherwise use dark text on a light/solid selected surface.

4. Audit interaction states, not just default states:
   - Default
   - Hover
   - Focus-visible
   - Active/pressed
   - Selected
   - Disabled/loading

5. Verify on the current onboarding page and spot-check key flows:
   - Onboarding carrying/background/engage selections.
   - Truth search/chips/buttons.
   - Prayer Map filters/buttons.
   - Journal modal controls.
   - Bottom navigation.

## Technical approach

- Prefer semantic tokens already defined in `src/styles.css`.
- Standardize important CTAs to `bg-foreground text-background` for guaranteed contrast on the cream app background.
- Standardize selected chips to `bg-foreground text-background` or `bg-primary text-primary-foreground` only where contrast is safe.
- Avoid opacity-only disabled states that make text too faint; use clearer disabled backgrounds/text colors.

## Success criteria

- No visible white-on-light text in clicked, selected, hover, focus, active, or disabled states.
- No hard-coded `#fff` category chip text.
- Shared styles prevent the same regression from returning in new pages.