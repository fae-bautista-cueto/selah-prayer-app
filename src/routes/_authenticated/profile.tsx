import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { SIGN_IN_ROUTE } from "@/lib/auth-flow";
import { useAuth } from "@/hooks/use-auth";
import { useEffect, useState } from "react";
import {
  Bell,
  Clock,
  LogOut,
  Moon,
  Trash2,
  ChevronRight,
  MessageSquare,
  HelpCircle,
  FileText,
  Info,
  BookOpen,
  X,
  Check,
  Languages,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  deleteFirebaseUserData,
  getFirebaseUserProfile,
  getFirebaseUserStats,
  submitFirebaseFeedback,
  updateFirebaseNotifPrefs,
} from "@/integrations/firebase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  getMyStats,
  getNotificationPreferences,
  upsertNotificationPreferences,
  type NotificationPreferences,
} from "@/lib/onboarding.functions";
import { submitFeedback } from "@/lib/feedback.functions";
import { ProfileIdentityCard } from "@/components/profile/ProfileIdentityCard";
import {
  ProfileActivitySection,
  type ProfileActivityTab,
} from "@/components/profile/ProfileActivitySection";
import { PWAInstallButton } from "@/components/pwa/PWAInstallButton";
import { GUEST_KEY, ONBOARDED_KEY } from "@/components/onboarding/OnboardingLayout";
import { resetTrial } from "@/lib/trial";
import { useLockBodyScroll } from "@/hooks/use-lock-body-scroll";
import { useAppLanguage } from "@/hooks/use-app-language";
import { APP_LANGUAGE_OPTIONS, type Dictionary } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  getBrowserNotificationSupport,
  requestBrowserNotificationPermission,
  type ExtendedNotificationSettings,
} from "@/lib/notifications";
import { useNotifications } from "@/hooks/use-notifications";
import { NotificationCenterSheet } from "@/components/notifications/NotificationCenterSheet";

const VALID_TABS: readonly ProfileActivityTab[] = [
  "commitments",
  "encouragements",
  "prayers",
  "connections",
  "bookmarks",
];

export const Route = createFileRoute("/_authenticated/profile")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { tab?: ProfileActivityTab; prayerId?: string } => {
    const raw = typeof search.tab === "string" ? search.tab : undefined;
    const prayerId =
      typeof search.prayerId === "string" && search.prayerId.trim()
        ? search.prayerId.trim()
        : undefined;
    const out: { tab?: ProfileActivityTab; prayerId?: string } = {};
    if (raw && (VALID_TABS as readonly string[]).includes(raw)) {
      out.tab = raw as ProfileActivityTab;
    }
    if (prayerId) out.prayerId = prayerId;
    return out;
  },
  component: ProfilePage,
});

