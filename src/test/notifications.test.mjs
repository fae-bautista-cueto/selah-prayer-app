import { describe, expect, test } from "bun:test";
import { assembleNotificationItems } from "../lib/notifications.functions";
import {
  buildDailySelahPauseItem,
  DEFAULT_EXTENDED_NOTIFICATION_SETTINGS,
  filterNotificationsBySettings,
  isWithinQuietHours,
  loadExtendedNotificationSettings,
  loadReadNotificationIds,
  markAllNotificationsRead,
  markNotificationRead,
  recordSoftPermissionDecision,
  saveExtendedNotificationSettings,
  shouldShowSoftPermissionPrompt,
} from "../lib/notifications";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

describe("calm notification feed assembly & routing", () => {
  test("creates prayer_committed, encouragement_received, connection_request, and connection_accepted items with exact routes", () => {
    const items = assembleNotificationItems({
      prayersOffered: [
        {
          id: "offer-1",
          requestId: "req-101",
          createdAt: "2026-12-23T10:00:00.000Z",
          prayerMessage: "Praying for peace before tomorrow's appointment.",
        },
      ],
      encouragements: [
        {
          id: "enc-1",
          requestId: "req-101",
          body: "Holding you in Isaiah 41:10 today.",
          createdAt: "2026-12-23T11:00:00.000Z",
          from: "Hannah",
          prayerMessage: "Praying for peace before tomorrow's appointment.",
        },
      ],
      incomingConnects: [
        {
          id: "conn-1",
          createdAt: "2026-12-23T12:00:00.000Z",
          from: "David",
          prayerMessage: "Praying for peace before tomorrow's appointment.",
        },
      ],
      acceptedConnects: [
        {
          id: "conn-2",
          createdAt: "2026-12-23T09:00:00.000Z",
          peerName: "Grace",
          prayerMessage: "Strength for our family this week.",
        },
      ],
    });

    // Sorted newest first
    expect(items.map((i) => i.kind)).toEqual([
      "connection_request",
      "encouragement_received",
      "prayer_committed",
      "connection_accepted",
    ]);

    const prayItem = items.find((i) => i.kind === "prayer_committed");
    expect(prayItem.title).toBe("Someone, somewhere, just prayed for you.");
    expect(prayItem.target).toEqual({
      to: "/profile",
      search: { tab: "prayers", prayerId: "req-101" },
    });

    const encItem = items.find((i) => i.kind === "encouragement_received");
    expect(encItem.title).toBe("Someone left a quiet word of encouragement on your prayer.");
    expect(encItem.target).toEqual({
      to: "/profile",
      search: { tab: "prayers", prayerId: "req-101" },
    });

    const connItem = items.find((i) => i.kind === "connection_request");
    expect(connItem.target).toEqual({
      to: "/profile",
      search: { tab: "connections" },
    });
  });

  test("builds optional daily Selah pause item routed to /truth after preferred time", () => {
    const settings = {
      ...DEFAULT_EXTENDED_NOTIFICATION_SETTINGS,
      dailyPauseEnabled: true,
      dailyPauseTime: "08:00",
    };

    const beforeTime = new Date(2026, 11, 23, 7, 30, 0);
    expect(buildDailySelahPauseItem(settings, beforeTime)).toBeNull();

    const afterTime = new Date(2026, 11, 23, 9, 15, 0);
    const pauseItem = buildDailySelahPauseItem(settings, afterTime);
    expect(pauseItem).not.toBeNull();
    expect(pauseItem.kind).toBe("selah_pause");
    expect(pauseItem.target).toEqual({ to: "/truth" });
    expect(pauseItem.nonUrgent).toBe(true);
  });
});

describe("quiet hours, preferences, read-state & soft permission persistence", () => {
  test("overnight quiet hours (22:00 -> 07:00) hold non-urgent reminders until morning", () => {
    const settings = {
      ...DEFAULT_EXTENDED_NOTIFICATION_SETTINGS,
      dailyPauseEnabled: true,
      dailyPauseTime: "08:00",
      quietHoursEnabled: true,
      quietHoursStart: "22:00",
      quietHoursEnd: "07:00",
    };

    const lateNight = new Date(2026, 11, 23, 23, 15, 0);
    const earlyMorning = new Date(2026, 11, 24, 6, 30, 0);
    const daytime = new Date(2026, 11, 24, 10, 0, 0);

    expect(isWithinQuietHours(settings, lateNight)).toBe(true);
    expect(isWithinQuietHours(settings, earlyMorning)).toBe(true);
    expect(isWithinQuietHours(settings, daytime)).toBe(false);

    const feed = [
      {
        id: "prayer_committed:1",
        kind: "prayer_committed",
        title: "Someone, somewhere, just prayed for you.",
        body: null,
        createdAt: lateNight.toISOString(),
        target: { to: "/profile", search: { tab: "prayers", prayerId: "req-1" } },
        nonUrgent: false,
      },
      {
        id: "selah-pause:2026-12-23",
        kind: "selah_pause",
        title: "Time for a quiet Selah pause.",
        body: null,
        createdAt: lateNight.toISOString(),
        target: { to: "/truth" },
        nonUrgent: true,
      },
    ];

    const nightFiltered = filterNotificationsBySettings(feed, settings, lateNight);
    expect(nightFiltered.visible).toHaveLength(1);
    expect(nightFiltered.heldCount).toBe(1);

    const dayFiltered = filterNotificationsBySettings(feed, settings, daytime);
    expect(dayFiltered.visible).toHaveLength(2);
    expect(dayFiltered.heldCount).toBe(0);
  });

  test("marking single item and mark all as read persist across reload and clear unread state", () => {
    const store = createMemoryStorage();
    const uid = "user-42";

    expect(loadReadNotificationIds(uid, store).size).toBe(0);

    markNotificationRead(uid, "prayer_committed:1", store);
    expect(loadReadNotificationIds(uid, store).has("prayer_committed:1")).toBe(true);

    markAllNotificationsRead(
      uid,
      ["prayer_committed:1", "encouragement_received:2", "connection_request:3"],
      store,
    );
    const reloaded = loadReadNotificationIds(uid, store);
    expect(reloaded.size).toBe(3);
    expect(reloaded.has("connection_request:3")).toBe(true);
  });

  test("extended notification settings and soft permission dismissal persist cleanly", () => {
    const store = createMemoryStorage();
    const uid = "user-99";

    saveExtendedNotificationSettings(
      uid,
      {
        prayersAndEncouragements: true,
        connectionRequests: false,
        dailyPauseEnabled: true,
        dailyPauseTime: "18:30",
        quietHoursEnabled: true,
        quietHoursStart: "21:30",
        quietHoursEnd: "06:30",
      },
      store,
    );

    const reloaded = loadExtendedNotificationSettings(uid, store);
    expect(reloaded.connectionRequests).toBe(false);
    expect(reloaded.dailyPauseEnabled).toBe(true);
    expect(reloaded.dailyPauseTime).toBe("18:30");
    expect(reloaded.quietHoursStart).toBe("21:30");
    expect(reloaded.quietHoursEnd).toBe("06:30");

    expect(shouldShowSoftPermissionPrompt(store)).toBe(true);
    recordSoftPermissionDecision("dismissed", store);
    expect(shouldShowSoftPermissionPrompt(store)).toBe(false);
  });
});
