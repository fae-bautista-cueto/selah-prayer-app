import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { SIGN_IN_ROUTE } from "@/lib/auth-flow";
import { useAuth } from "@/hooks/use-auth";
import { useState } from "react";
import { LogOut, Trash2, ChevronRight, MessageSquare, HelpCircle, FileText, Info, BookOpen, X } from "lucide-react";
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
import { getMyStats, getNotificationPreferences, upsertNotificationPreferences, type NotificationPreferences } from "@/lib/onboarding.functions";
import { submitFeedback } from "@/lib/feedback.functions";
import { ProfileIdentityCard } from "@/components/profile/ProfileIdentityCard";
import { PWAInstallButton } from "@/components/pwa/PWAInstallButton";
import { GUEST_KEY, ONBOARDED_KEY } from "@/components/onboarding/OnboardingLayout";
import { resetTrial } from "@/lib/trial";

export const Route = createFileRoute("/_authenticated/profile")({
  component: ProfilePage,
});

function ProfilePage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const getStats = useServerFn(getMyStats);
  const sendFeedback = useServerFn(submitFeedback);
  const getNotif = useServerFn(getNotificationPreferences);
  const saveNotif = useServerFn(upsertNotificationPreferences);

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

  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [fbCat, setFbCat] = useState<"bug" | "feature" | "content" | "other">("bug");
  const [fbBody, setFbBody] = useState("");
  const [fbSending, setFbSending] = useState(false);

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
    { label: "Prayers requested", value: stats?.prayersRequested ?? 0 },
    { label: "Marked answered", value: stats?.prayersAnswered ?? 0 },
    { label: "I prayed for", value: stats?.prayedForOthers ?? 0 },
  ];

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 md:px-8 py-6 sm:py-10 space-y-6 sm:space-y-8 animate-fade-in pb-12">
      <h1 className="text-2xl font-light">Profile</h1>

      {user && (
        <ProfileIdentityCard
          userId={user.id}
          email={user.email}
          provider={user.provider}
          initialDisplayName={user.displayName}
          initialAvatarUrl={user.avatarUrl}
        />
      )}

      {/* Notifications */}
      <NotificationsSection
        prefs={notif}
        loading={notifLoading}
        onToggle={async (key: keyof NotificationPreferences) => {
          if (!notif) return;
          const next: NotificationPreferences = { ...notif, [key]: !notif[key] };
          qc.setQueryData(["notif-prefs", user?.id, user?.provider], next);
          try {
            if (isFirebase && user) {
              await updateFirebaseNotifPrefs(user.id, next);
            } else {
              await saveNotif({ data: next });
            }
          } catch (e) {
            toast.error((e as Error).message);
            qc.setQueryData(["notif-prefs", user?.id, user?.provider], notif);
          }
        }}
      />

      {/* Stats */}
      <section className="space-y-3">
        <h2 className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">My Journey</h2>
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
                  <p className="text-xl sm:text-2xl font-semibold">{s.value}</p>
                  <p className="text-[11px] leading-snug text-muted-foreground mt-1">{s.label}</p>
                </div>
              ))}
        </div>
      </section>

      {/* Support */}
      <section className="space-y-3">
        <h2 className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">Support</h2>
        <ul className="selah-card divide-y divide-border overflow-hidden">
          <PWAInstallButton variant="profile-row" />
          <SupportRow icon={<MessageSquare className="h-4 w-4" />} label="Submit feedback" onClick={() => setFeedbackOpen(true)} />
          <SupportRow icon={<HelpCircle className="h-4 w-4" />} label="Help & FAQ" onClick={() => navigate({ to: "/help" })} />
          <SupportRow icon={<FileText className="h-4 w-4" />} label="Privacy & Terms" onClick={() => navigate({ to: "/privacy" })} />
          <SupportRow icon={<BookOpen className="h-4 w-4" />} label="Community Guidelines" onClick={() => navigate({ to: "/guidelines" })} />
          <SupportRow icon={<Info className="h-4 w-4" />} label="About Selah" onClick={() => toast("Selah — A quiet place for honest faith. v0.2")} />
        </ul>
      </section>

      <div className="space-y-3">
        <button onClick={handleLogout} className="w-full min-h-12 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-full bg-card border border-border text-sm font-medium hover:bg-accent">
          <LogOut className="h-4 w-4" /> Sign out
        </button>
        {!confirming ? (
          <button onClick={() => setConfirming(true)} className="w-full min-h-12 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-full text-sm font-medium text-destructive hover:bg-destructive/5">
            <Trash2 className="h-4 w-4" /> Delete account
          </button>
        ) : (
          <div className="selah-card p-4 space-y-3">
            <p className="text-sm">This permanently removes your sessions, highlights, prayer requests, and preferences.</p>
            <div className="flex gap-2">
              <button onClick={() => setConfirming(false)} className="flex-1 min-h-11 px-4 py-2 rounded-full bg-card border border-border text-sm font-medium">Cancel</button>
              <button onClick={handleDelete} disabled={deleting} className="flex-1 min-h-11 px-4 py-2 rounded-full bg-destructive text-destructive-foreground text-sm font-medium disabled:opacity-50">
                {deleting ? "…" : "Yes, delete"}
              </button>
            </div>
          </div>
        )}
      </div>

      {feedbackOpen && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-foreground/20 backdrop-blur-sm animate-fade-in" onClick={() => setFeedbackOpen(false)}>
          <div className="max-h-[88dvh] overflow-y-auto selah-card rounded-t-3xl md:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:m-3 w-full md:max-w-md space-y-3.5 animate-fade-up" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-medium">Submit feedback</h2>
              <button type="button" onClick={() => setFeedbackOpen(false)} aria-label="Close" className="-mr-1.5 flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
            <select value={fbCat} onChange={e => setFbCat(e.target.value as typeof fbCat)} className="w-full min-h-11 rounded-full border border-border bg-card px-4 py-2 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-ring">
              <option value="bug">Bug</option>
              <option value="feature">Feature request</option>
              <option value="content">Content issue</option>
              <option value="other">Other</option>
            </select>
            <textarea value={fbBody} onChange={e => setFbBody(e.target.value)} rows={4} placeholder="Tell us what's on your mind…"
              className="w-full rounded-2xl border border-border bg-background/60 p-3 text-base sm:text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring" />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setFeedbackOpen(false)} disabled={fbSending} className="min-h-11 rounded-full px-5 py-2 text-sm bg-card border border-border">Cancel</button>
              <button
                onClick={handleSendFeedback}
                disabled={fbSending || fbBody.trim().length < 3}
                className="min-h-11 rounded-full bg-gradient-cta px-5 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
              >
                {fbSending ? "Sending…" : "Send"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SupportRow({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <li>
      <button onClick={onClick} className="w-full min-h-12 flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-accent text-sm">
        <span className="flex items-center gap-3 text-foreground">{icon}{label}</span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>
    </li>
  );
}

const NOTIF_OPTIONS: Array<{ key: keyof NotificationPreferences; title: string; sub: string }> = [
  { key: "notify_prayer_commitment", title: "Someone commits to pray for me", sub: "A quiet nudge when a believer joins your prayer" },
  { key: "notify_encouragement", title: "My prayer receives encouragement", sub: "When someone sends you a word of support" },
];

function NotificationsSection({
  prefs, loading, onToggle,
}: {
  prefs: NotificationPreferences | undefined;
  loading: boolean;
  onToggle: (key: keyof NotificationPreferences) => void;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">Notifications</h2>
      <div className="space-y-3">
        {loading || !prefs
          ? [0, 1, 2].map((i) => (
              <div key={i} className="selah-card p-4 md:p-5 flex items-start gap-4">
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-1/2" />
                  <Skeleton className="h-3 w-3/4" />
                </div>
                <Skeleton className="h-5 w-9 rounded-full" />
              </div>
            ))
          : NOTIF_OPTIONS.map((o) => {
              const switchId = `notif-${o.key}`;
              return (
                <label
                  key={o.key}
                  htmlFor={switchId}
                  className="w-full cursor-pointer selah-card p-4 md:p-5 text-left flex items-start gap-4 transition-all active:scale-[0.995] hover:border-primary/30"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground">{o.title}</p>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{o.sub}</p>
                  </div>
                  <Switch
                    id={switchId}
                    checked={prefs[o.key]}
                    onCheckedChange={() => onToggle(o.key)}
                    className="mt-1 shrink-0"
                  />
                </label>
              );
            })}
      </div>
      <p className="text-xs text-muted-foreground/80 leading-relaxed pt-1">
        We will never notify you of comments unless you have approved them first.
      </p>
    </section>
  );
}
