import {
  createDefaultTransportBuffer,
  normalizePlaceCandidate
} from "@/domain/tripValidation";
import type { PlaceCandidate, RestaurantCandidate, TransportSegment } from "@/domain/types";

export function parsePlaceLines(value: string, citySegmentId: string): PlaceCandidate[] {
  return value
    .split(/\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const [name = "", priority = "want", openingHours, durationText, latitudeText, longitudeText] = line
        .split("|")
        .map((part) => part.trim());
      const latitude = Number(latitudeText);
      const longitude = Number(longitudeText);
      return normalizePlaceCandidate({
        id: `place-${citySegmentId}-${index}`,
        citySegmentId,
        name,
        priority: parsePlacePriority(priority),
        openingHours: openingHours || undefined,
        estimatedDurationMinutes: Number(durationText) || undefined,
        location:
          latitudeText && longitudeText && Number.isFinite(latitude) && Number.isFinite(longitude)
            ? { latitude, longitude }
            : undefined,
        source: "custom",
        confirmationStatus: "needsConfirmation"
      });
    });
}

export function parseRestaurantLines(value: string, citySegmentId: string): RestaurantCandidate[] {
  return value
    .split(/\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const [name = "", priority = "wantEat", cuisine, ratingText, budgetText] = line.split("|").map((part) => part.trim());
      return {
        id: `restaurant-${citySegmentId}-${index}`,
        citySegmentId,
        name,
        priority: parseRestaurantPriority(priority),
        cuisine: cuisine || undefined,
        rating: Number(ratingText) || undefined,
        budgetImpact: Number(budgetText) || undefined,
        environmentType: "restaurant",
        childFriendlyStatus: "needsConfirmation"
      };
    });
}

export function createTransportSegmentFromForm(params: {
  id?: string;
  tripId: string;
  type: TransportSegment["type"];
  from: string;
  to: string;
  departureAt: string;
  arrivalAt: string;
}): TransportSegment {
  return {
    id: params.id ?? "transport-main",
    tripId: params.tripId,
    type: params.type,
    from: params.from.trim(),
    to: params.to.trim(),
    departureAt: params.departureAt.trim(),
    arrivalAt: params.arrivalAt.trim(),
    bufferRule: createDefaultTransportBuffer(params.type)
  };
}

function parsePlacePriority(value: string): PlaceCandidate["priority"] {
  if (value === "must" || value === "必去") return "must";
  if (value === "optional" || value === "可放弃") return "optional";
  return "want";
}

function parseRestaurantPriority(value: string): RestaurantCandidate["priority"] {
  if (value === "mustEat" || value === "必吃") return "mustEat";
  if (value === "optionalEat" || value === "可放弃") return "optionalEat";
  return "wantEat";
}
