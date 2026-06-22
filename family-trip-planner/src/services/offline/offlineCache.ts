import { createMapClient } from "@/services/map/tencentMapClient";
import type { TripMapData } from "@/services/map/mapClient";
import type { ItineraryItem, OfflineCache, Trip } from "@/domain/types";

export async function createOfflineCache(trip: Trip, items: ItineraryItem[], now = new Date().toISOString()): Promise<OfflineCache> {
  const mapData = await createMapClient().buildTripMapData(trip, items);
  const markersByPlaceId = new Map(
    items
      .map((item) => {
        const marker = mapData.markers.find((candidate) => candidate.itemId === item.id);
        return item.placeRef && marker ? [item.placeRef, marker] : undefined;
      })
      .filter((entry): entry is [string, (typeof mapData.markers)[number]] => Boolean(entry))
  );
  return {
    id: `cache-${trip.id}`,
    tripId: trip.id,
    version: getNextCacheVersion(trip),
    cachedAt: now,
    status: "ready",
    snapshot: {
      tripTitle: trip.title,
      cachedAt: now,
      itineraryItems: items,
      places: trip.citySegments
        .flatMap((city) => city.placeCandidates)
        .map((place) => {
          const marker = markersByPlaceId.get(place.id);
          return marker && !place.location ? { ...place, location: marker.location } : place;
        }),
      restaurants: trip.citySegments.flatMap((city) => city.restaurantCandidates),
      routeSummaries: mapData.routes
    }
  };
}

export function getLatestReadyOfflineCache(caches: OfflineCache[], tripId: string): OfflineCache | undefined {
  return caches
    .filter((cache) => cache.tripId === tripId && cache.status === "ready" && cache.snapshot)
    .sort((a, b) => (b.version ?? 0) - (a.version ?? 0))[0];
}

export function getOfflineDisabledCapabilities(isOffline: boolean): string[] {
  return isOffline ? ["AI 重排", "天气更新", "交通查询", "餐厅查询"] : [];
}

export function getOfflineTripMapData(cache: OfflineCache): TripMapData {
  const snapshot = cache.snapshot;
  if (!snapshot) return { markers: [], routes: [] };

  const placesById = new Map(snapshot.places.map((place) => [place.id, place]));
  const markers = snapshot.itineraryItems.flatMap((item) => {
    const place = item.placeRef ? placesById.get(item.placeRef) : undefined;
    if (!place?.location) return [];
    return [
      {
        id: `offline-marker-${item.id}`,
        itemId: item.id,
        title: place.name,
        location: place.location
      }
    ];
  });

  return {
    markers,
    routes: snapshot.routeSummaries,
    center: markers[0]?.location
  };
}

function getNextCacheVersion(trip: Trip): number {
  return Math.max(1, trip.itineraryItems.length + 1);
}
