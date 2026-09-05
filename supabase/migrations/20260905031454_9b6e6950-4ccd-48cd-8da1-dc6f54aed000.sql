CREATE TABLE public.verse_highlights (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  verse_id uuid NOT NULL REFERENCES public.bible_verses(id) ON DELETE CASCADE,
  color text NOT NULL DEFAULT 'amber',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (user_id, verse_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.verse_highlights TO authenticated;
GRANT ALL ON public.verse_highlights TO service_role;

ALTER TABLE public.verse_highlights ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own highlights select" ON public.verse_highlights FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own highlights insert" ON public.verse_highlights FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own highlights update" ON public.verse_highlights FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own highlights delete" ON public.verse_highlights FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE INDEX verse_highlights_user_verse_idx ON public.verse_highlights (user_id, verse_id);

CREATE TRIGGER trg_touch_verse_highlights BEFORE UPDATE ON public.verse_highlights
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();