import { checkTripAlerts } from "./tripAlertChecks";
import type { WeatherClient } from "@/services/weather/weatherClient";
import type { Notification, OfflineCache, Trip } from "@/domain/types";

export async function runAutoTripAlertChecks(params: {
  trips: Trip[];
  offlineCaches: OfflineCache[];
  weatherClient: WeatherClient;
  saveNotification: (notification: Notification) => Promise<void>;
  now?: string;
}): Promise<Notification[]> {
  const eligibleTrips = params.trips.filter((trip) => trip.status === "planned" || trip.status === "active");
  const savedNotifications: Notification[] = [];
  for (const trip of eligibleTrips) {
    const notifications = await checkTripAlerts({
      trip,
      items: trip.itineraryItems,
      caches: params.offlineCaches.filter((cache) => cache.tripId === trip.id),
      weatherClient: params.weatherClient,
      now: params.now
    });
    for (const notification of notifications) {
      await params.saveNotification(notification);
      savedNotifications.push(notification);
    }
  }
  return savedNotifications;
}
