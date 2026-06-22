import type { GeoLocation, ItineraryItem, PlaceCandidate, Trip } from "@/domain/types";

export interface MapMarker {
  id: string;
  title: string;
  location: GeoLocation;
  itemId?: string;
}

export interface RouteSummary {
  fromItemId: string;
  toItemId: string;
  durationMinutes: number;
  distanceMeters: number;
  mode: "taxi" | "transit" | "walking" | "none";
}

export interface TripMapData {
  markers: MapMarker[];
  routes: RouteSummary[];
  center?: GeoLocation;
}

export interface MapClient {
  buildTripMapData: (trip: Trip, items: ItineraryItem[]) => Promise<TripMapData>;
  resolvePlaceLocation: (place: PlaceCandidate) => Promise<GeoLocation | undefined>;
}

export function getItemPlace(item: ItineraryItem, trip: Trip): PlaceCandidate | undefined {
  if (!item.placeRef) return undefined;
  return trip.citySegments.flatMap((city) => city.placeCandidates).find((place) => place.id === item.placeRef);
}
