# Selah Guided Way

🔷 SELAH — LOVABLE APP MASTER PROMPT (POST-WAITLIST PRODUCT EXPERIENCE)

Build a premium, production-ready mobile-first web application for Selah.

Selah is a biblical truth and prayer support platform.

This is the authenticated product experience after users join the waitlist and sign in.

Do NOT include landing page content.

Do NOT repeat marketing explanations.

The app must feel like a quiet spiritual utility, not a social platform.

🔷 CORE PRODUCT PURPOSE

Users come to Selah in moments of need.

They should be able to:

 express what they are going through

 receive scripture (truth)

 understand it in context

 apply it gently

 receive prayer support

 reflect and return later

This is a guided flow, not a feed.

🔷 EXPERIENCE PRINCIPLE

The entire app is a single continuous loop:

Input → Truth → Context → Understanding → Prayer → Reflection

Every screen must support this flow.

Do NOT break experience into unrelated dashboards.

🔷 DESIGN SYSTEM (LOCKED FROM BRAND)

Use existing Selah landing page system exactly:

Background: #FAF8F4
Primary text: #1F2937
Secondary text: #6B7280

Primary accent: #5B6CFF
Prayer accent: #7C3AED
Truth accent: #2563EB
Journal accent: #F59E0B
Success accent: #10B981

Cards:
rgba(255,255,255,0.75)

Border:
rgba(0,0,0,0.08)

Soft glow:
rgba(91,108,255,0.15)

🔷 GLOBAL UI CONSTRAINTS (STRICT)

Layout

 mobile-first single column

 desktop optional split layout

 max width: max-w-4xl for app screens

 no dense grids

Spacing

 page padding: p-5 md:p-8

 section spacing: space-y-6 md:space-y-10

 card padding: p-5 md:p-6

Visual rules

 avoid heavy borders

 avoid stacked boxed UI

 prefer spacing separation over dividers

 minimal shadows only (shadow-sm)

🔷 NAVIGATION SYSTEM

Mobile (PRIMARY)

Bottom navigation only:

Home
Search
Prayer
Journal
Profile

Keep icons simple.

No labels overload.

Desktop (OPTIONAL)

Left sidebar:

Home
Search
Prayer
Circles
Journal
Profile

No extra items.

🔷 ENTRY EXPERIENCE (AFTER LOGIN)

User lands directly in:

HOME (NOT DASHBOARD FEED)

Home is a single input-first screen

🔷 HOME SCREEN (CORE ENTRY POINT)

Layout:

Centered vertical stack

PRIMARY ELEMENT

Large input:

Placeholder:
“What are you going through?”

Below:

quick chips:
Anxiety
Fear
Lust
Grief
Anger
Confusion

MICRO COPY

Small text:

You can be honest here.

BEHAVIOR

On submit:

 no page reload

 smooth transition to results flow

🔷 AUTH RULE (JUST-IN-TIME)

Do NOT force login before interaction.

Only trigger authentication AFTER first input submission.

🔷 AUTH SCREEN

Minimal modal or page:

Title:
Continue to your space

Options:

 Magic link (primary)

 Email + password (secondary)

No distractions.

No extra branding.

🔷 CORE FLOW (MOST IMPORTANT SYSTEM)

After input, user enters:

GUIDED RESULTS FLOW (VERTICAL SEQUENCE)

This is a single scroll experience.

No tabs.

No side navigation.

No switching views.

🔷 RESULTS FLOW STRUCTURE

1. TRUTH (SCRIPTURE)

 largest text block on screen

 clean typography

 no explanation above it

Style:
calm, centered or slightly left aligned

2. CONTEXT

Short explanation:

 who wrote it

 who it was for

 historical meaning

Keep tight.

No paragraphs longer than 3–4 lines.

3. UNDERSTANDING

Connect directly to user input:

“This speaks to what you’re going through because…”

Tone:
gentle, not preachy

4. APPLICATION

Very short guidance.

Do not command.

No bullet lists.

5. PAUSE STATE (IMPORTANT UX MOMENT)

Insert a natural break:

Text:
Take a moment to reflect.

No buttons.

No interaction.

This is a pacing tool.

6. PRAYER ACTION

Two options only:

Request prayer
Pray quietly

Buttons:

 soft

 equal weight

 no aggressive CTA styling

🔷 PRAYER SYSTEM

REQUEST PRAYER SCREEN

Simple form:

 message (pre-filled from input)

 anonymous toggle

Submit button only.

No extra fields.

POST SUBMISSION STATE

Confirmation:

Your request has been shared.

Optional secondary action:

Pray for someone else

GLOBAL PRAYER LIST (SECONDARY TAB)

Simple vertical list:

Each item:

 short request

 category label

 Pray button

NO:

 likes

 comments

 counters

 social metrics

🔷 JOURNAL (PRIVATE SPACE)

PURPOSE

Personal reflection system.

STRUCTURE

Timeline view:

Entries:

 saved verse

 reflection

 answered prayer

UI RULES

 minimal editing UI

 no complex formatting tools

 clean readable entries only

🔷 SEARCH (DEDICATED TAB)

Same input system as home but focused.

Includes:

 recent searches

 suggested struggles

Behavior:
instant results flow reuse

🔷 PROFILE

Minimal settings only:

 email

 logout

 delete account

No clutter.

🔷 CIRCLES (OPTIONAL LAYER)

Private groups:

Family
Friends
Church

Each circle:

 shared prayer requests

 simple activity list

No social feed mechanics.

🔷 EMPTY STATES

Always provide guidance.

Never leave blank UI.

Example:
Try searching for what you’re feeling right now.

🔷 ERROR STATES

Calm tone.

No technical language.

🔷 ANIMATION SYSTEM

Strict:

Allowed:

 fade up

 soft stagger

 slow opacity transitions

 hover lift (very subtle)

Timing:
0.4s–1.0s

NO:
bouncing
spinning
scale effects
heavy motion

🔷 PERFORMANCE RULES

 fast initial render

 minimal JS per route

 lazy load prayer/journal sections

🔷 ACCESSIBILITY

 semantic HTML

 keyboard navigation

 visible focus states

 readable contrast ratios

🔷 FINAL PRODUCT EXPERIENCE GOAL

The app should feel:

quiet
safe
uncluttered
intentional
emotionally supportive

User should never feel:

lost
overwhelmed
or distracted

They should simply:

type → receive truth → understand → respond → reflect

🔷 CRITICAL DESIGN INTENT

This is not:

 a social network

 a content feed

 an engagement platform

This is a guided spiritual clarity system

ASK ME QUESTIONSAND HELP ME BUILD THE FILE STRUCTURE SO NOBODY WILL GET LOST HERE

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://selah-prayer-app.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/51bd08f5-910c-4725-bc63-cfd2b56f570e).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
