
-- Add 'prayer' value to journal_kind enum
ALTER TYPE public.journal_kind ADD VALUE IF NOT EXISTS 'prayer';

-- Add new columns
ALTER TABLE public.journal_entries
  ADD COLUMN IF NOT EXISTS reference text,
  ADD COLUMN IF NOT EXISTS verse_text text,
  ADD COLUMN IF NOT EXISTS mood text,
  ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}';

-- Allow empty body (so saved verses can exist without a reflection yet)
ALTER TABLE public.journal_entries ALTER COLUMN body DROP NOT NULL;

-- Mood validation via trigger (more flexible than CHECK)
CREATE OR REPLACE FUNCTION public.validate_journal_mood()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.mood IS NOT NULL AND NEW.mood NOT IN ('peaceful','anxious','grateful','hopeful','weary','joyful') THEN
    RAISE EXCEPTION 'Invalid mood: %', NEW.mood;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_validate_journal_mood ON public.journal_entries;
CREATE TRIGGER trg_validate_journal_mood
  BEFORE INSERT OR UPDATE ON public.journal_entries
  FOR EACH ROW EXECUTE FUNCTION public.validate_journal_mood();

-- Tag index for future filtering
CREATE INDEX IF NOT EXISTS idx_journal_entries_tags ON public.journal_entries USING GIN (tags);
