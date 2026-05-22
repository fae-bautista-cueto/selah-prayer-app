import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getCircle } from "@/lib/circles.functions";
import { offerPrayer } from "@/lib/prayer.functions";
import { ArrowLeft, HandHeart } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { LoadingScreen } from "@/components/LoadingScreen";

export const Route = createFileRoute("/_authenticated/circles/$circleId")({
  component: CircleDetail,
});

function CircleDetail() {
  const { circleId } = Route.useParams();
  const fetcher = useServerFn(getCircle);
  const pray = useServerFn(offerPrayer);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["circle", circleId],
    queryFn: () => fetcher({ data: { id: circleId } }),
  });

  const m = useMutation({
    mutationFn: (id: string) => pray({ data: { requestId: id } }),
    onSuccess: () => {
      toast.success("Held in prayer.");
      qc.invalidateQueries({ queryKey: ["circle", circleId] });
    },
    onError: () => toast.error("Couldn't record prayer."),
  });

  if (isLoading || !data) {
    return <LoadingScreen variant="inline" />;
  }

  return (
    <div className="max-w-2xl mx-auto px-5 md:px-8 py-10 space-y-8 animate-fade-in pb-32">
      <Link
        to="/circles"
        className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Circles
      </Link>

      <header className="space-y-1">
        <p className="text-xs uppercase tracking-[0.25em] text-muted-foreground">Circle</p>
        <h1 className="text-2xl font-light">{data.circle.name}</h1>
        <p className="text-xs text-muted-foreground">
          {data.members.length} member{data.members.length === 1 ? "" : "s"} · {data.requests.length}{" "}
          active prayer{data.requests.length === 1 ? "" : "s"}
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="text-xs uppercase tracking-[0.25em] text-muted-foreground">Prayer requests</h2>
        {data.requests.length === 0 ? (
          <div className="selah-card p-6 text-center">
            <p className="text-sm text-muted-foreground">No requests yet in this circle.</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {data.requests.map((r) => (
              <li key={r.id} className="selah-card p-5 space-y-3 animate-fade-up">
                {r.category && (
                  <p className="text-[10px] uppercase tracking-[0.2em] text-prayer">{r.category}</p>
                )}
                <p className="text-sm leading-relaxed">{r.message}</p>
                <div className="flex items-center justify-between">
                  <p className="text-xs text-muted-foreground">
                    {r.anonymous ? "Anonymous" : "A member"} ·{" "}
                    {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}
                  </p>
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
      </section>
    </div>
  );
}