function ProfilePage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const qc = useQueryClient();
  const getStats = useServerFn(getMyStats);
  const sendFeedback = useServerFn(submitFeedback);
  const getNotif = useServerFn(getNotificationPreferences);
  const saveNotif = useServerFn(upsertNotificationPreferences);
  const { lang, setAppLanguage, t } = useAppLanguage();
  const {
    hasUnread,
    settings: extSettings,
    updateSettings: updateExtSettings,
  } = useNotifications();
  const [notifSheetOpen, setNotifSheetOpen] = useState(false);

  const isFirebase = user?.provider === "firebase";

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ["my-stats", user?.id, user?.provider],
    enabled: Boolean(user),
    queryFn: () => (isFirebase && user ? getFirebaseUserStats(user.id) : getStats()),
  });
  const { data: notif, isLoading: notifLoading } = useQuery({
    queryKey: ["notif-prefs", user?.id, user?.provider],
    enabled: Boolean(user),
    queryFn: async (): Promise<NotificationPreferences> => {
      if (isFirebase && user) {
        const p = await getFirebaseUserProfile(user.id);
        return {
          notify_prayer_commitment: p?.notifyPrayerCommitment ?? true,
          notify_encouragement: p?.notifyEncouragement ?? true,
          notify_circle_activity: p?.notifyCircleActivity ?? true,
        };
      }
      return getNotif();
    },
  });

  // Keep local extended toggles aligned with backend core preferences on load
  useEffect(() => {
    if (!notif) return;
    const prayersOn = notif.notify_prayer_commitment || notif.notify_encouragement;
    const connectsOn = notif.notify_circle_activity;
    if (
      extSettings.prayersAndEncouragements !== prayersOn ||
      extSettings.connectionRequests !== connectsOn
    ) {
      updateExtSettings({
        prayersAndEncouragements: prayersOn,
        connectionRequests: connectsOn,
      });
    }
  }, [notif, extSettings.prayersAndEncouragements, extSettings.connectionRequests, updateExtSettings]);

  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [fbCat, setFbCat] = useState<"bug" | "feature" | "content" | "other">("bug");
  const [fbBody, setFbBody] = useState("");
  const [fbSending, setFbSending] = useState(false);

  useLockBodyScroll(feedbackOpen);

  async function handleLogout() {
    await qc.cancelQueries();
    qc.clear();
    await signOut();
    navigate({ to: SIGN_IN_ROUTE, replace: true });
  }

  async function handleDelete() {
    if (!user) return;
    setDeleting(true);
    try {
      if (isFirebase) {
        await deleteFirebaseUserData(user.id);
      } else {
        const results = await Promise.all([
          supabase.from("journal_entries").delete().eq("user_id", user.id),
          supabase.from("prayer_requests").delete().eq("user_id", user.id),
          supabase.from("prayers_offered").delete().eq("user_id", user.id),
          supabase.from("verse_highlights").delete().eq("user_id", user.id),
          supabase.from("sessions").delete().eq("user_id", user.id),
          supabase.from("onboarding_profiles").delete().eq("user_id", user.id),
          supabase.from("notification_preferences" as never).delete().eq("user_id", user.id),
        ]);
        const failed = results.find((r) => r.error);
        if (failed?.error) throw new Error(failed.error.message);

        // Best-effort cleanup of secondary user-scoped records so optional tables never block deletion.
        await Promise.allSettled([
          supabase.from("verses_saved" as never).delete().eq("user_id", user.id),
          supabase.from("feedback" as never).delete().eq("user_id", user.id),
          supabase.from("prayer_responses" as never).delete().eq("responder_id", user.id),
          supabase.from("connect_requests" as never).delete().eq("requester_id", user.id),
          supabase.from("profiles" as never).delete().eq("id", user.id),
        ]);
      }

      await qc.cancelQueries();
      qc.clear();
      if (typeof window !== "undefined") {
        localStorage.removeItem(ONBOARDED_KEY);
        localStorage.removeItem(GUEST_KEY);
        resetTrial();
      }
      await signOut();
      toast.success("Your data has been removed.");
      navigate({ to: "/", replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't delete account data.");
      setDeleting(false);
    }
  }

  async function handleSendFeedback() {
    if (fbBody.trim().length < 3 || fbSending) return;
    setFbSending(true);
    try {
      if (isFirebase && user) {
        await submitFirebaseFeedback(user.id, fbCat, fbBody.trim());
      } else {
        await sendFeedback({ data: { category: fbCat, body: fbBody.trim() } });
      }
      toast.success("Thank you.");
      setFeedbackOpen(false);
      setFbBody("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't send feedback.");
    } finally {
      setFbSending(false);
    }
  }

  const statItems = [
    { label: t.profile.prayersRequested, value: stats?.prayersRequested ?? 0 },
    { label: t.profile.markedAnswered, value: stats?.prayersAnswered ?? 0 },
    { label: t.profile.iPrayedFor, value: stats?.prayedForOthers ?? 0 },
  ];

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 md:px-8 py-6 sm:py-10 space-y-6 sm:space-y-8 animate-fade-in pb-12">
      <header className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-primary">
            {t.profile.eyebrow}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px] md:text-[32px] md:leading-[1.18]">
            {t.profile.heading}
          </h1>
        </div>
        {user && (
          <button
            type="button"
            onClick={() => setNotifSheetOpen(true)}
            aria-label={hasUnread ? "Open notifications (unread)" : "Open notifications"}
            className="relative inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-border bg-card px-3.5 py-2 text-xs font-medium text-foreground shadow-2xs transition hover:bg-secondary active:scale-95"
          >
            <Bell className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Notifications</span>
            {hasUnread && (
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full bg-primary"
              />
            )}
          </button>
        )}
      </header>

      <NotificationCenterSheet open={notifSheetOpen} onClose={() => setNotifSheetOpen(false)} />

      {user && (
        <ProfileIdentityCard
          userId={user.id}
          email={user.email}
          provider={user.provider}
          initialDisplayName={user.displayName}
          initialAvatarUrl={user.avatarUrl}
        />
      )}

      {user && (
        <ProfileActivitySection
          userId={user.id}
          isFirebase={isFirebase}
          initialTab={search.tab}
          initialPrayerId={search.prayerId}
          onTabChange={(tab) => {
            void navigate({ to: "/profile", search: { tab }, replace: true });
          }}
        />
      )}

      {/* App Language (English · Suomi · Tagalog) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            <Languages className="h-3.5 w-3.5" aria-hidden="true" />
            {t.profile.appLanguageSection}
          </h2>
        </div>
        <div className="selah-card p-3 sm:p-4 space-y-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {APP_LANGUAGE_OPTIONS.map((opt) => {
              const active = lang === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => {
                    setAppLanguage(opt.code);
                    toast.success(opt.nativeLabel);
                  }}
                  className={cn(
                    "flex min-h-12 items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left transition active:scale-[0.99]",
                    active
                      ? "border-primary bg-primary/10 ring-1 ring-primary/25"
                      : "border-border/80 bg-background/70 hover:border-primary/40 hover:bg-secondary/40",
                  )}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">{opt.nativeLabel}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {opt.englishLabel}
                    </p>
                  </div>
                  {active && (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="h-3 w-3" aria-hidden="true" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground px-0.5">
            {t.profile.appLanguageHint}
          </p>
        </div>
      </section>

      {/* Notifications */}
      <NotificationsSection
        settings={extSettings}
        loading={notifLoading}
        t={t}
        onUpdateSettings={async (patch) => {
          const prevExt = extSettings;
          const nextExt = updateExtSettings(patch);
          const backendPatchNeeded =
            patch.prayersAndEncouragements !== undefined ||
            patch.connectionRequests !== undefined;

          if (backendPatchNeeded && user) {
            const nextBackend: NotificationPreferences = {
              notify_prayer_commitment: nextExt.prayersAndEncouragements,
              notify_encouragement: nextExt.prayersAndEncouragements,
              notify_circle_activity: nextExt.connectionRequests,
            };
            const prevBackend = notif;
            qc.setQueryData(["notif-prefs", user.id, user.provider], nextBackend);
            try {
              if (isFirebase) {
                await updateFirebaseNotifPrefs(user.id, nextBackend);
              } else {
                await saveNotif({ data: nextBackend });
              }
            } catch (e) {
              toast.error((e as Error).message);
              updateExtSettings(prevExt);
              if (prevBackend) {
                qc.setQueryData(["notif-prefs", user.id, user.provider], prevBackend);
              }
            }
          }
        }}
      />

      {/* Stats */}
      <section className="space-y-3">
        <h2 className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
          {t.profile.myJourney}
        </h2>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {statsLoading
            ? statItems.map((s) => (
                <div key={s.label} className="selah-card p-3 sm:p-4 text-center space-y-2">
                  <Skeleton className="h-7 w-10 mx-auto" />
                  <Skeleton className="h-2.5 w-16 mx-auto" />
                </div>
              ))
            : statItems.map((s) => (
                <div key={s.label} className="selah-card p-3 sm:p-4 text-center">
                  <p className="text-xl sm:text-2xl font-semibold tabular-nums">{s.value}</p>
                  <p className="text-xs leading-snug text-muted-foreground mt-1">{s.label}</p>
                </div>
              ))}
        </div>
      </section>

      {/* Support */}
      <section className="space-y-3">
        <h2 className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
          {t.profile.support}
        </h2>
        <ul className="selah-card divide-y divide-border overflow-hidden">
          <PWAInstallButton variant="profile-row" />
          <SupportRow
            icon={<MessageSquare className="h-4 w-4" />}
            label={t.profile.submitFeedback}
            onClick={() => setFeedbackOpen(true)}
          />
          <SupportRow
            icon={<HelpCircle className="h-4 w-4" />}
            label={t.profile.helpFaq}
            onClick={() => navigate({ to: "/help" })}
          />
          <SupportRow
            icon={<FileText className="h-4 w-4" />}
            label={t.profile.privacyTerms}
            onClick={() => navigate({ to: "/privacy" })}
          />
          <SupportRow
            icon={<BookOpen className="h-4 w-4" />}
            label={t.profile.communityGuidelines}
            onClick={() => navigate({ to: "/guidelines" })}
          />
          <SupportRow
            icon={<Info className="h-4 w-4" />}
            label={t.profile.aboutSelah}
            onClick={() => toast(t.profile.aboutToast)}
          />
        </ul>
      </section>

      <div className="space-y-3">
        <button
          onClick={handleLogout}
          className="w-full min-h-12 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-full bg-card border border-border text-sm font-medium hover:bg-accent"
        >
          <LogOut className="h-4 w-4" /> {t.profile.signOut}
        </button>
        {!confirming ? (
          <button
            onClick={() => setConfirming(true)}
            className="w-full min-h-12 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-full text-sm font-medium text-destructive hover:bg-destructive/5"
          >
            <Trash2 className="h-4 w-4" /> {t.profile.deleteAccount}
          </button>
        ) : (
          <div className="selah-card p-4 space-y-3">
            <p className="text-sm">{t.profile.deleteConfirm}</p>
            <div className="flex gap-2">
              <button
                onClick={() => setConfirming(false)}
                className="flex-1 min-h-11 px-4 py-2 rounded-full bg-card border border-border text-sm font-medium"
              >
                {t.profile.cancel}
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="flex-1 min-h-11 px-4 py-2 rounded-full bg-destructive text-destructive-foreground text-sm font-medium disabled:opacity-50"
              >
                {deleting ? "…" : t.profile.yesDelete}
              </button>
            </div>
          </div>
        )}
      </div>

      {feedbackOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-foreground/35 backdrop-blur-xs"
          onClick={() => setFeedbackOpen(false)}
        >
          <div
            className="max-h-[88dvh] overflow-y-auto overscroll-contain rounded-t-3xl md:rounded-3xl border border-border/90 bg-background p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:m-3 w-full md:max-w-md space-y-3.5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-semibold">{t.profile.submitFeedback}</h2>
              <button
                type="button"
                onClick={() => setFeedbackOpen(false)}
                aria-label="Close"
                className="-mr-1.5 flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <select
              value={fbCat}
              onChange={(e) => setFbCat(e.target.value as typeof fbCat)}
              className="w-full min-h-11 rounded-full border border-border bg-card px-4 py-2 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="bug">{t.profile.feedbackBug}</option>
              <option value="feature">{t.profile.feedbackFeature}</option>
              <option value="content">{t.profile.feedbackContent}</option>
              <option value="other">{t.profile.feedbackOther}</option>
            </select>
            <textarea
              value={fbBody}
              onChange={(e) => setFbBody(e.target.value)}
              rows={4}
              placeholder={t.profile.feedbackPlaceholder}
              className="w-full rounded-2xl border border-border bg-card p-3 text-base sm:text-sm leading-relaxed resize-none focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setFeedbackOpen(false)}
                disabled={fbSending}
                className="min-h-11 rounded-full px-5 py-2 text-sm bg-card border border-border"
              >
                {t.profile.cancel}
              </button>
              <button
                onClick={handleSendFeedback}
                disabled={fbSending || fbBody.trim().length < 3}
                className="min-h-11 rounded-full bg-gradient-cta px-5 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
              >
                {fbSending ? t.profile.sending : t.profile.send}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SupportRow({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        onClick={onClick}
        className="w-full min-h-12 flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-accent text-sm"
      >
        <span className="flex items-center gap-3 text-foreground">
          {icon}
          {label}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>
    </li>
  );
}

function NotificationsSection({
  settings,
  loading,
  t,
  onUpdateSettings,
}: {
  settings: ExtendedNotificationSettings;
  loading: boolean;
  t: Dictionary;
  onUpdateSettings: (patch: Partial<ExtendedNotificationSettings>) => Promise<void> | void;
}) {
  const [pushState, setPushState] = useState<"granted" | "denied" | "default" | "unsupported">(
    "default",
  );
  const [requestingPush, setRequestingPush] = useState(false);

  useEffect(() => {
    const info = getBrowserNotificationSupport();
    setPushState(info.supported ? info.permission : "unsupported");
  }, []);

  async function handleEnableDevicePush() {
    if (requestingPush) return;
    setRequestingPush(true);
    try {
      const { status } = await requestBrowserNotificationPermission();
      setPushState(status);
      if (status === "granted") {
        toast.success("Quiet device notifications enabled.");
      } else if (status === "unsupported") {
        toast("Your browser doesn’t support web push here — in-app notifications stay active.");
      } else if (status === "denied") {
        toast("Notifications are blocked in your browser settings. In-app updates remain active.");
      }
    } finally {
      setRequestingPush(false);
    }
  }

  return (
    <section id="notifications" className="space-y-3 scroll-mt-20">
      <h2 className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
        {t.profile.notifications}
      </h2>

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="selah-card p-4 md:p-5 flex items-start gap-4">
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-1/2" />
                <Skeleton className="h-3 w-3/4" />
              </div>
              <Skeleton className="h-5 w-9 rounded-full" />
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {/* 1. Prayers & Encouragements */}
          <label
            htmlFor="notif-prayers-encouragements"
            className="w-full cursor-pointer selah-card p-4 md:p-5 text-left flex items-start gap-4 transition-all hover:border-primary/30"
          >
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground">Prayers &amp; Encouragements</p>
              <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                Know quietly when someone prays for your request or leaves a word of encouragement.
              </p>
            </div>
            <Switch
              id="notif-prayers-encouragements"
              checked={settings.prayersAndEncouragements}
              onCheckedChange={(checked) =>
                void onUpdateSettings({ prayersAndEncouragements: checked })
              }
              className="mt-1 shrink-0"
            />
          </label>

          {/* 2. Connection Requests */}
          <label
            htmlFor="notif-connection-requests"
            className="w-full cursor-pointer selah-card p-4 md:p-5 text-left flex items-start gap-4 transition-all hover:border-primary/30"
          >
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground">Connection Requests</p>
              <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                Gentle updates when someone is open to connect over a prayer or accepts your request.
              </p>
            </div>
            <Switch
              id="notif-connection-requests"
              checked={settings.connectionRequests}
              onCheckedChange={(checked) =>
                void onUpdateSettings({ connectionRequests: checked })
              }
              className="mt-1 shrink-0"
            />
          </label>

          {/* 3. Daily Selah Pause */}
          <div className="selah-card p-4 md:p-5 space-y-3 transition-all hover:border-primary/30">
            <label
              htmlFor="notif-daily-pause"
              className="w-full cursor-pointer text-left flex items-start gap-4"
            >
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground">Daily Selah Pause</p>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                  One unhurried daily invitation to open Truth Search — never streak pressure.
                </p>
              </div>
              <Switch
                id="notif-daily-pause"
                checked={settings.dailyPauseEnabled}
                onCheckedChange={(checked) =>
                  void onUpdateSettings({ dailyPauseEnabled: checked })
                }
                className="mt-1 shrink-0"
              />
            </label>

            {settings.dailyPauseEnabled && (
              <div className="border-t border-border/60 pt-3 flex flex-wrap items-center justify-between gap-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span>Preferred time</span>
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { label: "Morning", value: "08:00" },
                    { label: "Midday", value: "12:00" },
                    { label: "Evening", value: "20:00" },
                  ].map((preset) => (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => void onUpdateSettings({ dailyPauseTime: preset.value })}
                      className={cn(
                        "min-h-11 rounded-full border px-3 py-1.5 text-xs font-medium transition",
                        settings.dailyPauseTime === preset.value
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-background text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {preset.label}
                    </button>
                  ))}
                  <input
                    type="time"
                    aria-label="Daily Selah pause time"
                    value={settings.dailyPauseTime}
                    onChange={(e) =>
                      e.target.value && void onUpdateSettings({ dailyPauseTime: e.target.value })
                    }
                    className="min-h-11 rounded-full border border-border bg-background px-3 py-1.5 text-base sm:text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
              </div>
            )}
          </div>

          {/* 4. Quiet Hours */}
          <div className="selah-card p-4 md:p-5 space-y-3 transition-all hover:border-primary/30">
            <label
              htmlFor="notif-quiet-hours"
              className="w-full cursor-pointer text-left flex items-start gap-4"
            >
              <div className="flex-1 min-w-0">
                <p className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground">
                  <Moon className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>Quiet Hours</span>
                </p>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                  Hold non-urgent reminders overnight so your rest stays undisturbed until morning.
                </p>
              </div>
              <Switch
                id="notif-quiet-hours"
                checked={settings.quietHoursEnabled}
                onCheckedChange={(checked) =>
                  void onUpdateSettings({ quietHoursEnabled: checked })
                }
                className="mt-1 shrink-0"
              />
            </label>

            {settings.quietHoursEnabled && (
              <div className="border-t border-border/60 pt-3 grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs text-muted-foreground">
                  <span className="block">Begins</span>
                  <input
                    type="time"
                    aria-label="Quiet hours start time"
                    value={settings.quietHoursStart}
                    onChange={(e) =>
                      e.target.value && void onUpdateSettings({ quietHoursStart: e.target.value })
                    }
                    className="w-full min-h-11 rounded-full border border-border bg-background px-3.5 py-2 text-base sm:text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </label>
                <label className="space-y-1 text-xs text-muted-foreground">
                  <span className="block">Ends</span>
                  <input
                    type="time"
                    aria-label="Quiet hours end time"
                    value={settings.quietHoursEnd}
                    onChange={(e) =>
                      e.target.value && void onUpdateSettings({ quietHoursEnd: e.target.value })
                    }
                    className="w-full min-h-11 rounded-full border border-border bg-background px-3.5 py-2 text-base sm:text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Device / Browser Push status */}
          <div className="selah-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-sm font-medium text-foreground">Device notifications</p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {pushState === "granted"
                  ? "Enabled on this browser — in-app updates stay synced too."
                  : pushState === "denied"
                    ? "Turned off in browser settings — in-app notifications still work quietly."
                    : pushState === "unsupported"
                      ? "Web push isn’t supported in this browser; in-app notifications stay active."
                      : "Optional browser notifications when someone prays for you."}
              </p>
            </div>
            {pushState === "default" && (
              <button
                type="button"
                disabled={requestingPush}
                onClick={() => void handleEnableDevicePush()}
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-primary/10 px-4 py-2 text-xs font-medium text-primary transition hover:bg-primary/15 disabled:opacity-50"
              >
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{requestingPush ? "Checking…" : "Enable"}</span>
              </button>
            )}
          </div>
        </div>
      )}

      <p className="text-xs text-muted-foreground/80 leading-relaxed pt-1">
        {t.profile.notifFooter}
      </p>
    </section>
  );
}
