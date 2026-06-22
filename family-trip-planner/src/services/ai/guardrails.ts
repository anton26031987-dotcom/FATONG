import { getRestaurantBlockingReasons } from "@/domain/memberRules";
import { detectPlanningConflicts, type PlanningConflict } from "@/domain/planning/conflictDetector";
import { buildInitialItinerary } from "@/domain/planning/itineraryBuilder";
import type { ItineraryItem, PreferenceInsight, Trip } from "@/domain/types";

export interface GuardrailResult {
  accepted: boolean;
  conflicts: PlanningConflict[];
  errors: string[];
}

export function validateAiItinerary(trip: Trip, items: ItineraryItem[]): GuardrailResult {
  const conflicts = detectPlanningConflicts({
    items,
    members: trip.members,
    returnTransport: trip.transportSegments.at(-1)
  });
  const errors = [
    ...validateKnownItems(trip, items),
    ...validateReferenceItinerary(trip, items),
    ...validateDietaryChoices(trip, items)
  ];
  return {
    accepted: conflicts.length === 0 && errors.length === 0,
    conflicts,
    errors
  };
}

export function validatePreferenceInsight(insight?: PreferenceInsight): string[] {
  if (!insight) return [];
  const forbiddenPatterns = [
    /焦虑/,
    /抑郁/,
    /心理健康/,
    /诊断/,
    /人格/,
    /儿童心理/,
    /性格缺陷/
  ];
  return [...insight.labels, ...insight.evidence].some((text) => forbiddenPatterns.some((pattern) => pattern.test(text)))
    ? ["偏好摘要包含禁止的心理健康、性格诊断或儿童画像信息"]
    : [];
}

function validateKnownItems(trip: Trip, items: ItineraryItem[]): string[] {
  const knownPlaceIds = new Set(trip.citySegments.flatMap((city) => city.placeCandidates).map((place) => place.id));
  return items
    .filter((item) => item.placeRef && !knownPlaceIds.has(item.placeRef))
    .map((item) => `AI 结果引用了未知景点 ${item.placeRef}`);
}

function validateReferenceItinerary(trip: Trip, items: ItineraryItem[]): string[] {
  const reference = buildInitialItinerary(trip);
  const referencePlaceIds = new Set(reference.items.map((item) => item.placeRef).filter(Boolean));
  return items
    .filter((item) => item.placeRef && !referencePlaceIds.has(item.placeRef))
    .map((item) => `AI 结果包含确定性规则未放行的景点 ${item.placeRef}`);
}

function validateDietaryChoices(trip: Trip, items: ItineraryItem[]): string[] {
  const restaurants = new Map(trip.citySegments.flatMap((city) => city.restaurantCandidates).map((restaurant) => [restaurant.id, restaurant]));
  const errors: string[] = [];
  for (const item of items.filter((candidate) => candidate.restaurantRef)) {
    const restaurant = restaurants.get(item.restaurantRef!);
    if (!restaurant) {
      errors.push(`AI 结果引用了未知餐厅 ${item.restaurantRef}`);
      continue;
    }
    for (const member of trip.members) {
      const reasons = getRestaurantBlockingReasons(member, restaurant);
      errors.push(...reasons.map((reason) => `餐厅 ${restaurant.name} 不满足 ${member.relationship}: ${reason}`));
    }
  }
  return errors;
}
