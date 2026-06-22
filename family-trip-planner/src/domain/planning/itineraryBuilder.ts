import { detectPlanningConflicts, type PlanningConflict } from "./conflictDetector";
import { createMealItemsForDate, createMealPlanState } from "./mealPlanner";
import { getMaxMajorPlacesForDay, sortPlacesByPriority } from "./paceRules";
import { getHouseholdStaminaRules } from "./stamina";
import { addMinutes, combineDateTime, getDailyEndTime, getDatesBetween, MEAL_WINDOWS, minutesBetween } from "./timeWindows";
import { DEFAULT_HUB_COMMUTE_MINUTES, getReturnDepartureCutoff, getSettleEndTime } from "./transportBuffers";
import type { CitySegment, ItineraryItem, PlaceCandidate, TransportSegment, Trip } from "@/domain/types";

export interface ItineraryBuildResult {
  items: ItineraryItem[];
  conflicts: PlanningConflict[];
  skippedPlaces: SkippedPlace[];
  skippedPlaceIds: string[];
  warnings: string[];
}

interface TimeRange {
  startAt: string;
  endAt: string;
}

export type SkippedPlaceReason = "missingLocation" | "missingOpeningHours" | "needsConfirmation" | "noTimeSlot";

export interface SkippedPlace {
  placeId: string;
  reason: SkippedPlaceReason;
}

export function buildInitialItinerary(trip: Trip): ItineraryBuildResult {
  const items: ItineraryItem[] = [];
  const skippedPlaces: SkippedPlace[] = [];
  const dates = getDatesBetween(trip.startDate, trip.endDate);
  const candidateSplit = splitPlacesByReadiness(trip);
  let remainingPlaces = sortPlacesByPriority(candidateSplit.ready);
  const mealPlanState = createMealPlanState(trip);
  const citySegmentsById = new Map(trip.citySegments.map((city) => [city.id, city]));
  const returnTransport = trip.transportSegments.at(-1);

  for (const date of dates) {
    const dayStart = getDayStart(date, trip);
    const dayEnd = getDayEnd(date, trip, returnTransport);
    const mealItems = createMealItemsForDate(trip, date, mealPlanState, { startAt: dayStart, endAt: dayEnd });
    const slots = createAvailableSlots(date, trip, returnTransport, mealItems);
    const availablePlaces = remainingPlaces.filter((place) => isPlaceAvailableOnDate(place, date, citySegmentsById));
    const dailyPlaces = availablePlaces.slice(0, getMaxMajorPlacesForDay(trip.pace, availablePlaces));
    const scheduled = schedulePlacesInSlots(trip.id, date, dailyPlaces, slots, trip);
    const scheduledPlaceIds = new Set(scheduled.map((item) => item.placeRef).filter(Boolean));
    remainingPlaces = remainingPlaces.filter((place) => !scheduledPlaceIds.has(place.id));
    skippedPlaces.push(...dailyPlaces.filter((place) => !scheduledPlaceIds.has(place.id)).map((place) => createSkippedPlace(place.id, "noTimeSlot")));
    items.push(...mealItems, ...scheduled);
  }

  skippedPlaces.push(...remainingPlaces.map((place) => createSkippedPlace(place.id, "noTimeSlot")));
  skippedPlaces.push(...candidateSplit.skipped);
  const sortedItems = items.sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
  const uniqueSkippedPlaces = dedupeSkippedPlaces(skippedPlaces);
  return {
    items: sortedItems,
    conflicts: detectPlanningConflicts({
      items: sortedItems,
      members: trip.members,
      returnTransport
    }),
    skippedPlaces: uniqueSkippedPlaces,
    skippedPlaceIds: uniqueSkippedPlaces.map((place) => place.placeId),
    warnings: [...new Set(mealPlanState.warnings)]
  };
}

