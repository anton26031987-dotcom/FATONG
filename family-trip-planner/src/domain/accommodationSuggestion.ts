import type { CitySegment, GeoLocation, PlaceCandidate } from "./types";

export interface AccommodationSuggestion {
  text: string;
  center: GeoLocation;
  averageDistanceKm: number;
  warnings: string[];
}

export function suggestAccommodationArea(city: CitySegment): AccommodationSuggestion | undefined {
  const places = city.placeCandidates.filter((place): place is PlaceCandidate & { location: GeoLocation } => Boolean(place.location));
  if (places.length === 0) {
    return undefined;
  }

  const center = getCentroid(places.map((place) => place.location));
  const rankedPlaces = [...places].sort((a, b) => getDistanceMeters(a.location, center) - getDistanceMeters(b.location, center));
  const averageDistanceKm = roundKm(
    places.reduce((total, place) => total + getDistanceMeters(place.location, center), 0) / places.length
  );
  const anchorNames = rankedPlaces.slice(0, 2).map((place) => place.name);
  const text =
    places.length === 1
      ? `建议住在 ${anchorNames[0]} 周边 2-3 公里内，减少核心景点通勤；这不是酒店预订结果，请按预算和打车便利性确认。`
      : `建议住在 ${anchorNames.join("、")} 附近或两者之间，候选景点到该区域平均直线距离约 ${averageDistanceKm} 公里，可减少全程通勤；这不是酒店预订结果，请按预算和打车便利性确认。`;
  const warnings = places.length < city.placeCandidates.length ? ["部分候选景点缺少坐标，住宿建议只基于已填写坐标估算。"] : [];

  return { text, center, averageDistanceKm, warnings };
}

function getCentroid(locations: GeoLocation[]): GeoLocation {
  return {
    latitude: locations.reduce((total, location) => total + location.latitude, 0) / locations.length,
    longitude: locations.reduce((total, location) => total + location.longitude, 0) / locations.length
  };
}

function getDistanceMeters(from: GeoLocation, to: GeoLocation): number {
  const lat = Math.abs(from.latitude - to.latitude) * 111_000;
  const lng = Math.abs(from.longitude - to.longitude) * 95_000;
  return Math.sqrt(lat ** 2 + lng ** 2);
}

function roundKm(meters: number): number {
  return Math.round((meters / 1000) * 10) / 10;
}
