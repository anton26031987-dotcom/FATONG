import { create } from "zustand";
import { validateMemberDeletion } from "@/domain/memberRules";
import { detectPlanningConflicts } from "@/domain/planning/conflictDetector";
import { validateTripForGeneration } from "@/domain/tripValidation";
import { createOfflineCache } from "@/services/offline/offlineCache";
import { createCloudbaseRepository } from "@/services/storage/cloudbaseRepository";
import type { AppRepository } from "@/services/storage/repositories";
import type {
  FamilyMember,
  Feedback,
  ItineraryStatus,
  Notification,
  OfflineCache,
  PreferenceInsight,
  ReroutePlan,
  Trip,
  TripMemberSnapshot
} from "@/domain/types";

interface TripState {
  repository: AppRepository;
  trips: Trip[];
  members: FamilyMember[];
  snapshots: TripMemberSnapshot[];
  preferenceInsights: PreferenceInsight[];
  reroutePlans: ReroutePlan[];
  notifications: Notification[];
  offlineCaches: OfflineCache[];
  feedback: Feedback[];
  setRepository: (repository: AppRepository) => void;
  loadOwnerData: (ownerId: string) => Promise<void>;
  saveTripDraft: (trip: Trip, snapshots: TripMemberSnapshot[]) => Promise<void>;
  confirmItinerary: (tripId: string, items: Trip["itineraryItems"]) => Promise<void>;
  updateItineraryItemStatus: (tripId: string, itemId: string, status: ItineraryStatus) => Promise<void>;
  saveReroutePlan: (plan: ReroutePlan) => Promise<void>;
  confirmReroutePlan: (planId: string) => Promise<void>;
  markRerouteGroupArrived: (planId: string, groupId: string) => Promise<void>;
  saveNotification: (notification: Notification) => Promise<void>;
  saveOfflineCache: (cache: OfflineCache) => Promise<void>;
  savePreferenceInsight: (insight: PreferenceInsight) => Promise<void>;
  saveFeedback: (feedback: Feedback) => Promise<void>;
  updateTripPersonalization: (tripId: string, enabled: boolean) => Promise<void>;
  clearPreferenceInsights: (tripId: string) => Promise<void>;
  deleteTrip: (tripId: string) => Promise<void>;
  deleteFamilyMember: (memberId: string) => Promise<void>;
}

