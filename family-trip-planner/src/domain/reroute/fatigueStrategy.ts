import { buildSafeFatigueGroupPlan } from "./groupSafety";
import { carryOverCancelledMustPlaces } from "./priorityCarryover";
import { addMinutes, minutesBetween } from "@/domain/planning/timeWindows";
import type { FamilyMember, GeoLocation, ItineraryItem, ReroutePlan, Trip } from "@/domain/types";

export interface FatigueRerouteDraft {
  plan: ReroutePlan;
  prioritySteps: string[];
}

export function createFatigueReroutePlan(params: {
  trip: Trip;
  fatigueMemberId: string;
  currentItemId?: string;
  currentLocation?: GeoLocation;
  now?: string;
}): FatigueRerouteDraft {
  const fatigueMember = params.trip.members.find((member) => member.id === params.fatigueMemberId);
  if (!fatigueMember) throw new Error("太累了重排必须选择疲劳成员");

  const anchorItem = getAnchorItem(params.trip.itineraryItems, params.currentItemId);
  if (!anchorItem) throw new Error("缺少当前行程状态，无法现场重排");

  if (!params.currentLocation) throw new Error("缺少当前位置，不能现场 AI 重排");
  const oldItems = getRemainingDayItems(params.trip.itineraryItems, anchorItem);
  const fatiguePlan = buildFatigueItems(params.trip, oldItems, fatigueMember, params.currentLocation, params.now);
  const carryover = carryOverCancelledMustPlaces({
    trip: params.trip,
    removedItems: fatiguePlan.removedItems,
    existingNewItems: fatiguePlan.newItems
  });
  const groupPlan = buildSafeFatigueGroupPlan({
    trip: params.trip,
    fatigueMemberId: params.fatigueMemberId,
    anchorTime: fatiguePlan.newItems.at(-1)?.endAt ?? anchorItem.endAt
  });
  const warnings = [...fatiguePlan.warnings, ...carryover.warnings];
  if (!groupPlan) warnings.push("当前成员结构不适合安全分组，已改为全家一起低体力方案");

  const affectedOldItems = [...oldItems, ...carryover.removedItems];
  const newItems = [...fatiguePlan.newItems, ...carryover.items].filter((item) => !carryover.removedItems.some((removed) => removed.id === item.id));
  const addedItemIds = newItems
    .filter((item) => !affectedOldItems.some((oldItem) => oldItem.id === item.id))
    .map((item) => item.id);

  return {
    plan: {
      id: `reroute-${params.trip.id}-fatigue-${params.fatigueMemberId}-${getPlanStamp(params.now)}`,
      tripId: params.trip.id,
      triggerType: "fatigue",
      fatigueMemberId: params.fatigueMemberId,
      attemptDate: anchorItem.date,
      attemptedAt: params.now ?? new Date().toISOString(),
      countsTowardDailyLimit: false,
      oldItems: affectedOldItems,
      newItems,
      diff: {
        removedItemIds: [...fatiguePlan.removedItems, ...carryover.removedItems].map((item) => item.id),
        addedItemIds
      },
      groupPlan,
      warnings,
      status: "draft"
    },
    prioritySteps: [
      "优先附近低体力项目",
      groupPlan ? "次选安全分组方案" : "分组不安全时跳过",
      fatiguePlan.usedHotelFallback ? "最后回酒店休息" : "无需回酒店兜底"
    ]
  };
}

function buildFatigueItems(
  trip: Trip,
  oldItems: ItineraryItem[],
  fatigueMember: FamilyMember,
  currentLocation?: GeoLocation,
  now?: string
): { newItems: ItineraryItem[]; removedItems: ItineraryItem[]; warnings: string[]; usedHotelFallback: boolean } {
  const lowStaminaLimit = fatigueMember.staminaRules.afterRestHoursLimit * 60;
  const restMinutes = fatigueMember.staminaRules.restMinutesMin;
  const restItem = createRestItem(trip.id, oldItems[0]!, restMinutes, now);
  const keepableItems = sortByNearbyLowStamina(trip, oldItems.filter((item) => shouldKeepAfterFatigue(item, lowStaminaLimit)), currentLocation);
  const usedHotelFallback = !keepableItems.some((item) => item.type === "place");
  const fallbackItems = usedHotelFallback ? [createHotelFallbackItem(trip, restItem.endAt)] : [];
  const scheduled = scheduleAfterRest([restItem, ...keepableItems, ...fallbackItems]);
  const keptIds = new Set(keepableItems.map((item) => item.id));
  const removedItems = oldItems.filter((item) => !keptIds.has(item.id));
  const warnings = usedHotelFallback
    ? ["当天剩余项目没有附近低体力候选，已使用酒店休息兜底"]
    : [currentLocation ? "已按当前位置优先保留附近低体力项目" : "缺少当前位置，只能按低体力项目排序"];

  return {
    newItems: scheduled,
    removedItems,
    warnings,
    usedHotelFallback
  };
}

