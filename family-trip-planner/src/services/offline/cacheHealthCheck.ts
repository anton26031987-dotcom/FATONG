import { addMinutes } from "@/domain/planning/timeWindows";
import type { NotificationDraft } from "@/services/notifications/inAppNotifications";
import type { OfflineCache, Trip } from "@/domain/types";

export function createOfflineCacheFailureNotification(params: {
  trip: Trip;
  caches: OfflineCache[];
  now: string;
}): NotificationDraft | undefined {
  if (!isWithinDepartureCheckWindow(params.trip.startDate, params.now)) return undefined;
  const hasReadyCache = params.caches.some((cache) => cache.tripId === params.trip.id && cache.status === "ready" && cache.snapshot);
  if (hasReadyCache) return undefined;
  return {
    id: `notification-offline-cache-${params.trip.id}`,
    tripId: params.trip.id,
    type: "offlineCache",
    scheduledAt: addMinutes(`${params.trip.startDate}T00:00:00+08:00`, -24 * 60),
    title: "离线缓存提醒",
    message: "出发前 24 小时未发现可用离线缓存，请重试缓存，避免断网时看不到行程。",
    actionUrl: `/pages/trips/detail/index?id=${params.trip.id}`
  };
}

function isWithinDepartureCheckWindow(startDate: string, now: string): boolean {
  const departureStart = new Date(`${startDate}T00:00:00+08:00`).getTime();
  const diffMinutes = Math.floor((departureStart - new Date(now).getTime()) / 60_000);
  return diffMinutes >= 0 && diffMinutes <= 24 * 60;
}
