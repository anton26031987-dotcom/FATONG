import { describe, expect, it } from "vitest";
import { SAMPLE_TRIP } from "@/domain/fixtures";
import { findCurrentItem, findNextStartableItem, getUnfinishedPreviousItemReminder, updateItemStatus } from "@/domain/itinerary/statusRules";
import { addManualOriginToMapData, canCalculateRoutes, createManualOriginFromLocationChoice, createManualOriginFromMarker } from "@/services/map/manualLocation";
import { mockMapClient } from "@/services/map/mockMapClient";
import { getNavigationTargetForItem } from "@/services/navigation/navigationTarget";
import { createOfflineCache, getLatestReadyOfflineCache, getOfflineDisabledCapabilities, getOfflineTripMapData } from "@/services/offline/offlineCache";
import { createItem, createPlace } from "./planning-test-factories";

describe("map, navigation and offline cache", () => {
  it("builds mock map markers and route summaries from itinerary places", async () => {
    const trip = createRoutedTrip();
    const items = createRouteItems();

    const mapData = await mockMapClient.buildTripMapData(trip, items);

    expect(mapData.markers.map((marker) => marker.itemId)).toEqual(["item-a", "item-b"]);
    expect(mapData.routes).toEqual([expect.objectContaining({ fromItemId: "item-a", toItemId: "item-b", mode: "taxi" })]);
  });

  it("uses the current itinerary item as the default navigation target", () => {
    const trip = createRoutedTrip();
    const target = getNavigationTargetForItem(trip, createRouteItems()[0]!);

    expect(target).toEqual(
      expect.objectContaining({
        name: "place-a",
        location: { latitude: 30.67, longitude: 104.06 }
      })
    );
  });

  it("creates a ready offline snapshot with route summaries", async () => {
    const trip = createRoutedTrip();
    const items = createRouteItems();

    const cache = await createOfflineCache({ ...trip, itineraryItems: items }, items, "2026-08-01T00:00:00+08:00");
    const offlineMapData = getOfflineTripMapData(cache);

    expect(cache.status).toBe("ready");
    expect(cache.snapshot?.itineraryItems).toHaveLength(2);
    expect(cache.snapshot?.routeSummaries).toHaveLength(1);
    expect(offlineMapData.routes).toHaveLength(1);
    expect(offlineMapData.markers.map((marker) => marker.itemId)).toEqual(["item-a", "item-b"]);
    expect(getLatestReadyOfflineCache([cache], trip.id)).toBe(cache);
  });

  it("lists disabled online capabilities in offline mode", () => {
    expect(getOfflineDisabledCapabilities(true)).toEqual(["AI 重排", "天气更新", "交通查询", "餐厅查询"]);
    expect(getOfflineDisabledCapabilities(false)).toEqual([]);
  });

  it("reminds owner when previous item is unfinished at the next start time", () => {
    const [first, second] = createRouteItems();
    const items = updateItemStatus([first!, second!], first!.id, "inProgress");

    const reminder = getUnfinishedPreviousItemReminder(items, "2026-08-01T11:05:00+08:00");

    expect(reminder).toContain("上一项未完成");
  });

  it("does not choose a current item until the owner starts the trip", () => {
    const items = createRouteItems();

    expect(findCurrentItem(items)).toBeUndefined();
    expect(findNextStartableItem(items)?.id).toBe("item-a");
    expect(findCurrentItem(updateItemStatus(items, "item-a", "inProgress"))?.id).toBe("item-a");
  });

  it("allows route calculation after a denied location is replaced by a manual origin", async () => {
    const mapData = await mockMapClient.buildTripMapData(createRoutedTrip(), createRouteItems());
    const manualOrigin = createManualOriginFromMarker(mapData.markers[0]);

    expect(canCalculateRoutes(true)).toBe(false);
    expect(canCalculateRoutes(true, manualOrigin)).toBe(true);
    expect(addManualOriginToMapData(mapData, manualOrigin).routes[0]).toEqual(
      expect.objectContaining({
        fromItemId: "manual-origin",
        toItemId: "item-a"
      })
    );
  });

  it("uses an arbitrary chosen map location as the manual origin", async () => {
    const mapData = await mockMapClient.buildTripMapData(createRoutedTrip(), createRouteItems());
    const manualOrigin = createManualOriginFromLocationChoice({
      name: "酒店门口",
      address: "成都市锦江区",
      latitude: "30.66",
      longitude: "104.07"
    });

    expect(manualOrigin).toEqual(
      expect.objectContaining({
        title: "酒店门口",
        location: { latitude: 30.66, longitude: 104.07 }
      })
    );
    expect(canCalculateRoutes(true, manualOrigin)).toBe(true);
    expect(addManualOriginToMapData(mapData, manualOrigin).center).toEqual({ latitude: 30.66, longitude: 104.07 });
  });

  it("rejects malformed manual location coordinates", () => {
    expect(
      createManualOriginFromLocationChoice({
        name: "bad-location",
        latitude: "not-a-number",
        longitude: "104.07"
      })
    ).toBeUndefined();
  });
});

function createRoutedTrip() {
  return {
    ...SAMPLE_TRIP,
    citySegments: [
      {
        ...SAMPLE_TRIP.citySegments[0]!,
        placeCandidates: [createPlace("place-a", 60), createPlace("place-b", 60)]
      }
    ]
  };
}

function createRouteItems() {
  return [
    { ...createItem("item-a", "2026-08-01", "09:00", "10:00", 60), placeRef: "place-a" },
    { ...createItem("item-b", "2026-08-01", "11:00", "12:00", 60), placeRef: "place-b" }
  ];
}
