## Problem

The Home form posts to the `generateGuidance` server function, which throws "Couldn't reach the guidance service." Worker logs show the real cause:

> AI SDK Warning (lovable.chat / google/gemini-3-flash-preview): The feature "responseFormat" is not supported. JSON response format schema is only supported with structuredOutputs

`generateGuidance` uses `experimental_output: Output.object({ schema: GuidanceSchema })` against `google/gemini-3-flash-preview`, which rejects the JSON-schema response format. The AI SDK throws and our catch turns it into the generic message the user sees.

## Fix

Update `src/lib/guidance.functions.ts` to use a model that supports structured outputs through the Lovable AI Gateway. Switch the model from `google/gemini-3-flash-preview` to `google/gemini-2.5-flash` (balanced, supported, no preview limitations). Keep everything else (schema, prompt, persistence) identical.

Also tighten error handling so we surface a more useful message in the future:
- log the underlying error message to the worker log before mapping to a friendly string
- keep 429 / 402 special cases

No DB or UI changes. Just the one server function file.

## Files

- `src/lib/guidance.functions.ts` — change model id to `google/gemini-2.5-flash`; add `console.error` of raw error before throwing the friendly message.

## Verification

1. Reload Home, enter a sentence, click Continue.
2. Expect navigation to `/truth/:sessionId` with scripture, context, understanding, application, and prayer rendered.
3. Re-check `server-function-logs` — the `responseFormat not supported` warning should be gone.