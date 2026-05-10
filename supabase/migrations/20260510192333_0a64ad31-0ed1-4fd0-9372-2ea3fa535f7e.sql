
ALTER TABLE public.sessions ADD COLUMN IF NOT EXISTS prayer text NOT NULL DEFAULT '';
ALTER TABLE public.prayer_requests ADD COLUMN IF NOT EXISTS lat double precision;
ALTER TABLE public.prayer_requests ADD COLUMN IF NOT EXISTS lng double precision;