export const useTripStore = create<TripState>((set, get) => ({
  repository: createCloudbaseRepository(),
  trips: [],
  members: [],
  snapshots: [],
  preferenceInsights: [],
  reroutePlans: [],
  notifications: [],
  offlineCaches: [],
  feedback: [],
  setRepository: (repository) => set({ repository }),
  loadOwnerData: async (ownerId) => {
    const repository = get().repository;
    const [trips, members] = await Promise.all([repository.listTrips(ownerId), repository.listFamilyMembers(ownerId)]);
    const snapshotGroups = await Promise.all(trips.map((trip) => repository.listTripMemberSnapshots(trip.id)));
    const insightGroups = await Promise.all(trips.map((trip) => repository.listPreferenceInsights(trip.id)));
    const reroutePlanGroups = await Promise.all(trips.map((trip) => repository.listReroutePlans(trip.id)));
    const notificationGroups = await Promise.all(trips.map((trip) => repository.listNotifications(trip.id)));
    const offlineCacheGroups = await Promise.all(trips.map((trip) => repository.listOfflineCaches(trip.id)));
    const feedbackGroups = await Promise.all(trips.map((trip) => repository.listFeedback(trip.id)));
    set({
      trips,
      members,
      snapshots: snapshotGroups.flat(),
      preferenceInsights: insightGroups.flat(),
      reroutePlans: reroutePlanGroups.flat(),
      notifications: notificationGroups.flat(),
      offlineCaches: offlineCacheGroups.flat(),
      feedback: feedbackGroups.flat()
    });
  },
  saveTripDraft: async (trip, snapshots) => {
    await get().repository.saveTrip(trip);
    await get().repository.saveTripMemberSnapshots(snapshots);
    set((state) => ({
      trips: [...state.trips.filter((item) => item.id !== trip.id), trip],
      snapshots: [...state.snapshots.filter((snapshot) => snapshot.tripId !== trip.id), ...snapshots]
    }));
  },
  confirmItinerary: async (tripId, items) => {
    const trip = get().trips.find((item) => item.id === tripId);
    if (!trip) return;
    assertTripCanGenerate(trip);
    assertNoPlanningConflicts(trip, items);
    const updatedTrip: Trip = {
      ...trip,
      itineraryItems: items,
      status: "planned",
      updatedAt: new Date().toISOString()
    };
    const offlineCache = await createOfflineCache(updatedTrip, items);
    await get().repository.saveTrip(updatedTrip);
    await get().repository.saveOfflineCache(offlineCache);
    set((state) => ({
      trips: state.trips.map((item) => (item.id === tripId ? updatedTrip : item)),
      offlineCaches: [...state.offlineCaches.filter((cache) => cache.id !== offlineCache.id), offlineCache]
    }));
  },
  updateItineraryItemStatus: async (tripId, itemId, status) => {
    const trip = get().trips.find((item) => item.id === tripId);
    if (!trip) return;
    const updatedTrip: Trip = {
      ...trip,
      status: status === "inProgress" ? "active" : trip.status,
      itineraryItems: trip.itineraryItems.map((item) => (item.id === itemId ? { ...item, status } : item)),
      updatedAt: new Date().toISOString()
    };
    await get().repository.saveTrip(updatedTrip);
    set((state) => ({
      trips: state.trips.map((item) => (item.id === tripId ? updatedTrip : item))
    }));
  },
  saveReroutePlan: async (plan) => {
    await get().repository.saveReroutePlan(plan);
    set((state) => ({
      reroutePlans: [...state.reroutePlans.filter((item) => item.id !== plan.id), plan]
    }));
  },
  confirmReroutePlan: async (planId) => {
    const plan = get().reroutePlans.find((item) => item.id === planId);
    if (!plan) return;
    const trip = get().trips.find((item) => item.id === plan.tripId);
    if (!trip) return;
    const itineraryItems = mergeRerouteItems(trip.itineraryItems, plan);
    assertNoPlanningConflicts(trip, itineraryItems);
    const updatedPlan: ReroutePlan = { ...plan, status: "confirmed", groupPlan: plan.groupPlan ? { ...plan.groupPlan, ownerConfirmed: true } : undefined };
    const updatedTrip: Trip = {
      ...trip,
      status: "active",
      itineraryItems,
      updatedAt: new Date().toISOString()
    };
    const offlineCache = await createOfflineCache(updatedTrip, updatedTrip.itineraryItems);
    const meetingNotification = createMeetingDelayNotification(updatedPlan);
    await get().repository.saveTrip(updatedTrip);
    await get().repository.saveReroutePlan(updatedPlan);
    if (meetingNotification) {
      await get().repository.saveNotification(meetingNotification);
    }
    await get().repository.saveOfflineCache(offlineCache);
    set((state) => ({
      trips: state.trips.map((item) => (item.id === updatedTrip.id ? updatedTrip : item)),
      reroutePlans: state.reroutePlans.map((item) => (item.id === updatedPlan.id ? updatedPlan : item)),
      notifications: meetingNotification
        ? [...state.notifications.filter((item) => item.id !== meetingNotification.id), meetingNotification]
        : state.notifications,
      offlineCaches: [...state.offlineCaches.filter((cache) => cache.id !== offlineCache.id), offlineCache]
    }));
  },
  markRerouteGroupArrived: async (planId, groupId) => {
    const plan = get().reroutePlans.find((item) => item.id === planId);
    if (!plan?.groupPlan) return;
    const updatedPlan: ReroutePlan = {
      ...plan,
      groupPlan: {
        ...plan.groupPlan,
        groups: plan.groupPlan.groups.map((group) => (group.id === groupId ? { ...group, arrivalStatus: "arrived" } : group))
      }
    };
    await get().repository.saveReroutePlan(updatedPlan);
    const resolvedNotification = createResolvedMeetingDelayNotification(updatedPlan);
    if (resolvedNotification) {
      await get().repository.saveNotification(resolvedNotification);
    }
    set((state) => ({
      reroutePlans: state.reroutePlans.map((item) => (item.id === updatedPlan.id ? updatedPlan : item)),
      notifications: resolvedNotification
        ? [...state.notifications.filter((item) => item.id !== resolvedNotification.id), resolvedNotification]
        : state.notifications
    }));
  },
  saveNotification: async (notification) => {
    await get().repository.saveNotification(notification);
    set((state) => ({
      notifications: [...state.notifications.filter((item) => item.id !== notification.id), notification]
    }));
  },
  saveOfflineCache: async (cache) => {
    await get().repository.saveOfflineCache(cache);
    set((state) => ({
      offlineCaches: [...state.offlineCaches.filter((item) => item.id !== cache.id), cache]
    }));
  },
  savePreferenceInsight: async (insight) => {
    const trip = get().trips.find((item) => item.id === insight.tripId);
    if (trip && !trip.personalizationEnabled) {
      return;
    }
    await get().repository.savePreferenceInsight(insight);
    set((state) => ({
      preferenceInsights: [...state.preferenceInsights.filter((item) => item.id !== insight.id), insight]
    }));
  },
  saveFeedback: async (feedback) => {
    await get().repository.saveFeedback(feedback);
    set((state) => ({
      feedback: [...state.feedback.filter((item) => item.id !== feedback.id), feedback]
    }));
  },
  updateTripPersonalization: async (tripId, enabled) => {
    const trip = get().trips.find((item) => item.id === tripId);
    if (!trip) return;
    const updatedTrip: Trip = {
      ...trip,
      personalizationEnabled: enabled,
      updatedAt: new Date().toISOString()
    };
    await get().repository.saveTrip(updatedTrip);
    if (!enabled) {
      await get().repository.clearPreferenceInsights(tripId);
    }
    set((state) => ({
      trips: state.trips.map((item) => (item.id === tripId ? updatedTrip : item)),
      preferenceInsights: enabled ? state.preferenceInsights : state.preferenceInsights.filter((insight) => insight.tripId !== tripId)
    }));
  },
  clearPreferenceInsights: async (tripId) => {
    await get().repository.clearPreferenceInsights(tripId);
    set((state) => ({
      preferenceInsights: state.preferenceInsights.filter((insight) => insight.tripId !== tripId)
    }));
  },
  deleteTrip: async (tripId) => {
    await get().repository.deleteTrip(tripId);
    set((state) => ({
      trips: state.trips.filter((trip) => trip.id !== tripId),
      snapshots: state.snapshots.filter((snapshot) => snapshot.tripId !== tripId),
      reroutePlans: state.reroutePlans.filter((plan) => plan.tripId !== tripId),
      offlineCaches: state.offlineCaches.filter((cache) => cache.tripId !== tripId),
      preferenceInsights: state.preferenceInsights.filter((insight) => insight.tripId !== tripId),
      notifications: state.notifications.filter((notification) => notification.tripId !== tripId),
      feedback: state.feedback.filter((item) => item.tripId !== tripId)
    }));
  },
  deleteFamilyMember: async (memberId) => {
    const validation = validateMemberDeletion(get().members, memberId);
    if (!validation.valid) {
      return;
    }
    await get().repository.deleteFamilyMember(memberId);
    set((state) => ({
      members: state.members.filter((member) => member.id !== memberId)
    }));
  }
}));

