import { getRestaurantBlockingReasons } from "@/domain/memberRules";
import type { FamilyMember, RestaurantCandidate } from "@/domain/types";

export const MIN_RESTAURANT_RATING = 4.5;
export const MAX_EXTRA_COMMUTE_MINUTES = 30;

export interface RestaurantWithRoute extends RestaurantCandidate {
  extraCommuteMinutes?: number;
}

export interface RestaurantFilterResult {
  matches: RestaurantWithRoute[];
  conflictReasons: string[];
}

export function filterRestaurantAlternatives(params: {
  members: FamilyMember[];
  restaurants: RestaurantWithRoute[];
  preferredCuisine?: string;
  remainingMealBudget?: number;
  excludeRestaurantId?: string;
}): RestaurantFilterResult {
  const conflictReasons: string[] = [];
  const matches = params.restaurants.filter((restaurant) => {
    const reasons = getBlockingReasons(params, restaurant);
    conflictReasons.push(...reasons.map((reason) => `${restaurant.name}: ${reason}`));
    return reasons.length === 0;
  });
  return {
    matches: sortByCuisineAndRating(matches, params.preferredCuisine),
    conflictReasons: [...new Set(conflictReasons)]
  };
}

function getBlockingReasons(
  params: {
    members: FamilyMember[];
    preferredCuisine?: string;
    remainingMealBudget?: number;
    excludeRestaurantId?: string;
  },
  restaurant: RestaurantWithRoute
): string[] {
  const reasons: string[] = [];
  if (restaurant.id === params.excludeRestaurantId) reasons.push("当前餐厅需要替换");
  if ((restaurant.rating ?? 0) < MIN_RESTAURANT_RATING) reasons.push("评分低于 4.5");
  if (restaurant.extraCommuteMinutes !== undefined && restaurant.extraCommuteMinutes > MAX_EXTRA_COMMUTE_MINUTES) {
    reasons.push("额外通勤超过 30 分钟");
  }
  if (params.remainingMealBudget !== undefined && restaurant.priority !== "mustEat" && (restaurant.budgetImpact ?? 0) > params.remainingMealBudget) {
    reasons.push("超过剩余正餐预算");
  }
  for (const member of params.members) {
    reasons.push(...getRestaurantBlockingReasons(member, restaurant).map((reason) => `${member.relationship}: ${reason}`));
  }
  return reasons;
}

function sortByCuisineAndRating(restaurants: RestaurantWithRoute[], preferredCuisine?: string): RestaurantWithRoute[] {
  return [...restaurants].sort((a, b) => {
    const cuisineScore = Number(isSimilarCuisine(b.cuisine, preferredCuisine)) - Number(isSimilarCuisine(a.cuisine, preferredCuisine));
    if (cuisineScore !== 0) return cuisineScore;
    return (b.rating ?? 0) - (a.rating ?? 0);
  });
}

export function isSimilarCuisine(candidateCuisine?: string, preferredCuisine?: string): boolean {
  if (!candidateCuisine || !preferredCuisine) return false;
  const candidate = candidateCuisine.trim().toLowerCase();
  const preferred = preferredCuisine.trim().toLowerCase();
  return candidate.includes(preferred) || preferred.includes(candidate);
}
