import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  listPrayerRequests, offerPrayer, createPrayerRequest,
  markPrayerAnswered, removePrayerRequest, respondToRequest, requestConnect, reportContent,
  type PrayerRequestRow,
} from "@/lib/prayer.functions";
import {
  createFirebasePrayer,
  listFirebasePrayers,
  markFirebasePrayerAnswered,
  offerFirebasePrayer,
  removeFirebasePrayer,
} from "@/integrations/firebase/client";
import { useAuth } from "@/hooks/use-auth";
import { useEffect, useState, useMemo } from "react";
import { toast } from "sonner";
import { Globe2, HandHeart, X, RefreshCw, MoreVertical, Flag, Link2, MessageCircle, CheckCircle2, Trash2, MapPin } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { PrayerGoogleMap, type MapPin as MapPinType } from "@/components/prayer/PrayerGoogleMap";
import { guessCountry } from "@/lib/regions";
import { useCountries } from "@/hooks/use-countries";
import { LoadingScreen } from "@/components/LoadingScreen";
import { categoryColor } from "@/lib/mapStyle";
import { cn } from "@/lib/utils";
import { PrayersReceived } from "@/components/prayer/PrayersReceived";

export const Route = createFileRoute("/_authenticated/prayer-map")({
  component: PrayerMapPage,
});

const CATEGORIES = ["Anxiety", "Family", "Faith", "Healing", "Provision", "Direction"] as const;
const GOOGLE_MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? "";

