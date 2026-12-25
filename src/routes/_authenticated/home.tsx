import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Bell,
  Bookmark,
  BookMarked,
  Globe2,
  Home,
  Search,
  Settings,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useAppLanguage } from "@/hooks/use-app-language";
import { useNotifications } from "@/hooks/use-notifications";
import { supabase } from "@/integrations/supabase/client";
import {
  getFirebaseUserProfile,
  getFirebaseUserStats,
} from "@/integrations/firebase/client";
import { getMyStats } from "@/lib/onboarding.functions";
import {
  getBibleTranslations,
  type DiscoverTranslation,
} from "@/lib/discover.functions";
import {
  readPreferredTranslation,
  useDiscoverBookmarks,
  writePreferredTranslation,
} from "@/lib/discover-bookmarks";
import {
  normalizeHomeTab,
  ProfileActivitySection,
  type HomeActivityCounts,
  type HomeActivityTab,
  type ProfileActivityTab,
} from "@/components/profile/ProfileActivitySection";
import {
  ChapterReaderDrawer,
  type ChapterReaderTarget,
} from "@/components/discover/ChapterReaderDrawer";
import { NotificationCenterSheet } from "@/components/notifications/NotificationCenterSheet";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const VALID_TABS: readonly ProfileActivityTab[] = [
  "saved",
  "prayers",
  "connections",
  "commitments",
  "encouragements",
  "bookmarks",
];

export const Route = createFileRoute("/_authenticated/home")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Home — Selah Guided Way" },
      {
        name: "description",
        content: "Your quiet space for saved Scripture, prayer commitments, and connections.",
      },
    ],
  }),
  validateSearch: (
    search: Record<string, unknown>,
  ): { tab?: HomeActivityTab; prayerId?: string } => {
    const raw = typeof search.tab === "string" ? search.tab : undefined;
    const prayerId =
      typeof search.prayerId === "string" && search.prayerId.trim()
        ? search.prayerId.trim()
        : undefined;
    const out: { tab?: HomeActivityTab; prayerId?: string } = {};
    if (raw && (VALID_TABS as readonly string[]).includes(raw)) {
      out.tab = normalizeHomeTab(raw);
    }
    if (prayerId) out.prayerId = prayerId;
    return out;
  },
  component: HomePage,
});

