import type { CitySegment, ItineraryItemType, RestaurantCandidate, Trip } from "@/domain/types";

export interface MealBudgetSummary {
  date: string;
  budget: number;
  plannedCost: number;
  remaining: number;
  warnings: string[];
}

export interface MealBudgetSelection {
  mealType: Extract<ItineraryItemType, "breakfast" | "lunch" | "dinner" | "snack">;
  restaurant: RestaurantCandidate;
}

export function getCityMealBudget(trip: Trip, city: CitySegment): number | undefined {
  return city.dailyMealBudget ?? trip.defaultMealBudget;
}

export function calculateMealBudget(params: {
  trip: Trip;
  city: CitySegment;
  date: string;
  selections: MealBudgetSelection[];
}): MealBudgetSummary {
  const budget = getCityMealBudget(params.trip, params.city) ?? 0;
  const restaurants = params.selections.filter(isBudgetedMeal).map((selection) => selection.restaurant);
  const plannedCost = restaurants.reduce((total, restaurant) => total + (restaurant.budgetImpact ?? 0), 0);
  const warnings = restaurants
    .filter((restaurant) => restaurant.priority === "mustEat" && (restaurant.budgetImpact ?? 0) > budget)
    .map((restaurant) => `必吃餐厅 ${restaurant.name} 超出当日正餐预算，保留并警告`);
  if (plannedCost > budget && restaurants.every((restaurant) => restaurant.priority !== "mustEat")) {
    warnings.push("推荐餐厅超出当日正餐预算，需要重新筛选");
  }
  return {
    date: params.date,
    budget,
    plannedCost,
    remaining: Math.max(0, budget - plannedCost),
    warnings
  };
}

export function getReplacementMealBudgetLimit(params: {
  trip: Trip;
  city: CitySegment;
  date: string;
  selections: MealBudgetSelection[];
  currentRestaurant: RestaurantCandidate;
  releaseCurrentRestaurantBudget: boolean;
}): number | undefined {
  if (params.city.dailyMealBudget === undefined && params.trip.defaultMealBudget === undefined) {
    return undefined;
  }
  const summary = calculateMealBudget(params);
  const releasedBudget = params.releaseCurrentRestaurantBudget ? params.currentRestaurant.budgetImpact ?? 0 : 0;
  return summary.remaining + releasedBudget;
}

function isBudgetedMeal(selection: MealBudgetSelection): boolean {
  return selection.mealType === "lunch" || selection.mealType === "dinner";
}
