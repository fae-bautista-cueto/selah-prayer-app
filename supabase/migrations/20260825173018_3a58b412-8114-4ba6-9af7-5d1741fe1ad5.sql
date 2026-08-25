-- 1. Always coarsen coordinates at write time (~1km)
CREATE OR REPLACE FUNCTION public.coarsen_prayer_location()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.lat IS NOT NULL THEN NEW.lat := round(NEW.lat::numeric, 2); END IF;
  IF NEW.lng IS NOT NULL THEN NEW.lng := round(NEW.lng::numeric, 2); END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_coarsen_prayer_location ON public.prayer_requests;
CREATE TRIGGER trg_coarsen_prayer_location
BEFORE INSERT OR UPDATE OF lat, lng ON public.prayer_requests
FOR EACH ROW EXECUTE FUNCTION public.coarsen_prayer_location();

UPDATE public.prayer_requests
SET lat = round(lat::numeric, 2), lng = round(lng::numeric, 2)
WHERE lat IS NOT NULL OR lng IS NOT NULL;

-- 2. Remove the broad policy that leaked user_id of anonymous posts
DROP POLICY IF EXISTS "View visible prayer requests" ON public.prayer_requests;

-- 3. Redacted feed view: user_id nulled for anonymous posts unless viewer is owner
CREATE OR REPLACE VIEW public.prayer_requests_feed
WITH (security_invoker = off) AS
SELECT
  pr.id,
  pr.message,
  pr.category,
  pr.anonymous,
  pr.created_at,
  pr.updated_at,
  pr.status,
  round(pr.lat::numeric, 2)::double precision AS lat,
  round(pr.lng::numeric, 2)::double precision AS lng,
  CASE WHEN pr.anonymous AND pr.user_id <> auth.uid() THEN NULL ELSE pr.user_id END AS user_id
FROM public.prayer_requests pr
WHERE pr.status <> 'removed'
  AND pr.hidden_by_reports = false
  AND pr.pending_review = false
  AND auth.uid() IS NOT NULL;

REVOKE ALL ON public.prayer_requests_feed FROM anon;
GRANT SELECT ON public.prayer_requests_feed TO authenticated;
GRANT SELECT ON public.prayer_requests_feed TO service_role;