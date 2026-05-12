CREATE SCHEMA IF NOT EXISTS private;

CREATE OR REPLACE FUNCTION private.is_circle_member(_circle_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.circle_members
    WHERE circle_id = _circle_id
      AND user_id = _user_id
  )
$$;

GRANT USAGE ON SCHEMA private TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_circle_member(uuid, uuid) TO authenticated;

DROP POLICY IF EXISTS "Members view circle members" ON public.circle_members;
CREATE POLICY "Members view circle members"
ON public.circle_members
FOR SELECT
TO authenticated
USING (private.is_circle_member(circle_id, auth.uid()));

DROP POLICY IF EXISTS "Members view their circles" ON public.circles;
CREATE POLICY "Members view their circles"
ON public.circles
FOR SELECT
TO authenticated
USING (private.is_circle_member(id, auth.uid()));

DROP POLICY IF EXISTS "View global or circle requests" ON public.prayer_requests;
CREATE POLICY "View global or circle requests"
ON public.prayer_requests
FOR SELECT
TO authenticated
USING ((circle_id IS NULL) OR private.is_circle_member(circle_id, auth.uid()));

REVOKE EXECUTE ON FUNCTION public.is_circle_member(uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_circle_member(uuid, uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_circle_member(uuid, uuid) FROM authenticated;