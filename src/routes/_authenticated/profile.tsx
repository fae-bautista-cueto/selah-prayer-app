import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { useState } from "react";
import { LogOut, Trash2, ChevronRight, MessageSquare, HelpCircle, FileText, Info } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { getOnboardingProfile, getMyStats, getNotificationPreferences, upsertNotificationPreferences, type NotificationPreferences } from "@/lib/onboarding.functions";
import { submitFeedback } from "@/lib/feedback.functions";
import { ONBOARDING_KEY } from "@/components/onboarding/OnboardingLayout";
import { ProfileIdentityCard } from "@/components/profile/ProfileIdentityCard";

export const Route = createFileRoute("/_authenticated/profile")({
  component: ProfilePage,
});

type EditStep = "/onboarding/carrying" | "/onboarding/engage" | "/onboarding/background" | "/onboarding/intentions";

function ProfilePage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const getProfile = useServerFn(getOnboardingProfile);
  const getStats = useServerFn(getMyStats);
  const sendFeedback = useServerFn(submitFeedback);
  const getNotif = useServerFn(getNotificationPreferences);
  const saveNotif = useServerFn(upsertNotificationPreferences);

  const { data: profile, isLoading: profileLoading } = useQuery({ queryKey: ["onboarding"], queryFn: () => getProfile() });
  const { data: stats, isLoading: statsLoading } = useQuery({ queryKey: ["my-stats"], queryFn: () => getStats() });
  const { data: notif, isLoading: notifLoading } = useQuery({ queryKey: ["notif-prefs"], queryFn: () => getNotif() });

  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [fbCat, setFbCat] = useState<"bug" | "feature" | "content" | "other">("bug");
  const [fbBody, setFbBody] = useState("");

  async function handleLogout() { await signOut(); navigate({ to: "/" }); }

  async function handleDelete() {
    setDeleting(true);
    try {
      await Promise.all([
        supabase.from("journal_entries").delete().eq("user_id", user!.id),
        supabase.from("prayer_requests").delete().eq("user_id", user!.id),
        supabase.from("sessions").delete().eq("user_id", user!.id),
        supabase.from("onboarding_profiles").delete().eq("user_id", user!.id),
      ]);
      await signOut();
      toast.success("Your data has been removed.");
      navigate({ to: "/" });
    } catch { toast.error("Couldn't delete account."); setDeleting(false); }
  }

  const sections: { key: string; label: string; values: string[] | null; step: EditStep }[] = [
    { key: "carrying", label: "What you're carrying", values: profile?.carrying ?? null, step: "/onboarding/carrying" },
    { key: "engage", label: "How you engage", values: profile?.engage ?? null, step: "/onboarding/engage" },
    { key: "denomination", label: "Faith background", values: profile?.denomination ? [profile.denomination] : null, step: "/onboarding/background" },
    { key: "intentions", label: "What you hope to find", values: profile?.intentions ?? null, step: "/onboarding/intentions" },
  ];

  function editSection(step: EditStep) {
    if (profile && typeof window !== "undefined") {
      try {
        localStorage.setItem(ONBOARDING_KEY, JSON.stringify({
          carrying: profile.carrying ?? [],
          carrying_other: profile.carrying_other ?? "",
          engage: profile.engage ?? [],
          denomination: profile.denomination ?? "",
          intentions: profile.intentions ?? [],
        }));
      } catch { /* ignore */ }
    }
    navigate({ to: step });
  }

  const statItems = [
    { label: "Prayers requested", value: stats?.prayersRequested ?? 0 },
    { label: "Marked answered", value: stats?.prayersAnswered ?? 0 },
    { label: "I prayed for", value: stats?.prayedForOthers ?? 0 },
    { label: "Verses saved", value: stats?.versesSaved ?? 0 },
    { label: "Journal entries", value: stats?.journalEntries ?? 0 },
    { label: "Circles joined", value: stats?.circlesJoined ?? 0 },
  ];

  return (
    <div className="max-w-2xl mx-auto px-5 md:px-8 py-10 space-y-8 animate-fade-in pb-32">
      <h1 className="text-2xl font-light">Profile</h1>

      {user && <ProfileIdentityCard userId={user.id} email={user.email} />}

      {/* Onboarding profile sections */}
      <section className="space-y-3">
        <h2 className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">Your space</h2>
        <div className="space-y-3">
          {profileLoading
            ? [0, 1, 2, 3].map((i) => (
                <div key={i} className="selah-card p-4 md:p-5 space-y-2">
                  <Skeleton className="h-2.5 w-1/3" />
                  <div className="flex flex-wrap gap-1.5">
                    <Skeleton className="h-6 w-16 rounded-full" />
                    <Skeleton className="h-6 w-20 rounded-full" />
                  </div>
                </div>
              ))
            : sections.map((s) => (
                <div key={s.key} className="selah-card p-4 md:p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">{s.label}</p>
                    <button onClick={() => editSection(s.step)} className="text-xs text-primary hover:underline">Edit</button>
                  </div>
                  {s.values && s.values.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {s.values.map((v) => (
                        <span key={v} className="text-xs rounded-full bg-muted px-2.5 py-1 text-foreground">{v}</span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground italic">Not set yet.</p>
                  )}
                </div>
              ))}
        </div>
      </section>

      {/* Notifications */}
      <NotificationsSection
        prefs={notif}
        loading={notifLoading}
        onToggle={async (key: keyof NotificationPreferences) => {
          if (!notif) return;
          const next: NotificationPreferences = { ...notif, [key]: !notif[key] };
          qc.setQueryData(["notif-prefs"], next);
          try { await saveNotif({ data: next }); } catch (e) { toast.error((e as Error).message); qc.setQueryData(["notif-prefs"], notif); }
        }}
      />

      {/* Stats */}
      <section className="space-y-3">
        <h2 className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">My Journey</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {statsLoading
            ? statItems.map((s) => (
                <div key={s.label} className="selah-card p-4 text-center space-y-2">
                  <Skeleton className="h-7 w-10 mx-auto" />
                  <Skeleton className="h-2.5 w-20 mx-auto" />
                </div>
              ))
            : statItems.map((s) => (
                <div key={s.label} className="selah-card p-4 text-center">
                  <p className="text-2xl font-semibold">{s.value}</p>
                  <p className="text-[11px] text-muted-foreground mt-1">{s.label}</p>
                </div>
              ))}
        </div>
      </section>

      {/* Support */}
      <section className="space-y-3">
        <h2 className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">Support</h2>
        <ul className="selah-card divide-y divide-border overflow-hidden">
          <SupportRow icon={<MessageSquare className="h-4 w-4" />} label="Submit feedback" onClick={() => setFeedbackOpen(true)} />
          <SupportRow icon={<HelpCircle className="h-4 w-4" />} label="Help & FAQ" onClick={() => navigate({ to: "/help" })} />
          <SupportRow icon={<FileText className="h-4 w-4" />} label="Privacy & Terms" onClick={() => navigate({ to: "/privacy" })} />
          <SupportRow icon={<Info className="h-4 w-4" />} label="About Selah" onClick={() => toast("Selah — A quiet place for honest faith. v0.2")} />
        </ul>
      </section>

      <div className="space-y-3">
        <button onClick={handleLogout} className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-full bg-card border border-border text-sm hover:bg-accent">
          <LogOut className="h-4 w-4" /> Sign out
        </button>
        {!confirming ? (
          <button onClick={() => setConfirming(true)} className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-full text-sm text-destructive hover:bg-destructive/5">
            <Trash2 className="h-4 w-4" /> Delete account
          </button>
        ) : (
          <div className="selah-card p-4 space-y-3">
            <p className="text-sm">This permanently removes your sessions, journal, prayer requests, and preferences.</p>
            <div className="flex gap-2">
              <button onClick={() => setConfirming(false)} className="flex-1 px-4 py-2 rounded-full bg-card border border-border text-sm">Cancel</button>
              <button onClick={handleDelete} disabled={deleting} className="flex-1 px-4 py-2 rounded-full bg-destructive text-destructive-foreground text-sm disabled:opacity-50">
                {deleting ? "…" : "Yes, delete"}
              </button>
            </div>
          </div>
        )}
      </div>

      {feedbackOpen && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-foreground/20 backdrop-blur-sm" onClick={() => setFeedbackOpen(false)}>
          <div className="selah-card p-5 m-3 w-full md:max-w-md space-y-3" onClick={e => e.stopPropagation()}>
            <h2 className="text-sm font-medium">Submit feedback</h2>
            <select value={fbCat} onChange={e => setFbCat(e.target.value as typeof fbCat)} className="w-full rounded-full border border-border bg-card px-3 py-2 text-sm">
              <option value="bug">Bug</option>
              <option value="feature">Feature request</option>
              <option value="content">Content issue</option>
              <option value="other">Other</option>
            </select>
            <textarea value={fbBody} onChange={e => setFbBody(e.target.value)} rows={4} placeholder="Tell us what's on your mind…"
              className="w-full rounded-2xl border border-border bg-background/60 p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-ring" />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setFeedbackOpen(false)} className="rounded-full px-4 py-2 text-sm bg-card border border-border">Cancel</button>
              <button onClick={() => sendFeedback({ data: { category: fbCat, body: fbBody.trim() } }).then(() => { toast.success("Thank you."); setFeedbackOpen(false); setFbBody(""); }).catch((e: Error) => toast.error(e.message))}
                disabled={fbBody.trim().length < 3}
                className="rounded-full bg-gradient-cta px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">
                Send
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
      <button onClick={onClick} className="w-full flex items-center justify-between gap-3 px-4 py-3 hover:bg-accent text-sm">
        <span className="flex items-center gap-3 text-foreground">{icon}{label}</span>
        <ChevronRight className="h-4 w-4 text-muted-foreground" />
      </button>
    </li>
  );
}

const NOTIF_OPTIONS: Array<{ key: keyof NotificationPreferences; title: string; sub: string }> = [
  { key: "notify_prayer_commitment", title: "Someone commits to pray for me", sub: "A quiet nudge when a believer joins your prayer" },
  { key: "notify_encouragement", title: "My prayer receives encouragement", sub: "When someone sends you a word of support" },
  { key: "notify_circle_activity", title: "A circle has new activity", sub: "Weekly digest only — never daily noise." },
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
          : NOTIF_OPTIONS.map((o) => (
              <button
                key={o.key}
                type="button"
                onClick={() => onToggle(o.key)}
                className="w-full selah-card p-4 md:p-5 text-left flex items-start gap-4 transition-all active:scale-[0.995] hover:border-primary/30"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground">{o.title}</p>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{o.sub}</p>
                </div>
                <Switch checked={prefs[o.key]} onCheckedChange={() => onToggle(o.key)} onClick={(e) => e.stopPropagation()} className="mt-1" />
              </button>
            ))}
      </div>
      <p className="text-xs text-muted-foreground/80 leading-relaxed pt-1">
        We will never notify you of comments unless you have approved them first.
      </p>
    </section>
  );
}
