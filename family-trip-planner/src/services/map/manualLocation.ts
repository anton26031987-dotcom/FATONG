import type { GeoLocation } from "@/domain/types";
import type { MapMarker, RouteSummary, TripMapData } from "./mapClient";

export interface ManualOrigin {
  id: string;
  title: string;
  location: GeoLocation;
}

export interface ManualLocationChoice {
  name?: string;
  address?: string;
  latitude: number | string;
  longitude: number | string;
}

export function createManualOriginFromMarker(marker: MapMarker | undefined): ManualOrigin | undefined {
  if (!marker) return undefined;
  return {
    id: "manual-origin",
    title: marker.title,
    location: marker.location
  };
}

export function createManualOriginFromLocationChoice(choice: ManualLocationChoice | undefined): ManualOrigin | undefined {
  if (!choice) return undefined;
  const latitude = Number(choice.latitude);
  const longitude = Number(choice.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return undefined;
  return {
    id: "manual-origin",
    title: choice.name || choice.address || "手动选择位置",
    location: {
      latitude,
      longitude
    }
  };
}

export function canCalculateRoutes(locationDenied: boolean, manualOrigin?: ManualOrigin): boolean {
  return !locationDenied || Boolean(manualOrigin);
}

export function addManualOriginToMapData(mapData: TripMapData, manualOrigin?: ManualOrigin): TripMapData {
  if (!manualOrigin) return mapData;

  const originMarker: MapMarker = {
    id: manualOrigin.id,
    title: `当前位置：${manualOrigin.title}`,
    location: manualOrigin.location
  };
  const markers = [originMarker, ...mapData.markers.filter((marker) => marker.id !== originMarker.id)];
  const firstStop = mapData.markers[0];
  const routes: RouteSummary[] = firstStop ? [createManualRoute(originMarker, firstStop), ...mapData.routes] : mapData.routes;

  return {
    markers,
    routes,
    center: manualOrigin.location
  };
}

function createManualRoute(from: MapMarker, to: MapMarker): RouteSummary {
  const distanceMeters = getDistanceMeters(from.location, to.location);
  return {
    fromItemId: from.id,
    toItemId: to.itemId ?? to.id,
    distanceMeters,
    durationMinutes: Math.max(8, Math.round(distanceMeters / 520)),
    mode: "taxi"
  };
}

function getDistanceMeters(from: GeoLocation, to: GeoLocation): number {
  const lat = Math.abs(from.latitude - to.latitude) * 111_000;
  const lng = Math.abs(from.longitude - to.longitude) * 95_000;
  return Math.round(Math.sqrt(lat ** 2 + lng ** 2));
}