function createAvailableSlots(date: string, trip: Trip, returnTransport: TransportSegment | undefined, mealItems: ItineraryItem[]): TimeRange[] {
  const dayStart = getDayStart(date, trip);
  const dayEnd = getDayEnd(date, trip, returnTransport);
  if (new Date(dayStart).getTime() >= new Date(dayEnd).getTime()) return [];
  const blockedMeals = createMealBlockedRanges(date, dayStart, dayEnd, mealItems);
  const formalSlots = subtractBlockedRanges([{ startAt: dayStart, endAt: dayEnd }], blockedMeals);
  if (hasArrivalOnDate(trip, date) && getTotalSlotMinutes(formalSlots) < 120) return [];
  return formalSlots;
}

function createMealBlockedRanges(date: string, dayStart: string, dayEnd: string, mealItems: ItineraryItem[]): TimeRange[] {
  const mealItemRanges = mealItems.map((item) => ({ startAt: item.startAt, endAt: item.endAt }));
  const fixedMealRanges = (["breakfast", "lunch", "dinner"] as const)
    .map((type) => ({ startAt: combineDateTime(date, MEAL_WINDOWS[type].start), endAt: combineDateTime(date, MEAL_WINDOWS[type].end) }))
    .filter((range) => rangesOverlap(range, { startAt: dayStart, endAt: dayEnd }));
  return [...fixedMealRanges, ...mealItemRanges];
}

function rangesOverlap(a: TimeRange, b: TimeRange): boolean {
  return new Date(a.startAt).getTime() < new Date(b.endAt).getTime() && new Date(b.startAt).getTime() < new Date(a.endAt).getTime();
}

function getDayStart(date: string, trip: Trip): string {
  const baseStart = combineDateTime(date, "09:00");
  const arrivals = trip.transportSegments.filter((segment) => segment.arrivalAt.slice(0, 10) === date);
  if (arrivals.length === 0) return baseStart;
  const latestSettleEnd = arrivals
    .map((segment) => getSettleEndTime(segment.arrivalAt, DEFAULT_HUB_COMMUTE_MINUTES))
    .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0]!;
  return new Date(latestSettleEnd).getTime() > new Date(baseStart).getTime() ? latestSettleEnd : baseStart;
}

function hasArrivalOnDate(trip: Trip, date: string): boolean {
  return trip.transportSegments.some((segment) => segment.arrivalAt.slice(0, 10) === date);
}

function isPlaceAvailableOnDate(place: PlaceCandidate, date: string, citySegmentsById: Map<string, CitySegment>): boolean {
  const city = citySegmentsById.get(place.citySegmentId);
  if (!city) return false;
  return city.startDate <= date && date <= city.endDate;
}

function getDayEnd(date: string, trip: Trip, returnTransport?: TransportSegment): string {
  const dailyEnd = combineDateTime(date, getDailyEndTime(trip.members));
  if (!returnTransport || returnTransport.departureAt.slice(0, 10) !== date) return dailyEnd;
  const returnCutoff = getReturnDepartureCutoff(returnTransport, DEFAULT_HUB_COMMUTE_MINUTES);
  return new Date(returnCutoff).getTime() < new Date(dailyEnd).getTime() ? returnCutoff : dailyEnd;
}

function subtractBlockedRanges(ranges: TimeRange[], blocked: TimeRange[]): TimeRange[] {
  return blocked.reduce((available, block) => available.flatMap((range) => subtractOne(range, block)), ranges);
}

function subtractOne(range: TimeRange, block: TimeRange): TimeRange[] {
  const rangeStart = new Date(range.startAt).getTime();
  const rangeEnd = new Date(range.endAt).getTime();
  const blockStart = new Date(block.startAt).getTime();
  const blockEnd = new Date(block.endAt).getTime();
  if (blockEnd <= rangeStart || blockStart >= rangeEnd) return [range];
  return [
    blockStart > rangeStart ? { startAt: range.startAt, endAt: block.startAt } : undefined,
    blockEnd < rangeEnd ? { startAt: block.endAt, endAt: range.endAt } : undefined
  ].filter((item): item is TimeRange => Boolean(item));
}

function getTotalSlotMinutes(slots: TimeRange[]): number {
  return slots.reduce((total, slot) => total + minutesBetween(slot.startAt, slot.endAt), 0);
}

