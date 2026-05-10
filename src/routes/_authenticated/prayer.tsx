import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listPrayerRequests, offerPrayer } from "@/lib/prayer.functions";
import { EmptyState } from "@/components/EmptyState";
import { HandHeart, Plus } from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/_authenticated/prayer")({
  component: PrayerPage,
});

function PrayerPage() {
  const list = useServerFn(listPrayerRequests);
  const pray = useServerFn(offerPrayer);
  const qc = useQueryClient();

  const { data = [], isLoading } = useQuery({
    queryKey: ["prayer-requests"],
    queryFn: () => list(),
  });

  const m = useMutation({
    mutationFn: (id: string) => pray({ data: { requestId: id } }),
    onSuccess: () => { toast.success("Held in prayer."); qc.invalidateQueries({ queryKey: ["prayer-requests"] }); },
    onError: () => toast.error("Couldn't record prayer."),
  });

  return (
    <div className="max-w-2xl mx-auto px-5 md:px-8 py-10 space-y-6 animate-fade-in">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-light">Prayer</h1>
        <Link to="/prayer/new" className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-primary text-primary-foreground text-sm">
          <Plus className="h-3.5 w-3.5" /> Request
        </Link>
      </header>

      {isLoading ? (
        <p className="text-sm text-muted-foreground py-12 text-center">…</p>
      ) : data.length === 0 ? (
        <EmptyState
          title="No requests yet."
          description="Be the first to share a need. The community is here to pray with you."
          action={{ label: "Request prayer", to: "/prayer/new" }}
        />
      ) : (
        <ul className="space-y-3">
          {data.map((r) => (
            <li key={r.id} className="selah-card p-5 space-y-3 animate-fade-up">
              {r.category && <p className="text-xs uppercase tracking-[0.2em] text-prayer">{r.category}</p>}
              <p className="text-sm text-foreground leading-relaxed">{r.message}</p>
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-muted-foreground">
                  {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}
                </span>
                <button
                  onClick={() => m.mutate(r.id)}
                  disabled={m.isPending}
                  className="inline-flex items-center gap-1.5 text-sm text-prayer hover:opacity-70 disabled:opacity-40"
                >
                  <HandHeart className="h-4 w-4" /> Pray
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
