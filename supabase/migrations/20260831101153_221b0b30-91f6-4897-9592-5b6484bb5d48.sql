CREATE TABLE public.bible_verses (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  translation text NOT NULL DEFAULT 'WEB',
  book text NOT NULL,
  book_slug text NOT NULL,
  testament text NOT NULL,
  book_order integer NOT NULL,
  chapter integer NOT NULL,
  verse integer NOT NULL,
  text text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT bible_verses_testament_check CHECK (testament IN ('OT','NT')),
  CONSTRAINT bible_verses_unique UNIQUE (translation, book_slug, chapter, verse)
);

CREATE INDEX bible_verses_lookup ON public.bible_verses (translation, book_slug, chapter, verse);
CREATE INDEX bible_verses_text_fts ON public.bible_verses USING gin (to_tsvector('english', text));

GRANT SELECT ON public.bible_verses TO anon;
GRANT SELECT ON public.bible_verses TO authenticated;
GRANT ALL ON public.bible_verses TO service_role;

ALTER TABLE public.bible_verses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "bible verses readable by everyone"
  ON public.bible_verses FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE TABLE public.verse_context (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  verse_id uuid NOT NULL REFERENCES public.bible_verses(id) ON DELETE CASCADE,
  end_verse_id uuid REFERENCES public.bible_verses(id) ON DELETE SET NULL,
  reference text NOT NULL,
  who_wrote_it text NOT NULL,
  who_it_was_written_to text NOT NULL,
  what_it_means text NOT NULL,
  scholarship_note text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT verse_context_verse_unique UNIQUE (verse_id)
);

CREATE INDEX verse_context_reference ON public.verse_context (lower(reference));

GRANT SELECT ON public.verse_context TO anon;
GRANT SELECT ON public.verse_context TO authenticated;
GRANT ALL ON public.verse_context TO service_role;

ALTER TABLE public.verse_context ENABLE ROW LEVEL SECURITY;

CREATE POLICY "verse context readable by everyone"
  ON public.verse_context FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE TRIGGER trg_touch_verse_context
  BEFORE UPDATE ON public.verse_context
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

INSERT INTO public.bible_verses (translation, book, book_slug, testament, book_order, chapter, verse, text) VALUES
  ('WEB','Psalms','psalms','OT',19,34,18,'Yahweh is near to those who have a broken heart, and saves those who have a crushed spirit.'),
  ('WEB','Philippians','philippians','NT',50,4,6,'In nothing be anxious, but in everything, by prayer and petition with thanksgiving, let your requests be made known to God.'),
  ('WEB','Philippians','philippians','NT',50,4,7,'And the peace of God, which surpasses all understanding, will guard your hearts and your thoughts in Christ Jesus.'),
  ('WEB','Matthew','matthew','NT',40,6,34,'Therefore don''t be anxious for tomorrow, for tomorrow will be anxious for itself. Each day''s own evil is sufficient.');

INSERT INTO public.verse_context (verse_id, end_verse_id, reference, who_wrote_it, who_it_was_written_to, what_it_means, scholarship_note)
SELECT
  (SELECT id FROM public.bible_verses WHERE book_slug='psalms' AND chapter=34 AND verse=18),
  NULL,
  'Psalm 34:18',
  'The author is anonymous. The superscription attributing the psalm to David during his flight from Achish of Gath is a later editorial addition, a common feature of the Psalter; most scholars treat it as an interpretive heading rather than evidence of authorship. The poem is an acrostic following the Hebrew alphabet, a form associated with scribal and wisdom circles, and is generally dated to the monarchic period at the earliest, with editing into the post-exilic period when the Psalter was collected.',
  'The setting is communal worship in Israel, most plausibly the Second Temple community. The psalm addresses a congregation that included the poor, the socially powerless and those described as crushed or afflicted, people whose situation was precarious under imperial rule and local hierarchies. Such worshipers needed assurance that their standing before God did not depend on status or prosperity.',
  'Within the psalm, this line belongs to a thanksgiving-and-instruction sequence: the speaker recounts rescue, then teaches the assembly what that rescue implies about God. The Hebrew terms rendered "broken heart" and "crushed spirit" describe social and physical affliction rather than an interior emotional state in the modern sense. To say God is "near" is temple language: it locates the afflicted, not the powerful, as those to whom the deity is present.',
  'Dating is debated; proposals range from the late monarchy to the post-exilic period, largely on the basis of the acrostic form and its placement in the collection.'
UNION ALL
SELECT
  (SELECT id FROM public.bible_verses WHERE book_slug='philippians' AND chapter=4 AND verse=6),
  (SELECT id FROM public.bible_verses WHERE book_slug='philippians' AND chapter=4 AND verse=7),
  'Philippians 4:6-7',
  'Paul of Tarsus, writing while in custody, with Timothy named as co-sender. Philippians is one of the seven letters accepted as genuinely Pauline across the scholarly spectrum. It is usually dated to the mid-50s to early 60s CE. The place of imprisonment is disputed: Rome (the traditional view), Ephesus, or Caesarea.',
  'A small congregation in Philippi, a Roman colony in Macedonia settled with army veterans and governed by Roman law and civic honour culture. The group was largely Gentile, had supported Paul financially more than once, and was facing social pressure from its neighbours as well as internal disagreement. They also had reason to fear for Paul''s survival in custody.',
  'The passage sits in the letter''s closing exhortations, after Paul urges the community to hold together and before he thanks them for their gift. In its original setting it is instruction to a pressured group about how to conduct itself: bring petitions to God rather than being consumed by the situation. The word rendered "peace" carries civic overtones in a Roman colony, where peace was something the empire claimed to provide; the term translated "guard" is military. The image is of a garrison stationed around the community.',
  'The imprisonment location remains genuinely open; Rome and Ephesus are the main positions, and the letter''s date shifts with that choice.'
UNION ALL
SELECT
  (SELECT id FROM public.bible_verses WHERE book_slug='matthew' AND chapter=6 AND verse=34),
  NULL,
  'Matthew 6:34',
  'The gospel is formally anonymous; the attribution to the tax collector Matthew comes from second-century church tradition and is not held by most critical scholars. It was composed in Greek, probably between about 80 and 90 CE, by an author who drew on the Gospel of Mark and on a shared sayings source (commonly labelled Q) also used by Luke. Syria, and Antioch in particular, is the most frequently proposed place of composition.',
  'A mixed community of Jewish and Gentile followers of Jesus, writing after the destruction of the Jerusalem temple in 70 CE and in tension with other Jewish groups over how the Law should be observed. Most members were of modest means, dependent on daily wages or subsistence agriculture, for whom food and clothing were real uncertainties rather than abstractions.',
  'The verse closes a unit in the Sermon on the Mount about anxiety over food, drink and clothing, addressed to people whose survival depended on the coming day''s work. The Greek verb translated "be anxious" refers to being pulled apart by practical worry. The saying limits the horizon of concern to a single day; it belongs to the sermon''s wider argument that the community should order its life around the kingdom of God rather than around securing provision.',
  NULL;