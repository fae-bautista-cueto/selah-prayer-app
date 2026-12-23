import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Bell,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  HandHeart,
  Heart,
  MapPin,
  MessageCircleHeart,
  Send,
  Sparkles,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  cancelConnectRequest,
  decideResponse,
  listMyConnections,
  listMyPrayerActivity,
  markPrayerAnswered,
  offerPrayer,
  removeConnection,
  removePrayerOffered,
  respondToConnect,
  sendConnectionMessage,
  type ConnectionItem,
} from "@/lib/prayer.functions";
import {
  loadLocalCommitments,
  markCommitmentPrayedAgain,
  removeConnectSentId,
  removeLocalCommitment,
  unmarkPrayingId,
  type LocalCommitment,
} from "@/lib/prayer-commitments";
import { PrayersReceived } from "@/components/prayer/PrayersReceived";
import { CalmOverflowMenu, ReportContentSheet } from "@/components/prayer/PrayerActionSheets";
import { SavedBookmarksList } from "@/components/discover/SavedBookmarksList";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { useLockBodyScroll } from "@/hooks/use-lock-body-scroll";
import { submitSafetyReport, useHiddenItems } from "@/hooks/use-safety";
import { useDiscoverBookmarks } from "@/lib/discover-bookmarks";
import {
  HIDE_CONFIRMATION_COPY,
  REPORT_CONFIRMATION_COPY,
  type ReportReason,
} from "@/lib/safety";
import { cn } from "@/lib/utils";

export type ProfileActivityTab =
  | "commitments"
  | "encouragements"
  | "prayers"
  | "connections"
  | "bookmarks";

function shortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return "";
  }
}

function relativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return shortDate(iso);
}

type MergedCommitment = {
  requestId: string;
  message: string;
  category: string | null;
  locationLabel: string | null;
  status: "open" | "answered" | "removed";
  createdAt: string;
  lastPrayedAt: string;
  days: 1 | 3 | 7 | null;
  dailyReminder: boolean;
  fromServer: boolean;
};

