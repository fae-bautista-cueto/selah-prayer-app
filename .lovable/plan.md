## Problem

The Home form still surfaces "Couldn't reach the guidance service" when the user clicks Continue. The most recent worker log (preview) shows two issues with the previous attempt:

```
[error] [generateGuidance] AI call failed: No object generated: response did not match schema.
[warn]  AI SDK Warning (lovable.chat / google/gemini-2.5-flash):
        The feature "responseFormat" is not supported.
        JSON response format schema is only supported with structuredOutputs
```

So even after switching to `google/gemini-2.5-flash`, the AI SDK is still attaching a JSON response_format schema (likely from a stale bundle / cached worker), and Gemini's free response sometimes contains prose around the JSON, which `parseGuidance` then fails to read. The toast then maps every failure to a single generic message, so the user never sees what really went wrong.

## Fix

Make `generateGuidance` resilient and informative.

1. **Switch model** to `openai/gpt-5-mini` for this call. It honors plain-text JSON instructions reliably through the Lovable AI Gateway and avoids Gemini's `responseFormat` warning entirely. Keep `temperature: 0.35`.
2. **Harden `parseGuidance`** so it:
   - Strips ```` ```json ```` / ```` ``` ```` code fences before extraction.
   - Falls back to a greedy `{ ... }` match.
   - Returns a typed result; on parse failure, throws an error tagged `PARSE_FAILED` with the first 200 chars of the raw response (logged server-side, not surfaced to user).
3. **Retry once** on `PARSE_FAILED` with a stricter "JSON ONLY, no prose, no code fences" reminder appended to the system prompt.
4. **Surface real failure context**: when the final error is not 429 / 402, throw `"Guidance failed: <short reason>"` instead of the generic message, so the toast tells the user something actionable (e.g. "Guidance failed: model returned no JSON"). 429 and 402 keep their friendly copy.
5. **Keep a deterministic safety net**: if both attempts fail, return a minimal hand-written guidance object (generic scripture + soft prayer) instead of throwing, so the Truth → Prayer flow never deadends. Persist that session normally and navigate to `/truth/:sessionId`. Log the original error server-side.

No DB changes. No UI changes. No design changes.

## Files

- `src/lib/guidance.functions.ts` — model swap, hardened parser, retry + fallback, better error messages.

## Verification

1. Open `/`, type "I'm anxious about an interview tomorrow", click Continue.
2. Expect navigation to `/truth/:sessionId` with all five fields rendered.
3. Re-check `server-function-logs` (preview) — no more `responseFormat is not supported` warnings; on success only a `200`.
4. Force a parse failure by temporarily mocking the model to return `"hello"` — confirm the user lands on a session populated by the deterministic fallback and the worker log records `[generateGuidance] PARSE_FAILED preview=...`.