function assertNoPlanningConflicts(trip: Trip, items: Trip["itineraryItems"]): void {
  const conflicts = detectPlanningConflicts({
    items,
    members: trip.members,
    returnTransport: trip.transportSegments.at(-1)
  });
  if (conflicts.length === 0) return;
  throw new Error(`行程存在冲突，不能确认保存：${conflicts.map((conflict) => conflict.message).join("；")}`);
}

function assertTripCanGenerate(trip: Trip): void {
  const validation = validateTripForGeneration(trip);
  if (validation.canGenerate) return;
  throw new Error(`旅行草稿仍有待确认数据，不能确认行程：${validation.pendingPlaceIds.join("、") || validation.errors.join("；")}`);
}

function mergeRerouteItems(items: Trip["itineraryItems"], plan: ReroutePlan): Trip["itineraryItems"] {
  const oldItemIds = new Set(plan.oldItems.map((item) => item.id));
  const newItemIds = new Set(plan.newItems.map((item) => item.id));
  return [...items.filter((item) => !oldItemIds.has(item.id) && !newItemIds.has(item.id)), ...plan.newItems].sort(
    (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
  );
}

function createMeetingDelayNotification(plan: ReroutePlan): Notification | undefined {
  if (!plan.groupPlan?.reminderAt || !hasPendingArrival(plan)) return undefined;
  return {
    id: `notification-${plan.id}-meeting-delay`,
    tripId: plan.tripId,
    type: "meetingDelay",
    scheduledAt: plan.groupPlan.reminderAt,
    channel: "inApp",
    status: "scheduled"
  };
}

function createResolvedMeetingDelayNotification(plan: ReroutePlan): Notification | undefined {
  if (!plan.groupPlan?.reminderAt || hasPendingArrival(plan)) return undefined;
  return {
    id: `notification-${plan.id}-meeting-delay`,
    tripId: plan.tripId,
    type: "meetingDelay",
    scheduledAt: plan.groupPlan.reminderAt,
    channel: "inApp",
    status: "read"
  };
}

function hasPendingArrival(plan: ReroutePlan): boolean {
  return Boolean(plan.groupPlan?.groups.some((group) => group.arrivalStatus === "pending"));
}
