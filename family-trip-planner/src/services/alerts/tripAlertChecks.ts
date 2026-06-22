import { createWeatherNotificationDraft, getOutdoorWeatherTargets, getWeatherRisks } from "@/domain/weather/weatherRules";
import { createInAppNotification } from "@/services/notifications/inAppNotifications";
import { deliverNotificationWithFallback, sendWechatSubscribeMessage, type SubscribeMessageHost } from "@/services/notifications/subscribeMessage";
import { createOfflineCacheFailureNotification } from "@/services/offline/cacheHealthCheck";
import type { WeatherClient, WeatherForecast } from "@/services/weather/weatherClient";
import type { ItineraryItem, Notification, OfflineCache, Trip } from "@/domain/types";

export async function checkTripAlerts(params: {
  trip: Trip;
  items: ItineraryItem[];
  caches: OfflineCache[];
  weatherClient: WeatherClient;
  subscribeHost?: SubscribeMessageHost;
  sendSubscribeMessage?: (notification: Notification) => Promise<void>;
  now?: string;
}): Promise<Notification[]> {
  const now = params.now ?? new Date().toISOString();
  const notifications: Notification[] = [];
  const targets = getOutdoorWeatherTargets(params.trip, params.items);
  const forecasts = await Promise.all(
    targets.map((target) =>
      params.weatherClient.getForecast(target).catch(
        (): WeatherForecast => ({
          itemId: target.item.id,
          citySegmentId: target.city.id,
          forecastAt: target.item.startAt,
          rainProbability: 0,
          maxTemperatureCelsius: 0,
          available: false
        })
      )
    )
  );
  const risks = getWeatherRisks({ trip: params.trip, items: params.items, forecasts, now });

  for (const risk of risks) {
    notifications.push(
      await deliverNotificationWithFallback({
        draft: createWeatherNotificationDraft(risk),
        host: params.subscribeHost,
        sendSubscribeMessage: params.sendSubscribeMessage ?? sendWechatSubscribeMessage
      })
    );
  }

  const cacheNotification = createOfflineCacheFailureNotification({ trip: params.trip, caches: params.caches, now });
  if (cacheNotification) {
    notifications.push(createInAppNotification(cacheNotification));
  }

  return dedupeNotifications(notifications);
}

function dedupeNotifications(notifications: Notification[]): Notification[] {
  const latestById = new Map<string, Notification>();
  for (const notification of notifications) {
    latestById.set(notification.id, notification);
  }
  return [...latestById.values()];
}