function getAnchorItem(items: ItineraryItem[], currentItemId?: string): ItineraryItem | undefined {
  return (
    items.find((item) => item.id === currentItemId) ??
    items.find((item) => item.status === "inProgress") ??
    items.find((item) => item.status === "notStarted")
  );
}

function getRemainingDayItems(items: ItineraryItem[], anchorItem: ItineraryItem): ItineraryItem[] {
  const anchorTime = new Date(anchorItem.startAt).getTime();
  return items
    .filter((item) => item.date === anchorItem.date)
    .filter((item) => item.status !== "completed" && item.status !== "skipped")
    .filter((item) => new Date(item.startAt).getTime() >= anchorTime)
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
}

function shouldKeepAfterFatigue(item: ItineraryItem, lowStaminaLimit: number): boolean {
  if (item.type === "breakfast" || item.type === "lunch" || item.type === "dinner" || item.type === "rest") return true;
  return item.type === "place" && item.staminaLoad <= lowStaminaLimit;
}

function sortByNearbyLowStamina(trip: Trip, items: ItineraryItem[], currentLocation?: GeoLocation): ItineraryItem[] {
  if (!currentLocation) return items;
  const places = new Map(trip.citySegments.flatMap((city) => city.placeCandidates).map((place) => [place.id, place]));
  return [...items].sort((a, b) => getItemDistance(a, places, currentLocation) - getItemDistance(b, places, currentLocation));
}

function getItemDistance(item: ItineraryItem, places: Map<string, { location?: GeoLocation }>, currentLocation: GeoLocation): number {
  const location = item.placeRef ? places.get(item.placeRef)?.location : undefined;
  if (!location) return Number.MAX_SAFE_INTEGER;
  return getDistanceMeters(currentLocation, location);
}

function getDistanceMeters(from: GeoLocation, to: GeoLocation): number {
  const lat = Math.abs(from.latitude - to.latitude) * 111_000;
  const lng = Math.abs(from.longitude - to.longitude) * 95_000;
  return Math.round(Math.sqrt(lat ** 2 + lng ** 2));
}

function createRestItem(tripId: string, anchorItem: ItineraryItem, restMinutes: number, now?: string): ItineraryItem {
  return {
    id: `rest-fatigue-${anchorItem.date}-${getPlanStamp(now)}`,
    tripId,
    date: anchorItem.date,
    startAt: anchorItem.startAt,
    endAt: addMinutes(anchorItem.startAt, restMinutes),
    type: "rest",
    status: "notStarted",
    staminaLoad: 0
  };
}

function createHotelFallbackItem(trip: Trip, startAt: string): ItineraryItem {
  return {
    id: `hotel-rest-${startAt.slice(0, 10)}`,
    tripId: trip.id,
    date: startAt.slice(0, 10),
    startAt,
    endAt: addMinutes(startAt, 90),
    type: "rest",
    status: "notStarted",
    staminaLoad: 0
  };
}

function scheduleAfterRest(items: ItineraryItem[]): ItineraryItem[] {
  const firstItem = items[0];
  if (!firstItem) return [];
  let cursor = firstItem.startAt;
  return items.map((item, index) => {
    if (index === 0) {
      cursor = item.endAt;
      return item;
    }
    const startAt = new Date(item.startAt).getTime() > new Date(cursor).getTime() ? item.startAt : addMinutes(cursor, 15);
    const duration = Math.max(30, minutesBetween(item.startAt, item.endAt));
    const endAt = addMinutes(startAt, duration);
    cursor = endAt;
    return { ...item, startAt, endAt };
  });
}

function getPlanStamp(now?: string): string {
  return (now ?? new Date().toISOString()).replace(/[^0-9]/g, "").slice(0, 14);
}
