import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { createPrayerRequest } from "@/lib/prayer.functions";
import { toast } from "sonner";
import { MapPin } from "lucide-react";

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
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        // Round to ~1 decimal (~11km) for privacy
        setCoords({
          lat: Math.round(p.coords.latitude * 10) / 10,
          lng: Math.round(p.coords.longitude * 10) / 10,
        });
        setLocating(false);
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
    <div className="max-w-xl mx-auto px-5 md:px-8 py-10 space-y-6 animate-fade-in pb-32">
      <h1 className="text-xl font-light">Request prayer</h1>
      <form onSubmit={submit} className="space-y-5">
        <div className="selah-card p-2">
          <textarea
            autoFocus
            rows={6}
            maxLength={1000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Share what's on your heart…"
            className="w-full bg-transparent p-3 text-base focus:outline-none resize-none"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <button
              type="button"
              key={c}
              onClick={() => setCategory(category === c ? null : c)}
              className={
                "px-3.5 py-1.5 rounded-full text-sm transition-colors " +
                (category === c
                  ? "bg-primary text-primary-foreground"
                  : "bg-card text-muted-foreground hover:text-foreground")
              }
            >
              {c}
            </button>
          ))}
        </div>

        <div className="selah-card p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm">
            <MapPin className="h-4 w-4 text-primary" />
            <span className="text-muted-foreground">
              {coords
                ? `Approx. ${coords.lat.toFixed(1)}, ${coords.lng.toFixed(1)}`
                : "Add to the map (optional)"}
            </span>
          </div>
          <button
            type="button"
            onClick={useMyLocation}
            disabled={locating}
            className="text-sm text-primary hover:opacity-80 disabled:opacity-50"
          >
            {coords ? "Update" : locating ? "…" : "Use my location"}
          </button>
        </div>

        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={anonymous}
            onChange={(e) => setAnonymous(e.target.checked)}
          />
          Share anonymously
        </label>

        <button
          disabled={!message.trim() || busy}
          className="w-full px-5 py-2.5 rounded-full bg-primary text-primary-foreground text-sm disabled:opacity-40 shadow-soft"
        >
          {busy ? "…" : "Share request"}
        </button>
      </form>
    </div>
  );
}
