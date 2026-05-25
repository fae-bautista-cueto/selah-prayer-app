
CREATE TABLE public.notification_preferences (
  user_id UUID NOT NULL PRIMARY KEY,
  notify_prayer_commitment BOOLEAN NOT NULL DEFAULT true,
  notify_encouragement BOOLEAN NOT NULL DEFAULT true,
  notify_circle_activity BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own notif prefs select" ON public.notification_preferences
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "own notif prefs insert" ON public.notification_preferences
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own notif prefs update" ON public.notification_preferences
  FOR UPDATE USING (auth.uid() = user_id);

CREATE TRIGGER notif_prefs_touch
  BEFORE UPDATE ON public.notification_preferences
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
