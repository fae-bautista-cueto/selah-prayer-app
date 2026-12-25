import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  Bell,
  CheckCheck,
  HandHeart,
  MessageCircleHeart,
  Moon,
  Settings2,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useNotifications, type NotificationFeedItem } from "@/hooks/use-notifications";
import { normalizeHomeTab } from "@/components/profile/ProfileActivitySection";
import { useLockBodyScroll } from "@/hooks/use-lock-body-scroll";
import { cn } from "@/lib/utils";

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

function NotificationIcon({ kind }: { kind: NotificationFeedItem["kind"] }) {
  switch (kind) {
    case "prayer_committed":
      return <HandHeart className="h-4 w-4 text-primary" aria-hidden="true" />;
    case "encouragement_received":
      return <MessageCircleHeart className="h-4 w-4 text-primary" aria-hidden="true" />;
    case "connection_request":
    case "connection_accepted":
      return <Users className="h-4 w-4 text-primary" aria-hidden="true" />;
    case "selah_pause":
      return <Sparkles className="h-4 w-4 text-truth" aria-hidden="true" />;
  }
}

export function NotificationCenterSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const {
    items,
    hasUnread,
    heldCount,
    isQuietNow,
    isLoading,
    markRead,
    markAllAsRead,
  } = useNotifications();

  useLockBodyScroll(open);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  function handleSelect(item: NotificationFeedItem) {
    markRead(item.id);
    onClose();
    if (item.target.to === "/truth") {
      void navigate({ to: "/truth" });
    } else {
      const nextSearch: { tab: ReturnType<typeof normalizeHomeTab>; prayerId?: string } = {
        tab: normalizeHomeTab(item.target.search.tab),
      };
      if ("prayerId" in item.target.search && item.target.search.prayerId) {
        nextSearch.prayerId = item.target.search.prayerId;
      }
      void navigate({ to: "/home", search: nextSearch });
    }
  }

  function handleOpenSettings() {
    onClose();
    void navigate({ to: "/settings", hash: "notifications" });
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-foreground/35 backdrop-blur-xs md:items-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Notifications"
    >
      <div
        className="flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-border/90 bg-background shadow-2xl md:m-4 md:max-w-md md:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-border/70 px-5 py-4">
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <h2 className="text-base font-semibold tracking-tight text-foreground truncate">
              Notifications
            </h2>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {hasUnread && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium text-primary transition hover:bg-primary/10 active:scale-95"
              >
                <CheckCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Mark all as read</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Feed */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 space-y-3">
          {isQuietNow && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-border/75 bg-secondary/45 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
              <Moon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
              <p>
                Quiet hours are active — non-urgent reminders are held until morning.
                {heldCount > 0 ? ` (${heldCount} waiting quietly)` : ""}
              </p>
            </div>
          )}

          {isLoading ? (
            <div className="space-y-2.5">
              <div className="h-20 rounded-2xl bg-card/70 animate-pulse" />
              <div className="h-20 rounded-2xl bg-card/70 animate-pulse" />
            </div>
          ) : items.length === 0 ? (
            <div className="px-4 py-12 text-center space-y-2.5">
              <Bell className="mx-auto h-6 w-6 text-muted-foreground/55" aria-hidden="true" />
              <p className="text-sm leading-relaxed text-muted-foreground max-w-xs mx-auto">
                All quiet here. When someone prays for you or connects, it&apos;ll appear here.
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleSelect(item)}
                    className={cn(
                      "w-full min-h-14 rounded-2xl border p-3.5 text-left transition active:scale-[0.99] flex items-start gap-3",
                      item.read
                        ? "border-border/65 bg-card/60 hover:bg-card"
                        : "border-primary/30 bg-primary/[0.045] hover:bg-primary/[0.08]",
                    )}
                  >
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border/70 bg-background">
                      <NotificationIcon kind={item.kind} />
                    </span>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={cn(
                            "text-sm leading-snug text-foreground",
                            !item.read ? "font-medium" : "font-normal",
                          )}
                        >
                          {item.title}
                        </p>
                        {!item.read && (
                          <span
                            aria-label="Unread"
                            className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary"
                          />
                        )}
                      </div>

                      {item.body && (
                        <p className="text-xs leading-relaxed text-muted-foreground line-clamp-2 break-words">
                          {item.body}
                        </p>
                      )}

                      <p className="text-[11px] text-muted-foreground/85 tabular-nums">
                        {item.metaLabel ? `${item.metaLabel} · ` : ""}
                        {formatRelativeTime(item.createdAt)}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-border/70 bg-background px-4 pt-2.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={handleOpenSettings}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-xs font-medium text-foreground transition hover:bg-secondary"
          >
            <Settings2 className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            <span>Notification settings</span>
          </button>
        </div>
      </div>
    </div>
  );
}
