
-- ============ ONBOARDING ============
CREATE TABLE public.onboarding_profiles (
  user_id uuid PRIMARY KEY,
  carrying text[] NOT NULL DEFAULT '{}',
  carrying_other text,
  engage text[] NOT NULL DEFAULT '{}',
  denomination text,
  intentions text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.onboarding_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own onboarding select" ON public.onboarding_profiles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "own onboarding insert" ON public.onboarding_profiles FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own onboarding update" ON public.onboarding_profiles FOR UPDATE USING (auth.uid() = user_id);

-- ============ VERSES (Truth tagging) ============
CREATE TABLE public.verses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL,
  text text NOT NULL,
  book_category text NOT NULL,
  tags text[] NOT NULL DEFAULT '{}',
  why_applies text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX verses_tags_gin ON public.verses USING GIN (tags);
ALTER TABLE public.verses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "verses readable by all" ON public.verses FOR SELECT USING (true);

-- Seed verses
INSERT INTO public.verses (reference, text, book_category, tags, why_applies) VALUES
('Philippians 4:6-7','Do not be anxious about anything, but in every situation, by prayer and petition, with thanksgiving, present your requests to God. And the peace of God, which transcends all understanding, will guard your hearts and your minds in Christ Jesus.','epistle',ARRAY['anxiety','fear'],'A direct invitation to trade anxiety for prayer.'),
('Matthew 6:34','Therefore do not worry about tomorrow, for tomorrow will worry about itself. Each day has enough trouble of its own.','gospel',ARRAY['anxiety','fear'],'Jesus reframes worry as borrowing trouble.'),
('Psalm 34:18','The Lord is near to the brokenhearted and saves those who are crushed in spirit.','psalm',ARRAY['anxiety','grief','loneliness','loss'],'Nearness offered in the lowest moments.'),
('Isaiah 41:10','So do not fear, for I am with you; do not be dismayed, for I am your God. I will strengthen you and help you.','prophet',ARRAY['fear','anxiety','doubt'],'A promise of presence and strength.'),
('1 Peter 5:7','Cast all your anxiety on him because he cares for you.','epistle',ARRAY['anxiety','burnout'],'You can hand it over because you are cared for.'),
('Psalm 23:4','Even though I walk through the darkest valley, I will fear no evil, for you are with me.','psalm',ARRAY['fear','grief','loss'],'Companionship in the valley.'),
('John 14:27','Peace I leave with you; my peace I give you. Do not let your hearts be troubled and do not be afraid.','gospel',ARRAY['fear','anxiety'],'A peace different from the world''s.'),
('2 Timothy 1:7','For the Spirit God gave us does not make us timid, but gives us power, love and self-discipline.','epistle',ARRAY['fear','doubt','identity'],'Fear is not your inheritance.'),
('Psalm 56:3','When I am afraid, I put my trust in you.','psalm',ARRAY['fear','anxiety'],'A simple, honest sentence to pray.'),
('Joshua 1:9','Have I not commanded you? Be strong and courageous. Do not be afraid; do not be discouraged, for the Lord your God will be with you wherever you go.','ot-history',ARRAY['fear','doubt'],'Courage rooted in His presence.'),
('Psalm 147:3','He heals the brokenhearted and binds up their wounds.','psalm',ARRAY['grief','loss','loneliness'],'Healing is His ordinary work.'),
('Matthew 5:4','Blessed are those who mourn, for they will be comforted.','gospel',ARRAY['grief','loss'],'Mourning is met with comfort.'),
('Revelation 21:4','He will wipe every tear from their eyes. There will be no more death or mourning or crying or pain.','epistle',ARRAY['grief','loss'],'A glimpse of the end of grief.'),
('2 Corinthians 1:3-4','Praise be to the God and Father of our Lord Jesus Christ, the Father of compassion and the God of all comfort, who comforts us in all our troubles.','epistle',ARRAY['grief','burnout'],'Comfort is part of His character.'),
('Psalm 34:8','Taste and see that the Lord is good; blessed is the one who takes refuge in him.','psalm',ARRAY['doubt','reconnect'],'An invitation to experience, not just believe.'),
('Ephesians 4:26-27','In your anger do not sin: Do not let the sun go down while you are still angry, and do not give the devil a foothold.','epistle',ARRAY['anger'],'Anger isn''t the sin — what we do with it can be.'),
('Proverbs 15:1','A gentle answer turns away wrath, but a harsh word stirs up anger.','proverb',ARRAY['anger','relationship'],'Gentleness is power, not weakness.'),
('James 1:19-20','Everyone should be quick to listen, slow to speak and slow to become angry, because human anger does not produce the righteousness that God desires.','epistle',ARRAY['anger','relationship'],'Listen first.'),
('Psalm 4:4','Tremble and do not sin; when you are on your beds, search your hearts and be silent.','psalm',ARRAY['anger'],'Sit with it before you act on it.'),
('1 Corinthians 10:13','No temptation has overtaken you except what is common to mankind. And God is faithful; he will not let you be tempted beyond what you can bear.','epistle',ARRAY['lust','temptation'],'You are not the first; a way out is promised.'),
('James 1:14-15','Each person is tempted when they are dragged away by their own evil desire and enticed.','epistle',ARRAY['lust','temptation'],'Naming the pattern helps break it.'),
('Matthew 5:8','Blessed are the pure in heart, for they will see God.','gospel',ARRAY['lust','temptation'],'Purity is about clarity, not perfection.'),
('Romans 12:2','Do not conform to the pattern of this world, but be transformed by the renewing of your mind.','epistle',ARRAY['lust','temptation','identity'],'Mind-renewal is the long quiet work.'),
('Proverbs 3:5-6','Trust in the Lord with all your heart and lean not on your own understanding; in all your ways submit to him, and he will make your paths straight.','proverb',ARRAY['confusion','doubt'],'You don''t have to see the whole road.'),
('James 1:5','If any of you lacks wisdom, you should ask God, who gives generously to all without finding fault, and it will be given to you.','epistle',ARRAY['confusion','doubt'],'Wisdom is for the asking.'),
('Psalm 32:8','I will instruct you and teach you in the way you should go; I will counsel you with my loving eye on you.','psalm',ARRAY['confusion'],'Guidance offered with kindness.'),
('Isaiah 30:21','Whether you turn to the right or to the left, your ears will hear a voice behind you, saying, "This is the way; walk in it."','prophet',ARRAY['confusion'],'You will hear in time.'),
('Mark 9:24','I do believe; help me overcome my unbelief!','gospel',ARRAY['doubt'],'Honest doubt is welcome.'),
('John 20:27','Then he said to Thomas, "Put your finger here; see my hands. Reach out your hand and put it into my side. Stop doubting and believe."','gospel',ARRAY['doubt'],'He met Thomas''s doubt with His wounds.'),
('Hebrews 11:1','Now faith is confidence in what we hope for and assurance about what we do not see.','epistle',ARRAY['doubt'],'Faith is not certainty — it is trust.'),
('Psalm 25:16-17','Turn to me and be gracious to me, for I am lonely and afflicted. Relieve the troubles of my heart and free me from my anguish.','psalm',ARRAY['loneliness'],'A loneliness prayer in the Psalms.'),
('Hebrews 13:5','Never will I leave you; never will I forsake you.','epistle',ARRAY['loneliness','fear'],'A promise that doesn''t expire.'),
('Matthew 28:20','And surely I am with you always, to the very end of the age.','gospel',ARRAY['loneliness','fear'],'His final words on earth — a promise of company.'),
('Psalm 68:6','God sets the lonely in families.','psalm',ARRAY['loneliness'],'Belonging is His design.'),
('Matthew 11:28-30','Come to me, all you who are weary and burdened, and I will give you rest.','gospel',ARRAY['burnout','anxiety'],'An open invitation when you are tired.'),
('Isaiah 40:31','But those who hope in the Lord will renew their strength. They will soar on wings like eagles.','prophet',ARRAY['burnout'],'Renewal is His specialty.'),
('Psalm 23:1-3','The Lord is my shepherd, I lack nothing. He makes me lie down in green pastures, he leads me beside quiet waters, he refreshes my soul.','psalm',ARRAY['burnout'],'Rest is part of being led.'),
('Mark 6:31','Come with me by yourselves to a quiet place and get some rest.','gospel',ARRAY['burnout'],'Even Jesus prescribed rest.'),
('1 Peter 4:8','Above all, love each other deeply, because love covers over a multitude of sins.','epistle',ARRAY['relationship'],'Love is the long covering.'),
('Ephesians 4:32','Be kind and compassionate to one another, forgiving each other, just as in Christ God forgave you.','epistle',ARRAY['relationship','anger'],'Forgiveness flows from being forgiven.'),
('Colossians 3:13','Bear with each other and forgive one another if any of you has a grievance against someone.','epistle',ARRAY['relationship'],'Bearing with each other is daily work.'),
('1 John 3:1','See what great love the Father has lavished on us, that we should be called children of God!','epistle',ARRAY['identity','reconnect'],'Your name is Beloved.'),
('Galatians 2:20','I have been crucified with Christ and I no longer live, but Christ lives in me.','epistle',ARRAY['identity'],'A new identity, not just behavior.'),
('Psalm 139:13-14','For you created my inmost being; you knit me together in my mother''s womb. I praise you because I am fearfully and wonderfully made.','psalm',ARRAY['identity'],'You were made on purpose.'),
('Luke 15:20','But while he was still a long way off, his father saw him and was filled with compassion for him; he ran to his son.','gospel',ARRAY['reconnect','loss'],'The Father runs.'),
('Joel 2:25','I will repay you for the years the locusts have eaten.','prophet',ARRAY['loss','reconnect'],'Restoration is on His heart.'),
('Lamentations 3:22-23','Because of the Lord''s great love we are not consumed, for his compassions never fail. They are new every morning.','ot-history',ARRAY['burnout','grief','reconnect'],'Mercy resets each day.');

-- ============ PRAYER REQUESTS additions ============
DO $$ BEGIN
  CREATE TYPE public.prayer_status AS ENUM ('open','answered','removed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.prayer_requests
  ADD COLUMN IF NOT EXISTS status public.prayer_status NOT NULL DEFAULT 'open',
  ADD COLUMN IF NOT EXISTS hidden_by_reports boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pending_review boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE POLICY "Users update own requests" ON public.prayer_requests FOR UPDATE USING (auth.uid() = user_id);

-- ============ PRAYER RESPONSES (gated comments) ============
DO $$ BEGIN
  CREATE TYPE public.response_status AS ENUM ('pending','approved','declined');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE public.prayer_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL,
  responder_id uuid NOT NULL,
  status public.response_status NOT NULL DEFAULT 'pending',
  body text,
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz
);
ALTER TABLE public.prayer_responses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "responder sees own" ON public.prayer_responses FOR SELECT USING (auth.uid() = responder_id);
CREATE POLICY "poster sees responses on own requests" ON public.prayer_responses FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.prayer_requests pr WHERE pr.id = request_id AND pr.user_id = auth.uid())
);
CREATE POLICY "approved responses publicly readable" ON public.prayer_responses FOR SELECT USING (status = 'approved');
CREATE POLICY "create response self" ON public.prayer_responses FOR INSERT WITH CHECK (auth.uid() = responder_id);
CREATE POLICY "poster updates response" ON public.prayer_responses FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.prayer_requests pr WHERE pr.id = request_id AND pr.user_id = auth.uid())
);

