import { addMinutes } from "@/domain/planning/timeWindows";
import type { WeatherForecast } from "@/services/weather/weatherClient";
import type { CitySegment, ItineraryItem, Notification, PlaceCandidate, ReroutePlan, Trip } from "@/domain/types";

export const RAIN_PROBABILITY_ALERT_THRESHOLD = 70;
export const HEAT_TEMPERATURE_ALERT_THRESHOLD = 35;
export const WEATHER_ALERT_WINDOW_MINUTES = 24 * 60;

export interface WeatherTarget {
  item: ItineraryItem;
  place: PlaceCandidate;
  city: CitySegment;
}

export interface WeatherRisk {
  type: "rain" | "heat";
  item: ItineraryItem;
  place: PlaceCandidate;
  city: CitySegment;
  forecast: WeatherForecast;
  alertAt: string;
  title: string;
  message: string;
}

export function getOutdoorWeatherTargets(trip: Trip, items = trip.itineraryItems): WeatherTarget[] {
  const cities = trip.citySegments;
  return items.flatMap((item) => {
    if (item.type !== "place" || !item.placeRef) return [];
    const city = cities.find((candidate) => candidate.startDate <= item.date && item.date <= candidate.endDate);
    const place = city?.placeCandidates.find((candidate) => candidate.id === item.placeRef);
    return city && place ? [{ item, place, city }] : [];
  });
}

export function getWeatherRisks(params: {
  trip: Trip;
  items?: ItineraryItem[];
  forecasts: WeatherForecast[];
  now: string;
}): WeatherRisk[] {
  const forecastsByItem = new Map(params.forecasts.map((forecast) => [forecast.itemId, forecast]));
  return getOutdoorWeatherTargets(params.trip, params.items).flatMap((target) => {
    const forecast = forecastsByItem.get(target.item.id);
    if (!forecast?.available || !isInWeatherAlertWindow(params.now, target.item.startAt)) return [];
    const risks: WeatherRisk[] = [];
    if (forecast.rainProbability >= RAIN_PROBABILITY_ALERT_THRESHOLD) {
      risks.push(createRisk("rain", target, forecast));
    }
    if (forecast.maxTemperatureCelsius >= HEAT_TEMPERATURE_ALERT_THRESHOLD) {
      risks.push(createRisk("heat", target, forecast));
    }
    return risks;
  });
}

export function createWeatherNotificationDraft(risk: WeatherRisk): Notification {
  return {
    id: `notification-${risk.type}-${risk.item.tripId}-${risk.item.id}`,
    tripId: risk.item.tripId,
    type: risk.type,
    scheduledAt: risk.alertAt,
    channel: "inApp",
    status: "scheduled",
    title: risk.title,
    message: risk.message,
    relatedItemId: risk.item.id,
    actionUrl: `/pages/reroute/index?id=${risk.item.tripId}`
  };
}

export function createWeatherReroutePlan(params: { trip: Trip; notification: Notification; now?: string }): ReroutePlan {
  if (params.notification.type !== "rain" && params.notification.type !== "heat") {
    throw new Error("只有天气或高温提醒可以生成天气重排方案");
  }
  const affectedItem = params.trip.itineraryItems.find((item) => item.id === params.notification.relatedItemId);
  if (!affectedItem) {
    throw new Error("提醒缺少受影响的行程项目");
  }
  const indoorItem = createIndoorReplacementItem(affectedItem, params.notification.type);
  const attemptedAt = params.now ?? new Date().toISOString();
  return {
    id: `reroute-${params.notification.type}-${params.trip.id}-${affectedItem.id}`,
    tripId: params.trip.id,
    triggerType: params.notification.type,
    attemptDate: affectedItem.date,
    attemptedAt,
    countsTowardDailyLimit: false,
    oldItems: [affectedItem],
    newItems: [indoorItem],
    diff: {
      removedItemIds: [affectedItem.id],
      addedItemIds: [indoorItem.id]
    },
    warnings: [getRerouteWarning(params.notification.type)],
    status: "draft"
  };
}

function createRisk(type: WeatherRisk["type"], target: WeatherTarget, forecast: WeatherForecast): WeatherRisk {
  const alertAt = addMinutes(target.item.startAt, -WEATHER_ALERT_WINDOW_MINUTES);
  if (type === "rain") {
    return {
      type,
      ...target,
      forecast,
      alertAt,
      title: "降雨提醒",
      message: `${target.place.name} 预计降雨概率 ${forecast.rainProbability}%，建议提前准备室内备选。`
    };
  }
  return {
    type,
    ...target,
    forecast,
    alertAt,
    title: "高温提醒",
    message: `${target.place.name} 预计最高 ${forecast.maxTemperatureCelsius}°C，默认建议替换为室内项目。`
  };
}

function isInWeatherAlertWindow(now: string, itemStartAt: string): boolean {
  const diffMinutes = Math.floor((new Date(itemStartAt).getTime() - new Date(now).getTime()) / 60_000);
  return diffMinutes >= 0 && diffMinutes <= WEATHER_ALERT_WINDOW_MINUTES;
}

function createIndoorReplacementItem(item: ItineraryItem, triggerType: "rain" | "heat"): ItineraryItem {
  return {
    ...item,
    id: `${item.id}-${triggerType}-indoor`,
    type: "rest",
    placeRef: undefined,
    restaurantRef: undefined,
    status: "notStarted",
    staminaLoad: 0
  };
}

function getRerouteWarning(triggerType: "rain" | "heat"): string {
  return triggerType === "heat"
    ? "高温达到 35°C 及以上，默认将户外项目替换为室内休息项。"
    : "降雨概率达到 70% 及以上，默认生成室内备选草稿，负责人确认后才生效。";
}
