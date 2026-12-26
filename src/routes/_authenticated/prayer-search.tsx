import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Bell,
  CalendarCheck,
  Check,
  CheckCircle2,
  HandHeart,
  Handshake,
  Inbox,
  MessageCircle,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import {
  createPrayerRequest,
  listMyConnections,
  listPrayerRequests,
  markPrayerAnswered,
  offerPrayer,
  removePrayerOffered,
  removePrayerRequest,
  reportContent,
  requestConnect,
  respondToRequest,
  updatePrayerRequest,
  type PrayerRequestRow,
} from "@/lib/prayer.functions";
import {
  commitFirebasePrayer,
  createFirebasePrayer,
  listFirebaseConnections,
  listFirebasePrayerCommitments,
  listFirebasePrayers,
  markFirebasePrayerAnswered,
  offerFirebasePrayer,
  removeFirebasePrayer,
  removeFirebasePrayerCommitment,
  sendFirebaseConnectRequest,
  sendFirebaseEncouragement,
  updateFirebasePrayer,
} from "@/integrations/firebase/client";
import {
  loadConnectSentIds,
  loadLocalCommitments,
  loadPrayingIds,
  markConnectSentId,
  markPrayingId,
  removeLocalCommitment,
  saveLocalCommitment,
  unmarkPrayingId,
  type LocalCommitment,
} from "@/lib/prayer-commitments";
import { countryAtLatLng } from "@/components/prayer/PrayerWorldMap";
import { guessCountry } from "@/lib/regions";
import { categoryColor } from "@/lib/mapStyle";
import { LoadingScreen } from "@/components/LoadingScreen";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { useAppLanguage } from "@/hooks/use-app-language";
import { translateCategory } from "@/lib/i18n";
import { useLockBodyScroll } from "@/hooks/use-lock-body-scroll";
import { submitSafetyReport, useHiddenItems } from "@/hooks/use-safety";
import {
  HIDE_CONFIRMATION_COPY,
  REPORT_CONFIRMATION_COPY,
  type ReportReason,
} from "@/lib/safety";
import { PrayersReceived } from "@/components/prayer/PrayersReceived";
import { SoftNotificationPrompt } from "@/components/notifications/SoftNotificationPrompt";
import { shouldShowSoftPermissionPrompt } from "@/lib/notifications";
import {
  CalmOverflowMenu,
  CommitPrayerSheet,
  ConnectRequestSheet,
  EditPrayerSheet,
  EncourageSheet,
  PRAYER_CATEGORIES,
  ReportContentSheet,
} from "@/components/prayer/PrayerActionSheets";

export const Route = createFileRoute("/_authenticated/prayer-search")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Prayer Board — Selah Guided Way" }] }),
  component: PrayerSearchPage,
});

const VIEW_TABS = [
  { id: "all", label: "All" },
  { id: "open", label: "Open" },
  { id: "answered", label: "Answered" },
  { id: "committed", label: "Saved" },
  { id: "mine", label: "Mine" },
] as const;

type ViewTab = (typeof VIEW_TABS)[number]["id"];
type BoardPrayerRow = PrayerRequestRow & {
  prayCount?: number;
  openToConnect?: boolean;
  ownerId?: string | null;
};

const PAGE_SIZE = 24;

function resolveCountryLabel(lat: number, lng: number): string {
  return countryAtLatLng(lat, lng) ?? guessCountry(lat, lng);
}

