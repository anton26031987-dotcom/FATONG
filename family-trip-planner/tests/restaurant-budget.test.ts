import { describe, expect, it } from "vitest";
import { calculateMealBudget, getReplacementMealBudgetLimit } from "@/domain/restaurant/budget";
import { createCity, createRestaurant, createTrip } from "./restaurant-test-factories";

describe("restaurant meal budget", () => {
  it("keeps must-eat restaurants over budget with warnings", () => {
    const city = createCity([createRestaurant("must", "Must Eat", { priority: "mustEat", budgetImpact: 800 })]);
    const trip = createTrip(city, 500);

    const summary = calculateMealBudget({
      trip,
      city,
      date: "2026-08-01",
      selections: [{ mealType: "lunch", restaurant: city.restaurantCandidates[0]! }]
    });

    expect(summary.plannedCost).toBe(800);
    expect(summary.warnings[0]).toContain("必吃餐厅");
  });

  it("counts lunch and dinner only in formal meal budget", () => {
    const city = {
      ...createCity([
        createRestaurant("breakfast", "Breakfast", { budgetImpact: 100 }),
        createRestaurant("lunch", "Lunch", { budgetImpact: 200 }),
        createRestaurant("dinner", "Dinner", { budgetImpact: 300 }),
        createRestaurant("snack", "Snack", { budgetImpact: 80 })
      ]),
      dailyMealBudget: 450
    };
    const trip = createTrip(city, 450);

    const summary = calculateMealBudget({
      trip,
      city,
      date: "2026-08-01",
      selections: [
        { mealType: "breakfast", restaurant: city.restaurantCandidates[0]! },
        { mealType: "lunch", restaurant: city.restaurantCandidates[1]! },
        { mealType: "dinner", restaurant: city.restaurantCandidates[2]! },
        { mealType: "snack", restaurant: city.restaurantCandidates[3]! }
      ]
    });

    expect(summary.plannedCost).toBe(500);
    expect(summary.remaining).toBe(0);
    expect(summary.warnings).toContain("推荐餐厅超出当日正餐预算，需要重新筛选");
  });

  it("does not inflate replacement budget for an unbound current restaurant", () => {
    const city = { ...createCity([createRestaurant("current", "Current", { budgetImpact: 300 })]), dailyMealBudget: 200 };
    const trip = createTrip(city, 200);

    const limit = getReplacementMealBudgetLimit({
      trip,
      city,
      date: "2026-08-01",
      selections: [],
      currentRestaurant: city.restaurantCandidates[0]!,
      releaseCurrentRestaurantBudget: false
    });

    expect(limit).toBe(200);
  });

  it("releases only the bound current meal budget when replacing a planned restaurant", () => {
    const city = { ...createCity([createRestaurant("current", "Current", { budgetImpact: 300 })]), dailyMealBudget: 400 };
    const trip = createTrip(city, 400);

    const limit = getReplacementMealBudgetLimit({
      trip,
      city,
      date: "2026-08-01",
      selections: [{ mealType: "lunch", restaurant: city.restaurantCandidates[0]! }],
      currentRestaurant: city.restaurantCandidates[0]!,
      releaseCurrentRestaurantBudget: true
    });

    expect(limit).toBe(400);
  });
});