function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const { t } = useAppLanguage();
  const { hasUnread } = useNotifications();
  const getStats = useServerFn(getMyStats);
  const { bookmarks, hydrated: bookmarksHydrated } = useDiscoverBookmarks();

  const [notifSheetOpen, setNotifSheetOpen] = useState(false);
  const [translations, setTranslations] = useState<DiscoverTranslation[]>([]);
  const [selectedTranslation, setSelectedTranslation] = useState<string>("web");
  const [chapterTarget, setChapterTarget] = useState<ChapterReaderTarget | null>(null);
  const [activityCounts, setActivityCounts] = useState<HomeActivityCounts>({
    savedScripture: 0,
    activeCommitments: 0,
    connectionsPending: 0,
    connectionsMatched: 0,
  });

  const isFirebase = user?.provider === "firebase";
  const savedCount = bookmarksHydrated ? bookmarks.length : activityCounts.savedScripture;

  const { data: identity } = useQuery({
    queryKey: ["profile-identity", user?.id, user?.provider],
    enabled: Boolean(user?.id),
    staleTime: 60_000,
    queryFn: async () => {
      if (!user?.id) return null;
      if (isFirebase) {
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

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ["my-stats", user?.id, user?.provider],
    enabled: Boolean(user),
    queryFn: () => (isFirebase && user ? getFirebaseUserStats(user.id) : getStats()),
  });

  useEffect(() => {
    const savedPref = readPreferredTranslation();
    if (savedPref) setSelectedTranslation(savedPref);

    let cancelled = false;
    void getBibleTranslations()
      .then((res) => {
        if (cancelled || !res.ok) return;
        setTranslations(res.translations);
        const pref = readPreferredTranslation();
        const matched = pref
          ? res.translations.find((tr) => tr.id.toLowerCase() === pref)
          : undefined;
        setSelectedTranslation(matched ? matched.id : res.defaultTranslation);
      })
      .catch(() => {
        // Offline — ChapterReaderDrawer still opens cached chapters cleanly.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  function handleTranslationChange(nextTranslationId: string) {
    setSelectedTranslation(nextTranslationId);
    writePreferredTranslation(nextTranslationId);
  }

  function selectTab(tab: HomeActivityTab) {
    void navigate({ to: "/home", search: { tab }, replace: true });
  }

  const displayName =
    identity?.name ?? user?.displayName ?? user?.email?.split("@")[0] ?? null;
  const firstName = displayName ? displayName.trim().split(/\s+/)[0] : null;
  const greetingText = firstName
    ? `${t.home.greetingNamed} ${firstName}. ${t.home.whereToGo}`
    : `${t.home.greetingDefault} ${t.home.whereToGo}`;

  const connectionsTotal =
    activityCounts.connectionsPending + activityCounts.connectionsMatched;
  const connectionsMeta =
    connectionsTotal > 0
      ? [
          activityCounts.connectionsPending > 0
            ? `${activityCounts.connectionsPending} pending`
            : null,
          activityCounts.connectionsMatched > 0
            ? `${activityCounts.connectionsMatched} matched`
            : null,
        ]
          .filter(Boolean)
          .join(" · ")
      : null;

  const quickLaunchItems = [
    {
      to: "/truth" as const,
      icon: Sparkles,
      label: t.nav.truth,
      desc: t.nav.truthDesc,
      badge: null as string | null,
    },
    {
      to: "/bible" as const,
      icon: BookMarked,
      label: t.nav.bible,
      desc: t.nav.bibleDesc,
      badge: null as string | null,
    },
    {
      to: "/saved" as const,
      icon: Bookmark,
      label: t.nav.saved,
      desc: t.nav.savedDesc,
      badge: savedCount > 0 ? String(savedCount) : null,
    },
    {
      to: "/prayer-map" as const,
      icon: Globe2,
      label: t.nav.prayerMap,
      desc: t.nav.prayerMapDesc,
      badge: null as string | null,
    },
    {
      to: "/prayer-search" as const,
      icon: Search,
      label: t.nav.prayerBoard,
      desc: t.nav.prayerBoardDesc,
      badge: null as string | null,
    },
  ];

  const activeTab: HomeActivityTab = search.prayerId
    ? "prayers"
    : normalizeHomeTab(search.tab);

  return (
    <div className="min-h-screen bg-gradient-hero">
      <div className="mx-auto max-w-4xl px-4 pb-12 pt-5 sm:px-6 sm:pt-8 md:pb-20 md:pt-12 lg:px-8 space-y-8 animate-fade-in">
        {/* Top utility row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="inline-flex w-fit items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-primary">
            <Home className="h-3.5 w-3.5" aria-hidden="true" />
            {t.home.eyebrow}
          </p>

          <div className="flex items-center gap-2">
            {user && (
              <button
                type="button"
                onClick={() => setNotifSheetOpen(true)}
                aria-label={hasUnread ? "Open notifications (unread)" : "Open notifications"}
                className="relative inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-border/80 bg-card/85 px-3.5 py-2 text-xs font-medium text-foreground shadow-2xs transition hover:border-primary/40 hover:bg-secondary/60 active:scale-95"
              >
                <Bell className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>{t.profile.notifications}</span>
                {hasUnread && (
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 shrink-0 rounded-full bg-primary"
                  />
                )}
              </button>
            )}
            <Link
              to="/settings"
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-border/80 bg-card/85 px-3.5 py-2 text-xs font-medium text-muted-foreground shadow-2xs transition hover:border-primary/40 hover:bg-secondary/60 hover:text-foreground active:scale-95"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.nav.settings}</span>
            </Link>
          </div>
        </div>

        <NotificationCenterSheet
          open={notifSheetOpen}
          onClose={() => setNotifSheetOpen(false)}
        />

        {/* Warm greeting + compact quick-launch cards */}
        <section aria-label={t.home.quickLaunchLabel} className="space-y-5">
          <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-[28px] md:text-[32px] md:leading-[1.18]">
            {greetingText}
          </h1>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
            {quickLaunchItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="group selah-card flex min-h-[104px] flex-col justify-between gap-3 p-3.5 sm:p-4 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-soft active:scale-[0.99]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary transition group-hover:bg-primary group-hover:text-primary-foreground">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    {item.badge && (
                      <span className="rounded-full bg-secondary px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {item.label}
                    </p>
                    <p className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                      {item.desc}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Full My Journey stats row */}
        <section className="space-y-3" aria-label={t.home.myJourney}>
          <h2 className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            {t.home.myJourney}
          </h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
            {statsLoading ? (
              [0, 1, 2].map((i) => (
                <div key={i} className="selah-card p-3.5 text-center space-y-2">
                  <Skeleton className="h-7 w-10 mx-auto" />
                  <Skeleton className="h-2.5 w-16 mx-auto" />
                </div>
              ))
            ) : (
              <>
                <StatCard
                  value={stats?.prayersRequested ?? 0}
                  label={t.profile.prayersRequested}
                  onClick={() => selectTab("prayers")}
                  active={activeTab === "prayers"}
                />
                <StatCard
                  value={stats?.prayersAnswered ?? 0}
                  label={t.profile.markedAnswered}
                  onClick={() => selectTab("prayers")}
                />
                <StatCard
                  value={stats?.prayedForOthers ?? 0}
                  label={t.profile.iPrayedFor}
                  onClick={() => selectTab("prayers")}
                />
              </>
            )}

            <StatCard
              value={savedCount}
              label={t.home.statSavedScripture}
              onClick={() => selectTab("saved")}
              active={activeTab === "saved"}
            />
            <StatCard
              value={activityCounts.activeCommitments}
              label={t.home.statActiveCommitments}
              onClick={() => selectTab("prayers")}
              active={activeTab === "prayers"}
            />
            <StatCard
              value={connectionsTotal}
              label={t.home.statConnections}
              meta={connectionsMeta}
              onClick={() => selectTab("connections")}
              active={activeTab === "connections"}
              highlightDot={activityCounts.connectionsPending > 0}
            />
          </div>
        </section>

        {/* 3 clean tabs directly below stats: Saved Scripture, My Prayer List, Connections */}
        {user && (
          <ProfileActivitySection
            userId={user.id}
            isFirebase={isFirebase}
            initialTab={search.tab}
            initialPrayerId={search.prayerId}
            onTabChange={selectTab}
            onOpenChapter={setChapterTarget}
            onCountsChange={setActivityCounts}
          />
        )}
      </div>

      {/* Full Chapter Reader Dialog for Saved Scripture cards */}
      <ChapterReaderDrawer
        target={chapterTarget}
        translationId={chapterTarget?.translationId ?? selectedTranslation}
        translations={translations}
        onClose={() => setChapterTarget(null)}
        onTranslationChange={handleTranslationChange}
        backLabel={t.nav.back}
      />
    </div>
  );
}

function StatCard({
  value,
  label,
  meta,
  onClick,
  active = false,
  highlightDot = false,
}: {
  value: number;
  label: string;
  meta?: string | null;
  onClick?: () => void;
  active?: boolean;
  highlightDot?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "selah-card relative flex flex-col items-center justify-center p-3.5 text-center transition hover:border-primary/40 active:scale-[0.99]",
        active && "border-primary/40 bg-primary/[0.03]",
      )}
    >
      {highlightDot && (
        <span
          aria-hidden="true"
          className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-primary"
        />
      )}
      <p className="text-xl font-semibold tabular-nums text-foreground sm:text-2xl">
        {value}
      </p>
      <p className="mt-1 text-xs leading-snug text-muted-foreground">{label}</p>
      {meta && (
        <p className="mt-0.5 text-[10px] leading-tight text-primary/90 tabular-nums">
          {meta}
        </p>
      )}
    </button>
  );
}
