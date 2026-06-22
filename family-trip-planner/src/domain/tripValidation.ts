import type {
  CitySegment,
  FamilyMember,
  PlaceCandidate,
  RestaurantCandidate,
  TransportSegment,
  Trip,
  TripMemberSnapshot,
  TripPace
} from "./types";

export interface TripDraftInput {
  ownerId: string;
  title?: string;
  startDate: string;
  endDate: string;
  pace: TripPace;
  selectedMembers: FamilyMember[];
  citySegments: CitySegment[];
  transportSegments: TransportSegment[];
  defaultMealBudget?: number;
  personalizationEnabled?: boolean;
  now?: string;
}

export interface TripValidationResult {
  validDraft: boolean;
  canGenerate: boolean;
  errors: string[];
  warnings: string[];
  pendingPlaceIds: string[];
}

export function validateTripDraft(input: TripDraftInput): TripValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const placeCandidates = input.citySegments.flatMap((city) => city.placeCandidates);
  const restaurantCandidates = input.citySegments.flatMap((city) => city.restaurantCandidates);
  const pendingPlaceIds = placeCandidates
    .filter((place) => place.confirmationStatus === "needsConfirmation" || !place.openingHours || !place.location)
    .map((place) => place.id);

  if (input.citySegments.length < 1) errors.push("至少填写 1 个城市");
  if (!input.startDate || !input.endDate) errors.push("旅行日期必填");
  if (countTripDays(input.startDate, input.endDate) > 30) errors.push("旅行最长 30 天");
  if (input.selectedMembers.length < 1) errors.push("至少选择 1 名同行成员");
  if (input.selectedMembers.length > 10) errors.push("同行成员最多 10 人");
  if (input.transportSegments.length < 1) {
    errors.push("至少填写 1 段往返或城际交通");
  }
  const requiredTransportCount = input.citySegments.length + 1;
  if (input.transportSegments.length < requiredTransportCount) {
    errors.push("必须填写到达、返程和必要的城市间交通时间");
  }
  if (!input.transportSegments.every((segment) => segment.departureAt && segment.arrivalAt)) {
    errors.push("往返或城际交通时间必填");
  }
  if (placeCandidates.length < 1) errors.push("至少添加 1 个候选景点");
  if (placeCandidates.length > 100) errors.push("候选景点最多 100 个");
  if (restaurantCandidates.length > 50) errors.push("指定餐厅最多 50 个");
  if (input.citySegments.some((city) => !city.cityName.trim())) errors.push("城市名称必填");
  if (input.citySegments.some((city) => !city.startDate || !city.endDate)) {
    errors.push("每个城市段日期必填");
  }
  if (input.citySegments.some((city) => countTripDays(city.startDate, city.endDate) === Number.POSITIVE_INFINITY)) {
    errors.push("城市段结束日期不能早于开始日期");
  }
  if (pendingPlaceIds.length > 0) warnings.push("有候选景点缺少位置或开放时间，生成前需要补全");

  return {
    validDraft: errors.length === 0,
    canGenerate: errors.length === 0 && pendingPlaceIds.length === 0,
    errors,
    warnings,
    pendingPlaceIds
  };
}

export function buildTripDraft(input: TripDraftInput, existingTrip?: Trip): Trip {
  const validation = validateTripDraft(input);
  if (!validation.validDraft) {
    throw new Error(validation.errors.join("；"));
  }
  const now = input.now ?? new Date().toISOString();
  const tripId = existingTrip?.id ?? `trip-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    id: tripId,
    ownerId: input.ownerId,
    title: input.title?.trim() || createDefaultTripTitle(input),
    startDate: input.startDate,
    endDate: input.endDate,
    status: "draft",
    pace: input.pace,
    defaultMealBudget: input.defaultMealBudget,
    personalizationEnabled: input.personalizationEnabled ?? false,
    members: input.selectedMembers,
    citySegments: input.citySegments.map((city) => ({
      ...city,
      tripId,
      placeCandidates: city.placeCandidates.map((place) => ({ ...place, citySegmentId: city.id })),
      restaurantCandidates: city.restaurantCandidates.map((restaurant) => ({ ...restaurant, citySegmentId: city.id }))
    })),
    transportSegments: input.transportSegments.map((segment) => ({ ...segment, tripId })),
    itineraryItems: [],
    createdAt: existingTrip?.createdAt ?? now,
    updatedAt: now
  };
}

export function validateTripForGeneration(trip: Trip): TripValidationResult {
  return validateTripDraft({
    ownerId: trip.ownerId,
    title: trip.title,
    startDate: trip.startDate,
    endDate: trip.endDate,
    pace: trip.pace,
    selectedMembers: trip.members,
    citySegments: trip.citySegments,
    transportSegments: trip.transportSegments,
    defaultMealBudget: trip.defaultMealBudget,
    personalizationEnabled: trip.personalizationEnabled
  });
}

export function createTripMemberSnapshots(trip: Trip): TripMemberSnapshot[] {
  return trip.members.map((member) => ({
    tripId: trip.id,
    sourceMemberId: member.id,
    snapshotData: member
  }));
}

export function countTripDays(startDate: string, endDate: string): number {
  const start = Date.parse(`${startDate}T00:00:00`);
  const end = Date.parse(`${endDate}T00:00:00`);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) {
    return Number.POSITIVE_INFINITY;
  }
  return Math.floor((end - start) / 86_400_000) + 1;
}

export function normalizePlaceCandidate(candidate: PlaceCandidate): PlaceCandidate {
  return {
    ...candidate,
    confirmationStatus: candidate.location && candidate.openingHours ? "confirmed" : "needsConfirmation"
  };
}

export function createDefaultTransportBuffer(type: TransportSegment["type"]): string {
  if (type === "flight") return "飞机返程提前 2 小时到机场，另加通勤时间";
  if (type === "highSpeedRail") return "高铁返程提前 1 小时到车站，另加通勤时间";
  return "按用户手动填写时间规划";
}

function createDefaultTripTitle(input: TripDraftInput): string {
  const cityNames = input.citySegments.map((city) => city.cityName).filter(Boolean).join("、");
  return `${cityNames || "旅行"} ${input.startDate}`;
}
