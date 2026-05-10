
-- Enums
CREATE TYPE public.app_role AS ENUM ('admin', 'user');
CREATE TYPE public.journal_kind AS ENUM ('reflection', 'saved_verse', 'answered_prayer');
CREATE TYPE public.circle_role AS ENUM ('owner', 'member');

-- Profiles
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own profile" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- Auto-create profile trigger
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)));
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- User roles
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role app_role NOT NULL,
  UNIQUE (user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
CREATE POLICY "Users view own roles" ON public.user_roles FOR SELECT USING (auth.uid() = user_id);

-- Sessions (AI guidance results)
CREATE TABLE public.sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  input_text TEXT NOT NULL,
  category TEXT,
  scripture_ref TEXT NOT NULL,
  scripture_text TEXT NOT NULL,
  context TEXT NOT NULL,
  understanding TEXT NOT NULL,
  application TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own sessions" ON public.sessions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own sessions" ON public.sessions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own sessions" ON public.sessions FOR DELETE USING (auth.uid() = user_id);

-- Circles
CREATE TABLE public.circles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.circles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.circle_members (
  circle_id UUID NOT NULL REFERENCES public.circles(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role circle_role NOT NULL DEFAULT 'member',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (circle_id, user_id)
);
ALTER TABLE public.circle_members ENABLE ROW LEVEL SECURITY;

-- Helper: is user a member of a circle?
CREATE OR REPLACE FUNCTION public.is_circle_member(_circle_id UUID, _user_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.circle_members WHERE circle_id = _circle_id AND user_id = _user_id)
$$;

CREATE POLICY "Members view their circles" ON public.circles FOR SELECT
  USING (public.is_circle_member(id, auth.uid()));
CREATE POLICY "Users create circles" ON public.circles FOR INSERT
  WITH CHECK (auth.uid() = owner_id);
CREATE POLICY "Owner updates circle" ON public.circles FOR UPDATE
  USING (auth.uid() = owner_id);
CREATE POLICY "Owner deletes circle" ON public.circles FOR DELETE
  USING (auth.uid() = owner_id);

CREATE POLICY "Members view circle members" ON public.circle_members FOR SELECT
  USING (public.is_circle_member(circle_id, auth.uid()));
CREATE POLICY "Users join circles (self)" ON public.circle_members FOR INSERT
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users leave circles (self)" ON public.circle_members FOR DELETE
  USING (auth.uid() = user_id);

-- Auto-add owner to circle on creation
CREATE OR REPLACE FUNCTION public.add_owner_to_circle()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.circle_members (circle_id, user_id, role)
  VALUES (NEW.id, NEW.owner_id, 'owner');
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_circle_created AFTER INSERT ON public.circles
FOR EACH ROW EXECUTE FUNCTION public.add_owner_to_circle();

-- Prayer requests
CREATE TABLE public.prayer_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  category TEXT,
  anonymous BOOLEAN NOT NULL DEFAULT false,
  circle_id UUID REFERENCES public.circles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.prayer_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "View global or circle requests" ON public.prayer_requests FOR SELECT
  USING (
    auth.uid() IS NOT NULL AND (
      circle_id IS NULL OR public.is_circle_member(circle_id, auth.uid())
    )
  );
CREATE POLICY "Users create own requests" ON public.prayer_requests FOR INSERT
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own requests" ON public.prayer_requests FOR DELETE
  USING (auth.uid() = user_id);

-- Prayers offered (private; tracks who prayed for what)
CREATE TABLE public.prayers_offered (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.prayer_requests(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (request_id, user_id)
);
ALTER TABLE public.prayers_offered ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users see own prayers offered" ON public.prayers_offered FOR SELECT
  USING (auth.uid() = user_id);
CREATE POLICY "Users record own prayers" ON public.prayers_offered FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Journal entries (private)
CREATE TABLE public.journal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id UUID REFERENCES public.sessions(id) ON DELETE SET NULL,
  kind journal_kind NOT NULL DEFAULT 'reflection',
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.journal_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own journal" ON public.journal_entries FOR SELECT
  USING (auth.uid() = user_id);
CREATE POLICY "Users insert own journal" ON public.journal_entries FOR INSERT
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own journal" ON public.journal_entries FOR UPDATE
  USING (auth.uid() = user_id);
CREATE POLICY "Users delete own journal" ON public.journal_entries FOR DELETE
  USING (auth.uid() = user_id);
