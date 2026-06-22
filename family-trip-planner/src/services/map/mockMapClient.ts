import { getItemPlace, type MapClient, type MapMarker, type RouteSummary, type TripMapData } from "./mapClient";
import type { GeoLocation, ItineraryItem, PlaceCandidate, Trip } from "@/domain/types";

const DEFAULT_CENTER: GeoLocation = { latitude: 30.67, longitude: 104.06 };

export const mockMapClient: MapClient = {
  buildTripMapData: async (trip, items) => {
    const markers = items.flatMap((item) => createMarker(item, trip));
    return {
      markers,
      routes: createRoutes(items, markers),
      center: markers[0]?.location ?? DEFAULT_CENTER
    };
  },
  resolvePlaceLocation: async (place) => place.location ?? createStableLocation(place.id)
};

function createMarker(item: ItineraryItem, trip: Trip): MapMarker[] {
  const place = getItemPlace(item, trip);
  if (!place) return [];
  return [
    {
      id: `marker-${item.id}`,
      itemId: item.id,
      title: place.name,
      location: place.location ?? createStableLocation(place.id)
    }
  ];
}

function createRoutes(items: ItineraryItem[], markers: MapMarker[]): RouteSummary[] {
  const markerByItem = new Map(markers.map((marker) => [marker.itemId, marker]));
  return items
    .filter((item) => markerByItem.has(item.id))
    .slice(1)
    .map((item, index) => {
      const previous = items.filter((candidate) => markerByItem.has(candidate.id))[index]!;
      const from = markerByItem.get(previous.id)!;
      const to = markerByItem.get(item.id)!;
      const distanceMeters = getDistanceMeters(from.location, to.location);
      return {
        fromItemId: previous.id,
        toItemId: item.id,
        distanceMeters,
        durationMinutes: Math.max(10, Math.round(distanceMeters / 500)),
        mode: "taxi"
      };
    });
}

function createStableLocation(seed: string): GeoLocation {
  const hash = [...seed].reduce((total, char) => total + char.charCodeAt(0), 0);
  return {
    latitude: DEFAULT_CENTER.latitude + (hash % 30) / 1000,
    longitude: DEFAULT_CENTER.longitude + (hash % 25) / 1000
  };
}

function getDistanceMeters(from: GeoLocation, to: GeoLocation): number {
  const lat = Math.abs(from.latitude - to.latitude) * 111_000;
  const lng = Math.abs(from.longitude - to.longitude) * 95_000;
  return Math.round(Math.sqrt(lat ** 2 + lng ** 2));
}
