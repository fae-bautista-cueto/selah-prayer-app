import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  listMyConnections,
  listPrayerRequests,
  offerPrayer,
  removePrayerOffered,
  createPrayerRequest,
  markPrayerAnswered,
  removePrayerRequest,
  respondToRequest,
  requestConnect,
  reportContent,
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
import { useAuth } from "@/hooks/use-auth";
import { useAppLanguage } from "@/hooks/use-app-language";
import { useLockBodyScroll } from "@/hooks/use-lock-body-scroll";
import { submitSafetyReport, useHiddenItems } from "@/hooks/use-safety";
import { SoftNotificationPrompt } from "@/components/notifications/SoftNotificationPrompt";
import { shouldShowSoftPermissionPrompt } from "@/lib/notifications";
import {
  HIDE_CONFIRMATION_COPY,
  REPORT_CONFIRMATION_COPY,
  type ReportReason,
} from "@/lib/safety";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronRight,
  Crosshair,
  EyeOff,
  Flag,
  Globe2,
  HandHeart,
  Handshake,
  LocateFixed,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import {
  PrayerLeafletMap,
  type MapFlyTo,
  type MapPin as MapPinType,
} from "@/components/prayer/PrayerLeafletMap";
import { countryAtLatLng } from "@/components/prayer/PrayerWorldMap";
import { LocationPickerSheet } from "@/components/prayer/LocationPickerSheet";
import { guessCountry, type Region } from "@/lib/regions";
import { useCountries } from "@/hooks/use-countries";
import { LoadingScreen } from "@/components/LoadingScreen";
import { categoryColor, fuzzApproximateCoords } from "@/lib/mapStyle";
import { cn } from "@/lib/utils";
import { translateCategory } from "@/lib/i18n";
import { PrayersReceived } from "@/components/prayer/PrayersReceived";
import {
  CalmOverflowMenu,
  CommitPrayerSheet,
  ConnectRequestSheet,
  EditPrayerSheet,
  EncourageSheet,
  PRAYER_CATEGORIES,
  ReportContentSheet,
} from "@/components/prayer/PrayerActionSheets";

export const Route = createFileRoute("/_authenticated/prayer-map")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [{ title: "Prayer Map — Selah Guided Way" }],
  }),
  component: PrayerMapPage,
});

type MapPrayerRow = PrayerRequestRow & {
  prayCount?: number;
  openToConnect?: boolean;
  ownerId?: string | null;
};

type SelectedCountryFocus = {
  name: string;
  lat: number;
  lng: number;
};

function resolvePrayerCountry(lat: number, lng: number): string {
  return countryAtLatLng(lat, lng) ?? guessCountry(lat, lng);
}

