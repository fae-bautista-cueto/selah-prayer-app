import { useEffect, useState } from "react";
import { Link, useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import {
  ArrowLeft,
  Bell,
  Bookmark,
  BookMarked,
  BookOpen,
  Compass,
  FileText,
  Globe2,
  HelpCircle,
  Home,
  Languages,
  LogIn,
  LogOut,
  Menu,
  Search,
  Settings,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getFirebaseUserProfile, listFirebaseConnections } from "@/integrations/firebase/client";
import { PWAInstallButton } from "@/components/pwa/PWAInstallButton";
import { SIGN_IN_ROUTE } from "@/lib/auth-flow";
import { useLockBodyScroll } from "@/hooks/use-lock-body-scroll";
import { useAppLanguage } from "@/hooks/use-app-language";
import { APP_LANGUAGE_OPTIONS, type Dictionary } from "@/lib/i18n";
import { listMyConnections } from "@/lib/prayer.functions";
import { useNotifications } from "@/hooks/use-notifications";
import { NotificationCenterSheet } from "@/components/notifications/NotificationCenterSheet";
import { useDiscoverBookmarks } from "@/lib/discover-bookmarks";

function useIncomingConnectionsCount(): number {
  const { user } = useAuth();
  const fetchConnections = useServerFn(listMyConnections);
  const { data } = useQuery({
    queryKey: ["my-connections", user?.id, user?.provider],
    enabled: Boolean(user?.id),
    staleTime: 30_000,
    queryFn: () =>
      user?.provider === "firebase" ? listFirebaseConnections(user.id) : fetchConnections(),
  });
  return data?.incoming.length ?? 0;
}

function useDisplayName() {
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: ["profile-identity", user?.id, user?.provider],
    enabled: Boolean(user?.id),
    staleTime: 60_000,
    queryFn: async () => {
      if (!user?.id) return null;
      if (user.provider === "firebase") {
        const fbProfile = await getFirebaseUserProfile(user.id).catch(() => null);
        return {
          name: fbProfile?.displayName || user.displayName || user.email?.split("@")[0] || null,
          avatar: fbProfile?.photoUrl || user.avatarUrl || null,
        };
      }
      const { data: row } = await supabase
        .from("profiles")
        .select("display_name, avatar_url")
        .eq("id", user.id)
        .maybeSingle();
      return {
        name: (row?.display_name as string | null) ?? (user.email?.split("@")[0] ?? null),
        avatar: (row?.avatar_url as string | null) ?? null,
      };
    },
  });
  return {
    name: user ? (data?.name ?? user.displayName ?? user.email?.split("@")[0] ?? null) : null,
    avatar: user ? (data?.avatar ?? user.avatarUrl ?? null) : null,
    email: user?.email ?? null,
  };
}

function buildNavItems(t: Dictionary) {
  return [
    {
      to: "/home",
      icon: Home,
      label: t.nav.home,
      shortLabel: t.nav.homeShort,
      desc: t.nav.homeDesc,
    },
    {
      to: "/truth",
      icon: Sparkles,
      label: t.nav.truth,
      shortLabel: t.nav.truthShort,
      desc: t.nav.truthDesc,
    },
    {
      to: "/bible",
      icon: BookMarked,
      label: t.nav.bible,
      shortLabel: t.nav.bibleShort,
      desc: t.nav.bibleDesc,
    },
    {
      to: "/saved",
      icon: Bookmark,
      label: t.nav.saved,
      shortLabel: t.nav.savedShort,
      desc: t.nav.savedDesc,
    },
    {
      to: "/prayer-map",
      icon: Globe2,
      label: t.nav.prayerMap,
      shortLabel: t.nav.prayerMapShort,
      desc: t.nav.prayerMapDesc,
    },
    {
      to: "/prayer-search",
      icon: Search,
      label: t.nav.prayerBoard,
      shortLabel: t.nav.prayerBoardShort,
      desc: t.nav.prayerBoardDesc,
    },
    {
      to: "/settings",
      icon: Settings,
      label: t.nav.settings,
      shortLabel: t.nav.settingsShort,
      desc: t.nav.settingsDesc,
    },
  ] as const;
}

function isActive(path: string, to: string) {
  return path === to || path.startsWith(`${to}/`);
}