-- ============ CONNECT REQUESTS + MESSAGES ============
DO $$ BEGIN
  CREATE TYPE public.connect_status AS ENUM ('pending','accepted','declined');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE public.connect_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid,
  requester_id uuid NOT NULL,
  recipient_id uuid NOT NULL,
  status public.connect_status NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.connect_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "see own connects" ON public.connect_requests FOR SELECT USING (
  auth.uid() = requester_id OR auth.uid() = recipient_id
);
CREATE POLICY "create connect self" ON public.connect_requests FOR INSERT WITH CHECK (auth.uid() = requester_id);
CREATE POLICY "recipient updates connect" ON public.connect_requests FOR UPDATE USING (auth.uid() = recipient_id);

CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  connect_id uuid NOT NULL,
  sender_id uuid NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "messages by participants" ON public.messages FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.connect_requests c WHERE c.id = connect_id AND c.status = 'accepted'
    AND (auth.uid() = c.requester_id OR auth.uid() = c.recipient_id))
);
CREATE POLICY "send message as participant" ON public.messages FOR INSERT WITH CHECK (
  auth.uid() = sender_id AND EXISTS (
    SELECT 1 FROM public.connect_requests c WHERE c.id = connect_id AND c.status = 'accepted'
    AND (auth.uid() = c.requester_id OR auth.uid() = c.recipient_id))
);

