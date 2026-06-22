import type { Trip } from "@/domain/types";

export interface MinimalTripPayload {
  dateRange: {
    startDate: string;
    endDate: string;
  };
  cities: Array<{
    cityName: string;
    startDate: string;
    endDate: string;
    places: Array<{
      name: string;
      priority: string;
      hasLocation: boolean;
      estimatedDurationMinutes?: number;
    }>;
  }>;
  anonymousPreferences: string[];
}

export function buildMinimalTripPayload(trip: Trip): MinimalTripPayload {
  return {
    dateRange: {
      startDate: trip.startDate,
      endDate: trip.endDate
    },
    cities: trip.citySegments.map((city) => ({
      cityName: city.cityName,
      startDate: city.startDate,
      endDate: city.endDate,
      places: city.placeCandidates.map((place) => ({
        name: place.name,
        priority: place.priority,
        hasLocation: Boolean(place.location),
        estimatedDurationMinutes: place.estimatedDurationMinutes
      }))
    })),
    anonymousPreferences: collectAnonymousPreferences(trip)
  };
}

export function assertNoMemberNamesInPayload(payload: unknown, memberNames: string[]): void {
  const serialized = JSON.stringify(payload);
  const leakedName = memberNames.find((name) => name && serialized.includes(name));
  if (leakedName) {
    throw new Error(`第三方请求包含成员姓名：${leakedName}`);
  }
}

function collectAnonymousPreferences(trip: Trip): string[] {
  const preferences = new Set<string>();
  if (trip.pace === "leisure") preferences.add("休闲优先");
  if (trip.pace === "compact") preferences.add("紧凑打卡");
  if (trip.members.some((member) => !member.isAdult)) preferences.add("儿童友好");
  for (const city of trip.citySegments) {
    for (const restaurant of city.restaurantCandidates) {
      if (restaurant.cuisine) preferences.add(`偏好${restaurant.cuisine}`);
    }
  }
  return [...preferences];
}