function PrayerMapPage() {
  const { user } = useAuth();
  const countries = useCountries();
  const list = useServerFn(listPrayerRequests);
  const pray = useServerFn(offerPrayer);
  const create = useServerFn(createPrayerRequest);
  const markAns = useServerFn(markPrayerAnswered);
  const remove = useServerFn(removePrayerRequest);
  const respond = useServerFn(respondToRequest);
  const connect = useServerFn(requestConnect);
  const report = useServerFn(reportContent);
  const qc = useQueryClient();

  const [selected, setSelected] = useState<PrayerRequestRow | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [cat, setCat] = useState<string>("");
  const [anon, setAnon] = useState(true);
  const [pin, setPin] = useState<{ lat: number; lng: number; label: string } | null>(null);
  const [regionCode, setRegionCode] = useState("");
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [encourageFor, setEncourageFor] = useState<string | null>(null);
  const [encourageNote, setEncourageNote] = useState("");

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

  const isFirebase = user?.provider === "firebase";

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["prayer-requests", user?.provider],
    enabled: Boolean(user),
    queryFn: async () => {
      if (isFirebase && user) {
        try {
          const rows = await listFirebasePrayers(user.id);
          return { items: rows as PrayerRequestRow[], error: null };
        } catch (err) {
          return { items: [] as PrayerRequestRow[], error: err instanceof Error ? err.message : "Couldn't load prayers." };
        }
      }
      return list();
    },
    staleTime: 30_000,
  });

  const items = useMemo(() => data?.items ?? [], [data?.items]);
  const loadError = data?.error ?? null;

  const filtered = useMemo(
    () => filter ? items.filter(r => (r.category ?? "").toLowerCase() === filter.toLowerCase()) : items,
    [items, filter],
  );

  const mapPins: MapPinType[] = useMemo(
    () => filtered
      .filter(r => r.lat != null && r.lng != null)
      .map(r => ({ id: r.id, lat: r.lat as number, lng: r.lng as number, category: r.category })),
    [filtered],
  );

  const pinless = useMemo(() => filtered.filter(r => r.lat == null || r.lng == null), [filtered]);
  const byId = useMemo(() => new Map(items.map(r => [r.id, r])), [items]);

  const m = useMutation({
    mutationFn: async (id: string) => {
      if (isFirebase) {
        await offerFirebasePrayer(id);
      } else {
        await pray({ data: { requestId: id } });
      }
    },
    onSuccess: () => {
      toast.success("Held in prayer.");
      qc.invalidateQueries({ queryKey: ["prayer-requests"] });
      qc.invalidateQueries({ queryKey: ["my-stats"] });
    },
    onError: () => toast.error("Couldn't record prayer."),
  });

  const encourageMut = useMutation({
    mutationFn: async ({ id, body }: { id: string; body: string }) => {
      if (isFirebase) return;
      await respond({ data: { requestId: id, body } });
    },
    onSuccess: () => {
      toast.success("Encouragement sent. Waiting for approval.");
      setEncourageFor(null);
      setEncourageNote("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const submitMut = useMutation({
    mutationFn: async () => {
      if (isFirebase && user) {
        await createFirebasePrayer(user.id, {
          message: msg.trim(),
          anonymous: anon,
          category: cat || undefined,
          lat: pin?.lat,
          lng: pin?.lng,
        });
        return;
      }
      await create({
        data: {
          message: msg.trim(),
          anonymous: anon,
          category: cat || undefined,
          lat: pin?.lat,
          lng: pin?.lng,
        },
      });
    },
    onSuccess: () => {
      toast.success("Prayer shared.");
      setMsg(""); setCat(""); setPin(null); setRegionCode("");
      qc.invalidateQueries({ queryKey: ["prayer-requests"] });
      qc.invalidateQueries({ queryKey: ["my-stats"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function ownAction(fn: () => Promise<unknown>, successMsg: string) {
    fn()
      .then(() => {
        toast.success(successMsg);
        qc.invalidateQueries({ queryKey: ["prayer-requests"] });
        qc.invalidateQueries({ queryKey: ["my-stats"] });
        setSelected(null);
        setOpenMenu(null);
      })
      .catch((e: Error) => toast.error(e.message));
  }

  function useMyLocation() {
    if (!("geolocation" in navigator)) {
      toast.error("Geolocation isn't available on this device.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        // Coarse ~1km precision so a home/work address can't be pinpointed.
        const lat = Math.round(pos.coords.latitude * 100) / 100;
        const lng = Math.round(pos.coords.longitude * 100) / 100;

        setPin({ lat, lng, label: guessCountry(lat, lng) });
        setRegionCode("");
        toast.success("Location set.");
      },
      () => toast.error("Couldn't get your location."),
      { enableHighAccuracy: false, timeout: 8000 },
    );
  }

  function chooseRegion(code: string) {
    setRegionCode(code);
    if (!code) { setPin(null); return; }
    const r = countries.find(x => x.code === code);
    if (r) setPin({ lat: r.lat, lng: r.lng, label: r.name });
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 pb-12 sm:px-6 md:px-8 md:py-14 space-y-6 sm:space-y-8 animate-fade-in">
      <header>
        <span className="inline-flex items-center gap-2 rounded-full bg-gradient-prayer px-3 py-1 text-xs font-medium uppercase tracking-wider text-primary-foreground shadow-soft">
          <Globe2 className="h-3 w-3" /> The Prayer Map
        </span>
        <h1 className="mt-4 text-3xl font-semibold md:text-[42px]">Prayer around the world.</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground md:text-base">
          Quiet prayers from believers around the world.
          <Link to="/guidelines" className="ml-2 underline underline-offset-4 hover:text-foreground">Community guidelines</Link>
        </p>
      </header>

      {loadError && (
        <div className="selah-card flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <p className="text-muted-foreground">Couldn't load prayer requests right now.</p>
          <button onClick={() => refetch()} disabled={isFetching}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-gradient-cta px-4 py-2 text-xs font-medium text-primary-foreground shadow-soft disabled:opacity-50">
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} /> Retry
          </button>
        </div>
      )}

      {/* Category filter chips — colored by category */}
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setFilter(null)} aria-pressed={filter === null}
          className={cn("inline-flex min-h-10 items-center rounded-full px-4 py-2 text-xs font-medium border transition-all active:scale-[0.97]",
            filter === null ? "bg-foreground text-background border-transparent" : "bg-card border-border text-foreground hover:border-primary/40")}>
          All
        </button>
        {CATEGORIES.map(c => {
          const active = filter === c;
          const color = categoryColor(c);
          return (
            <button key={c} onClick={() => setFilter(active ? null : c)} aria-pressed={active}
              style={active ? { backgroundColor: color, borderColor: color, color: "#fff" } : undefined}
              className={cn("inline-flex min-h-10 items-center rounded-full px-4 py-2 text-xs font-medium border transition-all active:scale-[0.97]",
                !active && "bg-card border-border text-foreground hover:border-primary/40")}>
              <span className="inline-flex items-center gap-1.5">
                {!active && <span className="h-2 w-2 rounded-full" style={{ background: color }} />}
                {c}
              </span>
            </button>
          );
        })}
      </div>

      <div className="selah-card relative overflow-hidden p-3 md:p-5">
        <PrayerGoogleMap
          pins={mapPins}
          apiKey={GOOGLE_MAPS_KEY}
          onSelect={(id) => setSelected(byId.get(id) ?? null)}
          onPlace={(lat, lng) => { setPin({ lat, lng, label: guessCountry(lat, lng) }); setRegionCode(""); }}
          placedPin={pin ? { lat: pin.lat, lng: pin.lng } : null}
        />
        {isLoading ? (
          <div className="py-3"><LoadingScreen variant="inline" caption="Gathering prayers…" /></div>
        ) : mapPins.length === 0 && !loadError ? (
          <p className="text-xs text-center text-muted-foreground py-3">
            {filter ? `No ${filter.toLowerCase()} prayers placed yet.` : "No prayers placed on the map yet. Be the first below."}
          </p>
        ) : null}
      </div>

      {/* Inline submission form */}
      <section className="selah-card p-4 md:p-5 space-y-3.5">
        <div>
          <h2 className="text-sm font-medium">Share a prayer</h2>
          <p className="text-xs text-muted-foreground mt-0.5">Write what's on your heart, then choose where you're praying from.</p>
        </div>
        <textarea value={msg} onChange={e => setMsg(e.target.value)} placeholder="What can we pray for?"
          rows={3} maxLength={1000}
          className="w-full rounded-2xl border border-border bg-background/60 p-3 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none"
        />
        <div className="flex flex-wrap gap-3 items-center">
          <select value={cat} onChange={e => setCat(e.target.value)}
            className="min-h-11 max-w-full min-w-0 flex-1 sm:flex-initial rounded-full border border-border bg-card px-3.5 py-2 text-base sm:text-xs focus:outline-none focus:ring-2 focus:ring-ring">
            <option value="">Category…</option>
            {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <label className="inline-flex min-h-10 items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
            <input type="checkbox" checked={anon} onChange={e => setAnon(e.target.checked)} className="h-4 w-4 rounded" /> Anonymous
          </label>
        </div>

        {/* Location step */}
        <div className="rounded-2xl border border-border/70 bg-background/40 p-3.5 space-y-2.5">
          <p className="text-xs font-medium">Where are you praying from?</p>
          <p className="text-[11px] text-muted-foreground">Share your location so others can pray with you from where you are.</p>
          <div className="flex flex-wrap gap-2 items-center">
            <button type="button" onClick={useMyLocation}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-card border border-border px-4 py-2 text-xs font-medium hover:bg-accent">
              <MapPin className="h-3.5 w-3.5" /> Use my location
            </button>
            <span className="text-[11px] text-muted-foreground">or</span>
            <select value={regionCode} onChange={e => chooseRegion(e.target.value)}
              className="min-h-11 max-w-full min-w-0 flex-1 sm:flex-initial truncate rounded-full border border-border bg-card px-3.5 py-2 text-base sm:text-xs focus:outline-none focus:ring-2 focus:ring-ring">
              <option value="">Choose a region…</option>
              {countries.map(r => <option key={r.code} value={r.code}>{r.name}</option>)}
            </select>
            {pin && (
              <span className="text-xs text-muted-foreground inline-flex items-center gap-1.5">
                📍 {pin.label}
                <button type="button" onClick={() => { setPin(null); setRegionCode(""); }} className="underline px-1 py-1">clear</button>
              </span>
            )}
          </div>
        </div>

        <div className="flex justify-end">
          <button onClick={() => submitMut.mutate()} disabled={!msg.trim() || submitMut.isPending}
            className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-1.5 rounded-full bg-gradient-prayer px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-soft disabled:opacity-50">
            {submitMut.isPending ? "…" : "Share prayer"}
          </button>
        </div>
      </section>

      {pinless.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">Recent prayers (no location)</h2>
          <ul className="space-y-2">
            {pinless.slice(0, 20).map(r => (
              <li key={r.id} className="selah-card p-4 animate-fade-up">
                <div className="flex items-start justify-between gap-3">
                  <button onClick={() => setSelected(r)} className="flex-1 text-left">
                    <div className="flex items-center gap-2">
                      {r.category && <span className="text-[10px] uppercase tracking-[0.2em]" style={{ color: categoryColor(r.category) }}>{r.category}</span>}
                      {r.status === "answered" && <span className="text-[10px] uppercase tracking-[0.2em] text-success">Answered</span>}
                    </div>
                    <p className="mt-1 line-clamp-3 text-sm text-foreground/90">{r.message}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">{formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}</p>
                  </button>
                  <div className="relative" onClick={(ev) => ev.stopPropagation()}>
                    <button onClick={() => setOpenMenu(openMenu === r.id ? null : r.id)} aria-label="More" className="-mr-1.5 -mt-1 flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground">
                      <MoreVertical className="h-4 w-4" />
                    </button>
                    {openMenu === r.id && (
                      <div className="absolute right-0 top-9 z-10 selah-card p-1.5 min-w-[196px] text-sm shadow-lg">
                        {r.user_id === user?.id ? (
                          <>
                            {r.status !== "answered" && (
                              <button onClick={() => ownAction(() => (isFirebase ? markFirebasePrayerAnswered(r.id) : markAns({ data: { id: r.id } })), "Marked answered.")}
                                className="w-full min-h-10 text-left px-3 py-2 rounded-xl hover:bg-accent flex items-center gap-2">
                                <CheckCircle2 className="h-4 w-4" /> Mark answered
                              </button>
                            )}
                            <button onClick={() => ownAction(() => (isFirebase ? removeFirebasePrayer(r.id) : remove({ data: { id: r.id } })), "Removed.")}
                              className="w-full min-h-10 text-left px-3 py-2 rounded-xl hover:bg-accent flex items-center gap-2 text-destructive">
                              <Trash2 className="h-4 w-4" /> Remove
                            </button>
                          </>
                        ) : (
                          <>
                            <button onClick={() => { setEncourageFor(r.id); setEncourageNote(""); setOpenMenu(null); }}
                              className="w-full min-h-10 text-left px-3 py-2 rounded-xl hover:bg-accent flex items-center gap-2">
                              <MessageCircle className="h-4 w-4" /> Send encouragement
                            </button>
                            {!r.anonymous && (
                              <button onClick={() => connect({ data: { requestId: r.id } }).then(() => { toast.success("Connect request sent."); setOpenMenu(null); }).catch((e: Error) => toast.error(e.message))}
                                className="w-full min-h-10 text-left px-3 py-2 rounded-xl hover:bg-accent flex items-center gap-2">
                                <Link2 className="h-4 w-4" /> Request to connect
                              </button>
                            )}
                            <button onClick={() => report({ data: { subjectType: "prayer", subjectId: r.id } }).then(() => { toast.success("Reported."); setOpenMenu(null); qc.invalidateQueries({ queryKey: ["prayer-requests"] }); }).catch((e: Error) => toast.error(e.message))}
                              className="w-full min-h-10 text-left px-3 py-2 rounded-xl hover:bg-accent flex items-center gap-2 text-destructive">
                              <Flag className="h-4 w-4" /> Report
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p id="guidelines" className="text-xs text-muted-foreground text-center pt-4">
        Selah is a support space — not a platform for doctrine, debate, or recruitment. Be kind. Be honest.
      </p>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-foreground/20 backdrop-blur-sm animate-fade-in" onClick={() => setSelected(null)}>
          <div className="max-h-[88dvh] overflow-y-auto w-full md:max-w-md selah-card rounded-t-3xl md:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:p-6 md:m-3 space-y-4 animate-fade-up" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {selected.category && (
                    <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] uppercase tracking-[0.2em] text-white"
                      style={{ background: categoryColor(selected.category) }}>
                      {selected.category}
                    </span>
                  )}
                  {selected.status === "answered" && (
                    <span className="text-[10px] uppercase tracking-[0.2em] text-success">Answered</span>
                  )}
                </div>
                {selected.lat != null && selected.lng != null && (
                  <p className="text-[11px] text-muted-foreground mt-1">From {guessCountry(selected.lat, selected.lng)}</p>
                )}
                <p className="text-xs text-muted-foreground">{formatDistanceToNow(new Date(selected.created_at), { addSuffix: true })}</p>
              </div>
              <button onClick={() => setSelected(null)} aria-label="Close" className="-mr-1.5 -mt-1.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-base leading-relaxed text-foreground">
              {selected.anonymous && selected.lat != null && selected.lng != null
                ? `A quiet prayer from ${guessCountry(selected.lat, selected.lng)}.`
                : selected.message}
            </p>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => m.mutate(selected.id)} disabled={m.isPending}
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-gradient-prayer px-4 py-2 text-sm font-medium text-primary-foreground shadow-soft disabled:opacity-50">
                <HandHeart className="h-4 w-4" /> Pray for this
              </button>
              {selected.user_id !== user?.id ? (
                <>
                  <button
                    onClick={() => {
                      setEncourageFor(selected.id);
                      setEncourageNote("");
                    }}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-card border border-border px-4 py-2 text-xs font-medium hover:bg-accent"
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> Encourage
                  </button>
                  {!selected.anonymous && (
                    <button onClick={() => connect({ data: { requestId: selected.id } }).then(() => toast.success("Connect request sent.")).catch((e: Error) => toast.error(e.message))}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-card border border-border px-4 py-2 text-xs font-medium hover:bg-accent">
                      <Link2 className="h-3.5 w-3.5" /> Connect
                    </button>
                  )}
                  <button
                    onClick={() =>
                      report({ data: { subjectType: "prayer", subjectId: selected.id } })
                        .then(() => {
                          toast.success("Reported.");
                          setSelected(null);
                          qc.invalidateQueries({ queryKey: ["prayer-requests"] });
                        })
                        .catch((e: Error) => toast.error(e.message))
                    }
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-card border border-border px-4 py-2 text-xs font-medium text-destructive hover:bg-accent"
                  >
                    <Flag className="h-3.5 w-3.5" /> Report
                  </button>
                </>
              ) : (
                <>
                  {selected.status !== "answered" && (
                    <button onClick={() => ownAction(() => (isFirebase ? markFirebasePrayerAnswered(selected.id) : markAns({ data: { id: selected.id } })), "Marked answered.")}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-card border border-border px-4 py-2 text-xs font-medium hover:bg-accent">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Mark answered
                    </button>
                  )}
                  <button onClick={() => ownAction(() => (isFirebase ? removeFirebasePrayer(selected.id) : remove({ data: { id: selected.id } })), "Removed.")}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-card border border-border px-4 py-2 text-xs font-medium text-destructive hover:bg-accent">
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                </>
              )}
            </div>
            {selected.user_id === user?.id && <PrayersReceived requestId={selected.id} />}
          </div>
        </div>
      )}

      {encourageFor && (
        <div className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-foreground/25 backdrop-blur-sm animate-fade-in" onClick={() => setEncourageFor(null)}>
          <div className="max-h-[88dvh] overflow-y-auto w-full md:max-w-md selah-card rounded-t-3xl md:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:m-3 space-y-4 animate-fade-up" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-medium">Send encouragement</h2>
              <button onClick={() => setEncourageFor(null)} aria-label="Close" className="-mr-1.5 flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              Your message goes to the person who shared this prayer once approved.
            </p>
            <textarea
              autoFocus
              rows={4}
              maxLength={500}
              value={encourageNote}
              onChange={(e) => setEncourageNote(e.target.value)}
              placeholder="A short word of support…"
              className="w-full rounded-2xl border border-border bg-background/60 p-3 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setEncourageFor(null)} className="min-h-11 rounded-full px-5 py-2 text-sm bg-card border border-border hover:bg-accent">Cancel</button>
              <button
                onClick={() => encourageMut.mutate({ id: encourageFor, body: encourageNote.trim() })}
                disabled={!encourageNote.trim() || encourageMut.isPending}
                className="min-h-11 rounded-full bg-gradient-cta px-5 py-2 text-sm font-medium text-primary-foreground shadow-soft disabled:opacity-50"
              >
                {encourageMut.isPending ? "Sending…" : "Send"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
