import { SAMPLE_TRIP } from "@/domain/fixtures";
import { combineDateTime } from "@/domain/planning/timeWindows";
import type { ItineraryItem, PlaceCandidate, TransportSegment } from "@/domain/types";

export function createPlace(id: string, duration: number): PlaceCandidate {
  return {
    id,
    citySegmentId: "city-chengdu",
    name: id,
    priority: "must",
    location: { latitude: 30.67, longitude: 104.06 },
    openingHours: "09:00-18:00",
    estimatedDurationMinutes: duration,
    source: "custom",
    confirmationStatus: "confirmed"
  };
}

export function createTransport(type: TransportSegment["type"], departureAt: string, arrivalAt = departureAt): TransportSegment {
  return {
    id: "return",
    tripId: SAMPLE_TRIP.id,
    type,
    from: "Chengdu",
    to: "Shanghai",
    departureAt,
    arrivalAt,
    bufferRule: "test"
  };
}

export function createItem(id: string, date: string, start: string, end: string, staminaLoad: number): ItineraryItem {
  return {
    id,
    tripId: SAMPLE_TRIP.id,
    date,
    startAt: combineDateTime(date, start),
    endAt: combineDateTime(date, end),
    type: "place",
    status: "notStarted",
    staminaLoad
  };
}
