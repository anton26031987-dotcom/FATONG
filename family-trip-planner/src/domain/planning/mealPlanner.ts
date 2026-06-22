import { getRestaurantBlockingReasons } from "@/domain/memberRules";
import { getCityMealBudget } from "@/domain/restaurant/budget";
import { combineDateTime, MEAL_WINDOWS } from "./timeWindows";
import type { CitySegment, ItineraryItem, RestaurantCandidate, Trip } from "@/domain/types";

interface TimeRange {
  startAt: string;
  endAt: string;
}

export interface MealPlanState {
  remainingByCityId: Map<string, RestaurantCandidate[]>;
  spentByCityDate: Map<string, number>;
  warnings: string[];
}

export function createMealPlanState(trip: Trip): MealPlanState {
  return {
    remainingByCityId: new Map(
      trip.citySegments.map((city) => [city.id, sortRestaurantsByPriority(city.restaurantCandidates)])
    ),
    spentByCityDate: new Map(),
    warnings: []
  };
}

export function createMealItemsForDate(trip: Trip, date: string, state: MealPlanState, range: TimeRange): ItineraryItem[] {
  return [
    createMealItem(trip, date, "breakfast", MEAL_WINDOWS.breakfast.start, MEAL_WINDOWS.breakfast.end, state, range),
    createMealItem(trip, date, "lunch", MEAL_WINDOWS.lunch.start, MEAL_WINDOWS.lunch.end, state, range),
    createMealItem(trip, date, "dinner", MEAL_WINDOWS.dinner.start, MEAL_WINDOWS.dinner.end, state, range)
  ].filter((item): item is ItineraryItem => Boolean(item));
}

function createMealItem(
  trip: Trip,
  date: string,
  type: "breakfast" | "lunch" | "dinner",
  start: string,
  end: string,
  state: MealPlanState,
  range: TimeRange
): ItineraryItem | undefined {
  const startAt = combineDateTime(date, start);
  const endAt = combineDateTime(date, end);
  if (!fitsWithinRange({ startAt, endAt }, range)) return undefined;
  const restaurant = type === "lunch" || type === "dinner" ? chooseRestaurantForMeal(trip, date, state) : undefined;
  return {
    id: `${type}-${date}`,
    tripId: trip.id,
    date,
    startAt,
    endAt,
    type,
    restaurantRef: restaurant?.id,
    status: "notStarted",
    staminaLoad: 0
  };
}

function chooseRestaurantForMeal(trip: Trip, date: string, state: MealPlanState): RestaurantCandidate | undefined {
  const city = findCityForDate(trip, date);
  if (!city) return undefined;
  const candidates = state.remainingByCityId.get(city.id) ?? [];
  const budget = getCityMealBudget(trip, city);
  const budgetKey = `${city.id}:${date}`;
  const spent = state.spentByCityDate.get(budgetKey) ?? 0;

  for (const restaurant of candidates) {
    if (hasBlockingMemberRules(trip, restaurant)) continue;
    const cost = restaurant.budgetImpact ?? 0;
    const overBudget = budget !== undefined && spent + cost > budget;
    if (overBudget && restaurant.priority !== "mustEat") continue;
    state.remainingByCityId.set(city.id, candidates.filter((candidate) => candidate.id !== restaurant.id));
    state.spentByCityDate.set(budgetKey, spent + cost);
    if (overBudget) {
      state.warnings.push(`必吃餐厅 ${restaurant.name} 超出当日正餐预算，保留并警告`);
    }
    return restaurant;
  }
  return undefined;
}

function findCityForDate(trip: Trip, date: string): CitySegment | undefined {
  return trip.citySegments.find((city) => city.startDate <= date && date <= city.endDate);
}

function hasBlockingMemberRules(trip: Trip, restaurant: RestaurantCandidate): boolean {
  return trip.members.some((member) => getRestaurantBlockingReasons(member, restaurant).length > 0);
}

function sortRestaurantsByPriority(restaurants: RestaurantCandidate[]): RestaurantCandidate[] {
  const priorityWeight: Record<RestaurantCandidate["priority"], number> = {
    mustEat: 0,
    wantEat: 1,
    optionalEat: 2
  };
  return [...restaurants].sort((a, b) => {
    const priorityDelta = priorityWeight[a.priority] - priorityWeight[b.priority];
    if (priorityDelta !== 0) return priorityDelta;
    return (b.rating ?? 0) - (a.rating ?? 0);
  });
}

function fitsWithinRange(item: TimeRange, range: TimeRange): boolean {
  return new Date(item.startAt).getTime() >= new Date(range.startAt).getTime() && new Date(item.endAt).getTime() <= new Date(range.endAt).getTime();
}
