import { afterEach, describe, expect, it } from "vitest";
import { SAMPLE_TRIP } from "@/domain/fixtures";
import { createAiClient } from "@/services/ai/clientFactory";
import { detectExternalServiceAdapters } from "@/services/adapters";
import { createTencentMapClient } from "@/services/map/tencentMapClient";
import { createRestaurantClient } from "@/services/restaurant/clientFactory";
import { createWeatherClient } from "@/services/weather/clientFactory";
import { buildMinimalTripPayload } from "@/services/privacy/dataMinimizer";
import type { JsonRequestHost, JsonRequestOptions } from "@/services/http/jsonRequest";
import type { PlaceCandidate, Trip } from "@/domain/types";
import { createItem, createPlace } from "./planning-test-factories";

describe("external service adapters", () => {
  afterEach(() => {
    delete process.env.TARO_APP_CLOUDBASE_ENV_ID;
    delete process.env.TARO_APP_AI_PROXY_BASE_URL;
    delete process.env.TARO_APP_WEATHER_API_BASE_URL;
  });

  it("detects runtime adapter modes from environment variables", () => {
    expect(
      detectExternalServiceAdapters({
        TARO_APP_TENCENT_MAP_KEY: "map-key",
        TARO_APP_CLOUDBASE_ENV_ID: "cloud-env"
      })
    ).toEqual({
      map: "tencent",
      weather: "custom",
      restaurant: "mock",
      ai: "custom",
      storage: "cloudbase"
    });
    expect(detectExternalServiceAdapters({})).toEqual({
      map: "mock",
      weather: "mock",
      restaurant: "mock",
      ai: "mock",
      storage: "mock"
    });
    expect(
      detectExternalServiceAdapters({
        TARO_APP_AI_PROXY_BASE_URL: "https://ai.example.test",
        TARO_APP_WEATHER_API_BASE_URL: "https://weather.example.test"
      } as unknown as Parameters<typeof detectExternalServiceAdapters>[0])
    ).toEqual({
      map: "mock",
      weather: "mock",
      restaurant: "mock",
      ai: "mock",
      storage: "mock"
    });
  });

  it("uses the mock AI client without CloudBase function host or injected proxy host", async () => {
    const client = createAiClient({ baseUrl: "" });
    const candidateItems = [createItem("item-a", "2026-08-01", "09:00", "10:00", 60)];

    await expect(client.generateInitialItinerary({ payload: buildMinimalTripPayload(SAMPLE_TRIP), candidateItems })).resolves.toEqual(
      expect.objectContaining({ source: "mock" })
    );
  });

  it("sends only the minimized trip payload to the AI proxy", async () => {
    const calls: JsonRequestOptions[] = [];
    const candidateItems = [createItem("item-a", "2026-08-01", "09:00", "10:00", 60)];
    const host = createHost(calls, () => ({ items: candidateItems }));
    const client = createAiClient({ baseUrl: "https://ai.example.test", host });

    const response = await client.generateInitialItinerary({ payload: buildMinimalTripPayload(SAMPLE_TRIP), candidateItems });

    expect(response.source).toBe("custom");
    expect(calls[0]).toEqual(
      expect.objectContaining({
        url: "https://ai.example.test/itinerary",
        method: "POST"
      })
    );
    expect(JSON.stringify(calls[0]?.data)).not.toContain(SAMPLE_TRIP.id);
    expect(JSON.stringify(calls[0]?.data)).not.toContain(SAMPLE_TRIP.members[1]!.name);
  });

  it("supports an injected weather HTTP endpoint for proxy contract tests", async () => {
    const calls: JsonRequestOptions[] = [];
    const host = createHost(calls, () => ({
      rainProbability: 70,
      maxTemperatureCelsius: 36,
      available: true
    }));
    const client = createWeatherClient({ baseUrl: "https://weather.example.test", host });
    const item = createItem("item-weather", "2026-08-02", "09:00", "11:00", 120);
    const trip = createAdapterTrip([createPlace("place-weather", 120)], [item]);

    const forecast = await client.getForecast({
      city: trip.citySegments[0]!,
      item: { ...item, placeRef: "place-weather" },
      place: trip.citySegments[0]!.placeCandidates[0]!
    });

    expect(forecast).toEqual(
      expect.objectContaining({
        itemId: "item-weather",
        citySegmentId: "city-chengdu",
        rainProbability: 70,
        maxTemperatureCelsius: 36
      })
    );
    expect(calls[0]).toEqual(
      expect.objectContaining({
        url: "https://weather.example.test/forecast",
        method: "POST"
      })
    );
  });

  it("calls CloudBase proxy functions when production cloud context is available", async () => {
    process.env.TARO_APP_CLOUDBASE_ENV_ID = "cloud-env";
    const calls: Array<{ name: string; data: { action: string; body?: unknown } }> = [];
    const cloudHost = {
      cloud: {
        init: () => undefined,
        callFunction: async (options: { name: string; data: { action: string; body?: unknown } }) => {
          calls.push(options);
          if (options.name === "aiProxy") {
            return {
              result: {
                statusCode: 200,
                body: JSON.stringify({ items: [createItem("item-cloud", "2026-08-01", "09:00", "10:00", 60)] })
              }
            };
          }
          return {
            result: {
              statusCode: 200,
              body: JSON.stringify({ rainProbability: 80, maxTemperatureCelsius: 35 })
            }
          };
        }
      }
    };
    const aiClient = createAiClient({ cloudHost });
    const weatherClient = createWeatherClient({ cloudHost });
    const item = createItem("item-weather", "2026-08-02", "09:00", "11:00", 120);
    const trip = createAdapterTrip([createPlace("place-weather", 120)], [item]);

    await expect(
      aiClient.generateInitialItinerary({ payload: buildMinimalTripPayload(SAMPLE_TRIP), candidateItems: [createItem("item-a", "2026-08-01", "09:00", "10:00", 60)] })
    ).resolves.toEqual(expect.objectContaining({ source: "custom" }));
    await expect(
      weatherClient.getForecast({
        city: trip.citySegments[0]!,
        item: { ...item, placeRef: "place-weather" },
        place: trip.citySegments[0]!.placeCandidates[0]!
      })
    ).resolves.toEqual(expect.objectContaining({ rainProbability: 80, maxTemperatureCelsius: 35 }));

    expect(calls.map((call) => `${call.name}:${call.data.action}`)).toEqual(["aiProxy:/itinerary", "weatherProxy:/forecast"]);
  });

  it("uses Tencent geocoding and direction services when a map key is configured", async () => {
    const calls: JsonRequestOptions[] = [];
    const host = createHost(calls, (options) => {
      if (options.url.includes("/geocoder/")) {
        return {
          status: 0,
          result: {
            location: options.url.includes("addr-b") ? { lat: 30.7, lng: 104.1 } : { lat: 30.67, lng: 104.06 }
          }
        };
      }
      return {
        status: 0,
        result: {
          routes: [{ distance: 6800, duration: 18 }]
        }
      };
    });
    const client = createTencentMapClient("tencent-key", host);
    const placeA = withoutLocation({ ...createPlace("place-a", 60), address: "addr-a" });
    const placeB = withoutLocation({ ...createPlace("place-b", 60), address: "addr-b" });
    const itemA = { ...createItem("item-a", "2026-08-01", "09:00", "10:00", 60), placeRef: "place-a" };
    const itemB = { ...createItem("item-b", "2026-08-01", "11:00", "12:00", 60), placeRef: "place-b" };
    const trip = createAdapterTrip([placeA, placeB], [itemA, itemB]);

    const mapData = await client.buildTripMapData(trip, trip.itineraryItems);

    expect(mapData.markers.map((marker) => marker.location)).toEqual([
      { latitude: 30.67, longitude: 104.06 },
      { latitude: 30.7, longitude: 104.1 }
    ]);
    expect(mapData.routes).toEqual([expect.objectContaining({ distanceMeters: 6800, durationMinutes: 18, mode: "taxi" })]);
    expect(calls.some((call) => call.url.includes("/geocoder/"))).toBe(true);
    expect(calls.some((call) => call.url.includes("/direction/"))).toBe(true);
  });

  it("uses the mock restaurant client through the restaurant adapter factory until a data source is configured", async () => {
    const client = createRestaurantClient();

    await expect(client.listAlternatives("city-chengdu")).resolves.toEqual([
      expect.objectContaining({
        id: "alt-city-chengdu-jiangxi",
        rating: expect.any(Number),
        childFriendlyStatus: "confirmed"
      }),
      expect.objectContaining({
        id: "alt-city-chengdu-local",
        rating: expect.any(Number),
        childFriendlyStatus: "confirmed"
      })
    ]);
  });

  it("allows restaurant adapter injection for verified data providers", async () => {
    const injectedClient = createRestaurantClient({
      client: {
        listAlternatives: async (citySegmentId) => [
          {
            id: `verified-${citySegmentId}`,
            citySegmentId,
            name: "Verified restaurant",
            priority: "wantEat",
            cuisine: "local",
            dishes: ["dish"],
            dishOptions: [{ name: "dish", spiceLevel: "none", childFriendly: true }],
            environmentType: "restaurant",
            rating: 4.8,
            childFriendlyStatus: "confirmed",
            budgetImpact: 220,
            extraCommuteMinutes: 8
          }
        ],
        listSnacks: async () => []
      }
    });

    await expect(injectedClient.listAlternatives("city-chengdu")).resolves.toEqual([
      expect.objectContaining({
        id: "verified-city-chengdu",
        rating: 4.8,
        extraCommuteMinutes: 8
      })
    ]);
  });
});

function createHost(calls: JsonRequestOptions[], data: (options: JsonRequestOptions) => unknown): JsonRequestHost {
  return {
    async request<T>(options: JsonRequestOptions) {
      calls.push(options);
      return {
        statusCode: 200,
        data: data(options) as T
      };
    }
  };
}

function createAdapterTrip(places: PlaceCandidate[], items: Trip["itineraryItems"]): Trip {
  return {
    ...SAMPLE_TRIP,
    citySegments: [
      {
        ...SAMPLE_TRIP.citySegments[0]!,
        placeCandidates: places
      }
    ],
    itineraryItems: items
  };
}

function withoutLocation(place: PlaceCandidate): PlaceCandidate {
  const { location: _location, ...rest } = place;
  return rest;
}
