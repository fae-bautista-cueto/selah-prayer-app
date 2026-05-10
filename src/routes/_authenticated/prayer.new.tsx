import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { createPrayerRequest } from "@/lib/prayer.functions";
import { toast } from "sonner";
import { z } from "zod";

export const Route = createFileRoute("/_authenticated/prayer/new")({
  validateSearch: (s) => z.object({ from: z.string().optional() }).parse(s),
  component: NewPrayerPage,
});

function NewPrayerPage() {
  const navigate = useNavigate();
  const create = useServerFn(createPrayerRequest);
  const [message, setMessage] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!message.trim() || busy) return;
    setBusy(true);
    try {
      await create({ data: { message: message.trim(), anonymous } });
      toast.success("Your request has been shared.");
      navigate({ to: "/prayer" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="max-w-xl mx-auto px-5 md:px-8 py-10 space-y-6 animate-fade-in">
      <h1 className="text-xl font-light">Request prayer</h1>
      <form onSubmit={submit} className="space-y-4">
        <textarea
          autoFocus
          rows={6}
          maxLength={1000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Share what's on your heart…"
          className="w-full selah-card p-4 text-base bg-card focus:outline-none focus:ring-2 focus:ring-ring resize-none"
        />
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
          Share anonymously
        </label>
        <button disabled={!message.trim() || busy} className="px-5 py-2.5 rounded-full bg-primary text-primary-foreground text-sm disabled:opacity-40">
          Share request
        </button>
      </form>
    </div>
  );
}
