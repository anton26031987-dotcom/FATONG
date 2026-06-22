import type { WeatherClient, WeatherForecast, WeatherForecastRequest } from "./weatherClient";

export class MockWeatherClient implements WeatherClient {
  constructor(private readonly overrides: WeatherForecast[] = []) {}

  async getForecast(request: WeatherForecastRequest): Promise<WeatherForecast> {
    const override = this.overrides.find((forecast) => forecast.itemId === request.item.id);
    if (override) return override;
    return {
      itemId: request.item.id,
      citySegmentId: request.city.id,
      forecastAt: request.item.startAt,
      rainProbability: 20,
      maxTemperatureCelsius: 28,
      available: true
    };
  }
}

export const mockWeatherClient = new MockWeatherClient();
