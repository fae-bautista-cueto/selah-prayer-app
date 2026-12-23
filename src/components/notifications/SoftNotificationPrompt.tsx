import { useState } from "react";
import { Bell, HandHeart, Moon, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import {
  recordSoftPermissionDecision,
  requestBrowserNotificationPermission,
} from "@/lib/notifications";
import { useLockBodyScroll } from "@/hooks/use-lock-body-scroll";

type SoftNotificationPromptProps = {
  open?: boolean;
  variant?: "sheet" | "inline";
  onEnabled?: (status: "granted" | "denied" | "default" | "unsupported") => void;
  onDismiss?: () => void;
};

export function SoftNotificationPrompt({
  open = true,
  variant = "sheet",
  onEnabled,
  onDismiss,
}: SoftNotificationPromptProps) {
  const [requesting, setRequesting] = useState(false);

  useLockBodyScroll(variant === "sheet" && open);

  if (variant === "sheet" && !open) return null;

  async function handleEnable() {
    if (requesting) return;
    setRequesting(true);
    try {
      const { status } = await requestBrowserNotificationPermission();
      if (status === "granted") {
        toast.success("Quiet notifications are on.");
      } else if (status === "unsupported") {
        toast.success("In-app notifications are ready for you here.");
      } else if (status === "denied") {
        toast("Browser notifications are turned off — you’ll still see updates calmly in-app.");
      }
      onEnabled?.(status);
    } finally {
      setRequesting(false);
    }
  }

  function handleNotNow() {
    recordSoftPermissionDecision("dismissed");
    onDismiss?.();
  }

  const content = (
    <div className="space-y-5">
      <div className="space-y-2.5">
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <Bell className="h-5 w-5" aria-hidden="true" />
        </span>
        <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground text-balance">
          Know quietly when someone prays for you.
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
          We&apos;ll only let you know when someone lifts up your prayer, sends an encouragement, or
          wants to connect — never loud alerts or streak reminders.
        </p>
      </div>

      <ul className="space-y-2.5 text-xs text-muted-foreground">
        <li className="flex items-start gap-2.5">
          <HandHeart className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span>Gentle notice when someone prays for your request or leaves encouragement.</span>
        </li>
        <li className="flex items-start gap-2.5">
          <Moon className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span>Set Quiet Hours or a single daily Selah pause anytime in Profile.</span>
        </li>
        <li className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span>No red numbered badges, no spam — you can change this with one tap.</span>
        </li>
      </ul>

      <div className="space-y-2.5 pt-1">
        <button
          type="button"
          disabled={requesting}
          onClick={() => void handleEnable()}
          className="w-full min-h-12 inline-flex items-center justify-center gap-2 rounded-full bg-gradient-cta px-6 py-3 text-sm font-medium text-primary-foreground shadow-soft transition hover:opacity-95 active:scale-[0.99] disabled:opacity-60"
        >
          {requesting ? "Checking permission…" : "Enable notifications"}
        </button>
        <button
          type="button"
          disabled={requesting}
          onClick={handleNotNow}
          className="w-full min-h-11 inline-flex items-center justify-center rounded-full border border-border bg-card px-6 py-2.5 text-sm font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground"
        >
          Not right now
        </button>
      </div>
    </div>
  );

  if (variant === "inline") {
    return <div className="selah-card p-5 sm:p-6">{content}</div>;
  }

  return (
    <div
      className="fixed inset-0 z-[65] flex items-end justify-center bg-foreground/35 backdrop-blur-xs md:items-center"
      onClick={handleNotNow}
      role="dialog"
      aria-modal="true"
      aria-label="Enable calm notifications"
    >
      <div
        className="relative max-h-[85dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl border border-border/90 bg-background p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl md:m-4 md:max-w-md md:rounded-3xl md:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={handleNotNow}
          aria-label="Close"
          className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-foreground"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
        {content}
      </div>
    </div>
  );
}
