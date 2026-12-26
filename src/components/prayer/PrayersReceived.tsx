import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { formatDistanceToNow } from "date-fns";
import { Check, HandHeart, Handshake, MessageCircle, X } from "lucide-react";
import { toast } from "sonner";
import {
  listReceivedForRequest,
  decideResponse,
  reportContent,
  respondToConnect,
} from "@/lib/prayer.functions";
import {
  decideFirebaseConnectRequest,
  decideFirebaseEncouragement,
  listFirebaseReceivedForPrayer,
} from "@/integrations/firebase/client";
import { useAuth } from "@/hooks/use-auth";
import { useAppLanguage } from "@/hooks/use-app-language";
import { submitSafetyReport, useHiddenItems } from "@/hooks/use-safety";
import {
  HIDE_CONFIRMATION_COPY,
  REPORT_CONFIRMATION_COPY,
  type ReportReason,
} from "@/lib/safety";
import { CalmOverflowMenu, ReportContentSheet } from "@/components/prayer/PrayerActionSheets";

type ReceivedViewData = {
  prayCount: number;
  lastPrayedAt: string | null;
  pending: Array<{ id: string; body: string | null; created_at: string; from: string | null }>;
  approved: Array<{ id: string; body: string | null; created_at: string; from: string | null }>;
  connects: Array<{ id: string; created_at: string; from: string | null; introNote?: string | null }>;
  acceptedConnects: Array<{ id: string; created_at: string; from: string | null; introNote?: string | null }>;
};

