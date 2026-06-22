import { describe, expect, it } from "vitest";
import { createTripFeedback } from "@/domain/metrics/qualitySignals";
import {
  createWeatherNotificationDraft,
  createWeatherReroutePlan,
  getWeatherRisks
} from "@/domain/weather/weatherRules";
import { createInAppNotification } from "@/services/notifications/inAppNotifications";
import {
  deliverNotificationWithFallback,
  getWeatherSubscribeTemplateIds,
  sendWechatSubscribeMessage,
  type SubscribeMessageCloudHost,
  type SubscribeMessageHost
} from "@/services/notifications/subscribeMessage";
import { createOfflineCacheFailureNotification } from "@/services/offline/cacheHealthCheck";
import { checkTripAlerts } from "@/services/alerts/tripAlertChecks";
import { runAutoTripAlertChecks } from "@/services/alerts/autoTripAlerts";
import { MockWeatherClient } from "@/services/weather/mockWeatherClient";
import { SAMPLE_TRIP } from "@/domain/fixtures";
import type { Notification, OfflineCache, Trip } from "@/domain/types";
import { createItem, createPlace } from "./planning-test-factories";

describe("weather alerts, subscription fallback and feedback signals", () => {
  it("creates a rain reminder at 70 percent within the 24 hour window", () => {
    const { trip, item } = createWeatherTrip("trip-rain");
    const risks = getWeatherRisks({
      trip,
      forecasts: [
        {
          itemId: item.id,
          citySegmentId: trip.citySegments[0]!.id,
          forecastAt: item.startAt,
          rainProbability: 70,
          maxTemperatureCelsius: 30,
          available: true
        }
      ],
      now: "2026-08-01T09:00:00+08:00"
    });

    expect(risks).toHaveLength(1);
    expect(createWeatherNotificationDraft(risks[0]!).type).toBe("rain");
    expect(risks[0]?.alertAt).toBe("2026-08-01T09:00:00+08:00");
  });

  it("falls back to in-app notification when heat subscription is not authorized", async () => {
    const { trip, item } = createWeatherTrip("trip-heat");
    const readyCache = createReadyCache(trip.id);
    const notifications = await checkTripAlerts({
      trip,
      items: trip.itineraryItems,
      caches: [readyCache],
      weatherClient: new MockWeatherClient([
        {
          itemId: item.id,
          citySegmentId: trip.citySegments[0]!.id,
          forecastAt: item.startAt,
          rainProbability: 10,
          maxTemperatureCelsius: 35,
          available: true
        }
      ]),
      now: "2026-08-01T09:00:00+08:00"
    });

    expect(notifications).toEqual([
      expect.objectContaining({
        type: "heat",
        channel: "inApp",
        relatedItemId: item.id
      })
    ]);
  });

  it("creates an indoor replacement draft for a heat alert", () => {
    const { trip, item } = createWeatherTrip("trip-heat-reroute");
    const notification = createInAppNotification({
      id: "notification-heat",
      tripId: trip.id,
      type: "heat",
      scheduledAt: "2026-08-01T09:00:00+08:00",
      relatedItemId: item.id
    });

    const plan = createWeatherReroutePlan({ trip, notification, now: "2026-08-01T09:00:00+08:00" });

    expect(plan.triggerType).toBe("heat");
    expect(plan.newItems[0]).toEqual(expect.objectContaining({ type: "rest", staminaLoad: 0 }));
    expect(plan.diff.removedItemIds).toEqual([item.id]);
  });

  it("creates offline cache retry reminder only when no ready cache exists before departure", () => {
    const { trip } = createWeatherTrip("trip-cache");
    const now = "2026-08-01T00:00:00+08:00";

    expect(createOfflineCacheFailureNotification({ trip, caches: [], now })).toEqual(
      expect.objectContaining({ type: "offlineCache" })
    );
    expect(createOfflineCacheFailureNotification({ trip, caches: [createReadyCache(trip.id)], now })).toBeUndefined();
  });

  it("falls back to in-app when subscribe sending fails", async () => {
    const host: SubscribeMessageHost = {
      requestSubscribeMessage: ({ tmplIds, success }) => success({ [tmplIds[0] ?? "template"]: "accept" })
    };
    const notification = await deliverNotificationWithFallback({
      draft: {
        id: "notification-send-fail",
        tripId: "trip-send-fail",
        type: "heat",
        scheduledAt: "2026-08-01T09:00:00+08:00"
      },
      templateIds: ["template"],
      host,
      sendSubscribeMessage: async () => {
        throw new Error("send failed");
      }
    });

    expect(notification.channel).toBe("inApp");
  });

  it("does not mark authorized subscription as sent without a sender", async () => {
    const host: SubscribeMessageHost = {
      requestSubscribeMessage: ({ tmplIds, success }) => success({ [tmplIds[0] ?? "template"]: "accept" })
    };
    const notification = await deliverNotificationWithFallback({
      draft: {
        id: "notification-no-sender",
        tripId: "trip-no-sender",
        type: "heat",
        scheduledAt: "2026-08-01T09:00:00+08:00"
      },
      templateIds: ["template"],
      host
    });

    expect(notification).toEqual(expect.objectContaining({ channel: "inApp", status: "scheduled" }));
  });

  it("sends subscription message when authorization and sender are both available", async () => {
    const { trip, item } = createWeatherTrip("trip-subscribe-send");
    const sent: Notification[] = [];
    const host: SubscribeMessageHost = {
      requestSubscribeMessage: ({ tmplIds, success }) => success({ [tmplIds[0] ?? "template"]: "accept" })
    };

    const notifications = await checkTripAlerts({
      trip,
      items: trip.itineraryItems,
      caches: [createReadyCache(trip.id)],
      weatherClient: new MockWeatherClient([
        {
          itemId: item.id,
          citySegmentId: trip.citySegments[0]!.id,
          forecastAt: item.startAt,
          rainProbability: 70,
          maxTemperatureCelsius: 28,
          available: true
        }
      ]),
      subscribeHost: host,
      sendSubscribeMessage: async (notification) => {
        sent.push(notification);
      },
      now: "2026-08-01T09:00:00+08:00"
    });

    expect(sent).toEqual([expect.objectContaining({ channel: "subscribeMessage", status: "sent" })]);
    expect(notifications).toEqual([expect.objectContaining({ channel: "subscribeMessage", status: "sent" })]);
  });

  it("uses wx cloud function as the reachable subscription sender", async () => {
    const calls: unknown[] = [];
    const host: SubscribeMessageCloudHost = {
      cloud: {
        callFunction: async (options) => {
          calls.push(options);
        }
      }
    };
    await sendWechatSubscribeMessage(
      {
        id: "notification-cloud",
        tripId: "trip-cloud",
        type: "heat",
        scheduledAt: "2026-08-01T09:00:00+08:00",
        channel: "subscribeMessage",
        status: "sent",
        title: "高温提醒",
        message: "注意高温"
      },
      host
    );

    expect(calls).toEqual([
      expect.objectContaining({
        name: "sendSubscribeMessage",
        data: expect.objectContaining({ notificationId: "notification-cloud", type: "heat" })
      })
    ]);
  });

  it("uses configured weather subscribe template id when provided", () => {
    const previousTemplateId = process.env.TARO_APP_SUBSCRIBE_WEATHER_TEMPLATE_ID;
    process.env.TARO_APP_SUBSCRIBE_WEATHER_TEMPLATE_ID = "configured-template";

    try {
      expect(getWeatherSubscribeTemplateIds()).toEqual(["configured-template"]);
    } finally {
      if (previousTemplateId === undefined) {
        delete process.env.TARO_APP_SUBSCRIBE_WEATHER_TEMPLATE_ID;
      } else {
        process.env.TARO_APP_SUBSCRIBE_WEATHER_TEMPLATE_ID = previousTemplateId;
      }
    }
  });

  it("automatically saves trip alerts for planned trips in the 24 hour window", async () => {
    const { trip, item } = createWeatherTrip("trip-auto-alert");
    const saved: unknown[] = [];

    const notifications = await runAutoTripAlertChecks({
      trips: [{ ...trip, status: "planned" }],
      offlineCaches: [],
      weatherClient: new MockWeatherClient([
        {
          itemId: item.id,
          citySegmentId: trip.citySegments[0]!.id,
          forecastAt: item.startAt,
          rainProbability: 70,
          maxTemperatureCelsius: 28,
          available: true
        }
      ]),
      saveNotification: async (notification) => {
        saved.push(notification);
      },
      now: "2026-08-01T09:00:00+08:00"
    });

    expect(notifications.some((notification) => notification.type === "rain")).toBe(true);
    expect(notifications.some((notification) => notification.type === "offlineCache")).toBe(true);
    expect(saved).toHaveLength(notifications.length);
  });

  it("still creates offline cache reminders when weather lookup fails", async () => {
    const { trip } = createWeatherTrip("trip-weather-fail-cache");
    const notifications = await checkTripAlerts({
      trip,
      items: trip.itineraryItems,
      caches: [],
      weatherClient: {
        getForecast: async () => {
          throw new Error("weather unavailable");
        }
      },
      now: "2026-08-01T00:00:00+08:00"
    });

    expect(notifications).toEqual([expect.objectContaining({ type: "offlineCache", channel: "inApp" })]);
  });

  it("does not create feedback metrics when the owner skips retrospective", () => {
    expect(createTripFeedback({ tripId: "trip-skip", skipped: true, rerouteFeedback: [] })).toBeUndefined();
  });
});

function createWeatherTrip(id: string): { trip: Trip; item: Trip["itineraryItems"][number] } {
  const place = { ...createPlace("place-weather", 120), name: "户外景点" };
  const item = { ...createItem("item-weather", "2026-08-02", "09:00", "11:00", 120), tripId: id, placeRef: place.id };
  const trip: Trip = {
    ...SAMPLE_TRIP,
    id,
    startDate: "2026-08-02",
    endDate: "2026-08-03",
    itineraryItems: [item],
    citySegments: [
      {
        ...SAMPLE_TRIP.citySegments[0]!,
        tripId: id,
        startDate: "2026-08-02",
        endDate: "2026-08-03",
        placeCandidates: [place]
      }
    ]
  };
  return { trip, item };
}

function createReadyCache(tripId: string): OfflineCache {
  return {
    id: `cache-${tripId}`,
    tripId,
    version: 1,
    cachedAt: "2026-08-01T00:00:00+08:00",
    status: "ready",
    snapshot: {
      tripTitle: "缓存",
      cachedAt: "2026-08-01T00:00:00+08:00",
      itineraryItems: [],
      places: [],
      restaurants: [],
      routeSummaries: []
    }
  };
}
