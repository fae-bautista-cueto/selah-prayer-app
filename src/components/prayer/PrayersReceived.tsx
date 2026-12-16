import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { formatDistanceToNow } from "date-fns";
import { Check, HandHeart, Link2, MessageCircle, X } from "lucide-react";
import { toast } from "sonner";
import {
  listReceivedForRequest,
  decideResponse,
  respondToConnect,
} from "@/lib/prayer.functions";

import { useAuth } from "@/hooks/use-auth";

/** What has come back on a prayer you posted: prayers, notes to approve, connect requests. */
export function PrayersReceived({ requestId }: { requestId: string }) {
  const { user } = useAuth();
  const isFirebase = user?.provider === "firebase";
  const qc = useQueryClient();
  const list = useServerFn(listReceivedForRequest);
  const decide = useServerFn(decideResponse);
  const connect = useServerFn(respondToConnect);

  const key = ["prayers-received", requestId];
  const { data, isLoading } = useQuery({
    queryKey: key,
    enabled: !isFirebase,
    queryFn: () => list({ data: { requestId } }),
  });

  const after = () => {
    qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries({ queryKey: ["prayer-requests"] });
  };

  const noteMut = useMutation({
    mutationFn: (v: { responseId: string; decision: "approved" | "declined" }) =>
      decide({ data: { requestId, ...v } }),
    onSuccess: (_r, v) => { after(); toast.success(v.decision === "approved" ? "Note kept." : "Note declined."); },
    onError: (e: Error) => toast.error(e.message),
  });

  const connectMut = useMutation({
    mutationFn: (v: { connectId: string; decision: "accepted" | "declined" }) =>
      connect({ data: { requestId, ...v } }),
    onSuccess: (_r, v) => { after(); toast.success(v.decision === "accepted" ? "Connection accepted." : "Request declined."); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isFirebase) return null;

  if (isLoading) {
    return <p className="text-xs text-muted-foreground">Checking what's come back…</p>;
  }
  if (!data) return null;

  const nothing =
    data.prayCount === 0 && data.pending.length === 0 && data.approved.length === 0 && data.connects.length === 0;

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-background/60 p-4">
      <h3 className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Prayers received</h3>

      {nothing ? (
        <p className="text-xs text-muted-foreground">No one has responded yet — your prayer is still on the map.</p>
      ) : (
        <>
          <p className="inline-flex items-center gap-1.5 text-sm">
            <HandHeart className="h-3.5 w-3.5 text-primary" />
            {data.prayCount} {data.prayCount === 1 ? "person has prayed" : "people have prayed"}
            {data.lastPrayedAt && (
              <span className="text-[11px] text-muted-foreground">
                · last {formatDistanceToNow(new Date(data.lastPrayedAt), { addSuffix: true })}
              </span>
            )}
          </p>

          {data.pending.length > 0 && (
            <div className="space-y-2">
              <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Encouragements waiting</p>
              {data.pending.map((r) => (
                <div key={r.id} className="space-y-2 rounded-xl border border-border bg-card p-3">
                  <p className="text-sm leading-relaxed">{r.body}</p>
                  <p className="text-[11px] text-muted-foreground">
                    from {r.from ?? "someone"} · {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => noteMut.mutate({ responseId: r.id, decision: "approved" })}
                      disabled={noteMut.isPending}
                      className="inline-flex items-center gap-1 rounded-full bg-gradient-cta px-3 py-1.5 text-[11px] font-medium text-primary-foreground shadow-soft disabled:opacity-50"
                    >
                      <Check className="h-3 w-3" /> Approve
                    </button>
                    <button
                      onClick={() => noteMut.mutate({ responseId: r.id, decision: "declined" })}
                      disabled={noteMut.isPending}
                      className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1.5 text-[11px] hover:bg-accent disabled:opacity-50"
                    >
                      <X className="h-3 w-3" /> Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {data.approved.length > 0 && (
            <div className="space-y-2">
              <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Encouragements</p>
              {data.approved.map((r) => (
                <div key={r.id} className="rounded-xl border border-border bg-card p-3">
                  <p className="inline-flex items-start gap-1.5 text-sm leading-relaxed">
                    <MessageCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    {r.body}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">from {r.from ?? "someone"}</p>
                </div>
              ))}
            </div>
          )}

          {data.connects.length > 0 && (
            <div className="space-y-2">
              <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Connect requests</p>
              <p className="text-[11px] text-muted-foreground">
                Both of you must agree before any messaging opens.
              </p>
              {data.connects.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-3">
                  <p className="inline-flex items-center gap-1.5 text-sm">
                    <Link2 className="h-3.5 w-3.5 text-muted-foreground" />
                    {c.from ?? "Someone"} would like to connect
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => connectMut.mutate({ connectId: c.id, decision: "accepted" })}
                      disabled={connectMut.isPending}
                      className="rounded-full bg-gradient-cta px-3 py-1.5 text-[11px] font-medium text-primary-foreground shadow-soft disabled:opacity-50"
                    >
                      Accept
                    </button>
                    <button
                      onClick={() => connectMut.mutate({ connectId: c.id, decision: "declined" })}
                      disabled={connectMut.isPending}
                      className="rounded-full border border-border bg-card px-3 py-1.5 text-[11px] hover:bg-accent disabled:opacity-50"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
