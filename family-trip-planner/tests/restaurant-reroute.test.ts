import { describe, expect, it } from "vitest";
import { createQueueRestaurantReroutePlan } from "@/domain/restaurant/restaurantReroute";
import { createCity, createMealItem, createRestaurant, createTrip } from "./restaurant-test-factories";
import type { ItineraryItem } from "@/domain/types";

describe("restaurant queue reroute", () => {
  it("creates a queue-too-long reroute draft for the remaining day with diff", () => {
    const city = createCity([createRestaurant("current", "Current"), createRestaurant("alt", "Alternative")]);
    const trip = createTrip(city, 500);
    const items: ItineraryItem[] = [
      createMealItem("lunch-1", "lunch", "2026-08-01T12:00:00+08:00", "2026-08-01T13:30:00+08:00", "current"),
      createMealItem("place-1", "place", "2026-08-01T14:00:00+08:00", "2026-08-01T16:00:00+08:00"),
      createMealItem("dinner-1", "dinner", "2026-08-01T18:00:00+08:00", "2026-08-01T19:30:00+08:00")
    ];

    const draft = createQueueRestaurantReroutePlan({
      trip,
      items,
      currentItemId: "lunch-1",
      replacementRestaurant: { ...city.restaurantCandidates[1]!, extraCommuteMinutes: 12 },
      currentLocation: { latitude: 30.67, longitude: 104.06 },
      now: "2026-08-01T12:30:00+08:00"
    });

    expect(draft.plan.triggerType).toBe("queueTooLong");
    expect(draft.plan.oldItems).toHaveLength(3);
    expect(draft.plan.newItems[0]?.restaurantRef).toBe("alt");
    expect(draft.plan.diff.removedItemIds).toEqual(["lunch-1"]);
    expect(draft.plan.diff.addedItemIds[0]).toContain("alt");
  });

  it("rejects queue reroute drafts without current location", () => {
    const city = createCity([createRestaurant("current", "Current"), createRestaurant("alt", "Alternative")]);
    const trip = createTrip(city, 500);
    const items: ItineraryItem[] = [
      createMealItem("lunch-1", "lunch", "2026-08-01T12:00:00+08:00", "2026-08-01T13:30:00+08:00", "current")
    ];

    expect(() =>
      createQueueRestaurantReroutePlan({
        trip,
        items,
        currentItemId: "lunch-1",
        replacementRestaurant: { ...city.restaurantCandidates[1]!, extraCommuteMinutes: 12 },
        now: "2026-08-01T12:30:00+08:00"
      })
    ).toThrow("缺少当前位置");
  });
});
