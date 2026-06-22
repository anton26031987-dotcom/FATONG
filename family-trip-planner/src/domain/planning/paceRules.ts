import type { PlaceCandidate, TripPace } from "@/domain/types";

export function getMaxMajorPlacesForDay(pace: TripPace, places: PlaceCandidate[]): number {
  if (pace === "leisure") {
    const hasShortPlace = places.some((place) => (place.estimatedDurationMinutes ?? 91) <= 90);
    return hasShortPlace ? 3 : 2;
  }
  if (pace === "compact") return 4;
  return 3;
}

export function sortPlacesByPriority(places: PlaceCandidate[]): PlaceCandidate[] {
  const weight = { must: 0, want: 1, optional: 2 };
  return [...places].sort((a, b) => weight[a.priority] - weight[b.priority]);
}