function PrayerMapPage() {
  const { user } = useAuth();
  const { t } = useAppLanguage();
  const countries = useCountries();
  const list = useServerFn(listPrayerRequests);
  const pray = useServerFn(offerPrayer);
  const unpray = useServerFn(removePrayerOffered);
  const create = useServerFn(createPrayerRequest);
  const update = useServerFn(updatePrayerRequest);
  const markAns = useServerFn(markPrayerAnswered);
  const remove = useServerFn(removePrayerRequest);
  const respond = useServerFn(respondToRequest);
  const connect = useServerFn(requestConnect);
  const getConnections = useServerFn(listMyConnections);
  const report = useServerFn(reportContent);
  const qc = useQueryClient();

  const mapSectionRef = useRef<HTMLDivElement | null>(null);
  const feedSectionRef = useRef<HTMLElement | null>(null);

  const [selected, setSelected] = useState<MapPrayerRow | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const [selectedCountry, setSelectedCountry] = useState<SelectedCountryFocus | null>(null);
  const [placeMode, setPlaceMode] = useState(false);
  const [flyTo, setFlyTo] = useState<MapFlyTo | null>(null);

  // Share prayer bottom sheet state
  const [shareOpen, setShareOpen] = useState(false);
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [msg, setMsg] = useState("");
  const [cat, setCat] = useState<string>("");
  const [anon, setAnon] = useState(true);
  const [openToConnect, setOpenToConnect] = useState(false);
  const [pin, setPin] = useState<{ lat: number; lng: number; label: string } | null>(null);
  const [openMenu, setOpenMenu] = useState<string | null>(null);

  const [prayingIds, setPrayingIds] = useState<Record<string, boolean>>({});
  const [connectSentIds, setConnectSentIds] = useState<Record<string, boolean>>({});
  const [localCommitments, setLocalCommitments] = useState<Record<string, LocalCommitment>>({});

  const [encourageTarget, setEncourageTarget] = useState<MapPrayerRow | null>(null);
  const [commitTarget, setCommitTarget] = useState<MapPrayerRow | null>(null);
  const [connectTarget, setConnectTarget] = useState<MapPrayerRow | null>(null);
  const [editTarget, setEditTarget] = useState<MapPrayerRow | null>(null);
  const [reportTarget, setReportTarget] = useState<MapPrayerRow | null>(null);
  const [softNotifOpen, setSoftNotifOpen] = useState(false);

  useLockBodyScroll(shareOpen || Boolean(selected));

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
    if (!openMenu) return;
    function onKey(ev: KeyboardEvent) {
      if (ev.key === "Escape") setOpenMenu(null);
    }
    function onDocClick() {
      setOpenMenu(null);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("click", onDocClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("click", onDocClick);
    };
  }, [openMenu]);

  useEffect(() => {
    if (!selected && !shareOpen) return;
    function onKey(ev: KeyboardEvent) {
      if (ev.key === "Escape") {
        if (locationPickerOpen) return;
        if (shareOpen) setShareOpen(false);
        else if (selected) setSelected(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, shareOpen, locationPickerOpen]);

  const isFirebase = user?.provider === "firebase";
  const { isHidden, hideItem } = useHiddenItems(user?.id, isFirebase);

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["prayer-requests", user?.provider],
    enabled: Boolean(user),
    queryFn: async () => {
      if (isFirebase && user) {
        try {
          const rows = await listFirebasePrayers(user.id);
          return { items: rows as MapPrayerRow[], error: null };
        } catch (err) {
          return {
            items: [] as MapPrayerRow[],
            error: err instanceof Error ? err.message : "Couldn't load prayers.",
          };
        }
      }
      const res = await list();
      return { items: res.items as MapPrayerRow[], error: res.error };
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

  // Resolve country name once per prayer so map pins, country chips, and feed stay in sync
  const countryByPrayerId = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of items) {
      if (r.lat != null && r.lng != null) {
        map.set(r.id, resolvePrayerCountry(r.lat, r.lng));
      }
    }
    return map;
  }, [items]);

  // Keep selected prayer sheet in sync with latest server data
  const activeSelected = useMemo(() => {
    if (!selected) return null;
    return items.find((r) => r.id === selected.id) ?? selected;
  }, [items, selected]);

  const filteredByTopic = useMemo(
    () =>
      filter
        ? items.filter((r) => (r.category ?? "").toLowerCase() === filter.toLowerCase())
        : items,
    [items, filter],
  );

  const mapPins: MapPinType[] = useMemo(
    () =>
      filteredByTopic
        .filter((r) => r.lat != null && r.lng != null)
        .map((r) => ({
          id: r.id,
          lat: r.lat as number,
          lng: r.lng as number,
          category: r.category,
          countryName: countryByPrayerId.get(r.id) ?? null,
        })),
    [filteredByTopic, countryByPrayerId],
  );

  // Countries that currently have prayers (sorted by prayer count descending)
  const activeCountryChips = useMemo(() => {
    const acc = new Map<string, { name: string; count: number; lat: number; lng: number }>();
    for (const p of mapPins) {
      const name = p.countryName || "Around the world";
      const existing = acc.get(name);
      if (existing) {
        existing.count += 1;
        existing.lat += (p.lat - existing.lat) / existing.count;
        existing.lng += (p.lng - existing.lng) / existing.count;
      } else {
        acc.set(name, { name, count: 1, lat: p.lat, lng: p.lng });
      }
    }
    return [...acc.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [mapPins]);

  const activeCountryNames = useMemo(
    () => activeCountryChips.map((c) => c.name),
    [activeCountryChips],
  );

  // Prayers displayed in the interactive feed below the map
  const visibleFeed = useMemo(() => {
    if (!selectedCountry) return filteredByTopic;
    return filteredByTopic.filter(
      (r) => countryByPrayerId.get(r.id)?.toLowerCase() === selectedCountry.name.toLowerCase(),
    );
  }, [filteredByTopic, selectedCountry, countryByPrayerId]);

  const byId = useMemo(() => new Map(items.map((r) => [r.id, r])), [items]);

  const flyMapTo = useCallback((lat: number, lng: number, scale = 2.8, zoom?: number) => {
    setFlyTo({ lat, lng, scale, zoom, token: Date.now() });
  }, []);

  const prayMut = useMutation({
    mutationFn: async (id: string) => {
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
    onError: (e: Error) => toast.error(e.message || "Couldn't record prayer."),
  });

  const encourageMut = useMutation({
    mutationFn: async ({ target, body }: { target: MapPrayerRow; body: string }) => {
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
      target: MapPrayerRow;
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
          ? resolvePrayerCountry(target.lat, target.lng)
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
    mutationFn: async ({ target, note }: { target: MapPrayerRow; note?: string }) => {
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

  const editPrayerMut = useMutation({
    mutationFn: async ({
      target,
      patch,
    }: {
      target: MapPrayerRow;
      patch: { message: string; category: string; openToConnect: boolean };
    }) => {
      if (isFirebase) {
        await updateFirebasePrayer(target.id, {
          message: patch.message,
          category: patch.category,
          openToConnect: target.anonymous ? false : patch.openToConnect,
        });
      } else {
        await update({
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

  const reportMut = useMutation({
    mutationFn: async ({
      target,
      reason,
      note,
    }: {
      target: MapPrayerRow;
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
      return target.id;
    },
    onSuccess: (reportedId) => {
      setReportTarget(null);
      if (selected?.id === reportedId) setSelected(null);
      toast.success(REPORT_CONFIRMATION_COPY);
      qc.invalidateQueries({ queryKey: ["prayer-requests"] });
    },
    onError: (e: Error) => toast.error(e.message || "Couldn't submit your report."),
  });

  function handleHidePrayer(prayer: MapPrayerRow) {
    setOpenMenu(null);
    if (selected?.id === prayer.id) setSelected(null);
    void hideItem("prayer", prayer.id);
    toast.message(HIDE_CONFIRMATION_COPY);
  }

  const submitMut = useMutation({
    mutationFn: async () => {
      // Public privacy safeguard: always fuzz coordinates to approximate area (~1.5–2.5 km)
      const safeCoords = pin ? fuzzApproximateCoords(pin.lat, pin.lng) : null;
      if (isFirebase && user) {
        await createFirebasePrayer(user.id, {
          message: msg.trim(),
          anonymous: anon,
          openToConnect: anon ? false : openToConnect,
          category: cat || undefined,
          lat: safeCoords?.lat,
          lng: safeCoords?.lng,
        });
        return;
      }
      await create({
        data: {
          message: msg.trim(),
          anonymous: anon,
          category: cat || undefined,
          lat: safeCoords?.lat,
          lng: safeCoords?.lng,
        },
      });
    },
    onSuccess: () => {
      const savedPin = pin;
      toast.success("Prayer shared.");
      setMsg("");
      setCat("");
      setPin(null);
      setOpenToConnect(false);
      setShareOpen(false);
      if (savedPin) {
        setSelectedCountry({ name: savedPin.label, lat: savedPin.lat, lng: savedPin.lng });
        flyMapTo(savedPin.lat, savedPin.lng, 2.8, 10);
      }
      qc.invalidateQueries({ queryKey: ["prayer-requests"] });
      qc.invalidateQueries({ queryKey: ["my-prayer-activity"] });
      qc.invalidateQueries({ queryKey: ["my-notifications"] });
      qc.invalidateQueries({ queryKey: ["my-stats"] });
      if (shouldShowSoftPermissionPrompt()) {
        setSoftNotifOpen(true);
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function ownAction(fn: () => Promise<unknown>, successMsg: string, closeModal = false) {
    fn()
      .then(() => {
        toast.success(successMsg);
        qc.invalidateQueries({ queryKey: ["prayer-requests"] });
        qc.invalidateQueries({ queryKey: ["my-stats"] });
        if (closeModal) setSelected(null);
        setOpenMenu(null);
      })
      .catch((e: Error) => toast.error(e.message));
  }

  function useMyLocation() {
    if (!("geolocation" in navigator)) {
      toast.error("Location isn't available on this device.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const approx = fuzzApproximateCoords(pos.coords.latitude, pos.coords.longitude);
        const label = resolvePrayerCountry(approx.lat, approx.lng);
        setPin({ lat: approx.lat, lng: approx.lng, label });
        setLocating(false);
        setLocationPickerOpen(false);
        // Zoom tiles to neighborhood/city level so user can orient themselves while pin stays fuzzed
        flyMapTo(approx.lat, approx.lng, 3.2, 12);
        toast.success(`Approximate area set to ${label} (exact street is never shared).`);
      },
      () => {
        setLocating(false);
        toast.error("Couldn't get your location. You can search or tap the map instead.");
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  }

  function handleSelectRegionFromPicker(region: Region) {
    setPin({ lat: region.lat, lng: region.lng, label: region.name });
    flyMapTo(region.lat, region.lng, 2.8, 6);
  }

  function startDropPinMode() {
    setShareOpen(false);
    setLocationPickerOpen(false);
    setPlaceMode(true);
    mapSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    toast.message("Zoom in to your city or area and tap to drop an approximate pin.");
  }

  function openShareForCountry(country: SelectedCountryFocus) {
    setPin({ lat: country.lat, lng: country.lng, label: country.name });
    setPlaceMode(false);
    setShareOpen(true);
  }

  function focusCountryAndScroll(country: SelectedCountryFocus, shouldFly = true) {
    setSelectedCountry(country);
    if (shouldFly) flyMapTo(country.lat, country.lng, 2.85, 6);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 pb-14 sm:px-6 md:px-8 md:py-10 space-y-5 animate-fade-in">
      {/* Compact Header — unified with Profile scale */}
      <header className="flex flex-col gap-3.5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-primary">
            <Globe2 className="h-3.5 w-3.5" aria-hidden="true" /> {t.prayerMap.eyebrow}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-balance sm:text-[28px] md:text-[32px] md:leading-[1.18]">
            {t.prayerMap.heading}
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground sm:text-sm">
            {items.length > 0 ? (
              <span className="tabular-nums">
                {items.length} · {activeCountryChips.length} — {t.prayerMap.subtitle}
              </span>
            ) : (
              t.prayerMap.subtitle
            )}
            <Link
              to="/guidelines"
              className="ml-2 font-medium text-primary underline underline-offset-4 hover:opacity-80"
            >
              {t.nav.guidelines}
            </Link>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (placeMode) setPlaceMode(false);
              else startDropPinMode();
            }}
            className={cn(
              "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition active:scale-[0.98] whitespace-nowrap",
              placeMode
                ? "border-primary bg-primary/12 text-primary"
                : "border-border bg-card text-foreground hover:bg-accent",
            )}
          >
            <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{placeMode ? t.profile.cancel : t.prayerMap.tapToPin}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaceMode(false);
              if (selectedCountry && !pin) {
                setPin({
                  lat: selectedCountry.lat,
                  lng: selectedCountry.lng,
                  label: selectedCountry.name,
                });
              }
              setShareOpen(true);
            }}
            className="inline-flex min-h-10 flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-full bg-gradient-prayer px-4 py-2 text-xs font-medium text-primary-foreground shadow-soft transition hover:opacity-95 active:scale-[0.98] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.prayerMap.sharePrayer}</span>
          </button>
        </div>
      </header>

      {loadError && (
        <div className="selah-card flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <p className="text-muted-foreground">{t.prayerMap.loadError}</p>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-gradient-cta px-4 py-2 text-xs font-medium text-primary-foreground shadow-soft disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} /> {t.bible.tryAgain}
          </button>
        </div>
      )}

      {/* Interactive World Map Card */}
      <div ref={mapSectionRef} className="selah-card relative overflow-hidden p-3 md:p-5 space-y-3">
        <PrayerLeafletMap
          pins={mapPins}
          selectedCountry={selectedCountry?.name ?? null}
          placeMode={placeMode}
          placedPin={pin}
          flyTo={flyTo}
          onSelect={(id) => {
            const found = byId.get(id) ?? null;
            setSelected(found);
          }}
          onSelectCluster={({ country, lat, lng }) => {
            setSelectedCountry({ name: country, lat, lng });
            window.setTimeout(() => {
              feedSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }, 120);
          }}
          onSelectCountry={(country) => {
            if (!country) {
              setSelectedCountry(null);
              return;
            }
            setSelectedCountry({ name: country.name, lat: country.lat, lng: country.lng });
          }}
          onPlace={(lat, lng, detectedName) => {
            const approx = fuzzApproximateCoords(lat, lng);
            const label = detectedName || resolvePrayerCountry(approx.lat, approx.lng);
            setPin({ lat: approx.lat, lng: approx.lng, label });
            setPlaceMode(false);
            setShareOpen(true);
          }}
          onCancelPlaceMode={() => setPlaceMode(false)}
        />

        {isLoading && (
          <div className="py-2">
            <LoadingScreen variant="inline" caption={t.prayerMap.gatheringPrayers} />
          </div>
        )}

        {/* Active Countries Strip — tap any country to zoom map & filter feed */}
        {activeCountryChips.length > 0 && (
          <div className="border-t border-border/60 pt-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5 -mx-1 px-1 no-scrollbar">
              <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground pr-1">
                {t.prayerMap.activeRegions}
              </span>
              {activeCountryChips.map((c) => {
                const isSelected =
                  selectedCountry?.name.toLowerCase() === c.name.toLowerCase();
                return (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => {
                      if (isSelected) {
                        setSelectedCountry(null);
                        setFlyTo({ lat: 15, lng: 0, scale: 1, token: Date.now() });
                      } else {
                        focusCountryAndScroll({ name: c.name, lat: c.lat, lng: c.lng }, true);
                      }
                    }}
                    aria-pressed={isSelected}
                    className={cn(
                      "inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition active:scale-[0.97]",
                      isSelected
                        ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                        : "border-border bg-background/80 text-foreground hover:border-primary/40",
                    )}
                  >
                    <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{c.name}</span>
                    <span
                      className={cn(
                        "tabular-nums text-[11px]",
                        isSelected ? "text-primary-foreground/85" : "text-muted-foreground",
                      )}
                    >
                      {c.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Topic Filter Bar — clean wrapped chips without horizontal scroll trap */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setFilter(null)}
          aria-pressed={filter === null}
          className={cn(
            "inline-flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium border transition-colors active:scale-[0.97]",
            filter === null
              ? "bg-foreground text-background border-transparent"
              : "bg-card border-border text-foreground hover:border-primary/40",
          )}
        >
          {t.prayerBoard.allTopics}
        </button>
        {PRAYER_CATEGORIES.map((c) => {
          const active = filter === c;
          const color = categoryColor(c);
          return (
            <button
              key={c}
              type="button"
              onClick={() => setFilter(active ? null : c)}
              aria-pressed={active}
              style={
                active ? { backgroundColor: color, borderColor: color, color: "#fff" } : undefined
              }
              className={cn(
                "inline-flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium border transition-colors active:scale-[0.97]",
                !active && "bg-card border-border text-foreground hover:border-primary/40",
              )}
            >
              <span className="inline-flex items-center gap-1.5">
                {!active && <span className="h-2 w-2 rounded-full" style={{ background: color }} />}
                {translateCategory(t, c)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Focused Country / Global Prayers Feed */}
      <section ref={feedSectionRef} className="space-y-3">
        {selectedCountry ? (
          <div className="selah-card flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
                {t.prayerMap.focusedRegion}
              </p>
              <h2 className="mt-0.5 text-sm sm:text-base font-semibold text-foreground">
                {selectedCountry.name}
                <span className="ml-2 text-xs font-normal text-muted-foreground tabular-nums">
                  {visibleFeed.length}{" "}
                  {visibleFeed.length === 1 ? t.prayerMap.prayerLabel : t.prayerMap.prayersLabel}
                </span>
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openShareForCountry(selectedCountry)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-gradient-prayer px-4 py-2 text-xs font-medium text-primary-foreground shadow-soft"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {t.prayerMap.prayFrom} {selectedCountry.name}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedCountry(null);
                  setFlyTo({ lat: 15, lng: 0, scale: 1, token: Date.now() });
                }}
                className="inline-flex min-h-10 items-center gap-1 rounded-full border border-border bg-card px-3.5 py-2 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" /> {t.prayerMap.showAll}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              {filter ? translateCategory(t, filter) : t.prayerMap.prayersAroundWorld}
              <span className="ml-2 font-normal tabular-nums">({visibleFeed.length})</span>
            </h2>
          </div>
        )}

        {!isLoading && visibleFeed.length === 0 ? (
          <div className="selah-card p-6 text-center space-y-3">
            <p className="text-sm font-medium text-foreground">
              {selectedCountry
                ? `${selectedCountry.name} — ${t.prayerMap.noPrayersYet}`
                : t.prayerMap.noPrayersYet}
            </p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              {selectedCountry
                ? t.prayerMap.noPrayersRegionHint
                : t.prayerMap.noPrayersGlobalHint}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (selectedCountry) openShareForCountry(selectedCountry);
                  else setShareOpen(true);
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-gradient-prayer px-5 py-2 text-xs font-medium text-primary-foreground shadow-soft"
              >
                <Plus className="h-3.5 w-3.5" />
                {selectedCountry
                  ? `${t.prayerMap.shareFrom} ${selectedCountry.name}`
                  : t.prayerMap.sharePrayer}
              </button>
              {selectedCountry && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCountry(null);
                    setFlyTo({ lat: 15, lng: 0, scale: 1, token: Date.now() });
                  }}
                  className="inline-flex min-h-11 items-center rounded-full border border-border bg-card px-4 py-2 text-xs font-medium text-foreground hover:bg-accent"
                >
                  {t.prayerMap.viewAllRegions}
                </button>
              )}
            </div>
          </div>
        ) : (
          <ul className="space-y-3">
            {visibleFeed.slice(0, 30).map((r) => {
              const isOwn = Boolean(user?.id && r.user_id === user.id);
              const isPraying = Boolean(prayingIds[r.id]);
              const commitment = commitmentMap[r.id];
              const serverConnStatus = myConnections?.byPrayerId?.[r.id];
              const isConnected = serverConnStatus === "accepted";
              const isConnectSent =
                isConnected || serverConnStatus === "pending" || Boolean(connectSentIds[r.id]);
              const showConnect = isFirebase
                ? Boolean(r.openToConnect && !r.anonymous)
                : Boolean(!r.anonymous);
              const baseCount = typeof r.prayCount === "number" ? r.prayCount : 0;
              const displayCount = baseCount + (isPraying && !isFirebase ? 1 : 0);
              const countryLabel = countryByPrayerId.get(r.id);

              return (
                <li key={r.id} className="selah-card p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                        {r.category && (
                          <span
                            className="font-semibold"
                            style={{ color: categoryColor(r.category) }}
                          >
                            {translateCategory(t, r.category)}
                          </span>
                        )}
                        {r.category && <span aria-hidden="true">·</span>}
                        {countryLabel && r.lat != null && r.lng != null ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                focusCountryAndScroll(
                                  { name: countryLabel, lat: r.lat as number, lng: r.lng as number },
                                  true,
                                );
                                mapSectionRef.current?.scrollIntoView({
                                  behavior: "smooth",
                                  block: "center",
                                });
                              }}
                              className="inline-flex items-center gap-1 font-medium text-foreground/85 hover:text-primary"
                            >
                              <MapPin className="h-3 w-3 text-primary" aria-hidden="true" />
                              {countryLabel}
                            </button>
                            <span aria-hidden="true">·</span>
                          </>
                        ) : null}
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

                      <button
                        type="button"
                        onClick={() => setSelected(r)}
                        className="mt-1.5 block w-full text-left"
                      >
                        <p className="line-clamp-3 text-sm leading-relaxed text-foreground whitespace-pre-line break-words">
                          {r.message}
                        </p>
                      </button>
                    </div>

                    <div className="relative shrink-0" onClick={(ev) => ev.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setOpenMenu(openMenu === r.id ? null : r.id)}
                        aria-label="More actions"
                        aria-haspopup="menu"
                        aria-expanded={openMenu === r.id}
                        className="-mr-2 -mt-2 flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                      {openMenu === r.id && (
                        <div
                          role="menu"
                          className="absolute right-0 top-11 z-20 rounded-2xl border border-border bg-card p-1.5 min-w-[208px] text-sm shadow-elevated"
                        >
                          {isOwn ? (
                            <>
                              {r.status !== "answered" && (
                                <>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() =>
                                      ownAction(
                                        () =>
                                          isFirebase
                                            ? markFirebasePrayerAnswered(r.id)
                                            : markAns({ data: { id: r.id } }),
                                        "Marked as answered — rejoicing with you.",
                                      )
                                    }
                                    className="w-full min-h-11 text-left px-3 py-2 rounded-xl hover:bg-accent flex items-center gap-2"
                                  >
                                    <CheckCircle2 className="h-4 w-4 text-success" /> {t.prayerBoard.markAnswered}
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setEditTarget(r);
                                      setOpenMenu(null);
                                    }}
                                    className="w-full min-h-11 text-left px-3 py-2 rounded-xl hover:bg-accent flex items-center gap-2"
                                  >
                                    <Pencil className="h-4 w-4" /> {t.prayerMap.editPrayer}
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() =>
                                  ownAction(
                                    () =>
                                      isFirebase
                                        ? removeFirebasePrayer(r.id)
                                        : remove({ data: { id: r.id } }),
                                    "Prayer removed.",
                                  )
                                }
                                className="w-full min-h-11 text-left px-3 py-2 rounded-xl hover:bg-accent flex items-center gap-2 text-destructive"
                              >
                                <Trash2 className="h-4 w-4" /> {t.prayerBoard.remove}
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setEncourageTarget(r);
                                  setOpenMenu(null);
                                }}
                                className="w-full min-h-11 text-left px-3 py-2 rounded-xl hover:bg-accent flex items-center gap-2"
                              >
                                <MessageCircle className="h-4 w-4" /> {t.prayerMap.sendEncouragement}
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setCommitTarget(r);
                                  setOpenMenu(null);
                                }}
                                className="w-full min-h-11 text-left px-3 py-2 rounded-xl hover:bg-accent flex items-center gap-2"
                              >
                                <CalendarCheck className="h-4 w-4" /> {t.prayerMap.commitToPray}
                              </button>
                              {showConnect && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setConnectTarget(r);
                                    setOpenMenu(null);
                                  }}
                                  className="w-full min-h-11 text-left px-3 py-2 rounded-xl hover:bg-accent flex items-center gap-2"
                                >
                                  <Handshake className="h-4 w-4" /> {t.prayerMap.requestToConnect}
                                </button>
                              )}
                              <div className="my-1 border-t border-border/70" role="separator" />
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => handleHidePrayer(r)}
                                className="w-full min-h-11 text-left px-3 py-2 rounded-xl hover:bg-accent flex items-center gap-2 text-foreground"
                              >
                                <EyeOff className="h-4 w-4 text-muted-foreground" /> Hide this
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setReportTarget(r);
                                  setOpenMenu(null);
                                }}
                                className="w-full min-h-11 text-left px-3 py-2 rounded-xl hover:bg-accent flex items-center gap-2 text-muted-foreground hover:text-foreground"
                              >
                                <Flag className="h-4 w-4" /> {t.prayerMap.report}
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Direct two-way interaction bar on every card */}
                  {!isOwn ? (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => prayMut.mutate(r.id)}
                        disabled={prayMut.isPending}
                        className={cn(
                          "inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition active:scale-[0.98] disabled:opacity-50",
                          isPraying
                            ? "bg-gradient-prayer text-primary-foreground shadow-2xs"
                            : "border border-primary/30 bg-primary/10 text-primary hover:bg-primary/15",
                        )}
                      >
                        <HandHeart className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isPraying ? t.prayerBoard.praying : t.prayerBoard.pray}</span>
                        {displayCount > 0 && <span className="tabular-nums">· {displayCount}</span>}
                      </button>

                      <button
                        type="button"
                        onClick={() => setEncourageTarget(r)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-foreground transition hover:bg-accent active:scale-[0.98]"
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.prayerBoard.encourage}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setCommitTarget(r)}
                        className={cn(
                          "inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition active:scale-[0.98]",
                          commitment
                            ? "border-success/35 bg-success/10 text-success"
                            : "border-border bg-card text-foreground hover:bg-accent",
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

                      {showConnect && (
                        <button
                          type="button"
                          disabled={isConnectSent}
                          onClick={() => setConnectTarget(r)}
                          className={cn(
                            "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition",
                            isConnected
                              ? "border-success/35 bg-success/10 text-success"
                              : isConnectSent
                                ? "border-border bg-secondary text-muted-foreground"
                                : "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:bg-amber-500/15",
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
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {r.status !== "answered" && (
                        <button
                          type="button"
                          onClick={() =>
                            ownAction(
                              () =>
                                isFirebase
                                  ? markFirebasePrayerAnswered(r.id)
                                  : markAns({ data: { id: r.id } }),
                              "Marked as answered — rejoicing with you.",
                            )
                          }
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-success/30 bg-success/12 px-3.5 py-1.5 text-xs font-medium text-success hover:bg-success/20"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> {t.prayerBoard.markAnswered}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelected(r)}
                        className="inline-flex min-h-10 items-center gap-1 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
                      >
                        <span>{t.prayerMap.prayersAndNotes}</span>
                        <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <p id="guidelines" className="text-xs text-muted-foreground text-center pt-2">
        {t.prayerMap.guidelinesNote}
      </p>

      {/* Share a Prayer Bottom Sheet (replaces giant inline form + 250-country <select>) */}
      {shareOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-foreground/30 backdrop-blur-xs"
          onClick={() => setShareOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Share a prayer"
            className="max-h-[90dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl border border-border/90 bg-background p-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl md:m-3 md:max-w-lg md:rounded-3xl md:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-border md:hidden" aria-hidden="true" />

            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                  {t.prayerMap.eyebrow}
                </p>
                <h2 className="mt-0.5 text-sm sm:text-base font-semibold text-foreground">
                  {t.prayerMap.sharePrayer}
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t.prayerMap.shareSheetSub}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                aria-label="Close share prayer"
                className="-mr-1.5 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <textarea
              value={msg}
              onChange={(e) => setMsg(e.target.value)}
              placeholder={t.prayerMap.sharePlaceholder}
              rows={3}
              maxLength={1000}
              className="w-full rounded-2xl border border-border bg-card p-3.5 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-none"
            />

            {/* Topic chips — tactile mobile selection instead of a native select */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-foreground">{t.prayerBoard.topicOptional}</p>
              <div className="flex flex-wrap gap-1.5">
                {PRAYER_CATEGORIES.map((c) => {
                  const active = cat === c;
                  const color = categoryColor(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCat(active ? "" : c)}
                      aria-pressed={active}
                      style={
                        active
                          ? { backgroundColor: color, borderColor: color, color: "#fff" }
                          : undefined
                      }
                      className={cn(
                        "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition active:scale-[0.97]",
                        !active && "border-border bg-card text-foreground hover:border-primary/40",
                      )}
                    >
                      {!active && (
                        <span className="h-2 w-2 rounded-full" style={{ background: color }} />
                      )}
                      {translateCategory(t, c)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mobile-first Location Row (replaces 250-country dropdown) */}
            <div className="rounded-2xl border border-border bg-card/70 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground">{t.prayerMap.locationOptional}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {t.prayerMap.locationPrivacy}
                  </p>
                </div>
                {pin && (
                  <button
                    type="button"
                    onClick={() => setPin(null)}
                    className="shrink-0 rounded-full px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    {t.prayerMap.clear}
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setLocationPickerOpen(true)}
                className="flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl border border-border bg-background px-3.5 py-2 text-left transition hover:border-primary/40 active:scale-[0.99]"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <MapPin
                    className={cn(
                      "h-4 w-4 shrink-0",
                      pin ? "text-success" : "text-muted-foreground",
                    )}
                    aria-hidden="true"
                  />
                  <span className="truncate text-sm font-medium text-foreground">
                    {pin ? pin.label : t.prayerMap.chooseRegion}
                  </span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
                  {pin ? t.prayerMap.change : t.prayerMap.search}
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </button>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={startDropPinMode}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
                >
                  <Crosshair className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  {t.prayerMap.tapOnMap}
                </button>
                <button
                  type="button"
                  disabled={locating}
                  onClick={useMyLocation}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-50"
                >
                  <LocateFixed className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  {locating ? t.prayerMap.locating : t.prayerMap.useMyLocation}
                </button>
                <button
                  type="button"
                  onClick={() => setLocationPickerOpen(true)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
                >
                  <Search className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  {t.prayerMap.searchRegion}
                </button>
              </div>
            </div>

            {/* Privacy toggles */}
            <div className="flex flex-wrap items-center gap-4 pt-0.5">
              <label className="inline-flex min-h-10 items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={anon}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setAnon(checked);
                    if (checked) setOpenToConnect(false);
                  }}
                  className="h-4 w-4 rounded accent-primary"
                />
                {t.prayerMap.shareAnonymously}
              </label>
              {isFirebase && !anon && (
                <label className="inline-flex min-h-10 items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={openToConnect}
                    onChange={(e) => setOpenToConnect(e.target.checked)}
                    className="h-4 w-4 rounded accent-primary"
                  />
                  {t.prayerBoard.openToConnecting}
                </label>
              )}
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end pt-1">
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-border bg-card px-5 py-2.5 text-sm font-medium text-foreground hover:bg-accent"
              >
                {t.profile.cancel}
              </button>
              <button
                type="button"
                onClick={() => submitMut.mutate()}
                disabled={!msg.trim() || submitMut.isPending}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-gradient-prayer px-6 py-2.5 text-sm font-medium text-primary-foreground shadow-soft disabled:opacity-50"
              >
                {submitMut.isPending ? t.prayerMap.sharing : t.prayerMap.shareBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Searchable Mobile Location Picker Sheet */}
      <LocationPickerSheet
        open={locationPickerOpen}
        countries={countries}
        activeCountries={activeCountryNames}
        currentLabel={pin?.label ?? null}
        locating={locating}
        onClose={() => setLocationPickerOpen(false)}
        onSelectRegion={handleSelectRegionFromPicker}
        onUseGPS={useMyLocation}
        onPickOnMap={startDropPinMode}
        onClearLocation={() => setPin(null)}
      />

      {/* Prayer Detail Bottom Sheet / Dialog */}
      {activeSelected &&
        (() => {
          const isOwn = Boolean(user?.id && activeSelected.user_id === user.id);
          const isPraying = Boolean(prayingIds[activeSelected.id]);
          const commitment = commitmentMap[activeSelected.id];
          const serverConnStatus = myConnections?.byPrayerId?.[activeSelected.id];
          const isConnected = serverConnStatus === "accepted";
          const isConnectSent =
            isConnected ||
            serverConnStatus === "pending" ||
            Boolean(connectSentIds[activeSelected.id]);
          const showConnect = isFirebase
            ? Boolean(activeSelected.openToConnect && !activeSelected.anonymous)
            : Boolean(!activeSelected.anonymous);
          const baseCount =
            typeof activeSelected.prayCount === "number" ? activeSelected.prayCount : 0;
          const displayCount = baseCount + (isPraying && !isFirebase ? 1 : 0);
          const countryLabel =
            countryByPrayerId.get(activeSelected.id) ??
            (activeSelected.lat != null && activeSelected.lng != null
              ? resolvePrayerCountry(activeSelected.lat, activeSelected.lng)
              : null);

          return (
            <div
              className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-foreground/30 backdrop-blur-xs"
              onClick={() => setSelected(null)}
            >
              <div
                role="dialog"
                aria-modal="true"
                className="max-h-[88dvh] overflow-y-auto overscroll-contain w-full md:max-w-md rounded-t-3xl md:rounded-3xl border border-border/90 bg-background p-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:p-6 md:m-3 space-y-4 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div
                  className="mx-auto h-1 w-10 rounded-full bg-border md:hidden"
                  aria-hidden="true"
                />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                      {activeSelected.category && (
                        <span
                          className="font-semibold"
                          style={{ color: categoryColor(activeSelected.category) }}
                        >
                          {translateCategory(t, activeSelected.category)}
                        </span>
                      )}
                      {activeSelected.category && <span aria-hidden="true">·</span>}
                      {countryLabel && (
                        <>
                          <span>{countryLabel}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>
                        {formatDistanceToNow(new Date(activeSelected.created_at), {
                          addSuffix: true,
                        })}
                      </span>
                      {activeSelected.status === "answered" && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-success">{t.prayerBoard.answeredBadge}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 -mr-1.5 -mt-1.5 shrink-0">
                    {!isOwn && (
                      <CalmOverflowMenu
                        label="More prayer options"
                        onHide={() => handleHidePrayer(activeSelected)}
                        onReport={() => setReportTarget(activeSelected)}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => setSelected(null)}
                      aria-label="Close"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-foreground whitespace-pre-line break-words">
                  {activeSelected.message}
                </p>

                {!isOwn ? (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => prayMut.mutate(activeSelected.id)}
                      disabled={prayMut.isPending}
                      className={cn(
                        "inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition-all disabled:opacity-50",
                        isPraying
                          ? "bg-gradient-prayer text-primary-foreground shadow-soft"
                          : "border border-primary/30 bg-primary/10 text-primary",
                      )}
                    >
                      <HandHeart className="h-3.5 w-3.5" />
                      <span>{isPraying ? t.prayerBoard.praying : t.prayerBoard.pray}</span>
                      {displayCount > 0 && <span className="tabular-nums">· {displayCount}</span>}
                    </button>

                    <button
                      type="button"
                      onClick={() => setEncourageTarget(activeSelected)}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-card border border-border px-4 py-2 text-xs font-medium hover:bg-accent"
                    >
                      <MessageCircle className="h-3.5 w-3.5" /> {t.prayerBoard.encourage}
                    </button>

                    <button
                      type="button"
                      onClick={() => setCommitTarget(activeSelected)}
                      className={cn(
                        "inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-medium",
                        commitment
                          ? "border-success/35 bg-success/10 text-success"
                          : "border-border bg-card hover:bg-accent",
                      )}
                    >
                      {commitment ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <CalendarCheck className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {commitment
                          ? `${t.prayerBoard.committed} · ${commitment.days}${t.prayerSheets.daySuffix}`
                          : t.prayerBoard.commit}
                      </span>
                    </button>

                    {showConnect && (
                      <button
                        type="button"
                        disabled={isConnectSent}
                        onClick={() => setConnectTarget(activeSelected)}
                        className={cn(
                          "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-medium",
                          isConnected
                            ? "border-success/35 bg-success/10 text-success"
                            : isConnectSent
                              ? "border-border bg-secondary text-muted-foreground"
                              : "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
                        )}
                      >
                        <Handshake className="h-3.5 w-3.5" />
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
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {activeSelected.status !== "answered" && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              ownAction(
                                () =>
                                  isFirebase
                                    ? markFirebasePrayerAnswered(activeSelected.id)
                                    : markAns({ data: { id: activeSelected.id } }),
                                "Marked as answered — rejoicing with you.",
                                false,
                              )
                            }
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-success/12 border border-success/30 px-4 py-2 text-xs font-medium text-success hover:bg-success/20"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> {t.prayerBoard.markAnswered}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditTarget(activeSelected)}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-card border border-border px-4 py-2 text-xs font-medium hover:bg-accent"
                          >
                            <Pencil className="h-3.5 w-3.5" /> {t.prayerBoard.edit}
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          ownAction(
                            () =>
                              isFirebase
                                ? removeFirebasePrayer(activeSelected.id)
                                : remove({ data: { id: activeSelected.id } }),
                            "Prayer removed.",
                            true,
                          )
                        }
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-card border border-border px-4 py-2 text-xs font-medium text-destructive hover:bg-accent"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> {t.prayerBoard.remove}
                      </button>
                    </div>
                    <PrayersReceived requestId={activeSelected.id} />
                  </div>
                )}
              </div>
            </div>
          );
        })()}

      {/* Shared Two-Way Action Sheets */}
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
