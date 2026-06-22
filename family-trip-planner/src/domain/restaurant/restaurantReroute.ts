import type { RestaurantWithRoute } from "./filterRestaurants";
import type { GeoLocation, ItineraryItem, ReroutePlan, Trip } from "@/domain/types";

const MEAL_TYPES = new Set<ItineraryItem["type"]>(["lunch", "dinner"]);

export interface QueueRestaurantRerouteDraft {
  plan: ReroutePlan;
  originalItem: ItineraryItem;
  replacementItem: ItineraryItem;
}

export function createQueueRestaurantReroutePlan(params: {
  trip: Trip;
  items: ItineraryItem[];
  currentItemId: string;
  replacementRestaurant: RestaurantWithRoute;
  currentLocation?: GeoLocation;
  now?: string;
}): QueueRestaurantRerouteDraft {
  if (!params.currentLocation) {
    throw new Error("缺少当前位置，不能现场排队重排");
  }
  const originalItem = params.items.find((item) => item.id === params.currentItemId);
  if (!originalItem || !MEAL_TYPES.has(originalItem.type)) {
    throw new Error("排队替换必须从当前午餐或晚餐项目发起");
  }

  const remainingDayItems = params.items.filter(
    (item) => item.date === originalItem.date && new Date(item.startAt).getTime() >= new Date(originalItem.startAt).getTime()
  );
  const replacementItem: ItineraryItem = {
    ...originalItem,
    id: `${originalItem.id}-replace-${params.replacementRestaurant.id}`,
    restaurantRef: params.replacementRestaurant.id,
    transport: {
      mode: "taxi",
      durationMinutes: params.replacementRestaurant.extraCommuteMinutes ?? originalItem.transport?.durationMinutes ?? 0,
      reason: "排队太久替换餐厅，后续行程同步纳入重排草案"
    }
  };
  const newItems = remainingDayItems.map((item) => (item.id === originalItem.id ? replacementItem : item));
  return {
    plan: {
      id: `reroute-${params.trip.id}-${originalItem.id}-${params.replacementRestaurant.id}-${getPlanStamp(params.now)}`,
      tripId: params.trip.id,
      triggerType: "queueTooLong",
      oldItems: remainingDayItems,
      newItems,
      diff: {
        removedItemIds: [originalItem.id],
        addedItemIds: [replacementItem.id]
      },
      status: "draft"
    },
    originalItem,
    replacementItem
  };
}

function getPlanStamp(now?: string): string {
  return (now ?? new Date().toISOString()).replace(/[^0-9]/g, "").slice(0, 14);
}
