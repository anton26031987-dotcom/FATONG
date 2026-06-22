import type { ManualOrigin } from "@/services/map/manualLocation";
import type { ItineraryItem, OfflineCache, ReroutePlan, Trip } from "@/domain/types";

export function isMealItem(item: ItineraryItem): boolean {
  return item.type === "lunch" || item.type === "dinner";
}

export function getActiveGroupPlan(plans: ReroutePlan[], tripId?: string): ReroutePlan | undefined {
  return plans
    .filter((plan) => plan.tripId === tripId && plan.status === "confirmed" && plan.groupPlan)
    .sort((a, b) => (b.attemptedAt ?? "").localeCompare(a.attemptedAt ?? ""))[0];
}

export function getDisplayItems(trip: Trip | undefined, offline: boolean, cache: OfflineCache | undefined): ItineraryItem[] {
  if (!trip) return [];
  return offline && cache?.snapshot ? cache.snapshot.itineraryItems : trip.itineraryItems;
}

export async function chooseMarkerIndex(itemList: string[], showActionSheet: (input: { itemList: string[] }) => Promise<{ tapIndex: number }>): Promise<number | undefined> {
  if (itemList.length === 1) return 0;
  try {
    const result = await showActionSheet({ itemList });
    return result.tapIndex;
  } catch {
    return undefined;
  }
}

export function getLocationHint(locationDenied: boolean, manualOrigin?: ManualOrigin): string | undefined {
  if (!locationDenied) return undefined;
  if (manualOrigin) return `已手动选择当前位置：${manualOrigin.title}，路线计算已恢复。`;
  return "定位被拒绝：手动选择当前位置后，仍可进行路线计算和后续重排。";
}
