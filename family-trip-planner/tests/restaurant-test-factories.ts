import { SAMPLE_TRIP } from "@/domain/fixtures";
import { DEFAULT_STAMINA_RULES } from "@/domain/memberRules";
import type { CitySegment, FamilyMember, ItineraryItem, RestaurantCandidate, Trip } from "@/domain/types";

export const RESTAURANT_TEST_MEMBERS: FamilyMember[] = [
  createMember("owner", "owner", true),
  createMember("wife", "wife", true, { dislikedCuisines: ["Shanghai"], dislikedFoods: ["fat"] }),
  createMember("son", "son", false)
];

export function createMember(
  id: string,
  relationship: string,
  isAdult: boolean,
  overrides: Partial<FamilyMember> = {}
): FamilyMember {
  return {
    id,
    ownerId: "owner",
    name: relationship,
    relationship,
    age: isAdult ? 36 : 11,
    isAdult,
    guardianRelation: isAdult ? undefined : "parents",
    staminaRules: DEFAULT_STAMINA_RULES,
    allergies: [],
    dietaryRestrictions: [],
    cuisinePreferences: [],
    dislikedFoods: [],
    dislikedCuisines: [],
    ...overrides
  };
}

export function createRestaurant(
  id: string,
  name: string,
  overrides: Partial<RestaurantCandidate> & { extraCommuteMinutes?: number } = {}
) {
  return {
    id,
    citySegmentId: "city",
    name,
    priority: "wantEat" as const,
    cuisine: "Jiangxi",
    rating: 4.6,
    childFriendlyStatus: "confirmed" as const,
    budgetImpact: 250,
    dishes: [],
    dishOptions: [{ name: "plain noodle", spiceLevel: "none" as const, childFriendly: true }],
    environmentType: "restaurant" as const,
    extraCommuteMinutes: 10,
    ...overrides
  };
}

export function createMealItem(
  id: string,
  type: ItineraryItem["type"],
  startAt: string,
  endAt: string,
  restaurantRef?: string
): ItineraryItem {
  return {
    id,
    tripId: SAMPLE_TRIP.id,
    date: startAt.slice(0, 10),
    startAt,
    endAt,
    type,
    restaurantRef,
    status: "notStarted",
    staminaLoad: type === "place" ? 120 : 0
  };
}

export function createCity(restaurants: RestaurantCandidate[]): CitySegment {
  return {
    ...SAMPLE_TRIP.citySegments[0]!,
    id: "city",
    restaurantCandidates: restaurants
  };
}

export function createTrip(city: CitySegment, budget: number): Trip {
  return {
    ...SAMPLE_TRIP,
    defaultMealBudget: budget,
    citySegments: [city],
    members: RESTAURANT_TEST_MEMBERS
  };
}
