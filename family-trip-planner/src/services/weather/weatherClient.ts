import type { CitySegment, ItineraryItem, PlaceCandidate } from "@/domain/types";

export interface WeatherForecastRequest {
  city: CitySegment;
  item: ItineraryItem;
  place: PlaceCandidate;
}

export interface WeatherForecast {
  itemId: string;
  citySegmentId: string;
  forecastAt: string;
  rainProbability: number;
  maxTemperatureCelsius: number;
  available: boolean;
}

export interface WeatherClient {
  getForecast: (request: WeatherForecastRequest) => Promise<WeatherForecast>;
}
