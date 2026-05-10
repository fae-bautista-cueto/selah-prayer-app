import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getCircle } from "@/lib/circles.functions";
import { formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/_authenticated/circles/$circleId")({
  component: CircleDetail,
});

function CircleDetail() {
  const { circleId } = Route.useParams();
  const fetcher = useServerFn(getCircle);
  const { data, isLoading } = useQuery({
    queryKey: ["circle", circleId],
    queryFn: () => fetcher({ data: { id: circleId } }),
  });

  if (isLoading || !data) return <div className="p-8 text-center text-sm text-muted-foreground">…</div>;

  return (
    <div className="max-w-2xl mx-auto px-5 md:px-8 py-10 space-y-8 animate-fade-in">
      <header className="space-y-1">
        <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Circle</p>
        <h1 className="text-xl font-light">{data.circle.name}</h1>
        <p className="text-xs text-muted-foreground">{data.members.length} member{data.members.length === 1 ? "" : "s"}</p>
      </header>

      <section className="space-y-3">
        <h2 className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Shared requests</h2>
        {data.requests.length === 0 ? (
          <p className="text-sm text-muted-foreground">No requests yet in this circle.</p>
        ) : (
          <ul className="space-y-3">
            {data.requests.map((r) => (
              <li key={r.id} className="selah-card p-5 space-y-2">
                <p className="text-sm leading-relaxed">{r.message}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
