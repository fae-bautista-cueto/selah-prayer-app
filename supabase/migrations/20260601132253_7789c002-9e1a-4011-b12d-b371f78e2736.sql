
-- 1. Allow connect request participants to delete/withdraw
CREATE POLICY "participants delete connect"
ON public.connect_requests
FOR DELETE
USING (auth.uid() = requester_id OR auth.uid() = recipient_id);

-- 2. Require authentication to submit feedback
DROP POLICY IF EXISTS "anyone submits feedback" ON public.feedback;
CREATE POLICY "authenticated submits feedback"
ON public.feedback
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() IS NOT NULL AND (user_id IS NULL OR auth.uid() = user_id));

-- 3. Prevent duplicate prayers_offered per (user, request)
DELETE FROM public.prayers_offered a
USING public.prayers_offered b
WHERE a.ctid < b.ctid
  AND a.user_id = b.user_id
  AND a.request_id = b.request_id;
ALTER TABLE public.prayers_offered
  ADD CONSTRAINT prayers_offered_user_request_unique UNIQUE (user_id, request_id);

-- 4. Set immutable search_path on touch_updated_at
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN NEW.updated_at = now(); RETURN NEW; END $function$;
