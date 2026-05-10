import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listMyCircles, createCircle } from "@/lib/circles.functions";
import { EmptyState } from "@/components/EmptyState";
import { useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/circles")({
  component: CirclesPage,
});

function CirclesPage() {
  const list = useServerFn(listMyCircles);
  const create = useServerFn(createCircle);
  const qc = useQueryClient();
  const [name, setName] = useState("");

  const { data = [], isLoading } = useQuery({ queryKey: ["circles"], queryFn: () => list() });
  const m = useMutation({
    mutationFn: (n: string) => create({ data: { name: n } }),
    onSuccess: () => { setName(""); qc.invalidateQueries({ queryKey: ["circles"] }); },
    onError: () => toast.error("Couldn't create circle."),
  });

  return (
    <div className="max-w-2xl mx-auto px-5 md:px-8 py-10 space-y-8 animate-fade-in">
      <h1 className="text-xl font-light">Circles</h1>

      <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) m.mutate(name.trim()); }} className="flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New circle name"
          maxLength={60}
          className="flex-1 px-4 py-2.5 rounded-full border border-border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <button disabled={!name.trim() || m.isPending} className="px-4 py-2.5 rounded-full bg-primary text-primary-foreground text-sm disabled:opacity-40">
          Create
        </button>
      </form>

      {isLoading ? (
        <p className="text-sm text-muted-foreground py-12 text-center">…</p>
      ) : data.length === 0 ? (
        <EmptyState title="No circles yet." description="Create one to share prayer with family, friends, or your church." />
      ) : (
        <ul className="space-y-3">
          {data.map((c) => (
            <li key={c.id}>
              <Link to="/circles/$circleId" params={{ circleId: c.id }} className="selah-card p-5 block hover:border-primary/40 transition-colors">
                <p className="text-sm font-medium">{c.name}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