function PrayerSearchPage() {
  const { user } = useAuth();
  const { t } = useAppLanguage();
  const qc = useQueryClient();
  const list = useServerFn(listPrayerRequests);
  const createPrayer = useServerFn(createPrayerRequest);
  const updatePrayer = useServerFn(updatePrayerRequest);
  const markAns = useServerFn(markPrayerAnswered);
  const removePrayer = useServerFn(removePrayerRequest);
  const pray = useServerFn(offerPrayer);
  const unpray = useServerFn(removePrayerOffered);
  const respond = useServerFn(respondToRequest);
  const connect = useServerFn(requestConnect);
  const getConnections = useServerFn(listMyConnections);
  const report = useServerFn(reportContent);

  const [query, setQuery] = useState("");
  const [viewTab, setViewTab] = useState<ViewTab>("all");
  const [cat, setCat] = useState<string | null>(null);
  const [topicsOpen, setTopicsOpen] = useState(false);
  const [page, setPage] = useState(1);

  const [prayingIds, setPrayingIds] = useState<Record<string, boolean>>({});
  const [connectSentIds, setConnectSentIds] = useState<Record<string, boolean>>({});
  const [localCommitments, setLocalCommitments] = useState<Record<string, LocalCommitment>>({});
  const [prayingBusyId, setPrayingBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [encourageTarget, setEncourageTarget] = useState<BoardPrayerRow | null>(null);
  const [commitTarget, setCommitTarget] = useState<BoardPrayerRow | null>(null);
  const [connectTarget, setConnectTarget] = useState<BoardPrayerRow | null>(null);
  const [editTarget, setEditTarget] = useState<BoardPrayerRow | null>(null);
  const [responsesTarget, setResponsesTarget] = useState<BoardPrayerRow | null>(null);
  const [reportTarget, setReportTarget] = useState<BoardPrayerRow | null>(null);

  const [composerOpen, setComposerOpen] = useState(false);
  const [softNotifOpen, setSoftNotifOpen] = useState(false);
  const [newMessage, setNewMessage] = useState("");
  const [newCategory, setNewCategory] = useState<string>("");
  const [newAnonymous, setNewAnonymous] = useState(false);
  const [newOpenToConnect, setNewOpenToConnect] = useState(false);

  const isFirebase = user?.provider === "firebase";
  const { isHidden, hideItem } = useHiddenItems(user?.id, isFirebase);

  useLockBodyScroll(composerOpen || Boolean(responsesTarget));

  useEffect(() => {
    setPrayingIds(loadPrayingIds());
    setConnectSentIds(loadConnectSentIds());
    setLocalCommitments(loadLocalCommitments());
  }, []);

  const { data: myConnections } = useQuery({
    queryKey: ["my-connections", user?.id, user?.provider],
    enabled: Boolean(user?.id),
    staleTime: 30_000,
    queryFn: () =>
      isFirebase && user ? listFirebaseConnections(user.id) : getConnections(),
  });

  useEffect(() => {
    if (!composerOpen && !responsesTarget) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (composerOpen) setComposerOpen(false);
        else if (responsesTarget) setResponsesTarget(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [composerOpen, responsesTarget]);

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["prayer-requests", user?.provider],
    enabled: Boolean(user),
    queryFn: async () => {
      if (isFirebase && user) {
        try {
          const rows = await listFirebasePrayers(user.id);
          return { items: rows as BoardPrayerRow[], error: null };
        } catch (err) {
          return {
            items: [] as BoardPrayerRow[],
            error: err instanceof Error ? err.message : "Couldn't load prayers.",
          };
        }
      }
      const res = await list();
      return { items: res.items as BoardPrayerRow[], error: res.error };
    },
    staleTime: 30_000,
  });

  const { data: fbCommitments } = useQuery({
    queryKey: ["prayer-commitments", user?.id, user?.provider],
    enabled: Boolean(user && isFirebase),
    queryFn: async () => (user ? listFirebasePrayerCommitments(user.id) : []),
    staleTime: 30_000,
  });

  const commitmentMap = useMemo(() => {
    const map: Record<string, { days: 1 | 3 | 7; dailyReminder: boolean }> = {};
    for (const [id, c] of Object.entries(localCommitments)) {
      map[id] = { days: c.days, dailyReminder: c.dailyReminder };
    }
    for (const c of fbCommitments ?? []) {
      map[c.prayerId] = { days: c.days, dailyReminder: c.dailyReminder };
    }
    return map;
  }, [localCommitments, fbCommitments]);

  const items = useMemo(
    () => (data?.items ?? []).filter((r) => !isHidden("prayer", r.id)),
    [data?.items, isHidden],
  );
  const loadError = data?.error ?? null;

  const countryById = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of items) {
      if (r.lat != null && r.lng != null) {
        map.set(r.id, resolveCountryLabel(r.lat, r.lng));
      }
    }
    return map;
  }, [items]);

  const myPrayerCount = useMemo(
    () => items.filter((r) => user?.id && r.user_id === user.id).length,
    [items, user?.id],
  );
  const myListCount = useMemo(
    () => items.filter((r) => Boolean(commitmentMap[r.id])).length,
    [items, commitmentMap],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((r) => {
      if (viewTab === "open" && r.status !== "open") return false;
      if (viewTab === "answered" && r.status !== "answered") return false;
      if (viewTab === "mine" && r.user_id !== user?.id) return false;
      if (viewTab === "committed" && !commitmentMap[r.id]) return false;
      if (cat && (r.category ?? "").toLowerCase() !== cat.toLowerCase()) return false;
      if (q) {
        const where = (countryById.get(r.id) ?? "").toLowerCase();
        const categoryText = (r.category ?? "").toLowerCase();
        const messageText = r.message.toLowerCase();
        if (!messageText.includes(q) && !where.includes(q) && !categoryText.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [items, viewTab, cat, query, user?.id, commitmentMap, countryById]);

  const visible = filtered.slice(0, page * PAGE_SIZE);
  const hasMore = filtered.length > visible.length;
  const hasActiveFilters = Boolean(query.trim() || cat || viewTab !== "all");

  const prayMut = useMutation({
    mutationFn: async (id: string) => {
      setPrayingBusyId(id);
      if (isFirebase) {
        const res = await offerFirebasePrayer(id, user?.id);
        return { id, status: res.status };
      }
      const res = await pray({ data: { requestId: id } });
      return { id, status: res?.status ?? ("prayed" as const) };
    },
    onSuccess: ({ id, status }) => {
      if (status === "own_prayer") {
        toast("This is your own prayer request.");
        return;
      }
      setPrayingIds(markPrayingId(id));
      if (status === "already_prayed") {
        toast("You're already praying for this request.");
      } else {
        toast.success("You're praying for this request.");
      }
      qc.invalidateQueries({ queryKey: ["prayer-requests"] });
      qc.invalidateQueries({ queryKey: ["my-stats"] });
    },
    onError: (e: Error) => toast.error(e.message || "Couldn't record your prayer."),
    onSettled: () => setPrayingBusyId(null),
  });

  const encourageMut = useMutation({
    mutationFn: async ({ target, body }: { target: BoardPrayerRow; body: string }) => {
      if (isFirebase && user) {
        const ownerId = target.ownerId ?? target.user_id;
        if (!ownerId) throw new Error("This prayer cannot receive notes right now.");
        await sendFirebaseEncouragement({
          prayerId: target.id,
          prayerOwnerId: ownerId,
          senderId: user.id,
          senderName: user.displayName || user.email?.split("@")[0] || "",
          body,
        });
        return;
      }
      await respond({ data: { requestId: target.id, body } });
    },
    onSuccess: () => {
      toast.success("Encouragement sent — the poster will see it for approval.");
      setEncourageTarget(null);
      qc.invalidateQueries({ queryKey: ["my-prayer-activity"] });
    },
    onError: (e: Error) => toast.error(e.message || "Couldn't send encouragement."),
  });

  const commitMut = useMutation({
    mutationFn: async ({
      target,
      days,
      dailyReminder,
    }: {
      target: BoardPrayerRow;
      days: 1 | 3 | 7;
      dailyReminder: boolean;
    }) => {
      if (isFirebase && user) {
        await commitFirebasePrayer(user.id, {
          prayerId: target.id,
          days,
          dailyReminder,
          prayerMessage: target.message,
          prayerCategory: target.category,
        });
        const isOwnTarget = target.ownerId === user.id || target.user_id === user.id;
        if (!prayingIds[target.id] && !isOwnTarget) {
          await offerFirebasePrayer(target.id, user.id).catch(() => {});
        }
      } else {
        await pray({ data: { requestId: target.id } }).catch(() => {});
      }
      const locationLabel =
        target.lat !== null && target.lng !== null
          ? resolveCountryLabel(target.lat, target.lng)
          : null;
      return {
        id: target.id,
        days,
        dailyReminder,
        prayerMessage: target.message,
        prayerCategory: target.category,
        locationLabel,
      };
    },
    onSuccess: ({ id, days, dailyReminder, prayerMessage, prayerCategory, locationLabel }) => {
      setLocalCommitments(
        saveLocalCommitment(id, days, dailyReminder, {
          prayerMessage,
          prayerCategory,
          locationLabel,
        }),
      );
      setPrayingIds(markPrayingId(id));
      toast.success(`Saved to your prayer list for ${days} ${days === 1 ? "day" : "days"}.`);
      setCommitTarget(null);
      qc.invalidateQueries({ queryKey: ["prayer-commitments"] });
      qc.invalidateQueries({ queryKey: ["prayer-requests"] });
      qc.invalidateQueries({ queryKey: ["my-prayer-activity"] });
      qc.invalidateQueries({ queryKey: ["my-stats"] });
    },
    onError: (e: Error) => toast.error(e.message || "Couldn't save commitment."),
  });

  const removeCommitMut = useMutation({
    mutationFn: async (prayerId: string) => {
      if (isFirebase && user) {
        await removeFirebasePrayerCommitment(user.id, prayerId);
      } else {
        await unpray({ data: { requestId: prayerId } }).catch(() => {});
      }
      return prayerId;
    },
    onSuccess: (prayerId) => {
      setLocalCommitments(removeLocalCommitment(prayerId));
      setPrayingIds(unmarkPrayingId(prayerId));
      toast.success("Removed from your prayer list.");
      setCommitTarget(null);
      qc.invalidateQueries({ queryKey: ["prayer-commitments"] });
      qc.invalidateQueries({ queryKey: ["my-prayer-activity"] });
      qc.invalidateQueries({ queryKey: ["my-stats"] });
    },
    onError: (e: Error) => toast.error(e.message || "Couldn't update prayer list."),
  });

  const connectMut = useMutation({
    mutationFn: async ({ target, note }: { target: BoardPrayerRow; note?: string }) => {
      if (isFirebase && user) {
        const ownerId = target.ownerId ?? target.user_id;
        if (!ownerId) throw new Error("This request is anonymous.");
        await sendFirebaseConnectRequest({
          prayerId: target.id,
          prayerOwnerId: ownerId,
          requesterId: user.id,
          requesterName: user.displayName || user.email?.split("@")[0] || "",
          requesterAvatarUrl: user.avatarUrl ?? null,
          note,
        });
        return target.id;
      }
      await connect({ data: { requestId: target.id, note } });
      return target.id;
    },
    onSuccess: (prayerId) => {
      setConnectSentIds(markConnectSentId(prayerId));
      toast.success("Connection request sent. Nothing opens unless they opt in too.");
      setConnectTarget(null);
      qc.invalidateQueries({ queryKey: ["my-connections"] });
      qc.invalidateQueries({ queryKey: ["my-prayer-activity"] });
    },
    onError: (e: Error) => toast.error(e.message || "Couldn't send connection request."),
  });

  const pinPrayerMut = useMutation({
    mutationFn: async () => {
      const trimmed = newMessage.trim();
      if (!trimmed) throw new Error("Please write a prayer request first.");
      if (isFirebase && user) {
        await createFirebasePrayer(user.id, {
          message: trimmed,
          anonymous: newAnonymous,
          openToConnect: newAnonymous ? false : newOpenToConnect,
          category: newCategory || undefined,
        });
      } else {
        await createPrayer({
          data: {
            message: trimmed,
            anonymous: newAnonymous,
            category: newCategory || undefined,
          },
        });
      }
    },
    onSuccess: () => {
      toast.success("Pinned to the prayer board.");
      setNewMessage("");
      setNewCategory("");
      setNewAnonymous(false);
      setNewOpenToConnect(false);
      setComposerOpen(false);
      qc.invalidateQueries({ queryKey: ["prayer-requests"] });
      qc.invalidateQueries({ queryKey: ["my-prayer-activity"] });
      qc.invalidateQueries({ queryKey: ["my-notifications"] });
      qc.invalidateQueries({ queryKey: ["my-stats"] });
      if (shouldShowSoftPermissionPrompt()) {
        setSoftNotifOpen(true);
      }
    },
    onError: (e: Error) => toast.error(e.message || "Couldn't pin your prayer."),
  });

  const markAnsweredMut = useMutation({
    mutationFn: async (prayerId: string) => {
      if (isFirebase) {
        await markFirebasePrayerAnswered(prayerId);
      } else {
        await markAns({ data: { id: prayerId } });
      }
    },
    onSuccess: () => {
      toast.success("Marked as answered — rejoicing with you.");
      qc.invalidateQueries({ queryKey: ["prayer-requests"] });
      qc.invalidateQueries({ queryKey: ["my-stats"] });
    },
    onError: (e: Error) => toast.error(e.message || "Couldn't mark prayer as answered."),
  });

  const editPrayerMut = useMutation({
    mutationFn: async ({
      target,
      patch,
    }: {
      target: BoardPrayerRow;
      patch: { message: string; category: string; openToConnect: boolean };
    }) => {
      if (isFirebase) {
        await updateFirebasePrayer(target.id, {
          message: patch.message,
          category: patch.category,
          openToConnect: target.anonymous ? false : patch.openToConnect,
        });
      } else {
        await updatePrayer({
          data: {
            id: target.id,
            message: patch.message,
            category: patch.category || undefined,
          },
        });
      }
    },
    onSuccess: () => {
      toast.success("Prayer updated.");
      setEditTarget(null);
      qc.invalidateQueries({ queryKey: ["prayer-requests"] });
    },
    onError: (e: Error) => toast.error(e.message || "Couldn't update prayer."),
  });

  const deletePrayerMut = useMutation({
    mutationFn: async (prayerId: string) => {
      if (isFirebase) {
        await removeFirebasePrayer(prayerId);
      } else {
        await removePrayer({ data: { id: prayerId } });
      }
    },
    onSuccess: () => {
      toast.success("Prayer removed from the board.");
      setConfirmDeleteId(null);
      qc.invalidateQueries({ queryKey: ["prayer-requests"] });
      qc.invalidateQueries({ queryKey: ["my-stats"] });
    },
    onError: (e: Error) => toast.error(e.message || "Couldn't remove prayer."),
  });

  const reportMut = useMutation({
    mutationFn: async ({
      target,
      reason,
      note,
    }: {
      target: BoardPrayerRow;
      reason: ReportReason;
      note: string;
    }) => {
      await submitSafetyReport({
        userId: user?.id,
        isFirebase,
        targetType: "prayer",
        targetId: target.id,
        reason,
        note,
        fallbackSupabaseReport: (payload) => report({ data: payload }),
      });
    },
    onSuccess: () => {
      setReportTarget(null);
      toast.success(REPORT_CONFIRMATION_COPY);
      qc.invalidateQueries({ queryKey: ["prayer-requests"] });
    },
    onError: (e: Error) => toast.error(e.message || "Couldn't submit your report."),
  });

  function clearFilters() {
    setQuery("");
    setCat(null);
    setViewTab("all");
    setPage(1);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 pb-12 sm:px-6 md:px-8 md:py-10 space-y-4">
      {/* Compact Header — unified with Profile scale */}
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-primary">
            {t.prayerBoard.eyebrow}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-[28px] md:text-[32px] md:leading-[1.18]">
            {t.prayerBoard.heading}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground tabular-nums">
            {isLoading ? "…" : `${filtered.length} · ${t.prayerBoard.subtitle}`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setComposerOpen(true)}
          className="mt-1 inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-gradient-prayer px-4 py-2 text-xs font-medium text-primary-foreground shadow-soft transition-opacity hover:opacity-95 active:scale-[0.98] whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t.prayerBoard.sharePrayer}</span>
        </button>
      </header>

      {loadError && (
        <div className="selah-card flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <p className="text-muted-foreground">{t.prayerBoard.loadError}</p>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-gradient-cta px-4 py-2 text-xs font-medium text-primary-foreground shadow-soft disabled:opacity-50"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} />{" "}
            {t.bible.tryAgain}
          </button>
        </div>
      )}

      {/* Zero-Horizontal-Scroll Navigation & Filter Controls */}
      <section aria-label="Filter prayers" className="space-y-3">
        {/* Flush 5-tab bar — fits cleanly on 360px+ screens with zero horizontal scrolling */}
        <div
          role="tablist"
          aria-label="Board view"
          className="grid grid-cols-5 border-b border-border/80"
        >
          {VIEW_TABS.map((opt) => {
            const active = viewTab === opt.id;
            const badgeCount =
              opt.id === "committed" ? myListCount : opt.id === "mine" ? myPrayerCount : null;
            const tabLabel =
              opt.id === "all"
                ? t.prayerBoard.tabs.all
                : opt.id === "open"
                  ? t.prayerBoard.tabs.open
                  : opt.id === "answered"
                    ? t.prayerBoard.tabs.answered
                    : opt.id === "mine"
                      ? t.prayerBoard.tabs.mine
                      : t.prayerBoard.tabs.prayed;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setViewTab(opt.id);
                  setPage(1);
                }}
                className={cn(
                  "relative flex min-h-10 items-center justify-center gap-1 px-1 text-xs font-medium transition-colors whitespace-nowrap",
                  active
                    ? "text-foreground font-semibold"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span>{tabLabel}</span>
                {badgeCount !== null && badgeCount > 0 && (
                  <span className="text-[11px] tabular-nums text-primary">{badgeCount}</span>
                )}
                {active && (
                  <span
                    className="absolute inset-x-1 bottom-0 h-0.5 rounded-full bg-primary"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Full-width search bar on mobile so placeholder & typed text never clip */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:flex-1 min-w-0">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder={t.prayerBoard.searchPlaceholder}
              aria-label={t.prayerBoard.searchPlaceholder}
              className={cn(
                "min-h-11 w-full rounded-full border border-border bg-card pl-10 text-sm text-foreground placeholder:text-muted-foreground/75 focus:outline-none focus:ring-2 focus:ring-ring",
                query ? "pr-10" : "pr-4",
              )}
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setPage(1);
                }}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 sm:shrink-0">
            <button
              type="button"
              onClick={() => setTopicsOpen((v) => !v)}
              aria-expanded={topicsOpen}
              style={
                cat
                  ? {
                      borderColor: categoryColor(cat),
                      color: categoryColor(cat),
                    }
                  : undefined
              }
              className={cn(
                "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-colors whitespace-nowrap",
                cat
                  ? "bg-card font-semibold"
                  : topicsOpen
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-border bg-card text-foreground hover:bg-accent",
              )}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{cat ? `${t.prayerBoard.topic}: ${translateCategory(t, cat)}` : t.prayerBoard.topic}</span>
            </button>

            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              aria-label={t.prayerBoard.refresh}
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} />
              <span className="sm:sr-only">{t.prayerBoard.refresh}</span>
            </button>
          </div>
        </div>

        {/* Clean wrapped Topic tray (opens on demand — zero horizontal scroll friction) */}
        {(topicsOpen || cat) && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => {
                setCat(null);
                setPage(1);
              }}
              aria-pressed={cat === null}
              className={cn(
                "inline-flex min-h-9 items-center rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
                cat === null
                  ? "border-transparent bg-foreground text-background"
                  : "border-border bg-card text-foreground hover:border-primary/40",
              )}
            >
              {t.prayerBoard.allTopics}
            </button>
            {PRAYER_CATEGORIES.map((c) => {
              const active = cat === c;
              const color = categoryColor(c);
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setCat(active ? null : c);
                    setPage(1);
                  }}
                  aria-pressed={active}
                  style={
                    active
                      ? { backgroundColor: color, borderColor: color, color: "#fff" }
                      : undefined
                  }
                  className={cn(
                    "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
                    !active && "border-border bg-card text-foreground hover:border-primary/40",
                  )}
                >
                  {!active && (
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                  )}
                  {translateCategory(t, c)}
                </button>
              );
            })}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="ml-auto px-2 py-1 text-xs font-medium text-primary hover:underline"
              >
                {t.prayerBoard.reset}
              </button>
            )}
          </div>
        )}
      </section>

      {/* Clean, Direct Prayer Stream (no nested card-in-card wrapper, no scroll-jank animations) */}
      {isLoading ? (
        <div className="py-10">
          <LoadingScreen variant="inline" caption={t.prayerBoard.loadingBoard} />
        </div>
      ) : visible.length === 0 ? (
        <div className="selah-card px-6 py-12 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-border bg-background text-primary">
            <Pin className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-foreground">
            {viewTab === "committed"
              ? t.prayerBoard.emptyCommittedTitle
              : viewTab === "mine"
                ? t.prayerBoard.emptyMineTitle
                : hasActiveFilters
                  ? t.prayerBoard.emptyFilteredTitle
                  : t.prayerBoard.emptyAllTitle}
          </h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-muted-foreground">
            {viewTab === "committed"
              ? t.prayerBoard.emptyCommittedSub
              : viewTab === "mine"
                ? t.prayerBoard.emptyMineSub
                : hasActiveFilters
                  ? t.prayerBoard.emptyFilteredSub
                  : t.prayerBoard.emptyAllSub}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {viewTab === "mine" || !hasActiveFilters ? (
              <button
                type="button"
                onClick={() => setComposerOpen(true)}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-gradient-prayer px-5 py-2 text-sm font-medium text-primary-foreground shadow-soft"
              >
                <Plus className="h-4 w-4" /> {t.prayerBoard.pinPrayer}
              </button>
            ) : (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-border bg-background px-5 py-2 text-sm font-medium text-foreground hover:bg-accent"
              >
                {t.prayerBoard.showAll}
              </button>
            )}
          </div>
        </div>
      ) : (
        <section aria-label="Community prayer notes" className="space-y-4">
          <ul className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3 md:gap-4">
            {visible.map((r) => {
              const isOwn = Boolean(user?.id && r.user_id === user.id);
              const where = countryById.get(r.id) ?? null;
              const isPraying = Boolean(prayingIds[r.id]);
              const isPrayingThis = prayingBusyId === r.id && prayMut.isPending;
              const commitment = commitmentMap[r.id];
              const serverConnStatus = myConnections?.byPrayerId?.[r.id];
              const isConnected = serverConnStatus === "accepted";
              const isConnectSent =
                isConnected || serverConnStatus === "pending" || Boolean(connectSentIds[r.id]);
              const showOpenToConnect = isFirebase
                ? Boolean(r.openToConnect && !r.anonymous)
                : Boolean(!r.anonymous);
              const baseCount = typeof r.prayCount === "number" ? r.prayCount : 0;
              const displayCount = baseCount + (isPraying && !isFirebase ? 1 : 0);

              return (
                <li
                  key={r.id}
                  className="flex flex-col justify-between rounded-2xl border border-border/80 bg-card p-4 sm:p-5 shadow-soft transition-colors md:hover:border-primary/35"
                >
                  <div>
                    {/* Crisp 1-line unboxed metadata + subtle overflow menu */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                        {r.category && (
                          <span
                            className="font-semibold"
                            style={{ color: categoryColor(r.category) }}
                          >
                            {translateCategory(t, r.category)}
                          </span>
                        )}
                        {r.category && <span aria-hidden="true">·</span>}
                        {where && (
                          <>
                            <span>{where}</span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span>
                          {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}
                        </span>
                        {r.status === "answered" && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-success">{t.prayerBoard.answeredBadge}</span>
                          </>
                        )}
                      </div>
                      {!isOwn && (
                        <CalmOverflowMenu
                          label="More options for this prayer"
                          className="-mr-2 -mt-2"
                          onHide={() => {
                            void hideItem("prayer", r.id);
                            toast.message(HIDE_CONFIRMATION_COPY);
                          }}
                          onReport={() => setReportTarget(r)}
                        />
                      )}
                    </div>

                    {/* Prayer Note Text — matched to Profile's crisp 14px body scale */}
                    <p className="mt-2 text-sm leading-relaxed text-foreground whitespace-pre-line break-words">
                      {r.message}
                    </p>

                    {showOpenToConnect && !isOwn && (
                      <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                        <Handshake className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{t.prayerBoard.openToConnecting}</span>
                      </p>
                    )}

                    {commitment && !isOwn && (
                      <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-primary">
                        <Bell className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {t.prayerBoard.savedForDays} {commitment.days}{t.prayerSheets.daySuffix}
                          {commitment.dailyReminder ? ` · ${t.prayerBoard.dailyReminderShort}` : ""}
                        </span>
                      </p>
                    )}
                  </div>

                  {/* Compact, consistent Card Footer */}
                  <div className="mt-4 border-t border-border/60 pt-3">
                    {isOwn ? (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span className="font-medium text-foreground">
                            {t.prayerBoard.yourPrayer}{r.anonymous ? ` · ${t.prayerBoard.anonymous}` : ""}
                          </span>
                          {displayCount > 0 && (
                            <span className="inline-flex items-center gap-1 font-medium tabular-nums text-primary">
                              <HandHeart className="h-3.5 w-3.5" aria-hidden="true" />
                              {displayCount} {t.prayerBoard.prayingCount}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setResponsesTarget(r)}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1.5 text-xs font-medium text-primary hover:bg-primary/15 whitespace-nowrap"
                          >
                            <Inbox className="h-3.5 w-3.5" aria-hidden="true" /> {t.prayerBoard.responses}
                          </button>

                          {r.status !== "answered" && (
                            <button
                              type="button"
                              onClick={() => markAnsweredMut.mutate(r.id)}
                              disabled={markAnsweredMut.isPending}
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-success/30 bg-success/12 px-3.5 py-1.5 text-xs font-medium text-success hover:bg-success/20 disabled:opacity-50 whitespace-nowrap"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> {t.prayerBoard.answeredBadge}
                            </button>
                          )}

                          {r.status !== "answered" && (
                            <button
                              type="button"
                              onClick={() => setEditTarget(r)}
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-background/70 px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent whitespace-nowrap"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> {t.prayerBoard.edit}
                            </button>
                          )}

                          {confirmDeleteId === r.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => deletePrayerMut.mutate(r.id)}
                                disabled={deletePrayerMut.isPending}
                                className="inline-flex min-h-10 items-center rounded-full bg-destructive px-3 py-1.5 text-xs font-medium text-destructive-foreground disabled:opacity-50 whitespace-nowrap"
                              >
                                {t.prayerBoard.confirm}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="inline-flex min-h-10 items-center rounded-full border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                              >
                                {t.profile.cancel}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(r.id)}
                              aria-label={t.prayerBoard.remove}
                              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-background/70 text-destructive hover:bg-destructive/5"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => prayMut.mutate(r.id)}
                          disabled={isPrayingThis}
                          className={cn(
                            "inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors active:scale-[0.97] disabled:opacity-50 whitespace-nowrap",
                            isPraying
                              ? "bg-gradient-prayer text-primary-foreground shadow-2xs"
                              : "border border-primary/30 bg-primary/10 text-primary hover:bg-primary/15",
                          )}
                        >
                          <HandHeart className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{isPraying ? t.prayerBoard.praying : t.prayerBoard.pray}</span>
                          {displayCount > 0 && (
                            <span className="tabular-nums opacity-90">· {displayCount}</span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setEncourageTarget(r)}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-background/70 px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent active:scale-[0.97] whitespace-nowrap"
                        >
                          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{t.prayerBoard.encourage}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setCommitTarget(r)}
                          className={cn(
                            "inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors active:scale-[0.97] whitespace-nowrap",
                            commitment
                              ? "border-success/35 bg-success/10 text-success"
                              : "border-border bg-background/70 text-foreground hover:bg-accent",
                          )}
                        >
                          {commitment ? (
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {commitment
                              ? `${commitment.days}${t.prayerSheets.daySuffix}`
                              : t.prayerBoard.commit}
                          </span>
                        </button>

                        {showOpenToConnect && (
                          <button
                            type="button"
                            disabled={isConnectSent}
                            onClick={() => setConnectTarget(r)}
                            className={cn(
                              "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap",
                              isConnected
                                ? "border-success/35 bg-success/10 text-success"
                                : isConnectSent
                                  ? "border-border bg-secondary/70 text-muted-foreground"
                                  : "border-amber-500/35 bg-amber-500/10 text-amber-800 hover:bg-amber-500/18 dark:text-amber-300",
                            )}
                          >
                            <Handshake className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {isConnected
                                ? t.prayerSheets.connected
                                : isConnectSent
                                  ? t.prayerBoard.requestSent
                                  : t.prayerBoard.openToConnecting}
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                className="min-h-11 w-full sm:w-auto rounded-full border border-border bg-card px-6 py-2.5 text-sm font-medium text-foreground shadow-soft hover:bg-accent"
              >
                {t.prayerBoard.showMore}
              </button>
            </div>
          )}
        </section>
      )}

      {/* Owner Responses Bottom Sheet — keeps board cards uniform & silky to scroll */}
      {responsesTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-foreground/35 backdrop-blur-xs"
          onClick={() => setResponsesTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="responses-sheet-title"
            className="max-h-[88dvh] overflow-y-auto overscroll-contain w-full md:max-w-lg rounded-t-3xl md:rounded-3xl border border-border/90 bg-background p-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:p-6 md:m-3 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-border md:hidden" aria-hidden="true" />
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-primary">
                  {t.prayerBoard.yourPrayer}
                </p>
                <h2 id="responses-sheet-title" className="mt-0.5 text-sm sm:text-base font-semibold text-foreground">
                  {t.prayerBoard.responsesSheetTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setResponsesTarget(null)}
                aria-label="Close responses"
                className="-mr-1.5 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="rounded-2xl border border-border/70 bg-card p-3.5 text-sm leading-relaxed text-foreground whitespace-pre-line break-words">
              {responsesTarget.message}
            </p>

            <PrayersReceived requestId={responsesTarget.id} />
          </div>
        </div>
      )}

      {/* Pin a Prayer Composer Modal */}
      {composerOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-foreground/35 backdrop-blur-xs"
          onClick={() => setComposerOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pin-prayer-title"
            className="max-h-[88dvh] overflow-y-auto overscroll-contain w-full md:max-w-lg rounded-t-3xl md:rounded-3xl border border-border/90 bg-background p-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:p-6 md:m-3 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-border md:hidden" aria-hidden="true" />
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 id="pin-prayer-title" className="text-sm sm:text-base font-semibold text-foreground">
                  {t.prayerBoard.pinModalTitle}
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t.prayerBoard.pinModalSub}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                aria-label="Close"
                className="-mr-1.5 -mt-1 flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <textarea
                rows={4}
                maxLength={1000}
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder={t.prayerBoard.pinPlaceholder}
                className="w-full rounded-2xl border border-border bg-card p-3.5 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/75 focus:outline-none focus:ring-2 focus:ring-ring resize-none"
              />
              <p className="text-right text-xs tabular-nums text-muted-foreground">
                {newMessage.length}/1000
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">{t.prayerBoard.topicOptional}</p>
              <div className="flex flex-wrap gap-2">
                {PRAYER_CATEGORIES.map((c) => {
                  const active = newCategory === c;
                  const color = categoryColor(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewCategory(active ? "" : c)}
                      aria-pressed={active}
                      style={
                        active
                          ? { backgroundColor: color, borderColor: color, color: "#fff" }
                          : undefined
                      }
                      className={cn(
                        "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
                        !active &&
                          "border-border bg-card text-foreground hover:border-primary/40",
                      )}
                    >
                      {!active && (
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: color }}
                        />
                      )}
                      {translateCategory(t, c)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card px-3.5 py-2.5 text-sm">
                <div>
                  <span className="font-medium text-foreground">{t.prayerBoard.postAnonymously}</span>
                  <p className="text-xs text-muted-foreground">
                    {t.prayerBoard.postAnonymouslySub}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={newAnonymous}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setNewAnonymous(checked);
                    if (checked) setNewOpenToConnect(false);
                  }}
                  className="h-5 w-5 rounded border-border accent-primary"
                />
              </label>

              {isFirebase && !newAnonymous && (
                <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card px-3.5 py-2.5 text-sm">
                  <div>
                    <span className="font-medium text-foreground">{t.prayerBoard.openToConnecting}</span>
                    <p className="text-xs text-muted-foreground">
                      {t.prayerBoard.openToConnectingSub}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={newOpenToConnect}
                    onChange={(e) => setNewOpenToConnect(e.target.checked)}
                    className="h-5 w-5 rounded border-border accent-primary"
                  />
                </label>
              )}
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="min-h-11 rounded-full border border-border bg-card px-5 py-2 text-sm font-medium hover:bg-accent"
              >
                {t.profile.cancel}
              </button>
              <button
                type="button"
                onClick={() => pinPrayerMut.mutate()}
                disabled={!newMessage.trim() || pinPrayerMut.isPending}
                className="min-h-11 rounded-full bg-gradient-prayer px-5 py-2 text-sm font-medium text-primary-foreground shadow-soft disabled:opacity-50"
              >
                {pinPrayerMut.isPending ? t.prayerBoard.pinning : t.prayerBoard.pinPrayer}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Two-way Interaction Sheets */}
      <EncourageSheet
        open={Boolean(encourageTarget)}
        busy={encourageMut.isPending}
        onClose={() => setEncourageTarget(null)}
        onSend={(body) => {
          if (encourageTarget) encourageMut.mutate({ target: encourageTarget, body });
        }}
      />

      <CommitPrayerSheet
        open={Boolean(commitTarget)}
        busy={commitMut.isPending || removeCommitMut.isPending}
        initialDays={commitTarget ? commitmentMap[commitTarget.id]?.days : 3}
        initialReminder={commitTarget ? commitmentMap[commitTarget.id]?.dailyReminder : true}
        isAlreadyCommitted={Boolean(commitTarget && commitmentMap[commitTarget.id])}
        onClose={() => setCommitTarget(null)}
        onCommit={(days, dailyReminder) => {
          if (commitTarget) commitMut.mutate({ target: commitTarget, days, dailyReminder });
        }}
        onRemove={() => {
          if (commitTarget) removeCommitMut.mutate(commitTarget.id);
        }}
      />

      <ConnectRequestSheet
        open={Boolean(connectTarget)}
        busy={connectMut.isPending}
        prayerPreview={connectTarget?.message}
        onClose={() => setConnectTarget(null)}
        onConfirm={(note) => {
          if (connectTarget) connectMut.mutate({ target: connectTarget, note });
        }}
      />

      <EditPrayerSheet
        open={Boolean(editTarget)}
        busy={editPrayerMut.isPending}
        initialMessage={editTarget?.message ?? ""}
        initialCategory={editTarget?.category ?? ""}
        initialOpenToConnect={Boolean(editTarget?.openToConnect)}
        isAnonymous={Boolean(editTarget?.anonymous)}
        canEditOpenToConnect={isFirebase}
        onClose={() => setEditTarget(null)}
        onSave={(patch) => {
          if (editTarget) editPrayerMut.mutate({ target: editTarget, patch });
        }}
      />

      <ReportContentSheet
        open={Boolean(reportTarget)}
        busy={reportMut.isPending}
        targetType="prayer"
        preview={reportTarget?.message}
        onClose={() => setReportTarget(null)}
        onSubmit={({ reason, note }) => {
          if (reportTarget) reportMut.mutate({ target: reportTarget, reason, note });
        }}
      />

      <SoftNotificationPrompt
        open={softNotifOpen}
        onEnabled={() => setSoftNotifOpen(false)}
        onDismiss={() => setSoftNotifOpen(false)}
      />
    </div>
  );
}
