import { getItemPlace, type MapClient, type MapMarker, type RouteSummary, type TripMapData } from "./mapClient";
import { mockMapClient } from "./mockMapClient";
import { appendQuery, createTaroJsonRequestHost, getJson, type JsonRequestHost } from "@/services/http/jsonRequest";
import type { GeoLocation, PlaceCandidate, Trip } from "@/domain/types";
import { getClientEnv } from "@/config/clientEnv";

interface TencentGeocoderResponse {
  status: number;
  message?: string;
  result?: {
    location?: {
      lat: number;
      lng: number;
    };
  };
}

interface TencentDirectionResponse {
  status: number;
  message?: string;
  result?: {
    routes?: Array<{
      distance?: number;
      duration?: number;
    }>;
  };
}

export function createMapClient(params: { key?: string; host?: JsonRequestHost } = {}): MapClient {
  return createTencentMapClient(params.key ?? getClientEnv().TARO_APP_TENCENT_MAP_KEY, params.host);
}

export function createTencentMapClient(key?: string, host = createTaroJsonRequestHost()): MapClient {
  if (!key) {
    return mockMapClient;
  }
  return new TencentMapClient(key, host);
}

class TencentMapClient implements MapClient {
  constructor(
    private readonly key: string,
    private readonly host: JsonRequestHost
  ) {}

  async buildTripMapData(trip: Trip, items: Trip["itineraryItems"]): Promise<TripMapData> {
    const markers = await this.createMarkers(trip, items);
    return {
      markers,
      routes: await this.createRoutes(items, markers),
      center: markers[0]?.location
    };
  }

  async resolvePlaceLocation(place: PlaceCandidate): Promise<GeoLocation | undefined> {
    if (place.location) return place.location;
    return this.geocode(place.address ?? place.name);
  }

  private async createMarkers(trip: Trip, items: Trip["itineraryItems"]): Promise<MapMarker[]> {
    const markers: MapMarker[] = [];
    for (const item of items) {
      const place = getItemPlace(item, trip);
      if (!place) continue;
      const city = trip.citySegments.find((candidate) => candidate.id === place.citySegmentId);
      const location = place.location ?? (await this.geocode(place.address ?? place.name, city?.cityName).catch(() => undefined));
      if (!location) continue;
      markers.push({
        id: `marker-${item.id}`,
        itemId: item.id,
        title: place.name,
        location
      });
    }
    return markers;
  }

  private async createRoutes(items: Trip["itineraryItems"], markers: MapMarker[]): Promise<RouteSummary[]> {
    const markerByItem = new Map(markers.map((marker) => [marker.itemId, marker]));
    const routedItems = items.filter((item) => markerByItem.has(item.id));
    const routes: RouteSummary[] = [];
    for (let index = 1; index < routedItems.length; index += 1) {
      const previous = routedItems[index - 1]!;
      const current = routedItems[index]!;
      const from = markerByItem.get(previous.id)!;
      const to = markerByItem.get(current.id)!;
      routes.push(await this.getDrivingRoute(previous.id, current.id, from.location, to.location).catch(() => createFallbackRoute(previous.id, current.id, from.location, to.location)));
    }
    return routes;
  }

  private async geocode(address: string, region?: string): Promise<GeoLocation | undefined> {
    const url = appendQuery("https://apis.map.qq.com/ws/geocoder/v1/", {
      address,
      region,
      key: this.key,
      output: "json"
    });
    const response = await getJson<TencentGeocoderResponse>(this.host, url);
    if (response.status !== 0) {
      throw new Error(response.message ?? "Tencent geocoder failed.");
    }
    const location = response.result?.location;
    return location ? { latitude: location.lat, longitude: location.lng } : undefined;
  }

  private async getDrivingRoute(fromItemId: string, toItemId: string, from: GeoLocation, to: GeoLocation): Promise<RouteSummary> {
    const url = appendQuery("https://apis.map.qq.com/ws/direction/v1/driving/", {
      from: formatLocation(from),
      to: formatLocation(to),
      key: this.key,
      output: "json"
    });
    const response = await getJson<TencentDirectionResponse>(this.host, url);
    if (response.status !== 0) {
      throw new Error(response.message ?? "Tencent direction failed.");
    }
    const route = response.result?.routes?.[0];
    if (!route?.distance || !route.duration) {
      return createFallbackRoute(fromItemId, toItemId, from, to);
    }
    return {
      fromItemId,
      toItemId,
      distanceMeters: route.distance,
      durationMinutes: route.duration,
      mode: "taxi"
    };
  }
}

function createFallbackRoute(fromItemId: string, toItemId: string, from: GeoLocation, to: GeoLocation): RouteSummary {
  const distanceMeters = getDistanceMeters(from, to);
  return {
    fromItemId,
    toItemId,
    distanceMeters,
    durationMinutes: Math.max(10, Math.round(distanceMeters / 500)),
    mode: "taxi"
  };
}

function formatLocation(location: GeoLocation): string {
  return `${location.latitude},${location.longitude}`;
}

function getDistanceMeters(from: GeoLocation, to: GeoLocation): number {
  const lat = Math.abs(from.latitude - to.latitude) * 111_000;
  const lng = Math.abs(from.longitude - to.longitude) * 95_000;
  return Math.round(Math.sqrt(lat ** 2 + lng ** 2));
}