export function ProfileActivitySection({
  userId,
  isFirebase = false,
  initialTab,
  initialPrayerId,
  onTabChange,
}: {
  userId: string;
  isFirebase?: boolean;
  initialTab?: ProfileActivityTab;
  initialPrayerId?: string;
  onTabChange?: (tab: ProfileActivityTab) => void;
}) {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<ProfileActivityTab>(initialTab ?? "commitments");
  const [encSubTab, setEncSubTab] = useState<"received" | "sent">("received");
  const [localCommitments, setLocalCommitments] = useState<Record<string, LocalCommitment>>({});
  const [expandedPrayerId, setExpandedPrayerId] = useState<string | null>(initialPrayerId ?? null);
  const [expandedPeerId, setExpandedPeerId] = useState<string | null>(null);
  const [noteTarget, setNoteTarget] = useState<ConnectionItem | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [reportConnectTarget, setReportConnectTarget] = useState<ConnectionItem | null>(null);

  const { bookmarks } = useDiscoverBookmarks();
  const { isHidden, hideItem } = useHiddenItems(userId, isFirebase);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialPrayerId) {
      setActiveTab("prayers");
      setExpandedPrayerId(initialPrayerId);
    }
  }, [initialPrayerId]);

  useEffect(() => {
    setLocalCommitments(loadLocalCommitments());
  }, []);

  const fetchActivity = useServerFn(listMyPrayerActivity);
  const fetchConnections = useServerFn(listMyConnections);
  const prayAgainFn = useServerFn(offerPrayer);
  const uncommitFn = useServerFn(removePrayerOffered);
  const decideRespFn = useServerFn(decideResponse);
  const respondConnectFn = useServerFn(respondToConnect);
  const cancelConnectFn = useServerFn(cancelConnectRequest);
  const removeConnectFn = useServerFn(removeConnection);
  const sendMsgFn = useServerFn(sendConnectionMessage);
  const markAnsweredFn = useServerFn(markPrayerAnswered);

  const activityQuery = useQuery({
    queryKey: ["my-prayer-activity", userId],
    enabled: Boolean(userId) && !isFirebase,
    queryFn: () => fetchActivity(),
    staleTime: 20_000,
  });

  const connectionsQuery = useQuery({
    queryKey: ["my-connections", userId],
    enabled: Boolean(userId) && !isFirebase,
    queryFn: () => fetchConnections(),
    staleTime: 20_000,
  });

  const prayAgainMut = useMutation({
    mutationFn: async (requestId: string) => {
      if (!isFirebase) {
        await prayAgainFn({ data: { requestId } });
      }
      return requestId;
    },
    onSuccess: (requestId) => {
      setLocalCommitments(markCommitmentPrayedAgain(requestId));
      void qc.invalidateQueries({ queryKey: ["my-prayer-activity", userId] });
      toast.success("Lifted up in prayer again.");
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const uncommitMut = useMutation({
    mutationFn: async (item: MergedCommitment) => {
      if (!isFirebase && item.fromServer) {
        await uncommitFn({ data: { requestId: item.requestId } });
      }
      return item.requestId;
    },
    onSuccess: (requestId) => {
      setLocalCommitments(removeLocalCommitment(requestId));
      unmarkPrayingId(requestId);
      void qc.invalidateQueries({ queryKey: ["my-prayer-activity", userId] });
      void qc.invalidateQueries({ queryKey: ["my-stats"] });
      toast.success("Removed from your prayer commitments.");
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const decideEncMut = useMutation({
    mutationFn: (vars: { requestId: string; responseId: string; decision: "approved" | "declined" }) =>
      decideRespFn({ data: vars }),
    onSuccess: (_, vars) => {
      void qc.invalidateQueries({ queryKey: ["my-prayer-activity", userId] });
      void qc.invalidateQueries({ queryKey: ["prayers-received", vars.requestId] });
      void qc.invalidateQueries({ queryKey: ["my-notifications"] });
      toast.success(
        vars.decision === "approved" ? "Encouragement kept." : "Declined quietly.",
      );
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const respondConnMut = useMutation({
    mutationFn: (vars: { connectId: string; decision: "accepted" | "declined" }) =>
      respondConnectFn({ data: vars }),
    onSuccess: (_, vars) => {
      void qc.invalidateQueries({ queryKey: ["my-connections", userId] });
      void qc.invalidateQueries({ queryKey: ["my-prayer-activity", userId] });
      void qc.invalidateQueries({ queryKey: ["my-notifications"] });
      toast.success(
        vars.decision === "accepted"
          ? "You are now connected."
          : "Request declined quietly.",
      );
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const cancelConnMut = useMutation({
    mutationFn: (connectId: string) => cancelConnectFn({ data: { connectId } }),
    onSuccess: (res) => {
      if (res?.requestId) removeConnectSentId(res.requestId);
      void qc.invalidateQueries({ queryKey: ["my-connections", userId] });
      toast.success("Connection request withdrawn.");
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const removeConnMut = useMutation({
    mutationFn: (connectId: string) => removeConnectFn({ data: { connectId } }),
    onSuccess: (res) => {
      if (res?.requestId) removeConnectSentId(res.requestId);
      setConfirmRemoveId(null);
      void qc.invalidateQueries({ queryKey: ["my-connections", userId] });
      toast.success("Connection removed quietly.");
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const sendMsgMut = useMutation({
    mutationFn: (vars: { connectId: string; body: string }) => sendMsgFn({ data: vars }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["my-connections", userId] });
      toast.success("Encouragement sent.");
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const markAnsweredMut = useMutation({
    mutationFn: (id: string) => markAnsweredFn({ data: { id } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["my-prayer-activity", userId] });
      void qc.invalidateQueries({ queryKey: ["my-stats"] });
      void qc.invalidateQueries({ queryKey: ["prayers"] });
      toast.success("Marked as answered — praise God.");
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const reportConnMut = useMutation({
    mutationFn: async ({
      conn,
      reason,
      note,
    }: {
      conn: ConnectionItem;
      reason: ReportReason;
      note: string;
    }) => {
      await submitSafetyReport({
        userId,
        isFirebase,
        targetType: "connect_request",
        targetId: conn.id,
        reason,
        note,
      });
    },
    onSuccess: () => {
      setReportConnectTarget(null);
      toast.success(REPORT_CONFIRMATION_COPY);
    },
    onError: (e) => toast.error((e as Error).message || "Couldn't submit your report."),
  });

  const mergedCommitments = useMemo<MergedCommitment[]>(() => {
    const byId = new Map<string, MergedCommitment>();
    for (const row of activityQuery.data?.prayedFor ?? []) {
      const local = localCommitments[row.requestId];
      byId.set(row.requestId, {
        requestId: row.requestId,
        message: row.message,
        category: row.category ?? local?.prayerCategory ?? null,
        locationLabel:
          local?.locationLabel ??
          (row.lat !== null && row.lng !== null ? "Shared on Prayer Map" : null),
        status: row.status,
        createdAt: local?.createdAt ?? row.offeredAt,
        lastPrayedAt: local?.lastPrayedAt ?? row.offeredAt,
        days: local?.days ?? null,
        dailyReminder: local?.dailyReminder ?? false,
        fromServer: true,
      });
    }
    for (const local of Object.values(localCommitments)) {
      if (!byId.has(local.prayerId)) {
        byId.set(local.prayerId, {
          requestId: local.prayerId,
          message: local.prayerMessage ?? "Prayer commitment",
          category: local.prayerCategory ?? null,
          locationLabel: local.locationLabel ?? null,
          status: "open",
          createdAt: local.createdAt,
          lastPrayedAt: local.lastPrayedAt ?? local.createdAt,
          days: local.days,
          dailyReminder: local.dailyReminder,
          fromServer: false,
        });
      }
    }
    return Array.from(byId.values()).sort(
      (a, b) => new Date(b.lastPrayedAt).getTime() - new Date(a.lastPrayedAt).getTime(),
    );
  }, [activityQuery.data?.prayedFor, localCommitments]);

  const visibleIncomingConnections = useMemo(
    () =>
      (connectionsQuery.data?.incoming ?? []).filter(
        (c) => !isHidden("connect_request", c.id),
      ),
    [connectionsQuery.data?.incoming, isHidden],
  );
  const incomingCount = visibleIncomingConnections.length;
  const pendingEncouragementsCount =
    activityQuery.data?.encouragementsReceived.filter((e) => e.status === "pending").length ?? 0;

  // Keep noteTarget synced with refreshed messages
  const activeNoteTarget = useMemo(() => {
    if (!noteTarget) return null;
    return (
      connectionsQuery.data?.connected.find((c) => c.id === noteTarget.id) ?? noteTarget
    );
  }, [noteTarget, connectionsQuery.data?.connected]);

  function selectTab(next: ProfileActivityTab) {
    setActiveTab(next);
    onTabChange?.(next);
  }

  const tabs: Array<{
    id: ProfileActivityTab;
    label: string;
    icon: typeof HandHeart;
    hasDot?: boolean;
    subtleCount?: number;
  }> = [
    { id: "commitments", label: "Commitments", icon: HandHeart },
    {
      id: "encouragements",
      label: "Encouragements",
      icon: MessageCircleHeart,
      hasDot: pendingEncouragementsCount > 0,
    },
    { id: "prayers", label: "My Prayers", icon: Heart },
    {
      id: "connections",
      label: "Connections",
      icon: Users,
      hasDot: incomingCount > 0,
    },
    {
      id: "bookmarks",
      label: "Bookmarks",
      icon: Bookmark,
      subtleCount: bookmarks.length > 0 ? bookmarks.length : undefined,
    },
  ];

  return (
    <section className="space-y-4" aria-label="Your prayer life and saved passages">
      <div className="space-y-1">
        <h2 className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
          Prayer &amp; Connections
        </h2>
      </div>

      {/* Scrollable, zero-overflow editorial tab bar */}
      <div
        role="tablist"
        aria-label="Profile activity sections"
        className="-mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectTab(tab.id)}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-medium transition active:scale-[0.98]",
                active
                  ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                  : "border-border/80 bg-card/85 text-foreground/80 hover:border-primary/40 hover:text-foreground",
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
              {tab.subtleCount !== undefined && (
                <span
                  className={cn(
                    "tabular-nums text-[11px]",
                    active ? "text-primary-foreground/85" : "text-muted-foreground",
                  )}
                >
                  ({tab.subtleCount})
                </span>
              )}
              {tab.hasDot && (
                <span
                  aria-label="New items waiting"
                  className={cn(
                    "h-2 w-2 shrink-0 rounded-full",
                    active ? "bg-primary-foreground" : "bg-primary",
                  )}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: COMMITMENTS */}
      {activeTab === "commitments" && (
        <div role="tabpanel" className="space-y-3">
          {activityQuery.isLoading && mergedCommitments.length === 0 ? (
            <div className="space-y-3">
              <Skeleton className="h-28 w-full rounded-2xl" />
              <Skeleton className="h-28 w-full rounded-2xl" />
            </div>
          ) : mergedCommitments.length === 0 ? (
            <div className="selah-card px-5 py-9 text-center space-y-3">
              <HandHeart className="mx-auto h-6 w-6 text-muted-foreground/60" aria-hidden="true" />
              <div className="space-y-1 max-w-sm mx-auto">
                <p className="text-sm font-medium text-foreground">
                  No prayer commitments yet.
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  When you pray for someone or commit to lift them up over several days, their request will stay here.
                </p>
              </div>
              <div className="pt-1 flex flex-wrap justify-center gap-2">
                <Link
                  to="/prayer-search"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-gradient-cta px-5 py-2.5 text-xs font-medium text-primary-foreground shadow-soft"
                >
                  Visit Prayer Board
                </Link>
              </div>
            </div>
          ) : (
            <ul className="space-y-3">
              {mergedCommitments.map((item) => (
                <li key={item.requestId} className="selah-card p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      {item.category && (
                        <span className="font-medium text-foreground/85">{item.category}</span>
                      )}
                      {item.locationLabel && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                          {item.locationLabel}
                        </span>
                      )}
                      {item.status === "answered" && (
                        <span className="text-primary font-medium">Answered</span>
                      )}
                    </div>
                    <span className="tabular-nums">
                      Prayed {relativeTime(item.lastPrayedAt)}
                    </span>
                  </div>

                  <p className="text-sm leading-relaxed text-foreground whitespace-pre-wrap break-words">
                    {item.message}
                  </p>

                  {(item.days || item.dailyReminder) && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      {item.days && (
                        <span>
                          Committed for {item.days} {item.days === 1 ? "day" : "days"}
                        </span>
                      )}
                      {item.dailyReminder && (
                        <span className="inline-flex items-center gap-1">
                          <Bell className="h-3 w-3 shrink-0" aria-hidden="true" />
                          Daily quiet reminder
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      disabled={prayAgainMut.isPending}
                      onClick={() => prayAgainMut.mutate(item.requestId)}
                      className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full bg-primary/10 px-4 py-2 text-xs font-medium text-primary transition hover:bg-primary/15 disabled:opacity-50"
                    >
                      <HandHeart className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Prayed again</span>
                    </button>
                    <button
                      type="button"
                      disabled={uncommitMut.isPending}
                      onClick={() => uncommitMut.mutate(item)}
                      className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-background px-4 py-2 text-xs font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:opacity-50"
                    >
                      <span>Uncommit</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* TAB 2: ENCOURAGEMENTS */}
      {activeTab === "encouragements" && (
        <div role="tabpanel" className="space-y-3">
          <div className="inline-flex rounded-full border border-border/80 bg-card/85 p-1">
            {(
              [
                {
                  id: "received" as const,
                  label: `Received (${activityQuery.data?.encouragementsReceived.length ?? 0})`,
                },
                {
                  id: "sent" as const,
                  label: `Sent (${activityQuery.data?.encouragementsSent.length ?? 0})`,
                },
              ] as const
            ).map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setEncSubTab(sub.id)}
                className={cn(
                  "min-h-11 rounded-full px-4 py-1.5 text-xs font-medium transition",
                  encSubTab === sub.id
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {sub.label}
              </button>
            ))}
          </div>

          {activityQuery.isLoading ? (
            <Skeleton className="h-28 w-full rounded-2xl" />
          ) : encSubTab === "received" ? (
            (activityQuery.data?.encouragementsReceived.length ?? 0) === 0 ? (
              <div className="selah-card px-5 py-9 text-center space-y-1">
                <p className="text-sm font-medium text-foreground">
                  No encouragement notes received yet.
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Notes from brothers and sisters praying for your requests will arrive quietly here.
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {activityQuery.data!.encouragementsReceived.map((enc) => (
                  <li key={enc.id} className="selah-card p-4 sm:p-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground/85">
                        {enc.from ?? "A quiet friend"}
                      </span>
                      <span className="tabular-nums">{shortDate(enc.createdAt)}</span>
                    </div>
                    <p className="text-sm leading-relaxed text-foreground whitespace-pre-wrap break-words">
                      “{enc.body}”
                    </p>
                    {enc.prayerMessage && (
                      <p className="rounded-xl bg-secondary/40 px-3 py-2 text-xs text-muted-foreground line-clamp-2">
                        On your prayer: {enc.prayerMessage}
                      </p>
                    )}
                    {enc.status === "pending" && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={decideEncMut.isPending}
                          onClick={() =>
                            decideEncMut.mutate({
                              requestId: enc.requestId,
                              responseId: enc.id,
                              decision: "approved",
                            })
                          }
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-gradient-cta px-4 py-2 text-xs font-medium text-primary-foreground disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          disabled={decideEncMut.isPending}
                          onClick={() =>
                            decideEncMut.mutate({
                              requestId: enc.requestId,
                              responseId: enc.id,
                              decision: "declined",
                            })
                          }
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-background px-4 py-2 text-xs font-medium text-muted-foreground hover:bg-secondary disabled:opacity-50"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Decline</span>
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )
          ) : (activityQuery.data?.encouragementsSent.length ?? 0) === 0 ? (
            <div className="selah-card px-5 py-9 text-center space-y-1">
              <p className="text-sm font-medium text-foreground">
                You haven&apos;t sent an encouragement note yet.
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Send a short Scripture or word of peace from the Prayer Board or Prayer Map.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {activityQuery.data!.encouragementsSent.map((enc) => (
                <li key={enc.id} className="selah-card p-4 sm:p-5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      {enc.status === "approved"
                        ? "Received & kept"
                        : enc.status === "pending"
                          ? "Sent quietly"
                          : "Archived"}
                    </span>
                    <span className="tabular-nums">{shortDate(enc.createdAt)}</span>
                  </div>
                  <p className="text-sm leading-relaxed text-foreground whitespace-pre-wrap break-words">
                    “{enc.body}”
                  </p>
                  {enc.prayerMessage && (
                    <p className="rounded-xl bg-secondary/40 px-3 py-2 text-xs text-muted-foreground line-clamp-2">
                      For prayer: {enc.prayerMessage}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* TAB 3: MY PRAYERS (POSTED & PRAYERS RECEIVED) */}
      {activeTab === "prayers" && (
        <div role="tabpanel" className="space-y-3">
          {activityQuery.isLoading ? (
            <Skeleton className="h-32 w-full rounded-2xl" />
          ) : (activityQuery.data?.myPrayers.length ?? 0) === 0 ? (
            <div className="selah-card px-5 py-9 text-center space-y-3">
              <Heart className="mx-auto h-6 w-6 text-muted-foreground/60" aria-hidden="true" />
              <div className="space-y-1 max-w-sm mx-auto">
                <p className="text-sm font-medium text-foreground">
                  You haven&apos;t shared a prayer request yet.
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Share what is on your heart on the Prayer Board — anonymously or with your name.
                </p>
              </div>
              <div className="pt-1">
                <Link
                  to="/prayer-search"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-gradient-cta px-5 py-2.5 text-xs font-medium text-primary-foreground shadow-soft"
                >
                  Share a prayer
                </Link>
              </div>
            </div>
          ) : (
            <ul className="space-y-3">
              {activityQuery.data!.myPrayers.map((p) => {
                const expanded = expandedPrayerId === p.id;
                const waitingCount = p.pendingEncouragements + p.pendingConnects;
                return (
                  <li key={p.id} className="selah-card p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <div className="flex flex-wrap items-center gap-2">
                        {p.category && (
                          <span className="font-medium text-foreground/85">{p.category}</span>
                        )}
                        {p.anonymous && <span>Anonymous</span>}
                        {p.status === "answered" && (
                          <span className="font-medium text-primary">Answered</span>
                        )}
                      </div>
                      <span className="tabular-nums">{shortDate(p.createdAt)}</span>
                    </div>

                    <p className="text-sm leading-relaxed text-foreground whitespace-pre-wrap break-words">
                      {p.message}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/60">
                      <button
                        type="button"
                        onClick={() => setExpandedPrayerId(expanded ? null : p.id)}
                        className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-primary hover:underline underline-offset-4"
                      >
                        <span>
                          {p.prayCount > 0
                            ? `${p.prayCount} ${p.prayCount === 1 ? "prayer" : "prayers"} lifted`
                            : "View prayers received"}
                          {waitingCount > 0 ? ` · ${waitingCount} waiting` : ""}
                        </span>
                        {expanded ? (
                          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>

                      {p.status === "open" && (
                        <button
                          type="button"
                          disabled={markAnsweredMut.isPending}
                          onClick={() => markAnsweredMut.mutate(p.id)}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-background px-3.5 py-2 text-xs font-medium text-foreground hover:bg-secondary disabled:opacity-50"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          <span>Mark answered</span>
                        </button>
                      )}
                    </div>

                    {expanded && (
                      <div className="pt-2 border-t border-border/60">
                        <PrayersReceived requestId={p.id} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* TAB 4: CONNECTIONS */}
      {activeTab === "connections" && (
        <div role="tabpanel" className="space-y-5">
          {connectionsQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-28 w-full rounded-2xl" />
              <Skeleton className="h-28 w-full rounded-2xl" />
            </div>
          ) : (
            <>
              {/* 1. Incoming Requests */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
                  Incoming requests
                </h3>
                {visibleIncomingConnections.length === 0 ? (
                  <p className="selah-card px-4 py-4 text-xs text-muted-foreground">
                    No pending requests right now.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {visibleIncomingConnections.map((conn) => (
                      <li key={conn.id} className="selah-card p-4 sm:p-5 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar className="h-9 w-9 shrink-0">
                              {conn.peerAvatarUrl && (
                                <AvatarImage src={conn.peerAvatarUrl} alt="" />
                              )}
                              <AvatarFallback className="text-xs">
                                {conn.peerName.slice(0, 1).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-foreground truncate">
                                {conn.peerName}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                Open to connect · {relativeTime(conn.createdAt)}
                              </p>
                            </div>
                          </div>
                          <CalmOverflowMenu
                            label="More options for this connection request"
                            className="-mr-2 -mt-2"
                            onHide={() => {
                              void hideItem("connect_request", conn.id);
                              toast.message(HIDE_CONFIRMATION_COPY);
                            }}
                            onReport={() => setReportConnectTarget(conn)}
                          />
                        </div>

                        {conn.prayerMessage && (
                          <div className="rounded-xl bg-secondary/40 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
                            <span className="font-medium text-foreground/80">Over prayer: </span>
                            {conn.prayerMessage}
                          </div>
                        )}

                        {conn.introNote && (
                          <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap break-words">
                            “{conn.introNote}”
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            disabled={respondConnMut.isPending}
                            onClick={() =>
                              respondConnMut.mutate({
                                connectId: conn.id,
                                decision: "accepted",
                              })
                            }
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-gradient-cta px-5 py-2 text-xs font-medium text-primary-foreground shadow-soft disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Accept</span>
                          </button>
                          <button
                            type="button"
                            disabled={respondConnMut.isPending}
                            onClick={() =>
                              respondConnMut.mutate({
                                connectId: conn.id,
                                decision: "declined",
                              })
                            }
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-background px-5 py-2 text-xs font-medium text-muted-foreground hover:bg-secondary disabled:opacity-50"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Decline</span>
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* 2. Connected */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
                  Connected
                </h3>
                {(connectionsQuery.data?.connected.length ?? 0) === 0 ? (
                  <p className="selah-card px-4 py-5 text-xs leading-relaxed text-muted-foreground">
                    When you connect over a prayer, they&apos;ll appear here quietly.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {connectionsQuery.data!.connected.map((conn) => {
                      const showPrayers = expandedPeerId === conn.id;
                      const confirmingRemove = confirmRemoveId === conn.id;
                      return (
                        <li key={conn.id} className="selah-card p-4 sm:p-5 space-y-3">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Avatar className="h-9 w-9 shrink-0">
                                {conn.peerAvatarUrl && (
                                  <AvatarImage src={conn.peerAvatarUrl} alt="" />
                                )}
                                <AvatarFallback className="text-xs">
                                  {conn.peerName.slice(0, 1).toUpperCase()}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <p className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground truncate">
                                  <span>{conn.peerName}</span>
                                  <UserCheck
                                    className="h-3.5 w-3.5 shrink-0 text-primary"
                                    aria-hidden="true"
                                  />
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  Connected {shortDate(conn.createdAt)}
                                </p>
                              </div>
                            </div>
                          </div>

                          {conn.prayerMessage && (
                            <div className="rounded-xl bg-secondary/40 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
                              <span className="font-medium text-foreground/80">
                                Connected over:{" "}
                              </span>
                              {conn.prayerMessage}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() => setNoteTarget(conn)}
                              className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full bg-primary/10 px-4 py-2 text-xs font-medium text-primary hover:bg-primary/15"
                            >
                              <MessageCircleHeart className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>
                                {conn.messages.length > 0
                                  ? `Notes (${conn.messages.length})`
                                  : "Send encouragement"}
                              </span>
                            </button>

                            {conn.peerActivePrayers.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedPeerId(showPrayers ? null : conn.id)
                                }
                                className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-background px-4 py-2 text-xs font-medium text-foreground hover:bg-secondary"
                              >
                                <span>Open prayers ({conn.peerActivePrayers.length})</span>
                                {showPrayers ? (
                                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                              </button>
                            )}

                            {!confirmingRemove ? (
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveId(conn.id)}
                                className="ml-auto inline-flex min-h-11 items-center px-3 py-2 text-xs text-muted-foreground hover:text-destructive"
                              >
                                Remove
                              </button>
                            ) : (
                              <div className="ml-auto flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveId(null)}
                                  className="min-h-11 rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground"
                                >
                                  Keep
                                </button>
                                <button
                                  type="button"
                                  disabled={removeConnMut.isPending}
                                  onClick={() => removeConnMut.mutate(conn.id)}
                                  className="min-h-11 rounded-full bg-destructive px-3.5 py-1.5 text-xs font-medium text-destructive-foreground disabled:opacity-50"
                                >
                                  Confirm
                                </button>
                              </div>
                            )}
                          </div>

                          {showPrayers && conn.peerActivePrayers.length > 0 && (
                            <ul className="space-y-2 border-t border-border/60 pt-3">
                              {conn.peerActivePrayers.map((pp) => (
                                <li
                                  key={pp.id}
                                  className="rounded-xl border border-border/70 bg-background/70 p-3 space-y-1.5"
                                >
                                  <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                                    <span>{pp.category ?? "Prayer"}</span>
                                    <span>{shortDate(pp.createdAt)}</span>
                                  </div>
                                  <p className="text-xs leading-relaxed text-foreground whitespace-pre-wrap break-words">
                                    {pp.message}
                                  </p>
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* 3. Sent Requests */}
              {(connectionsQuery.data?.sent.length ?? 0) > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
                    Sent requests
                  </h3>
                  <ul className="space-y-3">
                    {connectionsQuery.data!.sent.map((conn) => (
                      <li key={conn.id} className="selah-card p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">
                              {conn.peerName}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Pending · Sent {relativeTime(conn.createdAt)}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={cancelConnMut.isPending}
                            onClick={() => cancelConnMut.mutate(conn.id)}
                            className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-border bg-background px-3.5 py-2 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-50"
                          >
                            Withdraw
                          </button>
                        </div>
                        {conn.prayerMessage && (
                          <p className="text-xs leading-relaxed text-muted-foreground line-clamp-2">
                            Over prayer: {conn.prayerMessage}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 5: BOOKMARKS */}
      {activeTab === "bookmarks" && (
        <div role="tabpanel">
          <SavedBookmarksList />
        </div>
      )}

      {/* Quiet Encouragement Note Sheet for Connected Users */}
      {activeNoteTarget && (
        <ConnectionNoteSheet
          connection={activeNoteTarget}
          sending={sendMsgMut.isPending}
          onClose={() => setNoteTarget(null)}
          onSend={async (body) => {
            await sendMsgMut.mutateAsync({ connectId: activeNoteTarget.id, body });
          }}
        />
      )}

      <ReportContentSheet
        open={Boolean(reportConnectTarget)}
        busy={reportConnMut.isPending}
        targetType="connect_request"
        preview={
          reportConnectTarget
            ? reportConnectTarget.introNote ||
              `${reportConnectTarget.peerName} would like to connect`
            : undefined
        }
        onClose={() => setReportConnectTarget(null)}
        onSubmit={({ reason, note }) => {
          if (reportConnectTarget) {
            reportConnMut.mutate({ conn: reportConnectTarget, reason, note });
          }
        }}
      />
    </section>
  );
}

function ConnectionNoteSheet({
  connection,
  sending,
  onClose,
  onSend,
}: {
  connection: ConnectionItem;
  sending: boolean;
  onClose: () => void;
  onSend: (body: string) => Promise<void>;
}) {
  const [body, setBody] = useState("");
  useLockBodyScroll(true);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed || sending) return;
    await onSend(trimmed);
    setBody("");
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-foreground/35 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Quiet notes with ${connection.peerName}`}
    >
      <div
        className="flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-3xl md:rounded-3xl md:max-w-md md:m-3 border border-border/90 bg-background shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-border/70 px-5 py-4">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-semibold text-foreground truncate">
              {connection.peerName}
            </h3>
            <p className="text-xs text-muted-foreground">
              Quiet encouragement between you two
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-3">
          {connection.prayerMessage && (
            <div className="rounded-xl border border-border/65 bg-secondary/35 px-3.5 py-2.5 text-xs text-muted-foreground leading-relaxed">
              <span className="font-medium text-foreground/85">Connected over: </span>
              {connection.prayerMessage}
            </div>
          )}

          {connection.messages.length === 0 ? (
            <p className="py-6 text-center text-xs leading-relaxed text-muted-foreground">
              Leave a quiet word of encouragement or a verse you&apos;re praying over them.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {connection.messages.map((m) => (
                <li
                  key={m.id}
                  className={cn(
                    "max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                    m.isMine
                      ? "ml-auto bg-primary/12 text-foreground"
                      : "mr-auto border border-border/75 bg-card text-foreground",
                  )}
                >
                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {m.isMine ? "You" : connection.peerName} · {relativeTime(m.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="border-t border-border/70 px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-2.5 bg-background"
        >
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder="Write a short encouragement or verse…"
            className="w-full rounded-2xl border border-border bg-card p-3 text-base sm:text-sm leading-relaxed resize-none focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={sending || body.trim().length === 0}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-gradient-cta px-5 py-2 text-sm font-medium text-primary-foreground shadow-soft disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{sending ? "Sending…" : "Send note"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
