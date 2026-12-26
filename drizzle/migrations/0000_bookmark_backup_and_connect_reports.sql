CREATE TABLE public.scripture_bookmarks (
  user_id uuid NOT NULL,
  bookmark_id text NOT NULL CHECK (char_length(bookmark_id) BETWEEN 1 AND 128),
  data jsonb NOT NULL CHECK (pg_column_size(data) < 20000),
  saved_at timestamp with time zone NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, bookmark_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.scripture_bookmarks TO authenticated;
GRANT ALL ON public.scripture_bookmarks TO service_role;

ALTER TABLE public.scripture_bookmarks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own bookmarks select" ON public.scripture_bookmarks FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "own bookmarks insert" ON public.scripture_bookmarks FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "own bookmarks update" ON public.scripture_bookmarks FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "own bookmarks delete" ON public.scripture_bookmarks FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

ALTER TABLE public.reports DROP CONSTRAINT reports_subject_type_check;
ALTER TABLE public.reports ADD CONSTRAINT reports_subject_type_check
  CHECK (subject_type = ANY (ARRAY['prayer'::text, 'comment'::text, 'connect_request'::text]));

CREATE OR REPLACE FUNCTION public.handle_report()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_owner uuid;
BEGIN
  IF NEW.subject_type = 'prayer' THEN
    UPDATE public.prayer_requests SET hidden_by_reports = true WHERE id = NEW.subject_id;
    NEW.subject_owner_id := (SELECT user_id FROM public.prayer_requests WHERE id = NEW.subject_id);
  ELSIF NEW.subject_type = 'connect_request' THEN
    -- Only someone who is part of the connection request may report it;
    -- the report is recorded against the other person.
    SELECT CASE WHEN requester_id = NEW.reporter_id THEN recipient_id ELSE requester_id END
      INTO v_owner
      FROM public.connect_requests
      WHERE id = NEW.subject_id
        AND NEW.reporter_id IN (requester_id, recipient_id);
    IF NOT FOUND THEN
      RAISE EXCEPTION 'You can only report a connection request you are part of';
    END IF;
    -- Reporting the same request again changes nothing.
    IF EXISTS (
      SELECT 1 FROM public.reports
      WHERE subject_type = 'connect_request'
        AND subject_id = NEW.subject_id
        AND reporter_id = NEW.reporter_id
    ) THEN
      RETURN NULL;
    END IF;
    NEW.subject_owner_id := v_owner;
  END IF;
  -- auto-limit if owner has >=3 reports in last 30 days
  IF NEW.subject_owner_id IS NOT NULL AND
     (SELECT COUNT(*) FROM public.reports
      WHERE subject_owner_id = NEW.subject_owner_id
      AND created_at > now() - interval '30 days') + 1 >= 3 THEN
    INSERT INTO public.users_limited (user_id, expires_at, reason)
    VALUES (NEW.subject_owner_id, now() + interval '30 days', 'auto: 3+ reports in 30d')
    ON CONFLICT (user_id) DO UPDATE SET expires_at = EXCLUDED.expires_at, reason = EXCLUDED.reason;
  END IF;
  RETURN NEW;
END $function$;