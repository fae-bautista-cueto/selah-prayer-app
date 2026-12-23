import { WifiOff } from "lucide-react";
import { useOnlineStatus } from "@/hooks/use-online-status";

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-3 right-3 z-[45] flex justify-start md:bottom-4 md:left-4 md:right-auto animate-fade-in"
    >
      <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-amber-500/30 bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-soft">
        <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">Offline — showing cached content</span>
      </div>
    </div>
  );
}
