import type { WeatherClient, WeatherForecast, WeatherForecastRequest } from "./weatherClient";
import { joinUrl, postJson, type JsonRequestHost } from "@/services/http/jsonRequest";

export class CustomWeatherClient implements WeatherClient {
  constructor(
    private readonly baseUrl: string,
    private readonly host: JsonRequestHost
  ) {}

  async getForecast(request: WeatherForecastRequest): Promise<WeatherForecast> {
    const response = await postJson<Partial<WeatherForecast>>(this.host, joinUrl(this.baseUrl, "/forecast"), {
      citySegmentId: request.city.id,
      cityName: request.city.cityName,
      itemId: request.item.id,
      forecastAt: request.item.startAt,
      place: {
        id: request.place.id,
        name: request.place.name,
        address: request.place.address,
        location: request.place.location
      }
    });

    return {
      itemId: response.itemId ?? request.item.id,
      citySegmentId: response.citySegmentId ?? request.city.id,
      forecastAt: response.forecastAt ?? request.item.startAt,
      rainProbability: normalizeProbability(response.rainProbability),
      maxTemperatureCelsius: normalizeTemperature(response.maxTemperatureCelsius),
      available: response.available ?? true
    };
  }
}

function normalizeProbability(value: unknown): number {
  if (typeof value !== "number" || Number.isNaN(value)) {
    throw new Error("Weather response missing rainProbability.");
  }
  return Math.min(100, Math.max(0, value));
}

function normalizeTemperature(value: unknown): number {
  if (typeof value !== "number" || Number.isNaN(value)) {
    throw new Error("Weather response missing maxTemperatureCelsius.");
  }
  return value;
}
