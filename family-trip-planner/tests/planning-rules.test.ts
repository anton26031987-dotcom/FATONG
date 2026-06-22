import { describe, expect, it } from "vitest";
import { SAMPLE_MEMBERS, SAMPLE_TRIP } from "@/domain/fixtures";
import { detectPlanningConflicts } from "@/domain/planning/conflictDetector";
import { buildInitialItinerary } from "@/domain/planning/itineraryBuilder";
import { getMaxMajorPlacesForDay } from "@/domain/planning/paceRules";
import { getHouseholdStaminaRules } from "@/domain/planning/stamina";
import { combineDateTime, getDailyEndTime, getDatesBetween, MEAL_WINDOWS } from "@/domain/planning/timeWindows";
import { getReturnDepartureCutoff } from "@/domain/planning/transportBuffers";
import { createItem, createPlace, createTransport } from "./planning-test-factories";
import type { ItineraryItem, RestaurantCandidate } from "@/domain/types";

describe("planning rules", () => {
  it("keeps fixed meal windows and local date ranges", () => {
    expect(MEAL_WINDOWS.breakfast).toEqual({ start: "07:00", end: "08:00" });
    expect(MEAL_WINDOWS.lunch).toEqual({ start: "12:00", end: "13:30" });
    expect(MEAL_WINDOWS.dinner).toEqual({ start: "18:00", end: "19:30" });
    expect(getDatesBetween("2026-08-01", "2026-08-02")).toEqual(["2026-08-01", "2026-08-02"]);
  });

  it("uses child and adult daily end times", () => {
    expect(getDailyEndTime([SAMPLE_MEMBERS[0]!, SAMPLE_MEMBERS[2]!])).toBe("20:00");
    expect(getDailyEndTime([SAMPLE_MEMBERS[0]!])).toBe("21:00");
  });

  it("uses the strictest household stamina rules", () => {
    const rules = getHouseholdStaminaRules(SAMPLE_MEMBERS);

    expect(rules.continuousHoursLimit).toBe(4);
    expect(rules.restMinutesMin).toBe(30);
    expect(rules.dailyHoursLimit).toBe(8);
  });

  it("applies return buffers for flights and rail", () => {
    expect(getReturnDepartureCutoff(createTransport("flight", "2026-08-04T18:00:00+08:00")).slice(11, 16)).toBe("15:00");
    expect(getReturnDepartureCutoff(createTransport("highSpeedRail", "2026-08-04T18:00:00+08:00")).slice(11, 16)).toBe("16:00");
  });

  it("limits places by pace", () => {
    expect(getMaxMajorPlacesForDay("leisure", [createPlace("short", 80)])).toBe(3);
    expect(getMaxMajorPlacesForDay("leisure", [createPlace("long", 120)])).toBe(2);
    expect(getMaxMajorPlacesForDay("balanced", [])).toBe(3);
    expect(getMaxMajorPlacesForDay("compact", [])).toBe(4);
  });

  it("builds a deterministic itinerary and skips unconfirmed places", () => {
    const trip = {
      ...SAMPLE_TRIP,
      citySegments: [
        {
          ...SAMPLE_TRIP.citySegments[0]!,
          placeCandidates: [
            createPlace("place-confirmed", 80),
            { ...createPlace("place-pending", 80), confirmationStatus: "needsConfirmation" as const }
          ]
        }
      ]
    };

    const result = buildInitialItinerary(trip);

    expect(result.items.some((item) => item.type === "lunch")).toBe(true);
    expect(result.items.some((item) => item.placeRef === "place-confirmed")).toBe(true);
    expect(result.skippedPlaceIds).toContain("place-pending");
  });

  it("does not schedule formal places when cross-city arrival leaves less than two hours", () => {
    const trip = {
      ...SAMPLE_TRIP,
      startDate: "2026-08-01",
      endDate: "2026-08-01",
      transportSegments: [createTransport("flight", "2026-08-01T17:30:00+08:00", "2026-08-01T19:00:00+08:00")],
      citySegments: [
        {
          ...SAMPLE_TRIP.citySegments[0]!,
          startDate: "2026-08-01",
          endDate: "2026-08-01",
          placeCandidates: [createPlace("place-evening", 80)]
        }
      ]
    };

    const result = buildInitialItinerary(trip);

    expect(result.items.some((item) => item.type === "place")).toBe(false);
    expect(result.skippedPlaceIds).toContain("place-evening");
  });

  it("skips short places when arrival leaves under two formal activity hours", () => {
    const trip = {
      ...SAMPLE_TRIP,
      members: [SAMPLE_MEMBERS[0]!],
      startDate: "2026-08-01",
      endDate: "2026-08-01",
      transportSegments: [createTransport("flight", "2026-08-01T16:00:00+08:00", "2026-08-01T17:30:00+08:00")],
      citySegments: [
        {
          ...SAMPLE_TRIP.citySegments[0]!,
          startDate: "2026-08-01",
          endDate: "2026-08-01",
          placeCandidates: [createPlace("place-short-evening", 60)]
        }
      ]
    };

    const result = buildInitialItinerary(trip);

    expect(result.items.some((item) => item.placeRef === "place-short-evening")).toBe(false);
    expect(result.skippedPlaces).toContainEqual({ placeId: "place-short-evening", reason: "noTimeSlot" });
  });

  it("counts meal windows before applying the arrival formal activity minimum", () => {
    const trip = {
      ...SAMPLE_TRIP,
      members: [SAMPLE_MEMBERS[0]!],
      startDate: "2026-08-01",
      endDate: "2026-08-01",
      transportSegments: [createTransport("flight", "2026-08-01T14:30:00+08:00", "2026-08-01T16:00:00+08:00")],
      citySegments: [
        {
          ...SAMPLE_TRIP.citySegments[0]!,
          startDate: "2026-08-01",
          endDate: "2026-08-01",
          placeCandidates: [createPlace("place-after-dinner-gap", 60)]
        }
      ]
    };

    const result = buildInitialItinerary(trip);

    expect(result.items.some((item) => item.placeRef === "place-after-dinner-gap")).toBe(false);
    expect(result.skippedPlaces).toContainEqual({ placeId: "place-after-dinner-gap", reason: "noTimeSlot" });
  });

  it("starts formal places after arrival commute and hotel settlement", () => {
    const trip = {
      ...SAMPLE_TRIP,
      startDate: "2026-08-01",
      endDate: "2026-08-01",
      transportSegments: [
        createTransport("flight", "2026-08-01T08:00:00+08:00", "2026-08-01T11:00:00+08:00"),
        createTransport("flight", "2026-08-02T18:00:00+08:00")
      ],
      citySegments: [
        {
          ...SAMPLE_TRIP.citySegments[0]!,
          startDate: "2026-08-01",
          endDate: "2026-08-01",
          placeCandidates: [createPlace("place-arrival", 80)]
        }
      ]
    };

    const result = buildInitialItinerary(trip);
    const place = result.items.find((item) => item.placeRef === "place-arrival");

    expect(place?.startAt.slice(11, 16)).toBe("13:30");
    expect(result.items.some((item) => item.type === "lunch")).toBe(false);
  });

  it("keeps formal places out of fixed meal windows", () => {
    const trip = {
      ...SAMPLE_TRIP,
      startDate: "2026-08-01",
      endDate: "2026-08-01",
      transportSegments: [],
      citySegments: [
        {
          ...SAMPLE_TRIP.citySegments[0]!,
          startDate: "2026-08-01",
          endDate: "2026-08-01",
          placeCandidates: [createPlace("place-long", 200)]
        }
      ]
    };

    const result = buildInitialItinerary(trip);
    const place = result.items.find((item) => item.placeRef === "place-long");

    expect(place?.startAt.slice(11, 16)).toBe("13:30");
  });

  it("does not schedule items after the return departure cutoff", () => {
    const trip = {
      ...SAMPLE_TRIP,
      startDate: "2026-08-04",
      endDate: "2026-08-04",
      transportSegments: [createTransport("flight", "2026-08-04T18:00:00+08:00")],
      citySegments: [
        {
          ...SAMPLE_TRIP.citySegments[0]!,
          startDate: "2026-08-04",
          endDate: "2026-08-04",
          placeCandidates: [createPlace("place-before-return", 120)]
        }
      ]
    };

    const result = buildInitialItinerary(trip);
    const cutoff = combineDateTime("2026-08-04", "15:00");

    expect(result.items.some((item) => item.type === "dinner")).toBe(false);
    expect(result.items.every((item) => new Date(item.endAt).getTime() <= new Date(cutoff).getTime())).toBe(true);
  });

  it("keeps places inside their city segment dates", () => {
    const trip = {
      ...SAMPLE_TRIP,
      startDate: "2026-08-01",
      endDate: "2026-08-02",
      transportSegments: [],
      citySegments: [
        {
          ...SAMPLE_TRIP.citySegments[0]!,
          id: "city-one",
          startDate: "2026-08-01",
          endDate: "2026-08-01",
          placeCandidates: [{ ...createPlace("place-city-one", 80), citySegmentId: "city-one" }]
        },
        {
          ...SAMPLE_TRIP.citySegments[0]!,
          id: "city-two",
          cityName: "Hangzhou",
          startDate: "2026-08-02",
          endDate: "2026-08-02",
          placeCandidates: [{ ...createPlace("place-city-two", 80), citySegmentId: "city-two" }]
        }
      ]
    };

    const result = buildInitialItinerary(trip);
    const cityOneItem = result.items.find((item) => item.placeRef === "place-city-one");
    const cityTwoItem = result.items.find((item) => item.placeRef === "place-city-two");

    expect(cityOneItem?.date).toBe("2026-08-01");
    expect(cityTwoItem?.date).toBe("2026-08-02");
  });

  it("binds specified restaurants to lunch and dinner by priority", () => {
    const lunch = createRestaurant("lunch", { priority: "mustEat", budgetImpact: 160 });
    const dinner = createRestaurant("dinner", { priority: "wantEat", budgetImpact: 180 });
    const trip = {
      ...SAMPLE_TRIP,
      members: [SAMPLE_MEMBERS[0]!],
      citySegments: [
        {
          ...SAMPLE_TRIP.citySegments[0]!,
          restaurantCandidates: [dinner, lunch]
        }
      ],
      diningBudget: {
        type: "total" as const,
        amount: 600,
        scope: "allDays" as const,
        mealTypes: ["lunch", "dinner"] as const
      }
    };

    const result = buildInitialItinerary(trip);
    const lunchItem = result.items.find((item) => item.type === "lunch");
    const dinnerItem = result.items.find((item) => item.type === "dinner");

    expect(lunchItem?.restaurantRef).toBe(lunch.id);
    expect(dinnerItem?.restaurantRef).toBe(dinner.id);
    expect(result.warnings).toEqual([]);
  });

  it("keeps over-budget must-eat restaurants with a warning", () => {
    const mustEat = createRestaurant("must", { priority: "mustEat", budgetImpact: 700 });
    const trip = {
      ...SAMPLE_TRIP,
      members: [SAMPLE_MEMBERS[0]!],
      citySegments: [
        {
          ...SAMPLE_TRIP.citySegments[0]!,
          restaurantCandidates: [mustEat]
        }
      ],
      diningBudget: {
        type: "total" as const,
        amount: 300,
        scope: "allDays" as const,
        mealTypes: ["lunch", "dinner"] as const
      }
    };

    const result = buildInitialItinerary(trip);
    const lunchItem = result.items.find((item) => item.type === "lunch");

    expect(lunchItem?.restaurantRef).toBe(mustEat.id);
    expect(result.warnings).toContain("必吃餐厅 Restaurant must 超出当日正餐预算，保留并警告");
  });

  it("does not bind restaurants that violate child dining safety", () => {
    const unsafe = createRestaurant("unsafe", {
      priority: "mustEat",
      childFriendlyStatus: "notFriendly",
      dishOptions: [{ name: "Spicy Beef", spiceLevel: "hot", childFriendly: false }]
    });
    const safe = createRestaurant("safe", {
      priority: "wantEat",
      dishOptions: [{ name: "Plain Noodles", spiceLevel: "none", childFriendly: true }]
    });
    const trip = {
      ...SAMPLE_TRIP,
      citySegments: [
        {
          ...SAMPLE_TRIP.citySegments[0]!,
          restaurantCandidates: [unsafe, safe]
        }
      ]
    };

    const result = buildInitialItinerary(trip);
    const lunchItem = result.items.find((item) => item.type === "lunch");

    expect(lunchItem?.restaurantRef).toBe(safe.id);
  });

  it("detects daily end, stamina and return risks", () => {
    const items: ItineraryItem[] = [
      createItem("late", "2026-08-04", "20:30", "21:30", 60),
      createItem("long", "2026-08-04", "09:00", "18:30", 540)
    ];
    const conflicts = detectPlanningConflicts({
      items,
      members: [SAMPLE_MEMBERS[0]!, SAMPLE_MEMBERS[2]!],
      returnTransport: createTransport("flight", "2026-08-04T18:00:00+08:00")
    });

    expect(conflicts.map((conflict) => conflict.type)).toContain("dailyEnd");
    expect(conflicts.map((conflict) => conflict.type)).toContain("stamina");
    expect(conflicts.map((conflict) => conflict.type)).toContain("returnRisk");
  });

  it("detects continuous stamina violations before confirmation", () => {
    const items: ItineraryItem[] = [
      createItem("morning-a", "2026-08-04", "09:00", "12:00", 180),
      createItem("morning-b", "2026-08-04", "12:00", "14:00", 120)
    ];

    const conflicts = detectPlanningConflicts({
      items,
      members: SAMPLE_MEMBERS,
      returnTransport: createTransport("flight", "2026-08-05T18:00:00+08:00")
    });

    expect(conflicts.map((conflict) => conflict.type)).toContain("continuousStamina");
    expect(conflicts.find((conflict) => conflict.type === "continuousStamina")?.message).toContain("连续游玩超过");
  });

  it("returns structured skipped place reasons", () => {
    const trip = {
      ...SAMPLE_TRIP,
      citySegments: [
        {
          ...SAMPLE_TRIP.citySegments[0]!,
          placeCandidates: [
            { ...createPlace("place-pending", 80), confirmationStatus: "needsConfirmation" as const },
            { ...createPlace("place-missing-location", 80), location: undefined },
            { ...createPlace("place-missing-hours", 80), openingHours: undefined }
          ]
        }
      ]
    };

    const result = buildInitialItinerary(trip);

    expect(result.skippedPlaces).toEqual(
      expect.arrayContaining([
        { placeId: "place-pending", reason: "needsConfirmation" },
        { placeId: "place-missing-location", reason: "missingLocation" },
        { placeId: "place-missing-hours", reason: "missingOpeningHours" }
      ])
    );
  });
});

function createRestaurant(id: string, overrides: Partial<RestaurantCandidate> = {}): RestaurantCandidate {
  return {
    id: `restaurant-${id}`,
    citySegmentId: SAMPLE_TRIP.citySegments[0]!.id,
    name: `Restaurant ${id}`,
    priority: "wantEat",
    cuisine: "Sichuan",
    rating: 4.8,
    childFriendlyStatus: "confirmed",
    environmentType: "restaurant",
    dishOptions: [{ name: "Plain Noodles", spiceLevel: "none", childFriendly: true }],
    budgetImpact: 200,
    ...overrides
  };
}
