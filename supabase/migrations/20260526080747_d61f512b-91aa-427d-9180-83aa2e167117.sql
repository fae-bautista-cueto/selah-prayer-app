
-- Drop circles feature
DROP TABLE IF EXISTS public.circle_members CASCADE;
DROP TABLE IF EXISTS public.circles CASCADE;
DROP FUNCTION IF EXISTS public.add_owner_to_circle() CASCADE;
DROP FUNCTION IF EXISTS public.enforce_circle_cap() CASCADE;
DROP FUNCTION IF EXISTS public.enforce_member_cap() CASCADE;
DROP FUNCTION IF EXISTS private.is_circle_member(uuid, uuid) CASCADE;

-- Drop circle_id from prayer_requests and reset its select policy
DROP POLICY IF EXISTS "View global or circle requests" ON public.prayer_requests;
ALTER TABLE public.prayer_requests DROP COLUMN IF EXISTS circle_id;

CREATE POLICY "View visible prayer requests"
ON public.prayer_requests
FOR SELECT
TO authenticated
USING (
  status <> 'removed'::prayer_status
  AND hidden_by_reports = false
  AND pending_review = false
);
