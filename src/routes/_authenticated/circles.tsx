import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listMyCircles, createCircle } from "@/lib/circles.functions";
import { EmptyState } from "@/components/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { useState } from "react";
import { toast } from "sonner";
import { Sparkles, Users } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/_authenticated/circles")({
  component: CirclesPage,
});

const SUGGESTED = ["Family", "Church", "Friends", "Bible Study"];

function CirclesPage() {
  const list = useServerFn(listMyCircles);
  const create = useServerFn(createCircle);
  const qc = useQueryClient();
  const [name, setName] = useState("");

  const { data = [], isLoading } = useQuery({
    queryKey: ["circles"],
    queryFn: () => list(),
    staleTime: 30_000,
  });

  const m = useMutation({
    mutationFn: (n: string) => create({ data: { name: n } }),
    onSuccess: () => {
      setName("");
      qc.invalidateQueries({ queryKey: ["circles"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Couldn't create circle."),
  });

  return (
    <div className="mx-auto max-w-3xl px-5 py-10 pb-32 md:px-8 space-y-8 animate-fade-in">
      <header className="space-y-1">
        <span className="inline-flex items-center gap-2 rounded-full bg-[var(--gradient-cta)] px-3 py-1 text-xs font-medium uppercase tracking-wider text-primary-foreground shadow-soft">
          <Sparkles className="h-3 w-3" /> Private Circles
        </span>
        <h1 className="mt-4 text-3xl font-semibold md:text-[42px]">Prayer with trusted people.</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground md:text-base">
          Private groups for the people closest to you.
        </p>
      </header>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) m.mutate(name.trim());
        }}
        className="space-y-3"
      >
        <div className="glass flex gap-2 p-2 shadow-soft">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="New circle name"
            maxLength={60}
            className="flex-1 bg-transparent px-3 py-2 text-sm focus:outline-none"
          />
          <button
            disabled={!name.trim() || m.isPending || data.length >= 3}
            className="rounded-full bg-[var(--gradient-cta)] px-4 py-2 text-sm font-medium text-primary-foreground shadow-soft disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Create
          </button>
        </div>
        <p className="text-[11px] text-muted-foreground px-1">
          {data.length}/3 circles · up to 50 members each · keep it close.
        </p>
        <div className="flex flex-wrap gap-2">
          {SUGGESTED.map((s) => (
            <button
              type="button"
              key={s}
              onClick={() => setName(s)}
              className="rounded-full bg-background/60 px-3 py-1 text-xs text-muted-foreground hover:text-foreground"
            >
              {s}
            </button>
          ))}
        </div>
      </form>

      {isLoading ? (
        <ul className="space-y-3">
          {[0, 1, 2].map((i) => (
            <li key={i} className="glass flex items-center gap-3 p-5 shadow-soft">
              <Skeleton className="h-9 w-9 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3 w-1/3" />
                <Skeleton className="h-2.5 w-1/4" />
              </div>
            </li>
          ))}
        </ul>
      ) : data.length === 0 ? (
        <EmptyState
          title="No circles yet."
          description="Create one for family, church, or friends."
        />
      ) : (
        <ul className="space-y-3">
          {data.map((c) => (
            <li key={c.id}>
              <Link
                to="/circles/$circleId"
                params={{ circleId: c.id }}
                className="glass flex items-center justify-between p-5 shadow-soft transition-transform hover:scale-[1.01] animate-fade-up"
              >
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center">
                    <Users className="h-4 w-4 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">{c.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {c.member_count} {c.member_count === 1 ? "member" : "members"} · active {formatDistanceToNow(new Date(c.last_activity_at), { addSuffix: true })}
                    </p>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
