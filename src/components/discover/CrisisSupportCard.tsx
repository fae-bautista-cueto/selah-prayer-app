import { ExternalLink, HeartHandshake, MessageSquare, Phone, X } from "lucide-react";
import {
  PRIMARY_CRISIS_HELPLINES,
  REGIONAL_CRISIS_HELPLINES,
  type CrisisDetectionResult,
} from "@/lib/safety";
import { sanitizeSafeHref } from "@/lib/safe-url";

export function CrisisSupportCard({
  category,
  onDismiss,
}: {
  category: CrisisDetectionResult["category"];
  onDismiss?: () => void;
}) {
  const headline =
    category === "immediate_danger"
      ? "If you are not safe right now, calm help is here."
      : "You don\u2019t have to carry this alone.";

  return (
    <section
      role="region"
      aria-label="Gentle crisis support resources"
      className="mb-8 rounded-3xl border border-amber-500/30 bg-amber-500/[0.06] dark:bg-amber-500/[0.09] p-5 sm:p-6 shadow-soft"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-amber-800 dark:text-amber-300">
          <HeartHandshake className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>You are not alone</span>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss support note"
            className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-amber-500/10 hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <h2 className="mt-2 font-display text-xl sm:text-2xl font-normal tracking-tight text-foreground">
        {headline}
      </h2>

      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Whatever weight you are holding right now, you deserve real, human care and someone who will
        listen without judgment. Free, confidential people are ready to be with you right now.
      </p>

      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {PRIMARY_CRISIS_HELPLINES.map((line) => {
          const safeHref = sanitizeSafeHref(line.href);
          if (!safeHref) return null;
          const isExternal = Boolean(line.external);
          const isText = safeHref.startsWith("sms:");
          const Icon = isExternal ? ExternalLink : isText ? MessageSquare : Phone;
          return (
            <a
              key={line.id}
              href={safeHref}
              target={isExternal ? "_blank" : undefined}
              rel={isExternal ? "noopener noreferrer" : undefined}
              className="group flex min-h-11 flex-col justify-between rounded-2xl border border-border/80 bg-card/95 p-3.5 transition-colors hover:border-amber-500/45 hover:bg-card"
            >
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  {line.region}
                </p>
                <p className="mt-0.5 text-sm font-semibold text-foreground">{line.name}</p>
                <p className="mt-1 text-xs leading-snug text-muted-foreground">{line.detail}</p>
              </div>
              <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 group-hover:underline">
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{line.actionLabel}</span>
              </span>
            </a>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/60 pt-3.5 text-xs text-muted-foreground">
        {REGIONAL_CRISIS_HELPLINES.map((line) => {
          const safeHref = sanitizeSafeHref(line.href);
          if (!safeHref) return null;
          return (
            <a
              key={line.id}
              href={safeHref}
              className="inline-flex min-h-11 items-center gap-1.5 py-1 text-muted-foreground transition-colors hover:text-foreground"
            >
              <span className="font-medium text-foreground">{line.region}:</span>
              <span>
                {line.name} ({line.actionLabel})
              </span>
            </a>
          );
        })}
      </div>

      <p className="mt-2 text-xs leading-relaxed text-muted-foreground/90">
        Scripture below can offer quiet comfort, and reaching out to a counselor, doctor, or trusted
        friend is a courageous step.
      </p>
    </section>
  );
}
