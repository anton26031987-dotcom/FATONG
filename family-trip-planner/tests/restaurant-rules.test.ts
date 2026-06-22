import { describe, expect, it } from "vitest";
import { filterRestaurantAlternatives } from "@/domain/restaurant/filterRestaurants";
import { findQueueTooLongAlternatives } from "@/domain/restaurant/queueReplacement";
import { recommendSnackStops } from "@/domain/restaurant/snacks";
import { mockRestaurantClient } from "@/services/restaurant/mockRestaurantClient";
import { RESTAURANT_TEST_MEMBERS, createRestaurant } from "./restaurant-test-factories";

describe("restaurant rules", () => {
  it("finds queue-too-long alternatives with rating, commute and dietary constraints", () => {
    const current = createRestaurant("current", "Current", { cuisine: "Jiangxi", rating: 4.8, extraCommuteMinutes: 0 });
    const result = findQueueTooLongAlternatives({
      currentRestaurant: current,
      waitMinutes: 75,
      members: RESTAURANT_TEST_MEMBERS,
      remainingMealBudget: 400,
      candidates: [
        current,
        createRestaurant("good", "Good Jiangxi", { cuisine: "Jiangxi", rating: 4.6, extraCommuteMinutes: 12, budgetImpact: 260 }),
        createRestaurant("low-rating", "Low Rating", { cuisine: "Jiangxi", rating: 4.2, extraCommuteMinutes: 10 }),
        createRestaurant("far", "Far", { cuisine: "Jiangxi", rating: 4.7, extraCommuteMinutes: 45 }),
        createRestaurant("bad-child", "Bar", { cuisine: "Jiangxi", rating: 4.8, childFriendlyStatus: "notFriendly" })
      ]
    });

    expect(result.shouldReplace).toBe(true);
    expect(result.alternatives.map((restaurant) => restaurant.id)).toEqual(["good"]);
  });

  it("does not replace when queue wait is within the threshold", () => {
    const current = createRestaurant("current", "Current", { cuisine: "Sichuan", rating: 4.8 });

    const result = findQueueTooLongAlternatives({
      currentRestaurant: current,
      waitMinutes: 60,
      members: RESTAURANT_TEST_MEMBERS,
      candidates: [createRestaurant("other", "Other", { cuisine: "Sichuan", rating: 4.8 })]
    });

    expect(result.shouldReplace).toBe(false);
    expect(result.alternatives).toHaveLength(0);
  });

  it("lists conflict reasons when no restaurant satisfies hard constraints", () => {
    const result = filterRestaurantAlternatives({
      members: RESTAURANT_TEST_MEMBERS,
      restaurants: [
        createRestaurant("bad-rating", "Low Rating", { rating: 4.1 }),
        createRestaurant("bad-food", "Shanghai Fat", { cuisine: "Shanghai", dishes: ["fat"], rating: 4.8 })
      ]
    });

    expect(result.matches).toHaveLength(0);
    expect(result.conflictReasons.join(" ")).toContain("评分低于 4.5");
    expect(result.conflictReasons.join(" ")).toContain("wife");
  });

  it("blocks non-must replacement restaurants over the real remaining budget", () => {
    const current = createRestaurant("current", "Current", { cuisine: "Jiangxi", rating: 4.8, budgetImpact: 300 });
    const result = findQueueTooLongAlternatives({
      currentRestaurant: current,
      waitMinutes: 75,
      members: RESTAURANT_TEST_MEMBERS,
      remainingMealBudget: 200,
      candidates: [
        current,
        createRestaurant("too-expensive", "Too Expensive", { cuisine: "Jiangxi", rating: 4.8, budgetImpact: 260 }),
        createRestaurant("fit-budget", "Fit Budget", { cuisine: "Jiangxi", rating: 4.8, budgetImpact: 180 })
      ]
    });

    expect(result.alternatives.map((restaurant) => restaurant.id)).toEqual(["fit-budget"]);
  });

  it("excludes child-unsafe environments and restaurants without non-spicy child dishes", () => {
    const result = filterRestaurantAlternatives({
      members: RESTAURANT_TEST_MEMBERS,
      restaurants: [
        createRestaurant("bar", "Night Bar", { environmentType: "bar" }),
        createRestaurant("spicy", "Spicy Only", {
          dishOptions: [{ name: "spicy chicken", spiceLevel: "hot", childFriendly: true }]
        }),
        createRestaurant("safe", "Family Restaurant", {
          dishOptions: [{ name: "plain noodle", spiceLevel: "none", childFriendly: true }]
        })
      ]
    });

    expect(result.matches.map((restaurant) => restaurant.id)).toEqual(["safe"]);
    expect(result.conflictReasons.join(" ")).toContain("儿童不适合酒吧或夜店环境");
    expect(result.conflictReasons.join(" ")).toContain("儿童没有可吃的非辣菜");
  });

  it("recommends representative snacks within ten detour minutes only", () => {
    const snacks = recommendSnackStops({
      members: RESTAURANT_TEST_MEMBERS,
      snacks: [
        { ...createRestaurant("near", "Near Snack", { cuisine: "Snack", dishes: ["plain cake"] }), detourMinutes: 8 },
        { ...createRestaurant("far", "Far Snack", { cuisine: "Snack" }), detourMinutes: 18 },
        { ...createRestaurant("unsafe", "Fat Snack", { cuisine: "Snack", dishes: ["fat"] }), detourMinutes: 5 }
      ]
    });

    expect(snacks.map((snack) => snack.id)).toEqual(["near"]);
  });

  it("loads mock snack recommendations through the production snack rules", async () => {
    const snacks = recommendSnackStops({
      members: RESTAURANT_TEST_MEMBERS,
      snacks: await mockRestaurantClient.listSnacks("city"),
      limit: 3
    });

    expect(snacks).toEqual([expect.objectContaining({ id: "snack-city-local", detourMinutes: 8 })]);
  });
});
