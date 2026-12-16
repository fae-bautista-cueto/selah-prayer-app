import { WifiOff } from "lucide-react";
import { useOnlineStatus } from "@/hooks/use-online-status";

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-3 z-50 md:bottom-4 md:left-4 inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-soft animate-fade-in"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Offline — showing cached content</span>
    </div>
  );
}