/** Two-way inbox on a prayer you posted: prayers received, encouragements to approve, and mutual connection requests. */
export function PrayersReceived({ requestId }: { requestId: string }) {
  const { user } = useAuth();
  const { t } = useAppLanguage();
  const isFirebase = user?.provider === "firebase";
  const { isHidden, hideItem } = useHiddenItems(user?.id, isFirebase);
  const [reportConnectTarget, setReportConnectTarget] = useState<{
    id: string;
    from: string | null;
  } | null>(null);
  const qc = useQueryClient();
  const list = useServerFn(listReceivedForRequest);
  const decide = useServerFn(decideResponse);
  const connect = useServerFn(respondToConnect);
  const report = useServerFn(reportContent);

  const key = ["prayers-received", requestId, user?.provider];
  const { data, isLoading } = useQuery<ReceivedViewData>({
    queryKey: key,
    enabled: Boolean(user?.id),
    queryFn: async () => {
      if (isFirebase && user) {
        return listFirebaseReceivedForPrayer(requestId, user.id);
      }
      const res = await list({ data: { requestId } });
      return { ...res, acceptedConnects: res.acceptedConnects ?? [] };
    },
  });

  const after = () => {
    qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries({ queryKey: ["prayer-requests"] });
    qc.invalidateQueries({ queryKey: ["my-connections"] });
    qc.invalidateQueries({ queryKey: ["my-prayer-activity"] });
    qc.invalidateQueries({ queryKey: ["my-notifications"] });
  };

  const noteMut = useMutation({
    mutationFn: async (v: { responseId: string; decision: "approved" | "declined" }) => {
      if (isFirebase) {
        await decideFirebaseEncouragement(requestId, v.responseId, v.decision);
        return;
      }
      await decide({ data: { requestId, ...v } });
    },
    onSuccess: (_r, v) => {
      after();
      toast.success(v.decision === "approved" ? "Encouragement approved." : "Encouragement declined.");
    },
    onError: (e: Error) => toast.error(e.message || "Couldn't save your choice."),
  });

  const connectMut = useMutation({
    mutationFn: async (v: { connectId: string; decision: "accepted" | "declined" }) => {
      if (isFirebase) {
        await decideFirebaseConnectRequest(requestId, v.connectId, v.decision, user?.id);
        return;
      }
      await connect({ data: { requestId, ...v } });
    },
    onSuccess: (_r, v) => {
      after();
      toast.success(v.decision === "accepted" ? "Connection accepted." : "Request declined.");
    },
    onError: (e: Error) => toast.error(e.message || "Couldn't save your choice."),
  });

  const reportConnectMut = useMutation({
    mutationFn: async ({
      connectId,
      reason,
      note,
    }: {
      connectId: string;
      reason: ReportReason;
      note: string;
    }) => {
      await submitSafetyReport({
        userId: user?.id,
        isFirebase,
        targetType: "connect_request",
        targetId: connectId,
        reason,
        note,
        fallbackSupabaseReport: (payload) => report({ data: payload }),
      });
    },
    onSuccess: () => {
      setReportConnectTarget(null);
      toast.success(REPORT_CONFIRMATION_COPY);
    },
    onError: (e: Error) => toast.error(e.message || "Couldn't submit your report."),
  });

  if (isLoading) {
    return <p className="text-xs text-muted-foreground">{t.prayerSheets.checkingResponses}</p>;
  }
  if (!data) return null;

  const visibleConnects = data.connects.filter((c) => !isHidden("connect_request", c.id));

  const hasResponses =
    data.prayCount > 0 ||
    data.pending.length > 0 ||
    data.approved.length > 0 ||
    visibleConnects.length > 0 ||
    data.acceptedConnects.length > 0;

  return (
    <section className="space-y-3 rounded-2xl border border-border/80 bg-background/60 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {t.prayerSheets.prayersReceived}
        </h3>
        {data.prayCount > 0 && (
          <span className="inline-flex items-center gap-1 text-xs font-medium tabular-nums text-primary">
            <HandHeart className="h-3.5 w-3.5" />
            {data.prayCount} {t.prayerBoard.prayingCount}
          </span>
        )}
      </div>

      {!hasResponses ? (
        <p className="text-xs text-muted-foreground leading-relaxed">
          {t.prayerSheets.noResponsesYet}
        </p>
      ) : (
        <div className="space-y-3">
          {data.prayCount > 0 && data.lastPrayedAt && (
            <p className="text-xs text-muted-foreground">
              {t.prayerSheets.lastPrayed}{" "}
              {formatDistanceToNow(new Date(data.lastPrayedAt), { addSuffix: true })}
            </p>
          )}

          {data.pending.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-foreground">
                {t.prayerSheets.waitingApproval} ({data.pending.length})
              </p>
              {data.pending.map((r) => (
                <div key={r.id} className="space-y-2 rounded-xl border border-border bg-card p-3">
                  <p className="text-sm leading-relaxed text-foreground">{r.body}</p>
                  <p className="text-xs text-muted-foreground">
                    {r.from ?? t.prayerSheets.fellowBeliever} ·{" "}
                    {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        noteMut.mutate({ responseId: r.id, decision: "approved" })
                      }
                      disabled={noteMut.isPending}
                      className="inline-flex min-h-11 items-center gap-1 rounded-full bg-gradient-cta px-4 py-2 text-xs font-medium text-primary-foreground shadow-soft disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" /> {t.prayerSheets.approve}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        noteMut.mutate({ responseId: r.id, decision: "declined" })
                      }
                      disabled={noteMut.isPending}
                      className="inline-flex min-h-11 items-center gap-1 rounded-full border border-border bg-card px-4 py-2 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" /> {t.prayerSheets.decline}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {data.approved.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">
                {t.prayerSheets.approvedEncouragements} ({data.approved.length})
              </p>
              {data.approved.map((r) => (
                <div key={r.id} className="rounded-xl border border-border/80 bg-card p-3">
                  <p className="inline-flex items-start gap-2 text-sm leading-relaxed text-foreground">
                    <MessageCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                    <span>{r.body}</span>
                  </p>
                  <p className="mt-1 pl-5 text-xs text-muted-foreground">
                    {t.prayerSheets.fromPrefix} {r.from ?? t.prayerSheets.fellowBeliever}
                  </p>
                </div>
              ))}
            </div>
          )}

          {visibleConnects.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-foreground">
                {t.prayerSheets.connectionRequests} ({visibleConnects.length})
              </p>
              <p className="text-xs text-muted-foreground">
                {t.prayerSheets.bothSidesOptIn}
              </p>
              {visibleConnects.map((c) => (
                <div
                  key={c.id}
                  className="space-y-2 rounded-xl border border-border bg-card p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="inline-flex items-center gap-1.5 text-sm text-foreground pt-1">
                      <Handshake className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>
                        {t.prayerSheets.fellowBeliever} {t.prayerSheets.wouldLikeToConnect}
                      </span>
                    </p>
                    <CalmOverflowMenu
                      label="More options for this connection request"
                      className="-mr-2 -mt-1.5"
                      onHide={() => {
                        void hideItem("connect_request", c.id);
                        toast.message(HIDE_CONFIRMATION_COPY);
                      }}
                      onReport={() => setReportConnectTarget({ id: c.id, from: c.from })}
                    />
                  </div>
                  {c.introNote && (
                    <p className="text-xs leading-relaxed text-foreground/85 whitespace-pre-wrap break-words">
                      “{c.introNote}”
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        connectMut.mutate({ connectId: c.id, decision: "accepted" })
                      }
                      disabled={connectMut.isPending}
                      className="inline-flex min-h-11 items-center gap-1 rounded-full bg-gradient-cta px-4 py-2 text-xs font-medium text-primary-foreground shadow-soft disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" /> {t.prayerSheets.accept}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        connectMut.mutate({ connectId: c.id, decision: "declined" })
                      }
                      disabled={connectMut.isPending}
                      className="inline-flex min-h-11 items-center gap-1 rounded-full border border-border bg-card px-4 py-2 text-xs font-medium hover:bg-accent disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" /> {t.prayerSheets.decline}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {data.acceptedConnects.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-success">{t.prayerSheets.connected}</p>
              {data.acceptedConnects.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center gap-2 rounded-xl border border-success/25 bg-success/5 px-3 py-2 text-xs text-foreground"
                >
                  <Handshake className="h-3.5 w-3.5 shrink-0 text-success" />
                  <span>
                    {c.from ?? t.prayerSheets.fellowBeliever} · {t.prayerSheets.optedInConnect}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <ReportContentSheet
        open={Boolean(reportConnectTarget)}
        busy={reportConnectMut.isPending}
        targetType="connect_request"
        preview={
          reportConnectTarget
            ? `${reportConnectTarget.from ?? t.prayerSheets.fellowBeliever} ${t.prayerSheets.wouldLikeToConnect}`
            : undefined
        }
        onClose={() => setReportConnectTarget(null)}
        onSubmit={({ reason, note }) => {
          if (reportConnectTarget) {
            reportConnectMut.mutate({
              connectId: reportConnectTarget.id,
              reason,
              note,
            });
          }
        }}
      />
    </section>
  );
}
