DROP POLICY IF EXISTS "approved responses publicly readable" ON public.prayer_responses;

CREATE POLICY "approved responses readable by signed-in users"
ON public.prayer_responses
FOR SELECT
TO authenticated
USING (status = 'approved'::response_status);