function schedulePlacesInSlots(
  tripId: string,
  date: string,
  places: PlaceCandidate[],
  slots: TimeRange[],
  trip: Trip
): ItineraryItem[] {
  const items: ItineraryItem[] = [];
  const staminaRules = getHouseholdStaminaRules(trip.members);
  let slotIndex = 0;
  let cursor = slots[0]?.startAt;
  let continuousMinutes = 0;
  let restInserted = false;

  for (const place of places) {
    const duration = place.estimatedDurationMinutes ?? 90;
    const continuousLimit = (restInserted ? staminaRules.afterRestHoursLimit : staminaRules.continuousHoursLimit) * 60;
    if (cursor && continuousMinutes > 0 && continuousMinutes + duration > continuousLimit) {
      const restEndAt = addMinutes(cursor, staminaRules.restMinutesMin);
      if (!fitsInSlot(cursor, staminaRules.restMinutesMin, slots[slotIndex]!)) {
        slotIndex += 1;
        cursor = slots[slotIndex]?.startAt;
        continuousMinutes = 0;
        restInserted = false;
      } else {
        cursor = addRestItem(items, tripId, date, cursor, staminaRules.restMinutesMin);
        continuousMinutes = 0;
        restInserted = true;
      }
      if (restEndAt && cursor && !fitsInSlot(cursor, duration, slots[slotIndex]!)) {
        slotIndex += 1;
        cursor = slots[slotIndex]?.startAt;
      }
    }
    if (duration > continuousLimit) {
      slotIndex += 1;
      cursor = slots[slotIndex]?.startAt;
      continuousMinutes = 0;
      restInserted = false;
      continue;
    }
    while (cursor && slotIndex < slots.length && !fitsInSlot(cursor, duration, slots[slotIndex]!)) {
      slotIndex += 1;
      cursor = slots[slotIndex]?.startAt;
      continuousMinutes = 0;
    }
    if (!cursor || slotIndex >= slots.length) break;
    const startAt = cursor;
    const endAt = addMinutes(startAt, duration);
    items.push({
      id: `item-${place.id}`,
      tripId,
      date,
      startAt,
      endAt,
      type: "place",
      placeRef: place.id,
      transport: { mode: "taxi", durationMinutes: 30, reason: "首版默认打车，真实路线在地图阶段接入" },
      status: "notStarted",
      staminaLoad: duration
    });
    cursor = addMinutes(endAt, 30);
    continuousMinutes += duration;
  }
  return items;
}

function addRestItem(items: ItineraryItem[], tripId: string, date: string, startAt: string, restMinutes: number): string {
  const endAt = addMinutes(startAt, restMinutes);
  items.push({
    id: `rest-${date}-${items.length}`,
    tripId,
    date,
    startAt,
    endAt,
    type: "rest",
    status: "notStarted",
    staminaLoad: 0
  });
  return endAt;
}

function fitsInSlot(startAt: string, durationMinutes: number, slot: TimeRange): boolean {
  return minutesBetween(startAt, slot.endAt) >= durationMinutes;
}

function splitPlacesByReadiness(trip: Trip): { ready: PlaceCandidate[]; skipped: SkippedPlace[] } {
  const ready: PlaceCandidate[] = [];
  const skipped: SkippedPlace[] = [];
  for (const place of trip.citySegments.flatMap((city) => city.placeCandidates)) {
    const reason = getPlaceSkipReason(place);
    if (reason) {
      skipped.push(createSkippedPlace(place.id, reason));
    } else {
      ready.push(place);
    }
  }
  return { ready, skipped };
}

function getPlaceSkipReason(place: PlaceCandidate): SkippedPlaceReason | undefined {
  if (place.confirmationStatus === "needsConfirmation") return "needsConfirmation";
  if (!place.location) return "missingLocation";
  if (!place.openingHours) return "missingOpeningHours";
  return undefined;
}

function createSkippedPlace(placeId: string, reason: SkippedPlaceReason): SkippedPlace {
  return { placeId, reason };
}

function dedupeSkippedPlaces(skippedPlaces: SkippedPlace[]): SkippedPlace[] {
  const seen = new Set<string>();
  return skippedPlaces.filter((place) => {
    const key = `${place.placeId}-${place.reason}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
