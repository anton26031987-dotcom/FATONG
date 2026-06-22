import { createRequire } from "node:module";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_TRIP } from "@/domain/fixtures";
import { buildMinimalTripPayload } from "@/services/privacy/dataMinimizer";

const require = createRequire(import.meta.url);
const aiProxy = require("../cloudfunctions/aiProxy/index.js") as { main: (event: unknown, context?: unknown) => Promise<ResponseShape> };
const weatherProxy = require("../cloudfunctions/weatherProxy/index.js") as { main: (event: unknown, context?: unknown) => Promise<ResponseShape> };

interface ResponseShape {
  statusCode: number;
  body: string;
}

describe("cloud function proxy templates", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete process.env.AI_PROVIDER_BASE_URL;
    delete process.env.AI_PROVIDER_API_KEY;
    delete process.env.WEATHER_PROVIDER_NAME;
    delete process.env.WEATHER_PROVIDER_BASE_URL;
    delete process.env.WEATHER_PROVIDER_API_KEY;
    delete process.env.WEATHER_PROVIDER_FORECAST_PATH;
    delete process.env.WEATHER_PROXY_TIMEOUT_MS;
  });

  it("rejects AI proxy requests that contain forbidden sensitive fields", async () => {
    process.env.AI_PROVIDER_BASE_URL = "https://provider.example.test";

    const response = await aiProxy.main(
      {
        payload: { dateRange: { startDate: "2026-08-01", endDate: "2026-08-02" } },
        candidateItems: [{ id: "item-a", tripId: "trip-sensitive" }]
      },
      { httpContext: { url: "/itinerary" }, OPENID: "openid-user" }
    );

    expect(response.statusCode).toBe(400);
    expect(JSON.parse(response.body).error).toContain("forbidden sensitive fields");
  });

  it("rejects unauthenticated AI proxy requests", async () => {
    process.env.AI_PROVIDER_BASE_URL = "https://provider.example.test";

    const response = await aiProxy.main(
      {
        payload: { cities: ["成都"], dateRange: { startDate: "2026-08-01", endDate: "2026-08-02" }, anonymousPreferences: [] },
        candidateItems: []
      },
      { httpContext: { url: "/itinerary" } }
    );

    expect(response.statusCode).toBe(401);
  });

  it("rejects AI proxy requests with internal local identifiers", async () => {
    process.env.AI_PROVIDER_BASE_URL = "https://provider.example.test";

    const response = await aiProxy.main(
      {
        payload: { cities: ["成都"], dateRange: { startDate: "2026-08-01", endDate: "2026-08-02" }, anonymousPreferences: [] },
        candidateItems: [],
        localTripId: "local-only-field"
      },
      { httpContext: { url: "/preferences" }, OPENID: "openid-user" }
    );

    expect(response.statusCode).toBe(400);
    expect(JSON.parse(response.body).error).toContain("forbidden sensitive fields");
  });

  it("forwards sanitized AI requests to the configured provider", async () => {
    process.env.AI_PROVIDER_BASE_URL = "https://provider.example.test";
    process.env.AI_PROVIDER_API_KEY = "secret";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      text: async () => JSON.stringify({ items: [{ id: "item-a" }] })
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await aiProxy.main(
      {
        payload: {
          ...buildMinimalTripPayload(SAMPLE_TRIP),
          dateRange: { startDate: "2026-08-01", endDate: "2026-08-02" },
          anonymousPreferences: ["低体力"]
        },
        candidateItems: [{ id: "item-a", date: "2026-08-01", startAt: "09:00", endAt: "10:00", type: "place", staminaLoad: 60 }],
        unknownField: "drop-me"
      },
      { httpContext: { url: "/itinerary" }, OPENID: "openid-user" }
    );

    expect(response.statusCode).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://provider.example.test/itinerary",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ authorization: "Bearer secret" })
      })
    );
    const forwardedBody = JSON.parse(fetchMock.mock.calls[0]![1]!.body as string);
    expect(Object.keys(forwardedBody).sort()).toEqual(["candidateItems", "payload"]);
    expect(JSON.stringify(forwardedBody)).not.toContain("drop-me");
    expect(forwardedBody).toEqual(
      expect.objectContaining({
        payload: expect.objectContaining({
          cities: expect.arrayContaining([
            expect.objectContaining({
              cityName: SAMPLE_TRIP.citySegments[0]!.cityName,
              places: expect.arrayContaining([
                expect.objectContaining({
                  name: SAMPLE_TRIP.citySegments[0]!.placeCandidates[0]!.name,
                  priority: SAMPLE_TRIP.citySegments[0]!.placeCandidates[0]!.priority
                })
              ])
            })
          ]),
          dateRange: { startDate: "2026-08-01", endDate: "2026-08-02" },
          anonymousPreferences: ["低体力"]
        }),
        candidateItems: [
          expect.objectContaining({
            id: "item-a",
            date: "2026-08-01",
            startAt: "09:00",
            endAt: "10:00",
            type: "place",
            staminaLoad: 60
          })
        ]
      })
    );
  });

  it("rejects weather proxy requests that are missing required contract fields", async () => {
    process.env.WEATHER_PROVIDER_BASE_URL = "https://weather.example.test";

    const response = await weatherProxy.main(
      {
        itemId: "item-weather",
        forecastAt: "2026-08-02T09:00:00+08:00",
        place: { name: "Panda Base" }
      },
      { httpContext: { url: "/forecast" }, OPENID: "openid-user" }
    );

    expect(response.statusCode).toBe(400);
    expect(JSON.parse(response.body).error).toContain("cityName");
  });

  it("rejects unauthenticated weather proxy requests", async () => {
    process.env.WEATHER_PROVIDER_BASE_URL = "https://weather.example.test";

    const response = await weatherProxy.main(
      {
        cityName: "成都",
        forecastAt: "2026-08-02T09:00:00+08:00",
        place: { name: "Panda Base" }
      },
      { httpContext: { url: "/forecast" } }
    );

    expect(response.statusCode).toBe(401);
  });

  it("normalizes weather provider responses to the mini program forecast contract", async () => {
    process.env.WEATHER_PROVIDER_BASE_URL = "https://weather.example.test";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      text: async () =>
        JSON.stringify({
          itemId: "provider-item",
          citySegmentId: "provider-city",
          forecastAt: "2099-01-01T00:00:00+08:00",
          rainProbability: 120,
          maxTemperatureCelsius: 36
        })
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await weatherProxy.main(
      {
        itemId: "item-weather",
        citySegmentId: "city-chengdu",
        cityName: "成都",
        forecastAt: "2026-08-02T09:00:00+08:00",
        place: { id: "place-a", name: "Panda Base", address: "成都熊猫大道", location: { latitude: 30.7, longitude: 104.1 } }
      },
      { httpContext: { url: "/forecast" }, OPENID: "openid-user" }
    );

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual(
      expect.objectContaining({
        itemId: "item-weather",
        citySegmentId: "city-chengdu",
        forecastAt: "2026-08-02T09:00:00+08:00",
        rainProbability: 100,
        maxTemperatureCelsius: 36,
        available: true
      })
    );
    const forwardedBody = JSON.parse(fetchMock.mock.calls[0]![1]!.body as string);
    expect(forwardedBody).toEqual({
      cityName: "成都",
      forecastAt: "2026-08-02T09:00:00+08:00",
      place: {
        name: "Panda Base",
        address: "成都熊猫大道",
        location: { latitude: 30.7, longitude: 104.1 }
      }
    });
  });

  it("normalizes QWeather hourly forecasts to the mini program forecast contract", async () => {
    process.env.WEATHER_PROVIDER_NAME = "qweather";
    process.env.WEATHER_PROVIDER_BASE_URL = "https://abcxyz.qweatherapi.com";
    process.env.WEATHER_PROVIDER_API_KEY = "qweather-key";
    process.env.WEATHER_PROVIDER_FORECAST_PATH = "/v7/weather/24h";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      text: async () =>
        JSON.stringify({
          code: "200",
          hourly: [
            { fxTime: "2026-08-02T08:00+08:00", temp: "34", pop: "20" },
            { fxTime: "2026-08-02T09:00+08:00", temp: "35", pop: "80" },
            { fxTime: "2026-08-02T10:00+08:00", temp: "36", pop: "30" }
          ]
        })
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await weatherProxy.main(
      {
        itemId: "item-weather",
        citySegmentId: "city-chengdu",
        cityName: "鎴愰兘",
        forecastAt: "2026-08-02T09:00:00+08:00",
        place: { name: "Panda Base", location: { latitude: 30.7, longitude: 104.1 } }
      },
      { httpContext: { url: "/forecast" }, OPENID: "openid-user" }
    );

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual(
      expect.objectContaining({
        itemId: "item-weather",
        citySegmentId: "city-chengdu",
        forecastAt: "2026-08-02T09:00:00+08:00",
        rainProbability: 80,
        maxTemperatureCelsius: 36,
        available: true
      })
    );
    const [url, options] = fetchMock.mock.calls[0]!;
    const requestUrl = new URL(url as string);
    expect(`${requestUrl.origin}${requestUrl.pathname}`).toBe("https://abcxyz.qweatherapi.com/v7/weather/24h");
    expect(requestUrl.searchParams.get("location")).toBe("104.10,30.70");
    expect(requestUrl.searchParams.get("lang")).toBe("zh");
    expect(requestUrl.searchParams.get("unit")).toBe("m");
    expect(options).toEqual(
      expect.objectContaining({
        method: "GET",
        headers: expect.objectContaining({ "X-QW-Api-Key": "qweather-key" })
      })
    );
  });
});