-- ============ REPORTS ============
CREATE TABLE public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_type text NOT NULL CHECK (subject_type IN ('prayer','comment')),
  subject_id uuid NOT NULL,
  subject_owner_id uuid,
  reporter_id uuid NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "reporter sees own" ON public.reports FOR SELECT USING (auth.uid() = reporter_id);
CREATE POLICY "anyone reports" ON public.reports FOR INSERT WITH CHECK (auth.uid() = reporter_id);

-- ============ FEEDBACK ============
CREATE TABLE public.feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  category text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;
CREATE POLICY "anyone submits feedback" ON public.feedback FOR INSERT WITH CHECK (true);
CREATE POLICY "user sees own feedback" ON public.feedback FOR SELECT USING (auth.uid() = user_id);

-- ============ USERS LIMITED ============
CREATE TABLE public.users_limited (
  user_id uuid PRIMARY KEY,
  started_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  reason text
);
ALTER TABLE public.users_limited ENABLE ROW LEVEL SECURITY;
CREATE POLICY "user sees own limit" ON public.users_limited FOR SELECT USING (auth.uid() = user_id);

-- ============ JOURNAL: drafts + updated_at ============
ALTER TABLE public.journal_entries
  ADD COLUMN IF NOT EXISTS is_draft boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS title text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- ============ CIRCLES: comments_open + member cap ============
ALTER TABLE public.circles
  ADD COLUMN IF NOT EXISTS comments_open boolean NOT NULL DEFAULT true;

