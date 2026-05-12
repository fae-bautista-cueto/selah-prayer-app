import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { createPrayerRequest } from "@/lib/prayer.functions";
import { toast } from "sonner";
import { MapPin, ArrowLeft, Send, X } from "lucide-react";
import { WorldMap } from "@/components/prayer-map/WorldMap";

export const Route = createFileRoute("/_authenticated/prayer-map/new")({
  component: NewPrayerPage,
});

const CATEGORIES = ["Anxiety", "Fear", "Grief", "Family", "Healing", "Direction"];

function NewPrayerPage() {
  const navigate = useNavigate();
  const create = useServerFn(createPrayerRequest);
  const [message, setMessage] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [category, setCategory] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);

  function useMyLocation() {
    if (!navigator.geolocation) {
      toast.error("Geolocation isn't available.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setCoords({
          lat: Math.round(p.coords.latitude * 10) / 10,
          lng: Math.round(p.coords.longitude * 10) / 10,
        });
        setLocating(false);
        toast.success("Location added.");
      },
      () => {
        toast.error("Couldn't get location.");
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!message.trim() || busy) return;
    setBusy(true);
    try {
      await create({
        data: {
          message: message.trim(),
          anonymous,
          category: category ?? undefined,
          lat: coords?.lat,
          lng: coords?.lng,
        },
      });
      toast.success("Your request has been placed.");
      navigate({ to: "/prayer-map" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-5 py-8 pb-32 md:px-8 md:py-12 space-y-6 animate-fade-in">
      <header className="flex items-center justify-between">
        <Link
          to="/prayer-map"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Map
        </Link>
        <span className="inline-flex items-center gap-2 rounded-full bg-[var(--gradient-prayer)] px-3 py-1 text-xs font-medium uppercase tracking-wider text-primary-foreground shadow-soft">
          <MapPin className="h-3 w-3" /> Request prayer
        </span>
        <span className="w-12" />
      </header>

      <form onSubmit={submit} className="space-y-5">
        <div className="glass p-2 shadow-soft animate-fade-up">
          <textarea
            autoFocus
            rows={5}
            maxLength={1000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Share what's on your heart…"
            className="w-full bg-transparent p-3 text-base focus:outline-none resize-none"
          />
        </div>

        <div className="space-y-3 animate-fade-up">
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Category</p>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => setCategory(category === c ? null : c)}
                className={
                  "rounded-full px-4 py-1.5 text-sm font-medium transition-all " +
                  (category === c
                    ? "bg-gradient-to-r from-prayer to-primary text-primary-foreground shadow-soft"
                    : "bg-background/60 text-muted-foreground hover:text-foreground")
                }
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3 animate-fade-up">
          <div className="flex items-center justify-between">
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
              Place on the map (optional)
            </p>
            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={useMyLocation}
                disabled={locating}
                className="text-primary hover:opacity-80 disabled:opacity-50"
              >
                {locating ? "…" : "Use my location"}
              </button>
              {coords && (
                <button
                  type="button"
                  onClick={() => setCoords(null)}
                  className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3 w-3" /> Clear
                </button>
              )}
            </div>
          </div>

          <div className="glass relative overflow-hidden p-3 shadow-soft">
            <div className="pointer-events-none absolute inset-0 opacity-60 bg-[var(--gradient-hero)]" />
            <div className="relative">
              <WorldMap
                points={[]}
                pin={coords}
                onPlace={(lat, lng) => setCoords({ lat, lng })}
              />
            </div>
            <p className="text-[11px] text-center text-muted-foreground pt-2 flex items-center justify-center gap-1.5">
              <MapPin className="h-3 w-3 text-primary" />
              {coords
                ? `Pinned approx. ${coords.lat.toFixed(1)}, ${coords.lng.toFixed(1)}`
                : "Tap anywhere on the map to place a pin"}
            </p>
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-muted-foreground animate-fade-up">
          <input
            type="checkbox"
            checked={anonymous}
            onChange={(e) => setAnonymous(e.target.checked)}
          />
          Share anonymously
        </label>

        <button
          disabled={!message.trim() || busy}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--gradient-prayer)] px-5 py-3 text-sm font-medium text-primary-foreground shadow-soft transition-transform hover:scale-[1.01] disabled:opacity-40 disabled:hover:scale-100 animate-fade-up"
        >
          {busy ? "…" : <><Send className="h-3.5 w-3.5" /> Share request</>}
        </button>
      </form>
    </div>
  );
}