function getSectionLabel(path: string, t: Dictionary): string {
  if (path.startsWith("/home") || path.startsWith("/profile")) return t.nav.home;
  if (path.startsWith("/truth")) return t.nav.truth;
  if (path.startsWith("/bible")) return t.nav.bible;
  if (path.startsWith("/saved")) return t.nav.saved;
  if (path.startsWith("/prayer-map")) return t.nav.prayerMap;
  if (path.startsWith("/prayer-search")) return t.nav.prayerBoard;
  if (path.startsWith("/settings")) return t.nav.settings;
  if (path.startsWith("/guidelines")) return t.nav.guidelines;
  if (path.startsWith("/privacy")) return t.nav.privacy;
  if (path.startsWith("/help")) return t.nav.help;
  return "Selah Guided Way";
}

function AppLanguageToggle({ compact = false }: { compact?: boolean }) {
  const { lang, setAppLanguage, t } = useAppLanguage();
  return (
    <div className="space-y-1.5">
      {!compact && (
        <p className="flex items-center gap-1.5 px-3 text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
          <Languages className="h-3.5 w-3.5" aria-hidden="true" />
          {t.nav.appLanguage}
        </p>
      )}
      <div
        role="group"
        aria-label={t.nav.appLanguage}
        className="grid grid-cols-3 gap-1 rounded-2xl border border-border/80 bg-card/85 p-1"
      >
        {APP_LANGUAGE_OPTIONS.map((opt) => {
          const active = lang === opt.code;
          return (
            <button
              key={opt.code}
              type="button"
              onClick={() => setAppLanguage(opt.code)}
              className={cn(
                "min-h-11 md:min-h-9 rounded-xl px-2 py-1 text-xs font-medium whitespace-nowrap transition",
                active
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground",
              )}
            >
              {compact ? opt.shortLabel : opt.nativeLabel}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function MobileTopBar() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const router = useRouter();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user, signOut } = useAuth();
  const { name, avatar } = useDisplayName();
  const incomingConnections = useIncomingConnectionsCount();
  const { bookmarks, hydrated: bookmarksHydrated } = useDiscoverBookmarks();
  const savedCount = bookmarksHydrated ? bookmarks.length : 0;
  const { hasUnread } = useNotifications();
  const { t } = useAppLanguage();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const items = buildNavItems(t);

  useLockBodyScroll(menuOpen);

  useEffect(() => {
    setMenuOpen(false);
  }, [path]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const isOnPrimaryHome = path === "/truth" || path === "/home";
  const sectionLabel = getSectionLabel(path, t);
  const first = (name ?? "").split(" ")[0] || null;

  function handleBack() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      const sameOrigin =
        !document.referrer || document.referrer.startsWith(window.location.origin);
      if (sameOrigin) {
        router.history.back();
        return;
      }
    }
    void navigate({ to: "/truth" });
  }

  async function handleSignOut() {
    setMenuOpen(false);
    await qc.cancelQueries();
    qc.clear();
    await signOut();
    void navigate({ to: SIGN_IN_ROUTE, replace: true });
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur-lg md:hidden">
        <div className="flex h-14 items-center justify-between gap-2 px-4">
          <div className="flex min-w-0 items-center gap-1">
            {!isOnPrimaryHome && (
              <button
                type="button"
                onClick={handleBack}
                aria-label={t.nav.back}
                className="-ml-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground transition hover:bg-secondary active:scale-95"
              >
                <ArrowLeft className="h-4.5 w-4.5" aria-hidden="true" />
              </button>
            )}
            <Link
              to="/truth"
              className="inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-xl px-1 text-[15px] sm:text-base font-semibold tracking-tight text-foreground"
            >
              <span className="shrink-0 whitespace-nowrap">Selah Guided Way</span>
              <span className="shrink-0 text-border" aria-hidden="true">
                /
              </span>
              <span className="truncate text-xs sm:text-sm font-medium text-muted-foreground">
                {sectionLabel}
              </span>
            </Link>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {user ? (
              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                aria-label={hasUnread ? "Open notifications (unread)" : "Open notifications"}
                className="relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border/90 bg-card text-foreground shadow-2xs transition hover:bg-secondary active:scale-95"
              >
                <Bell className="h-4 w-4 text-primary" aria-hidden="true" />
                {hasUnread && (
                  <span
                    aria-hidden="true"
                    className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-primary"
                  />
                )}
              </button>
            ) : (
              <Link
                to={SIGN_IN_ROUTE}
                className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-card px-3.5 py-2 text-xs font-medium text-foreground transition hover:bg-secondary"
              >
                <LogIn className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                <span>{t.nav.signIn}</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={menuOpen}
              className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border border-border/90 bg-card px-3.5 py-2 text-xs font-medium text-foreground shadow-2xs transition hover:bg-secondary active:scale-95"
            >
              <Menu className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span>{t.nav.menu}</span>
            </button>
          </div>
        </div>
      </header>

      <NotificationCenterSheet open={notifOpen} onClose={() => setNotifOpen(false)} />

      {/* Mobile full navigation sheet */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-[60] flex justify-end bg-foreground/35 backdrop-blur-xs md:hidden"
          onClick={() => setMenuOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Selah Guided Way navigation"
        >
          <div
            className="flex h-[100dvh] w-[min(21rem,88vw)] flex-col overflow-x-hidden bg-background shadow-2xl border-l border-border pt-[env(safe-area-inset-top)] pb-[max(1.25rem,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border/70 px-4 py-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                {user && first ? (
                  <>
                    <Avatar className="h-8 w-8 shrink-0">
                      {avatar && <AvatarImage src={avatar} alt="" />}
                      <AvatarFallback className="text-xs">
                        {first.slice(0, 1).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">{first}</p>
                      <p className="text-[11px] text-muted-foreground leading-none">Selah Guided Way</p>
                    </div>
                  </>
                ) : (
                  <span className="text-base font-semibold tracking-tight text-foreground">
                    {t.nav.navigateSelah}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-4 space-y-5">
              <AppLanguageToggle />

              <div>
                <p className="px-3 pb-2 text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                  {t.nav.spaces}
                </p>
                <ul className="space-y-1">
                  {items.map((it) => {
                    const active = isActive(path, it.to);
                    const Icon = it.icon;
                    return (
                      <li key={it.to}>
                        <Link
                          to={it.to}
                          onClick={() => setMenuOpen(false)}
                          className={cn(
                            "flex min-h-12 items-center gap-3 rounded-2xl px-3 py-2.5 transition",
                            active
                              ? "bg-primary/12 text-primary"
                              : "text-foreground hover:bg-secondary/70",
                          )}
                        >
                          <span
                            className={cn(
                              "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                              active
                                ? "bg-primary text-primary-foreground shadow-2xs"
                                : "bg-secondary/80 text-muted-foreground",
                            )}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="inline-flex items-center gap-1.5 text-sm font-semibold leading-tight">
                              <span>{it.label}</span>
                              {it.to === "/saved" && savedCount > 0 && (
                                <span className="font-mono text-xs font-medium tabular-nums text-muted-foreground">
                                  ({savedCount})
                                </span>
                              )}
                              {it.to === "/home" && incomingConnections > 0 && (
                                <span
                                  aria-label="Incoming connection requests"
                                  className="h-2 w-2 shrink-0 rounded-full bg-primary"
                                />
                              )}
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground truncate">
                              {it.desc}
                            </p>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {user && (
                <div className="border-t border-border/70 pt-4">
                  <p className="px-3 pb-2 text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                    Your Space
                  </p>
                  <ul className="space-y-1">
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setNotifOpen(true);
                        }}
                        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm text-foreground/85 hover:bg-secondary/70"
                      >
                        <span className="flex items-center gap-3">
                          <Bell className="h-4 w-4 text-muted-foreground" />
                          <span>Notifications</span>
                        </span>
                        {hasUnread && (
                          <span
                            aria-label="Unread notifications"
                            className="h-2 w-2 shrink-0 rounded-full bg-primary"
                          />
                        )}
                      </button>
                    </li>
                    <li>
                      <Link
                        to="/home"
                        search={{ tab: "connections" }}
                        onClick={() => setMenuOpen(false)}
                        className="flex min-h-11 items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm text-foreground/85 hover:bg-secondary/70"
                      >
                        <span className="flex items-center gap-3">
                          <Users className="h-4 w-4 text-muted-foreground" />
                          <span>Connections</span>
                        </span>
                        {incomingConnections > 0 && (
                          <span
                            aria-label="Pending connection requests"
                            className="h-2 w-2 shrink-0 rounded-full bg-primary"
                          />
                        )}
                      </Link>
                    </li>
                  </ul>
                </div>
              )}

              <div className="border-t border-border/70 pt-4">
                <p className="px-3 pb-2 text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                  {t.nav.more}
                </p>
                <ul className="space-y-1">
                  <li>
                    <Link
                      to="/onboarding/tour"
                      onClick={() => setMenuOpen(false)}
                      className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm text-foreground/85 hover:bg-secondary/70"
                    >
                      <Compass className="h-4 w-4 text-muted-foreground" />
                      <span>{t.nav.overview}</span>
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/guidelines"
                      onClick={() => setMenuOpen(false)}
                      className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm text-foreground/85 hover:bg-secondary/70"
                    >
                      <BookOpen className="h-4 w-4 text-muted-foreground" />
                      <span>{t.nav.guidelines}</span>
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/help"
                      onClick={() => setMenuOpen(false)}
                      className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm text-foreground/85 hover:bg-secondary/70"
                    >
                      <HelpCircle className="h-4 w-4 text-muted-foreground" />
                      <span>{t.nav.help}</span>
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/privacy"
                      onClick={() => setMenuOpen(false)}
                      className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm text-foreground/85 hover:bg-secondary/70"
                    >
                      <FileText className="h-4 w-4 text-muted-foreground" />
                      <span>{t.nav.privacy}</span>
                    </Link>
                  </li>
                </ul>
              </div>
            </div>

            <div className="border-t border-border/70 px-4 pt-3 space-y-2">
              {user ? (
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground hover:bg-secondary"
                >
                  <LogOut className="h-4 w-4" />
                  <span>{t.nav.signOut}</span>
                </button>
              ) : (
                <Link
                  to={SIGN_IN_ROUTE}
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-gradient-cta px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-soft"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{t.nav.signInOrCreate}</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function BottomNav() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const incomingConnections = useIncomingConnectionsCount();
  const { bookmarks, hydrated: bookmarksHydrated } = useDiscoverBookmarks();
  const savedCount = bookmarksHydrated ? bookmarks.length : 0;
  const { t } = useAppLanguage();
  const items = buildNavItems(t).filter((it) => it.to !== "/settings");

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 bg-gradient-to-t from-background via-background/85 to-transparent px-2 pb-[max(0.625rem,env(safe-area-inset-bottom))] pt-3 md:hidden">
      <nav aria-label="Primary navigation" className="pointer-events-auto mx-auto max-w-lg">
        <ul className="grid w-full grid-cols-6 items-center gap-0.5 rounded-full border border-border/90 bg-background/95 px-1.5 py-1.5 shadow-lg backdrop-blur-xl">
          {items.map((it) => {
            const active = isActive(path, it.to);
            const Icon = it.icon;
            const showDot = it.to === "/home" && incomingConnections > 0;
            const showSavedCount = it.to === "/saved" && savedCount > 0;
            return (
              <li key={it.to} className="min-w-0">
                <Link
                  to={it.to}
                  aria-label={showSavedCount ? `${it.label} (${savedCount})` : it.label}
                  className={cn(
                    "flex min-h-[48px] w-full flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1.5 transition-all active:scale-95",
                    active
                      ? "bg-primary text-primary-foreground shadow-soft"
                      : "text-foreground/70 hover:text-foreground",
                  )}
                >
                  <span className="relative inline-flex">
                    <Icon className="h-[18px] w-[18px] shrink-0" />
                    {showDot && (
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute -right-1 -top-0.5 h-2 w-2 rounded-full",
                          active ? "bg-primary-foreground" : "bg-primary",
                        )}
                      />
                    )}
                    {showSavedCount && (
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute -right-2 -top-1 flex h-[15px] min-w-[15px] items-center justify-center rounded-full px-1 text-[9px] font-semibold leading-none tabular-nums",
                          active
                            ? "bg-primary-foreground text-primary"
                            : "bg-primary text-primary-foreground",
                        )}
                      >
                        {savedCount > 99 ? "99+" : savedCount}
                      </span>
                    )}
                  </span>
                  <span
                    className={cn(
                      "max-w-full truncate text-[10px] tracking-tight leading-none",
                      active ? "font-semibold" : "font-medium",
                    )}
                  >
                    {it.shortLabel}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

export function DesktopSidebar() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { user } = useAuth();
  const { name, avatar, email } = useDisplayName();
  const incomingConnections = useIncomingConnectionsCount();
  const { bookmarks, hydrated: bookmarksHydrated } = useDiscoverBookmarks();
  const savedCount = bookmarksHydrated ? bookmarks.length : 0;
  const { hasUnread } = useNotifications();
  const { t } = useAppLanguage();
  const [notifOpen, setNotifOpen] = useState(false);
  const items = buildNavItems(t);
  const first = (name ?? "").split(" ")[0] || null;

  return (
    <aside className="hidden md:flex w-60 shrink-0 flex-col border-r border-border/60 px-5 py-8 sticky top-0 h-[100dvh] bg-background/75 backdrop-blur-md">
      <div className="mb-6 flex items-center justify-between gap-2 px-1">
        <Link to="/truth" className="px-2 text-lg font-semibold tracking-tight leading-snug">
          Selah Guided Way
        </Link>
        {user && (
          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            aria-label={hasUnread ? "Open notifications (unread)" : "Open notifications"}
            className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-foreground"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            {hasUnread && (
              <span
                aria-hidden="true"
                className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-primary"
              />
            )}
          </button>
        )}
      </div>
      <NotificationCenterSheet open={notifOpen} onClose={() => setNotifOpen(false)} />
      {first && (
        <Link
          to="/home"
          className="mb-6 mx-1 flex items-center gap-3 rounded-2xl px-2 py-2 hover:bg-background/60 transition"
        >
          <Avatar className="h-9 w-9">
            {avatar && <AvatarImage src={avatar} alt="" />}
            <AvatarFallback className="text-xs">{first.slice(0, 1).toUpperCase()}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground leading-none">{t.nav.hello}</p>
            <p className="text-sm font-medium truncate">{first}</p>
          </div>
        </Link>
      )}
      <ul className="space-y-1">
        {items.map((it) => {
          const active = isActive(path, it.to);
          const Icon = it.icon;
          const showDot = it.to === "/home" && incomingConnections > 0;
          const showSavedCount = it.to === "/saved" && savedCount > 0;
          return (
            <li key={it.to}>
              <Link
                to={it.to}
                className={cn(
                  "flex items-center justify-between gap-3 rounded-full px-3 py-2 text-sm font-medium transition-all",
                  active
                    ? "bg-gradient-cta text-primary-foreground shadow-soft"
                    : "text-muted-foreground hover:bg-background/60 hover:text-foreground",
                )}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{it.label}</span>
                </span>
                {showSavedCount && (
                  <span
                    className={cn(
                      "shrink-0 font-mono text-[11px] tabular-nums",
                      active ? "text-primary-foreground/85" : "text-muted-foreground",
                    )}
                  >
                    ({savedCount})
                  </span>
                )}
                {showDot && (
                  <span
                    aria-label="Incoming connection requests"
                    className={cn(
                      "h-2 w-2 shrink-0 rounded-full",
                      active ? "bg-primary-foreground" : "bg-primary",
                    )}
                  />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto space-y-3 pt-4 border-t border-border/60">
        <AppLanguageToggle compact />
        {!user && (
          <Link
            to={SIGN_IN_ROUTE}
            className="flex min-h-10 w-full items-center justify-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-xs font-medium text-foreground hover:bg-secondary"
          >
            <LogIn className="h-3.5 w-3.5 text-primary" />
            {t.nav.signIn}
          </Link>
        )}
        <PWAInstallButton variant="sidebar" />
        <div className="flex flex-wrap gap-x-3 gap-y-1 px-3 text-[11px] text-muted-foreground">
          <Link to="/guidelines" className="hover:text-foreground">
            {t.nav.guidelines}
          </Link>
          <Link to="/help" className="hover:text-foreground">
            {t.nav.help}
          </Link>
          <Link to="/privacy" className="hover:text-foreground">
            {t.nav.privacy}
          </Link>
        </div>
        {!first && email && (
          <p className="px-3 text-[11px] text-muted-foreground truncate">{email}</p>
        )}
      </div>
    </aside>
  );
}
