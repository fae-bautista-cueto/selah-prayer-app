import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listMyCircles, createCircle } from "@/lib/circles.functions";
import { EmptyState } from "@/components/EmptyState";
import { useState } from "react";
import { toast } from "sonner";
import { Users } from "lucide-react";

export const Route = createFileRoute("/_authenticated/circles")({
  component: CirclesPage,
});

const SUGGESTED = ["Family", "Church", "Friends", "Bible Study"];

function CirclesPage() {
  const list = useServerFn(listMyCircles);
  const create = useServerFn(createCircle);
  const qc = useQueryClient();
  const [name, setName] = useState("");

  const { data = [], isLoading } = useQuery({ queryKey: ["circles"], queryFn: () => list() });

  const m = useMutation({
    mutationFn: (n: string) => create({ data: { name: n } }),
    onSuccess: () => {
      setName("");
      qc.invalidateQueries({ queryKey: ["circles"] });
    },
    onError: () => toast.error("Couldn't create circle."),
  });

  return (
    <div className="max-w-2xl mx-auto px-5 md:px-8 py-10 space-y-8 animate-fade-in pb-32">
      <header className="space-y-1">
        <h1 className="text-2xl font-light">Circles</h1>
        <p className="text-xs text-muted-foreground">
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
        <div className="selah-card p-2 flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="New circle name"
            maxLength={60}
            className="flex-1 bg-transparent px-3 py-2 text-sm focus:outline-none"
          />
          <button
            disabled={!name.trim() || m.isPending}
            className="px-4 py-2 rounded-full bg-primary text-primary-foreground text-sm disabled:opacity-40"
          >
            Create
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {SUGGESTED.map((s) => (
            <button
              type="button"
              key={s}
              onClick={() => setName(s)}
              className="px-3 py-1 rounded-full text-xs bg-card text-muted-foreground hover:text-foreground"
            >
              {s}
            </button>
          ))}
        </div>
      </form>

      {isLoading ? (
        <p className="text-sm text-muted-foreground py-12 text-center">…</p>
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
                className="selah-card p-5 flex items-center justify-between hover:shadow-soft transition-shadow animate-fade-up"
              >
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center">
                    <Users className="h-4 w-4 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">{c.name}</p>
                    <p className="text-xs text-muted-foreground">Tap to view</p>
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
