import Taro from "@tarojs/taro";
import { getNavigationTargetForItem } from "./navigationTarget";
import type { ItineraryItem, Trip } from "@/domain/types";

export async function launchNavigationToItem(trip: Trip, item: ItineraryItem): Promise<boolean> {
  const target = getNavigationTargetForItem(trip, item);
  if (!target) {
    await Taro.showToast({ title: "缺少目的地坐标，无法导航", icon: "none" });
    return false;
  }
  await Taro.openLocation({
    name: target.name,
    latitude: target.location.latitude,
    longitude: target.location.longitude,
    scale: 16
  });
  return true;
}
