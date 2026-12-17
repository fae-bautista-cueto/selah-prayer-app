import { useNavigate, useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

interface MobileBackBarProps {
  /** Accessible label displayed next to the back chevron/arrow. */
  label?: string;
  /** Route to navigate to when history isn't available or preferHistory is false. */
  fallbackTo: string;
  /** Optional route params when using fallbackTo with dynamic segments. */
  fallbackParams?: Record<string, string>;
  /**
   * When true (default), uses browser/router history.back() if the user arrived
   * from another in-app route; otherwise navigates directly to fallbackTo.
   */
  preferHistory?: boolean;
  /** Optional right-side slot (e.g. step counter or secondary action). */
  rightSlot?: React.ReactNode;
  className?: string;
}

/**
 * Consistent 44px-minimum touch-target back navigation bar used across
 * secondary screens, Bible reading sub-pages, and auth/onboarding flows so
 * mobile users are never stranded on a screen without a clear way back.
 */
export function MobileBackBar({
  label = "Back",
  fallbackTo,
  fallbackParams,
  preferHistory = true,
  rightSlot,
  className,
}: MobileBackBarProps) {
  const router = useRouter();
  const navigate = useNavigate();

  const handleBack = () => {
    if (
      preferHistory &&
      typeof window !== "undefined" &&
      window.history.length > 1
    ) {
      const sameOriginReferrer =
        !document.referrer ||
        document.referrer.startsWith(window.location.origin);
      if (sameOriginReferrer) {
        router.history.back();
        return;
      }
    }
    void navigate({
      to: fallbackTo as never,
      ...(fallbackParams ? { params: fallbackParams as never } : {}),
    });
  };

  return (
    <div className={cn("flex items-center justify-between gap-3", className)}>
      <button
        type="button"
        onClick={handleBack}
        aria-label={label}
        className="inline-flex min-h-11 -ml-2 items-center gap-1.5 rounded-xl px-2.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary/70 hover:text-foreground active:scale-[0.98]"
      >
        <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </button>
      {rightSlot ? <div className="shrink-0">{rightSlot}</div> : null}
    </div>
  );
}
