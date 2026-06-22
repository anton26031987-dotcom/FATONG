import { filterRestaurantAlternatives, type RestaurantWithRoute } from "./filterRestaurants";
import type { FamilyMember } from "@/domain/types";

export const QUEUE_TOO_LONG_MINUTES = 60;

export interface QueueReplacementResult {
  shouldReplace: boolean;
  alternatives: RestaurantWithRoute[];
  conflictReasons: string[];
}

export function findQueueTooLongAlternatives(params: {
  currentRestaurant: RestaurantWithRoute;
  waitMinutes: number;
  members: FamilyMember[];
  candidates: RestaurantWithRoute[];
  remainingMealBudget?: number;
}): QueueReplacementResult {
  if (params.waitMinutes <= QUEUE_TOO_LONG_MINUTES) {
    return { shouldReplace: false, alternatives: [], conflictReasons: [] };
  }
  const result = filterRestaurantAlternatives({
    members: params.members,
    restaurants: params.candidates,
    preferredCuisine: params.currentRestaurant.cuisine,
    remainingMealBudget: params.remainingMealBudget,
    excludeRestaurantId: params.currentRestaurant.id
  });
  return {
    shouldReplace: true,
    alternatives: result.matches,
    conflictReasons: result.matches.length > 0 ? [] : result.conflictReasons
  };
}
