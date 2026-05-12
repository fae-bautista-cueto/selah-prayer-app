# Fix: "Couldn't create circle: new row violates RLS policy"

## Diagnosis

`createCircle` server fn correctly sets `owner_id: context.userId` and the policy is `WITH CHECK (auth.uid() = owner_id)` — same pattern as `journal_entries` (which works in this DB). So when the insert reaches Postgres with a properly forwarded JWT, RLS passes.

The failure means PostgREST evaluated `auth.uid()` to `NULL` for that request, which happens when the bearer token isn't actually attached on the per-request fetch from `context.supabase`. Two contributing factors:

1. **Risky pattern in the auth middleware client.** It relies on `global.headers.Authorization` being preserved on every PostgREST call. Supabase-js can drop/override this depending on internal session state. Other tables happen to work because their inserts often run right after a session restore; circle creation can fire while supabase-js is mid token refresh, producing the anon-role insert that fails RLS.
2. **`TO public` policy.** It works in principle, but explicitly scoping to `authenticated` is the standard guard and produces a clearer 401 instead of a confusing RLS message when there's no session.

## Fix

### A. Make the create path RLS-safe regardless of header forwarding

Update `src/lib/circles.functions.ts`:

- Keep `requireSupabaseAuth` middleware (we still need a verified user id).
- Switch the insert to `supabaseAdmin` from `@/integrations/supabase/client.server` for the `circles` insert only. We already trust `context.userId` (middleware verified the JWT). `supabaseAdmin` bypasses RLS, so `owner_id = context.userId` is the source of truth.
- Reads stay on `context.supabase` so SELECT-side RLS continues to enforce membership.

This eliminates the "anon role at insert time" failure mode entirely while keeping the security boundary at the validated middleware.

### B. Tighten the policies (defensive, optional but recommended)

Migration to drop and recreate the four `circles` policies with `TO authenticated`. No behavior change for legitimate users; produces clearer errors for unauthenticated calls.

### C. Surface trigger errors clearly

`enforce_circle_cap` raises specific messages (3-circle cap, account limited). Make `createCircle` re-throw the Postgres error message verbatim so users see the real reason instead of a generic string.

## Files

- Edit `src/lib/circles.functions.ts` (use admin client for the insert, better error message).
- New migration: re-scope circles RLS policies to `authenticated`.

## Out of scope

- No schema changes to `circles`, `circle_members`, or triggers.
- No changes to other server functions; they continue using `context.supabase`.

Approve and I'll implement.
