import { addMinutes, combineDateTime, getDailyEndTime, getDatesBetween, minutesBetween } from "@/domain/planning/timeWindows";
import type { ItineraryItem, PlaceCandidate, Trip } from "@/domain/types";

export interface CarryoverResult {
  items: ItineraryItem[];
  removedItems: ItineraryItem[];
  warnings: string[];
}

export function carryOverCancelledMustPlaces(params: {
  trip: Trip;
  removedItems: ItineraryItem[];
  existingNewItems: ItineraryItem[];
}): CarryoverResult {
  const dates = getDatesBetween(params.trip.startDate, params.trip.endDate);
  const allPlaces = params.trip.citySegments.flatMap((city) => city.placeCandidates);
  const items: ItineraryItem[] = [];
  const removedItems: ItineraryItem[] = [];
  const warnings: string[] = [];

  for (const item of params.removedItems) {
    const place = item.placeRef ? allPlaces.find((candidate) => candidate.id === item.placeRef) : undefined;
    if (!place || place.priority !== "must") continue;

    const placement = findCarryoverPlacement({
      trip: params.trip,
      item,
      place,
      dates: dates.filter((date) => date > item.date),
      existingNewItems: [...params.existingNewItems, ...items]
    });

    if (!placement) {
      warnings.push(`${place.name} 是必去项目，但后续日期放不下；未自动删除其他必去项目`);
      continue;
    }

    items.push(placement.item);
    removedItems.push(...placement.removedItems);
    warnings.push(
      placement.removedItems.length > 0
        ? `${place.name} 已挪到 ${placement.item.date}，并按规则优先移除可放弃/想去项目`
        : `${place.name} 已优先挪到 ${placement.item.date}`
    );
  }

  return { items, removedItems, warnings };
}

function findCarryoverPlacement(params: {
  trip: Trip;
  item: ItineraryItem;
  place: PlaceCandidate;
  dates: string[];
  existingNewItems: ItineraryItem[];
}): { item: ItineraryItem; removedItems: ItineraryItem[] } | undefined {
  for (const date of params.dates) {
    const directItem = createCarryoverItem(params.item, params.place, date, params.trip, params.existingNewItems, []);
    if (fitsInDay(directItem, params.trip)) return { item: directItem, removedItems: [] };

    const removableItems = getRemovableItems(params.trip, date);
    const removedItems: ItineraryItem[] = [];
    for (const removable of removableItems) {
      removedItems.push(removable);
      const adjustedItem = createCarryoverItem(params.item, params.place, date, params.trip, params.existingNewItems, removedItems);
      if (fitsInDay(adjustedItem, params.trip)) return { item: adjustedItem, removedItems };
    }
  }
  return undefined;
}

function createCarryoverItem(
  item: ItineraryItem,
  place: PlaceCandidate,
  nextDate: string,
  trip: Trip,
  existingNewItems: ItineraryItem[],
  removedItems: ItineraryItem[]
): ItineraryItem {
  const removedIds = new Set(removedItems.map((candidate) => candidate.id));
  const sameDateItems = [...trip.itineraryItems, ...existingNewItems]
    .filter((candidate) => candidate.date === nextDate && !removedIds.has(candidate.id))
    .sort((a, b) => new Date(a.endAt).getTime() - new Date(b.endAt).getTime());
  const lastEndAt = sameDateItems.at(-1)?.endAt;
  const startAt = lastEndAt && lastEndAt.slice(0, 10) === nextDate ? addMinutes(lastEndAt, 30) : combineDateTime(nextDate, "09:00");
  const duration = Math.max(60, place.estimatedDurationMinutes ?? minutesBetween(item.startAt, item.endAt));

  return {
    ...item,
    id: `${item.id}-carry-${nextDate}`,
    date: nextDate,
    startAt,
    endAt: addMinutes(startAt, duration),
    status: "notStarted"
  };
}

function getRemovableItems(trip: Trip, date: string): ItineraryItem[] {
  const places = new Map(trip.citySegments.flatMap((city) => city.placeCandidates).map((place) => [place.id, place]));
  return trip.itineraryItems
    .filter((item) => item.date === date && item.placeRef)
    .filter((item) => {
      const priority = places.get(item.placeRef!)?.priority;
      return priority === "optional" || priority === "want";
    })
    .sort((a, b) => getRemovalScore(a, places) - getRemovalScore(b, places));
}

function getRemovalScore(item: ItineraryItem, places: Map<string, PlaceCandidate>): number {
  const priority = item.placeRef ? places.get(item.placeRef)?.priority : undefined;
  if (priority === "optional") return 0;
  if (priority === "want") return 1;
  return 2;
}

function fitsInDay(item: ItineraryItem, trip: Trip): boolean {
  const dayEnd = combineDateTime(item.date, getDailyEndTime(trip.members));
  return new Date(item.endAt).getTime() <= new Date(dayEnd).getTime();
}
