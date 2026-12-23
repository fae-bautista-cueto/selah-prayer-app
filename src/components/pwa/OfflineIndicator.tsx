import { WifiOff } from "lucide-react";
import { useOnlineStatus } from "@/hooks/use-online-status";

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-[45] flex justify-center md:bottom-4 md:left-[16.25rem] md:right-4 md:justify-start animate-fade-in"
    >
      <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-border/90 bg-card/95 px-3.5 py-2 text-xs text-foreground shadow-soft backdrop-blur-md">
        <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
        <span className="truncate font-normal leading-snug text-foreground/90">
          You&apos;re offline — saved verses and recent chapters are still available
        </span>
      </div>
    </div>
  );
}
