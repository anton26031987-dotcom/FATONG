import type { ItineraryItem, Trip } from "@/domain/types";

export function getItineraryItemLabel(item: ItineraryItem, trip: Trip): string {
  const restaurant = getItemRestaurant(item, trip);
  if (item.type === "breakfast") return restaurant ? `早餐：${restaurant.name}` : "早餐";
  if (item.type === "lunch") return restaurant ? `午餐：${restaurant.name}` : "午餐";
  if (item.type === "dinner") return restaurant ? `晚餐：${restaurant.name}` : "晚餐";
  if (item.type === "rest") return "休息";
  const place = trip.citySegments.flatMap((city) => city.placeCandidates).find((candidate) => candidate.id === item.placeRef);
  return place?.name ?? "行程项目";
}

function getItemRestaurant(item: ItineraryItem, trip: Trip) {
  if (!item.restaurantRef) return undefined;
  return trip.citySegments.flatMap((city) => city.restaurantCandidates).find((candidate) => candidate.id === item.restaurantRef);
}
