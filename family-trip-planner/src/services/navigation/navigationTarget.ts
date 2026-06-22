import { getItemPlace } from "@/services/map/mapClient";
import type { GeoLocation, ItineraryItem, Trip } from "@/domain/types";

export interface NavigationTarget {
  name: string;
  location: GeoLocation;
}

export function getNavigationTargetForItem(trip: Trip, item: ItineraryItem): NavigationTarget | undefined {
  const place = getItemPlace(item, trip);
  if (place?.location) {
    return { name: place.name, location: place.location };
  }
  const city = trip.citySegments.find((segment) => segment.startDate <= item.date && item.date <= segment.endDate);
  if (item.type === "rest" && city?.hotelName && city.placeCandidates[0]?.location) {
    return { name: city.hotelName, location: city.placeCandidates[0].location };
  }
  return undefined;
}