-- ============ VERSES SAVED ============
CREATE TABLE public.verses_saved (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  reference text NOT NULL,
  text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, reference)
);
ALTER TABLE public.verses_saved ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own saved verses select" ON public.verses_saved FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "own saved verses insert" ON public.verses_saved FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own saved verses delete" ON public.verses_saved FOR DELETE USING (auth.uid() = user_id);

-- ============ CAP TRIGGERS ============

-- Max 3 circles per owner
CREATE OR REPLACE FUNCTION public.enforce_circle_cap()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (SELECT COUNT(*) FROM public.circles WHERE owner_id = NEW.owner_id) >= 3 THEN
    RAISE EXCEPTION 'You can create up to 3 circles. Please archive one to make room.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.users_limited WHERE user_id = NEW.owner_id AND expires_at > now()) THEN
    RAISE EXCEPTION 'Your account is in a limited state and cannot create new circles right now.';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_enforce_circle_cap ON public.circles;
CREATE TRIGGER trg_enforce_circle_cap BEFORE INSERT ON public.circles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_circle_cap();

-- Max 50 members per circle
CREATE OR REPLACE FUNCTION public.enforce_member_cap()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (SELECT COUNT(*) FROM public.circle_members WHERE circle_id = NEW.circle_id) >= 50 THEN
    RAISE EXCEPTION 'This circle is full (50 members max).';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_enforce_member_cap ON public.circle_members;
CREATE TRIGGER trg_enforce_member_cap BEFORE INSERT ON public.circle_members
  FOR EACH ROW EXECUTE FUNCTION public.enforce_member_cap();

-- Max 5 prayer requests/day, mark pending_review if limited
CREATE OR REPLACE FUNCTION public.enforce_prayer_cap()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (SELECT COUNT(*) FROM public.prayer_requests
      WHERE user_id = NEW.user_id AND created_at > now() - interval '1 day') >= 5 THEN
    RAISE EXCEPTION 'Daily limit reached (5 prayer requests per day). Try again tomorrow.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.users_limited WHERE user_id = NEW.user_id AND expires_at > now()) THEN
    NEW.pending_review := true;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_enforce_prayer_cap ON public.prayer_requests;
CREATE TRIGGER trg_enforce_prayer_cap BEFORE INSERT ON public.prayer_requests
  FOR EACH ROW EXECUTE FUNCTION public.enforce_prayer_cap();

-- Max 20 connect requests/month
CREATE OR REPLACE FUNCTION public.enforce_connect_cap()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (SELECT COUNT(*) FROM public.connect_requests
      WHERE requester_id = NEW.requester_id
      AND created_at > date_trunc('month', now())) >= 20 THEN
    RAISE EXCEPTION 'Monthly connect-request limit reached (20).';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_enforce_connect_cap ON public.connect_requests;
CREATE TRIGGER trg_enforce_connect_cap BEFORE INSERT ON public.connect_requests
  FOR EACH ROW EXECUTE FUNCTION public.enforce_connect_cap();

-- Auto-hide reported content + auto-limit user
CREATE OR REPLACE FUNCTION public.handle_report()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.subject_type = 'prayer' THEN
    UPDATE public.prayer_requests SET hidden_by_reports = true WHERE id = NEW.subject_id;
    NEW.subject_owner_id := (SELECT user_id FROM public.prayer_requests WHERE id = NEW.subject_id);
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
END $$;
DROP TRIGGER IF EXISTS trg_handle_report ON public.reports;
CREATE TRIGGER trg_handle_report BEFORE INSERT ON public.reports
  FOR EACH ROW EXECUTE FUNCTION public.handle_report();

-- Hide reported content from public RLS by replacing visibility policy
DROP POLICY IF EXISTS "View global or circle requests" ON public.prayer_requests;
CREATE POLICY "View global or circle requests" ON public.prayer_requests FOR SELECT TO authenticated USING (
  status <> 'removed'
  AND hidden_by_reports = false
  AND pending_review = false
  AND ((circle_id IS NULL) OR private.is_circle_member(circle_id, auth.uid()))
);
-- Always allow owners to see their own (even if hidden)
CREATE POLICY "Owner sees own requests" ON public.prayer_requests FOR SELECT USING (auth.uid() = user_id);

-- updated_at touch trigger for prayer_requests
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS trg_touch_pr ON public.prayer_requests;
CREATE TRIGGER trg_touch_pr BEFORE UPDATE ON public.prayer_requests
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS trg_touch_je ON public.journal_entries;
CREATE TRIGGER trg_touch_je BEFORE UPDATE ON public.journal_entries
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS trg_touch_op ON public.onboarding_profiles;
CREATE TRIGGER trg_touch_op BEFORE UPDATE ON public.onboarding_profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
