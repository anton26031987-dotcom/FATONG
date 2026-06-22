import type { CitySegment, FamilyMember, PlaceCandidate, RestaurantCandidate, TransportSegment, Trip, TripPace } from "@/domain/types";
import type { TripDraftInput } from "@/domain/tripValidation";

export interface TransportFormState {
  id: string;
  type: TransportSegment["type"];
  from: string;
  to: string;
  departureAt: string;
  arrivalAt: string;
}

export interface DraftFormState {
  title: string;
  startDate: string;
  endDate: string;
  pace: TripPace;
  selectedMemberIds: string[];
  cities: CitySegment[];
  placeTexts: Record<string, string>;
  restaurantTexts: Record<string, string>;
  transportForms: TransportFormState[];
}

export function createDraftInput(params: {
  accountId?: string;
  title: string;
  startDate: string;
  endDate: string;
  pace: TripPace;
  selectedMembers: FamilyMember[];
  cities: CitySegment[];
  transport: TransportSegment[];
}): TripDraftInput | undefined {
  if (!params.accountId) return undefined;
  return {
    ownerId: params.accountId,
    title: params.title,
    startDate: params.startDate,
    endDate: params.endDate,
    pace: params.pace,
    selectedMembers: params.selectedMembers,
    citySegments: params.cities,
    transportSegments: params.transport
  };
}

export function createEmptyCity(id: string): CitySegment {
  return {
    id,
    tripId: "draft",
    cityName: "",
    startDate: "",
    endDate: "",
    placeCandidates: [],
    restaurantCandidates: []
  };
}

export function createEmptyTransportForm(id: string): TransportFormState {
  return {
    id,
    type: "flight",
    from: "",
    to: "",
    departureAt: "",
    arrivalAt: ""
  };
}

export function createTransportFormFromSegment(segment: TransportSegment): TransportFormState {
  return {
    id: segment.id,
    type: segment.type,
    from: segment.from,
    to: segment.to,
    departureAt: segment.departureAt,
    arrivalAt: segment.arrivalAt
  };
}

export function createDraftFormStateFromTrip(trip: Trip): DraftFormState {
  return {
    title: trip.title,
    startDate: trip.startDate,
    endDate: trip.endDate,
    pace: trip.pace,
    selectedMemberIds: trip.members.map((member) => member.id),
    cities: trip.citySegments,
    placeTexts: Object.fromEntries(trip.citySegments.map((city) => [city.id, createPlaceTextFromCandidates(city.placeCandidates)])),
    restaurantTexts: Object.fromEntries(
      trip.citySegments.map((city) => [city.id, createRestaurantTextFromCandidates(city.restaurantCandidates)])
    ),
    transportForms:
      trip.transportSegments.length > 0
        ? trip.transportSegments.map(createTransportFormFromSegment)
        : [createEmptyTransportForm("transport-0"), createEmptyTransportForm("transport-1")]
  };
}

export function createPlaceTextFromCandidates(candidates: PlaceCandidate[]): string {
  return candidates
    .map((place) =>
      [
        place.name,
        place.priority,
        place.openingHours ?? "",
        place.estimatedDurationMinutes?.toString() ?? "",
        place.location?.latitude.toString() ?? "",
        place.location?.longitude.toString() ?? ""
      ].join("|")
    )
    .join("\n");
}

export function createRestaurantTextFromCandidates(candidates: RestaurantCandidate[]): string {
  return candidates
    .map((restaurant) =>
      [
        restaurant.name,
        restaurant.priority,
        restaurant.cuisine ?? "",
        restaurant.rating?.toString() ?? "",
        restaurant.budgetImpact?.toString() ?? ""
      ].join("|")
    )
    .join("\n");
}

export function getTransportTitle(index: number, cityCount: number): string {
  if (index === 0) return "到达交通";
  if (index >= cityCount) return "返程交通";
  return `城际交通 ${index}`;
}

export function toggleMember(member: FamilyMember, selectedIds: string[], setSelectedIds: (value: string[]) => void) {
  setSelectedIds(selectedIds.includes(member.id) ? selectedIds.filter((id) => id !== member.id) : [...selectedIds, member.id]);
}

export function addCity(
  cities: CitySegment[],
  setCities: (updater: (items: CitySegment[]) => CitySegment[]) => void,
  setPlaceTexts: (updater: (items: Record<string, string>) => Record<string, string>) => void,
  setRestaurantTexts: (updater: (items: Record<string, string>) => Record<string, string>) => void,
  setTransportForms: (updater: (items: TransportFormState[]) => TransportFormState[]) => void
) {
  const id = `city-${cities.length}`;
  setCities((items) => [...items, createEmptyCity(id)]);
  setPlaceTexts((items) => ({ ...items, [id]: "" }));
  setRestaurantTexts((items) => ({ ...items, [id]: "" }));
  setTransportForms((items) => {
    const requiredCount = cities.length + 2;
    if (items.length >= requiredCount) return items;
    return [...items, createEmptyTransportForm(`transport-${items.length}`)];
  });
}
