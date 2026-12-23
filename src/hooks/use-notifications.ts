import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { listMyNotifications } from "@/lib/notifications.functions";
import {
  buildDailySelahPauseItem,
  filterNotificationsBySettings,
  isWithinQuietHours,
  useExtendedNotificationSettings,
  useNotificationReadState,
  type SelahNotificationItem,
} from "@/lib/notifications";

export type NotificationFeedItem = SelahNotificationItem & {
  read: boolean;
};

export function useNotifications() {
  const { user } = useAuth();
  const fetchFeed = useServerFn(listMyNotifications);
  const { readIds, markRead, markAllRead } = useNotificationReadState(user?.id);
  const { settings, updateSettings } = useExtendedNotificationSettings(user?.id);

  const isSupabaseUser = Boolean(user?.id) && user?.provider !== "firebase";

  const query = useQuery({
    queryKey: ["my-notifications", user?.id],
    enabled: isSupabaseUser,
    staleTime: 25_000,
    refetchInterval: 45_000,
    queryFn: () => fetchFeed(),
  });

  const { items, unreadCount, heldCount, isQuietNow } = useMemo(() => {
    const now = new Date();
    const quietNow = isWithinQuietHours(settings, now);
    const serverItems = query.data?.items ?? [];
    const dailyPause = user ? buildDailySelahPauseItem(settings, now) : null;

    const combined = dailyPause ? [dailyPause, ...serverItems] : serverItems;
    const { visible, heldCount: held } = filterNotificationsBySettings(combined, settings, now);

    const sorted = [...visible].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    const withRead: NotificationFeedItem[] = sorted.map((item) => ({
      ...item,
      read: readIds.has(item.id),
    }));

    const unread = withRead.reduce((sum, item) => sum + (item.read ? 0 : 1), 0);

    return {
      items: withRead,
      unreadCount: unread,
      heldCount: held,
      isQuietNow: quietNow,
    };
  }, [query.data?.items, settings, readIds, user]);

  function markAllAsRead() {
    if (items.length === 0) return;
    markAllRead(items.map((i) => i.id));
  }

  return {
    items,
    unreadCount,
    hasUnread: unreadCount > 0,
    heldCount,
    isQuietNow,
    isLoading: isSupabaseUser && query.isLoading,
    settings,
    updateSettings,
    markRead,
    markAllAsRead,
    refetch: query.refetch,
  };
}
