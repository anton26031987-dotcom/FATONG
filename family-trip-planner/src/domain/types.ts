export type TripPace = "leisure" | "balanced" | "compact";
export type Priority = "must" | "want" | "optional";
export type RestaurantPriority = "mustEat" | "wantEat" | "optionalEat";
export type TransportType = "flight" | "highSpeedRail" | "other";
export type ItineraryItemType = "breakfast" | "lunch" | "dinner" | "place" | "rest" | "transport" | "snack";
export type ItineraryStatus = "notStarted" | "inProgress" | "completed" | "skipped";
export type RerouteTrigger = "fatigue" | "queueTooLong" | "rain" | "heat" | "manual";
export type TripStatus = "draft" | "planned" | "active" | "archived" | "deleted";
export type RerouteStatus = "draft" | "confirmed" | "rejected";
export type NotificationType = "rain" | "heat" | "offlineCache" | "meetingDelay";
export type NotificationChannel = "subscribeMessage" | "inApp";
export type NotificationStatus = "scheduled" | "sent" | "failed" | "read";
export type OfflineCacheStatus = "pending" | "ready" | "failed";
export type PlaceSource = "system" | "custom" | "external";
export type SpiceLevel = "none" | "mild" | "medium" | "hot";
export type RestaurantEnvironmentType = "restaurant" | "bar" | "nightclub" | "streetSnack";

export interface GeoLocation {
  latitude: number;
  longitude: number;
}

export interface UserAccount {
  id: string;
  wechatOpenId: string;
  status: "active" | "deletionRequested" | "deleted";
  deletionRequestedAt?: string;
  deletionScheduledFor?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StaminaRules {
  continuousHoursLimit: number;
  restMinutesMin: number;
  restMinutesMax: number;
  afterRestHoursLimit: number;
  dailyHoursLimit: number;
}

export interface FamilyMember {
  id: string;
  ownerId: string;
  name: string;
  relationship: string;
  age: number;
  birthDate?: string;
  isAdult: boolean;
  guardianRelation?: string;
  staminaRules: StaminaRules;
  allergies: string[];
  dietaryRestrictions: string[];
  cuisinePreferences: string[];
  spiceLevel?: SpiceLevel;
  dislikedFoods: string[];
  dislikedCuisines: string[];
}

export interface PlaceCandidate {
  id: string;
  citySegmentId: string;
  name: string;
  priority: Priority;
  address?: string;
  location?: GeoLocation;
  openingHours?: string;
  estimatedDurationMinutes?: number;
  source: PlaceSource;
  confirmationStatus: "confirmed" | "needsConfirmation";
}

export interface RestaurantCandidate {
  id: string;
  citySegmentId: string;
  name: string;
  priority: RestaurantPriority;
  cuisine?: string;
  dishes?: string[];
  dishOptions?: Array<{
    name: string;
    spiceLevel: SpiceLevel;
    childFriendly: boolean;
  }>;
  environmentType?: RestaurantEnvironmentType;
  rating?: number;
  childFriendlyStatus: "confirmed" | "needsConfirmation" | "notFriendly";
  waitTime?: number;
  budgetImpact?: number;
}

export interface TransportSegment {
  id: string;
  tripId: string;
  type: TransportType;
  from: string;
  to: string;
  departureAt: string;
  arrivalAt: string;
  bufferRule: string;
}

export interface CitySegment {
  id: string;
  tripId: string;
  cityName: string;
  startDate: string;
  endDate: string;
  hotelName?: string;
  hotelAddress?: string;
  dailyMealBudget?: number;
  accommodationAreaSuggestion?: string;
  placeCandidates: PlaceCandidate[];
  restaurantCandidates: RestaurantCandidate[];
}

export interface ItineraryTransportSummary {
  mode: "taxi" | "transit" | "walking" | "none";
  durationMinutes: number;
  reason?: string;
}

export interface ItineraryItem {
  id: string;
  tripId: string;
  date: string;
  startAt: string;
  endAt: string;
  type: ItineraryItemType;
  placeRef?: string;
  restaurantRef?: string;
  transport?: ItineraryTransportSummary;
  status: ItineraryStatus;
  staminaLoad: number;
}

export interface Trip {
  id: string;
  ownerId: string;
  title: string;
  startDate: string;
  endDate: string;
  status: TripStatus;
  pace: TripPace;
  defaultMealBudget?: number;
  personalizationEnabled: boolean;
  members: FamilyMember[];
  citySegments: CitySegment[];
  transportSegments: TransportSegment[];
  itineraryItems: ItineraryItem[];
  createdAt: string;
  updatedAt: string;
}

export interface TripMemberSnapshot {
  tripId: string;
  sourceMemberId: string;
  snapshotData: FamilyMember;
}

export interface ReroutePlan {
  id: string;
  tripId: string;
  triggerType: RerouteTrigger;
  fatigueMemberId?: string;
  attemptDate?: string;
  attemptedAt?: string;
  countsTowardDailyLimit?: boolean;
  oldItems: ItineraryItem[];
  newItems: ItineraryItem[];
  diff: {
    removedItemIds: string[];
    addedItemIds: string[];
  };
  groupPlan?: RerouteGroupPlan;
  warnings?: string[];
  status: RerouteStatus;
}

export interface RerouteGroupPlan {
  groups: RerouteGroup[];
  meetingPoint: string;
  meetingTime: string;
  ownerConfirmed: boolean;
  reminderAt?: string;
}

export interface RerouteGroup {
  id: string;
  name: string;
  memberIds: string[];
  routeSummary: string;
  meetingPoint: string;
  meetingTime: string;
  arrivalStatus: "pending" | "arrived";
}

export interface PreferenceInsight {
  id: string;
  tripId: string;
  labels: string[];
  evidence: string[];
  status: "pendingReview" | "confirmed" | "deleted";
  expiresAt: string;
}

export interface Notification {
  id: string;
  tripId: string;
  type: NotificationType;
  scheduledAt: string;
  channel: NotificationChannel;
  status: NotificationStatus;
  title?: string;
  message?: string;
  relatedItemId?: string;
  actionUrl?: string;
}

export interface OfflineCache {
  id: string;
  tripId: string;
  version: number;
  cachedAt?: string;
  status: OfflineCacheStatus;
  snapshot?: OfflineTripSnapshot;
}

export interface OfflineTripSnapshot {
  tripTitle: string;
  cachedAt: string;
  itineraryItems: ItineraryItem[];
  places: PlaceCandidate[];
  restaurants: RestaurantCandidate[];
  routeSummaries: Array<{
    fromItemId: string;
    toItemId: string;
    durationMinutes: number;
    distanceMeters: number;
    mode: "taxi" | "transit" | "walking" | "none";
  }>;
}

export interface Feedback {
  id: string;
  tripId: string;
  disputeCount?: number;
  directAcceptRateSignal?: boolean;
  rerouteFeedback: Array<{
    reroutePlanId: string;
    effective: boolean;
  }>;
}

export interface RepositoryState {
  userAccounts: UserAccount[];
  familyMembers: FamilyMember[];
  trips: Trip[];
  tripMemberSnapshots: TripMemberSnapshot[];
  reroutePlans: ReroutePlan[];
  preferenceInsights: PreferenceInsight[];
  notifications: Notification[];
  offlineCaches: OfflineCache[];
  feedback: Feedback[];
}

export interface ExternalServiceAdapters {
  map: "mock" | "tencent";
  weather: "mock" | "baidu" | "custom";
  restaurant: "mock" | "custom";
  ai: "mock" | "custom";
  storage: "mock" | "cloudbase";
}
