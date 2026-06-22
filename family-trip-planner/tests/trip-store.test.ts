import { beforeEach, describe, expect, it } from "vitest";
import { SAMPLE_MEMBERS } from "@/domain/fixtures";
import { createFamilyMember } from "@/domain/memberRules";
import { SAMPLE_TRIP } from "@/domain/fixtures";
import { createTripMemberSnapshots } from "@/domain/tripValidation";
import { buildInitialItinerary } from "@/domain/planning/itineraryBuilder";
import { createMemoryStorage, LocalRepository } from "@/services/storage/localRepository";
import { useTripStore } from "@/store/tripStore";
import type { ItineraryItem, PreferenceInsight, ReroutePlan, TransportSegment, Trip } from "@/domain/types";

describe("trip store member deletion guard", () => {
  beforeEach(() => {
    useTripStore.setState({
      repository: new LocalRepository(createMemoryStorage()),
      trips: [],
      members: [],
      snapshots: [],
      preferenceInsights: [],
      reroutePlans: [],
      notifications: [],
      offlineCaches: [],
      feedback: []
    });
  });

  it("does not bypass child-with-adult deletion rules", async () => {
    const adult = { ...SAMPLE_MEMBERS[0]!, id: "adult-owner", ownerId: "user-demo" };
    const child = createFamilyMember({
      ownerId: "user-demo",
      name: "Son",
      relationship: "son",
      age: 11,
      guardianRelation: "parents"
    });
    useTripStore.setState({ members: [adult, child] });

    await useTripStore.getState().deleteFamilyMember(adult.id);

    expect(useTripStore.getState().members).toHaveLength(2);
  });

  it("saves trip drafts with member snapshots", async () => {
    const repository = new LocalRepository(createMemoryStorage());
    const trip = { ...SAMPLE_TRIP, id: "trip-store-draft", members: [SAMPLE_MEMBERS[0]!, SAMPLE_MEMBERS[2]!] };
    const snapshots = createTripMemberSnapshots(trip);
    useTripStore.setState({ repository });

    await useTripStore.getState().saveTripDraft(trip, snapshots);

    expect(useTripStore.getState().trips).toHaveLength(1);
    expect(useTripStore.getState().snapshots).toHaveLength(2);
    await expect(repository.listTrips(trip.ownerId)).resolves.toHaveLength(1);
    await expect(repository.listTripMemberSnapshots(trip.id)).resolves.toHaveLength(2);
  });

  it("deletes a trip and related store records while preserving family members", async () => {
    const repository = new LocalRepository(createMemoryStorage());
    const trip = { ...SAMPLE_TRIP, id: "trip-store-delete" };
    const member = { ...SAMPLE_MEMBERS[0]!, ownerId: trip.ownerId };
    const snapshot = createTripMemberSnapshots(trip)[0]!;
    const plan: ReroutePlan = {
      id: "reroute-delete",
      tripId: trip.id,
      triggerType: "fatigue",
      oldItems: [],
      newItems: [],
      diff: { removedItemIds: [], addedItemIds: [] },
      status: "draft"
    };
    const insight: PreferenceInsight = {
      id: "insight-delete",
      tripId: trip.id,
      labels: ["leisure-first"],
      evidence: ["owner-confirmed"],
      status: "confirmed",
      expiresAt: "2027-06-16T00:00:00+08:00"
    };
    const notification = {
      id: "notification-delete",
      tripId: trip.id,
      type: "offlineCache" as const,
      scheduledAt: "2026-08-01T09:00:00+08:00",
      channel: "inApp" as const,
      status: "scheduled" as const
    };
    const cache = {
      id: "cache-delete",
      tripId: trip.id,
      version: 1,
      status: "ready" as const
    };
    const feedback = {
      id: "feedback-delete",
      tripId: trip.id,
      disputeCount: 0,
      rerouteFeedback: []
    };
    await repository.saveFamilyMember(member);
    await repository.saveTrip(trip);
    await repository.saveTripMemberSnapshots([snapshot]);
    await repository.saveReroutePlan(plan);
    await repository.savePreferenceInsight(insight);
    await repository.saveNotification(notification);
    await repository.saveOfflineCache(cache);
    await repository.saveFeedback(feedback);
    useTripStore.setState({
      repository,
      trips: [trip],
      members: [member],
      snapshots: [snapshot],
      reroutePlans: [plan],
      preferenceInsights: [insight],
      notifications: [notification],
      offlineCaches: [cache],
      feedback: [feedback]
    });

    await useTripStore.getState().deleteTrip(trip.id);

    expect(useTripStore.getState().trips).toHaveLength(0);
    expect(useTripStore.getState().members).toEqual([member]);
    expect(useTripStore.getState().snapshots).toHaveLength(0);
    expect(useTripStore.getState().reroutePlans).toHaveLength(0);
    expect(useTripStore.getState().preferenceInsights).toHaveLength(0);
    expect(useTripStore.getState().notifications).toHaveLength(0);
    expect(useTripStore.getState().offlineCaches).toHaveLength(0);
    expect(useTripStore.getState().feedback).toHaveLength(0);
    await expect(repository.listTrips(trip.ownerId)).resolves.toHaveLength(0);
    await expect(repository.listFamilyMembers(trip.ownerId)).resolves.toEqual([member]);
    await expect(repository.listTripMemberSnapshots(trip.id)).resolves.toHaveLength(0);
    await expect(repository.listReroutePlans(trip.id)).resolves.toHaveLength(0);
    await expect(repository.listPreferenceInsights(trip.id)).resolves.toHaveLength(0);
    await expect(repository.listNotifications(trip.id)).resolves.toHaveLength(0);
    await expect(repository.listOfflineCaches(trip.id)).resolves.toHaveLength(0);
    await expect(repository.listFeedback(trip.id)).resolves.toHaveLength(0);
  });

  it("confirms deterministic itinerary items", async () => {
    const repository = new LocalRepository(createMemoryStorage());
    const trip = makeGenerationReadyTrip({
      ...SAMPLE_TRIP,
      id: "trip-confirm-itinerary",
      citySegments: [
        {
          ...SAMPLE_TRIP.citySegments[0]!,
          placeCandidates: [
            {
              ...SAMPLE_TRIP.citySegments[0]!.placeCandidates[0]!,
              location: { latitude: 30.73, longitude: 104.14 },
              openingHours: "07:30-18:00",
              confirmationStatus: "confirmed" as const
            }
          ]
        }
      ]
    });
    await repository.saveTrip(trip);
    useTripStore.setState({ repository, trips: [trip] });
    const result = buildInitialItinerary(trip);

    await useTripStore.getState().confirmItinerary(trip.id, result.items);

    expect(useTripStore.getState().trips[0]?.status).toBe("planned");
    expect(useTripStore.getState().trips[0]?.itineraryItems.length).toBeGreaterThan(0);
    expect(useTripStore.getState().offlineCaches[0]?.status).toBe("ready");
    await expect(repository.listTrips(trip.ownerId)).resolves.toEqual([
      expect.objectContaining({ status: "planned", itineraryItems: expect.any(Array) })
    ]);
    await expect(repository.listOfflineCaches(trip.id)).resolves.toEqual([expect.objectContaining({ status: "ready" })]);
  });

  it("rejects itinerary confirmation when candidate places still need confirmation", async () => {
    const repository = new LocalRepository(createMemoryStorage());
    const trip = {
      ...SAMPLE_TRIP,
      id: "trip-pending-place-confirm",
      citySegments: [
        {
          ...SAMPLE_TRIP.citySegments[0]!,
          placeCandidates: [
            {
              ...SAMPLE_TRIP.citySegments[0]!.placeCandidates[0]!,
              id: "place-pending",
              location: undefined,
              openingHours: undefined,
              confirmationStatus: "needsConfirmation" as const
            }
          ]
        }
      ],
      itineraryItems: []
    };
    await repository.saveTrip(trip);
    useTripStore.setState({ repository, trips: [trip], offlineCaches: [] });

    await expect(useTripStore.getState().confirmItinerary(trip.id, [])).rejects.toThrow("待确认数据");

    expect(useTripStore.getState().trips[0]?.status).toBe(trip.status);
    await expect(repository.listTrips(trip.ownerId)).resolves.toEqual([expect.objectContaining({ status: trip.status, itineraryItems: [] })]);
    await expect(repository.listOfflineCaches(trip.id)).resolves.toHaveLength(0);
  });

  it("rejects conflicting itinerary confirmation before saving", async () => {
    const repository = new LocalRepository(createMemoryStorage());
    const trip = makeGenerationReadyTrip({ ...SAMPLE_TRIP, id: "trip-conflict-itinerary", status: "draft" as const, itineraryItems: [] });
    const baseItem = buildInitialItinerary(SAMPLE_TRIP).items[0]!;
    const conflictingItems: ItineraryItem[] = [
      {
        ...baseItem,
        id: "conflict-a",
        tripId: trip.id,
        date: "2026-08-01",
        startAt: "2026-08-01T09:00:00+08:00",
        endAt: "2026-08-01T11:00:00+08:00"
      },
      {
        ...baseItem,
        id: "conflict-b",
        tripId: trip.id,
        date: "2026-08-01",
        startAt: "2026-08-01T10:30:00+08:00",
        endAt: "2026-08-01T12:00:00+08:00"
      }
    ];
    await repository.saveTrip(trip);
    useTripStore.setState({ repository, trips: [trip], offlineCaches: [] });

    await expect(useTripStore.getState().confirmItinerary(trip.id, conflictingItems)).rejects.toThrow("行程存在冲突");

    expect(useTripStore.getState().trips[0]?.status).toBe("draft");
    expect(useTripStore.getState().trips[0]?.itineraryItems).toHaveLength(0);
    await expect(repository.listTrips(trip.ownerId)).resolves.toEqual([expect.objectContaining({ status: "draft", itineraryItems: [] })]);
    await expect(repository.listOfflineCaches(trip.id)).resolves.toHaveLength(0);
  });

  it("updates itinerary item status without replacing the whole trip", async () => {
    const repository = new LocalRepository(createMemoryStorage());
    const trip = {
      ...SAMPLE_TRIP,
      id: "trip-status",
      itineraryItems: [{ ...buildInitialItinerary(SAMPLE_TRIP).items[0]!, id: "item-status" }]
    };
    await repository.saveTrip(trip);
    useTripStore.setState({ repository, trips: [trip] });

    await useTripStore.getState().updateItineraryItemStatus(trip.id, "item-status", "inProgress");

    expect(useTripStore.getState().trips[0]?.status).toBe("active");
    expect(useTripStore.getState().trips[0]?.itineraryItems[0]?.status).toBe("inProgress");
  });

  it("persists preference insight review status", async () => {
    const repository = new LocalRepository(createMemoryStorage());
    const insight: PreferenceInsight = {
      id: "pref-trip",
      tripId: SAMPLE_TRIP.id,
      labels: ["leisure-first"],
      evidence: ["owner-confirmed"],
      status: "pendingReview",
      expiresAt: "2027-06-16T00:00:00+08:00"
    };
    useTripStore.setState({ repository, preferenceInsights: [] });

    await useTripStore.getState().savePreferenceInsight(insight);
    await useTripStore.getState().savePreferenceInsight({ ...insight, status: "deleted" });

    expect(useTripStore.getState().preferenceInsights[0]?.status).toBe("deleted");
    await expect(repository.listPreferenceInsights(SAMPLE_TRIP.id)).resolves.toEqual([
      expect.objectContaining({ id: "pref-trip", status: "deleted" })
    ]);
  });

  it("saves queue reroute plans in repository and store", async () => {
    const repository = new LocalRepository(createMemoryStorage());
    const plan: ReroutePlan = {
      id: "reroute-store",
      tripId: SAMPLE_TRIP.id,
      triggerType: "queueTooLong",
      oldItems: [],
      newItems: [],
      diff: { removedItemIds: ["lunch-1"], addedItemIds: ["lunch-1-replace-alt"] },
      status: "draft"
    };
    useTripStore.setState({ repository, reroutePlans: [] });

    await useTripStore.getState().saveReroutePlan(plan);

    expect(useTripStore.getState().reroutePlans).toEqual([plan]);
    await expect(repository.listReroutePlans(SAMPLE_TRIP.id)).resolves.toEqual([plan]);
  });

  it("confirms reroute plans and applies new itinerary items", async () => {
    const repository = new LocalRepository(createMemoryStorage());
    const oldItem = { ...buildInitialItinerary(SAMPLE_TRIP).items[0]!, id: "old-reroute-item" };
    const newItem = { ...oldItem, id: "new-reroute-item", type: "rest" as const, staminaLoad: 0 };
    const trip = { ...SAMPLE_TRIP, id: "trip-reroute-confirm", status: "active" as const, itineraryItems: [oldItem] };
    const plan: ReroutePlan = {
      id: "reroute-confirm",
      tripId: trip.id,
      triggerType: "fatigue",
      oldItems: [oldItem],
      newItems: [newItem],
      diff: { removedItemIds: [oldItem.id], addedItemIds: [newItem.id] },
      groupPlan: {
        groups: [
          {
            id: "group-rest",
            name: "rest-group",
            memberIds: ["member-owner"],
            routeSummary: "return to hotel for rest",
            meetingPoint: "閰掑簵澶у爞",
            meetingTime: "2026-08-01T15:00:00+08:00",
            arrivalStatus: "pending"
          }
        ],
        meetingPoint: "閰掑簵澶у爞",
        meetingTime: "2026-08-01T15:00:00+08:00",
        ownerConfirmed: false,
        reminderAt: "2026-08-01T15:15:00+08:00"
      },
      status: "draft"
    };
    await repository.saveTrip(trip);
    await repository.saveReroutePlan(plan);
    useTripStore.setState({ repository, trips: [trip], reroutePlans: [plan], offlineCaches: [] });

    await useTripStore.getState().confirmReroutePlan(plan.id);

    expect(useTripStore.getState().trips[0]?.itineraryItems.map((item) => item.id)).toEqual([newItem.id]);
    expect(useTripStore.getState().reroutePlans[0]?.status).toBe("confirmed");
    expect(useTripStore.getState().reroutePlans[0]?.groupPlan?.ownerConfirmed).toBe(true);
    expect(useTripStore.getState().offlineCaches[0]?.status).toBe("ready");
    await expect(repository.listReroutePlans(trip.id)).resolves.toEqual([expect.objectContaining({ status: "confirmed" })]);
    await expect(repository.listNotifications(trip.id)).resolves.toEqual([
      expect.objectContaining({ type: "meetingDelay", scheduledAt: "2026-08-01T15:15:00+08:00", status: "scheduled" })
    ]);

    await useTripStore.getState().markRerouteGroupArrived(plan.id, "group-rest");

    expect(useTripStore.getState().reroutePlans[0]?.groupPlan?.groups[0]?.arrivalStatus).toBe("arrived");
    await expect(repository.listNotifications(trip.id)).resolves.toEqual([
      expect.objectContaining({ type: "meetingDelay", status: "read" })
    ]);
  });

  it("rejects conflicting reroute confirmation before saving", async () => {
    const repository = new LocalRepository(createMemoryStorage());
    const baseItem = buildInitialItinerary(SAMPLE_TRIP).items[0]!;
    const conflictA: ItineraryItem = {
      ...baseItem,
      id: "reroute-conflict-a",
      tripId: "trip-reroute-conflict",
      date: "2026-08-01",
      startAt: "2026-08-01T09:00:00+08:00",
      endAt: "2026-08-01T11:00:00+08:00"
    };
    const conflictB: ItineraryItem = {
      ...baseItem,
      id: "reroute-conflict-b",
      tripId: "trip-reroute-conflict",
      date: "2026-08-01",
      startAt: "2026-08-01T10:30:00+08:00",
      endAt: "2026-08-01T12:00:00+08:00"
    };
    const trip = { ...SAMPLE_TRIP, id: "trip-reroute-conflict", status: "active" as const, itineraryItems: [] };
    const plan: ReroutePlan = {
      id: "reroute-conflict",
      tripId: trip.id,
      triggerType: "fatigue",
      oldItems: [],
      newItems: [conflictA, conflictB],
      diff: { removedItemIds: [], addedItemIds: [conflictA.id, conflictB.id] },
      status: "draft"
    };
    await repository.saveTrip(trip);
    await repository.saveReroutePlan(plan);
    useTripStore.setState({ repository, trips: [trip], reroutePlans: [plan], offlineCaches: [] });

    await expect(useTripStore.getState().confirmReroutePlan(plan.id)).rejects.toThrow("行程存在冲突");

    expect(useTripStore.getState().trips[0]?.itineraryItems).toHaveLength(0);
    expect(useTripStore.getState().reroutePlans[0]?.status).toBe("draft");
    await expect(repository.listTrips(trip.ownerId)).resolves.toEqual([expect.objectContaining({ id: trip.id, itineraryItems: [] })]);
    await expect(repository.listReroutePlans(trip.id)).resolves.toEqual([expect.objectContaining({ status: "draft" })]);
    await expect(repository.listOfflineCaches(trip.id)).resolves.toHaveLength(0);
  });

  it("does not schedule meeting delay reminder when all groups already arrived", async () => {
    const repository = new LocalRepository(createMemoryStorage());
    const oldItem = { ...buildInitialItinerary(SAMPLE_TRIP).items[0]!, id: "old-arrived-item" };
    const newItem = { ...oldItem, id: "new-arrived-item", type: "rest" as const, staminaLoad: 0 };
    const trip = { ...SAMPLE_TRIP, id: "trip-reroute-arrived", status: "active" as const, itineraryItems: [oldItem] };
    const plan: ReroutePlan = {
      id: "reroute-arrived",
      tripId: trip.id,
      triggerType: "fatigue",
      oldItems: [oldItem],
      newItems: [newItem],
      diff: { removedItemIds: [oldItem.id], addedItemIds: [newItem.id] },
      groupPlan: {
        groups: [
          {
            id: "group-rest",
            name: "rest-group",
            memberIds: ["member-owner"],
            routeSummary: "return to hotel for rest",
            meetingPoint: "閰掑簵澶у爞",
            meetingTime: "2026-08-01T15:00:00+08:00",
            arrivalStatus: "arrived"
          }
        ],
        meetingPoint: "閰掑簵澶у爞",
        meetingTime: "2026-08-01T15:00:00+08:00",
        ownerConfirmed: false,
        reminderAt: "2026-08-01T15:15:00+08:00"
      },
      status: "draft"
    };
    await repository.saveTrip(trip);
    await repository.saveReroutePlan(plan);
    useTripStore.setState({ repository, trips: [trip], reroutePlans: [plan], offlineCaches: [] });

    await useTripStore.getState().confirmReroutePlan(plan.id);

    await expect(repository.listNotifications(trip.id)).resolves.toHaveLength(0);
  });

  it("clears preference insight history", async () => {
    const repository = new LocalRepository(createMemoryStorage());
    const insight: PreferenceInsight = {
      id: "pref-clear",
      tripId: SAMPLE_TRIP.id,
      labels: ["leisure-first"],
      evidence: ["owner-confirmed"],
      status: "confirmed",
      expiresAt: "2027-06-16T00:00:00+08:00"
    };
    await repository.savePreferenceInsight(insight);
    useTripStore.setState({ repository, preferenceInsights: [insight] });

    await useTripStore.getState().clearPreferenceInsights(SAMPLE_TRIP.id);

    expect(useTripStore.getState().preferenceInsights).toHaveLength(0);
    await expect(repository.listPreferenceInsights(SAMPLE_TRIP.id)).resolves.toHaveLength(0);
  });

  it("saves retrospective feedback in repository and store", async () => {
    const repository = new LocalRepository(createMemoryStorage());
    const feedback = {
      id: "feedback-store",
      tripId: SAMPLE_TRIP.id,
      disputeCount: 0,
      directAcceptRateSignal: true,
      rerouteFeedback: []
    };
    useTripStore.setState({ repository, feedback: [] });

    await useTripStore.getState().saveFeedback(feedback);

    expect(useTripStore.getState().feedback).toEqual([feedback]);
    await expect(repository.listFeedback(SAMPLE_TRIP.id)).resolves.toEqual([feedback]);
  });

  it("turns off personalization and clears preference history", async () => {
    const repository = new LocalRepository(createMemoryStorage());
    const trip = { ...SAMPLE_TRIP, id: "trip-privacy", personalizationEnabled: true };
    const insight: PreferenceInsight = {
      id: "pref-privacy",
      tripId: trip.id,
      labels: ["leisure-first"],
      evidence: ["owner-confirmed"],
      status: "confirmed",
      expiresAt: "2027-06-16T00:00:00+08:00"
    };
    await repository.saveTrip(trip);
    await repository.savePreferenceInsight(insight);
    useTripStore.setState({ repository, trips: [trip], preferenceInsights: [insight] });

    await useTripStore.getState().updateTripPersonalization(trip.id, false);

    expect(useTripStore.getState().trips[0]?.personalizationEnabled).toBe(false);
    expect(useTripStore.getState().preferenceInsights).toHaveLength(0);
    await expect(repository.listPreferenceInsights(trip.id)).resolves.toHaveLength(0);
  });

});

function makeGenerationReadyTrip(trip: Trip): Trip {
  return {
    ...trip,
    citySegments: trip.citySegments.map((city) => ({
      ...city,
      placeCandidates: city.placeCandidates.map((place) => ({
        ...place,
        location: place.location ?? { latitude: 30.67, longitude: 104.06 },
        openingHours: place.openingHours ?? "09:00-18:00",
        confirmationStatus: "confirmed"
      }))
    })),
    transportSegments: createRequiredTransportSegments(trip)
  };
}

function createRequiredTransportSegments(trip: Trip): TransportSegment[] {
  const requiredCount = trip.citySegments.length + 1;
  return Array.from({ length: requiredCount }, (_, index) => ({
    id: `transport-ready-${trip.id}-${index}`,
    tripId: trip.id,
    type: "flight",
    from: index === 0 ? "Shanghai" : trip.citySegments[Math.max(0, index - 1)]?.cityName ?? "City",
    to: index === requiredCount - 1 ? "Shanghai" : trip.citySegments[index]?.cityName ?? "City",
    departureAt: `2026-08-${String(index + 1).padStart(2, "0")}T08:00:00+08:00`,
    arrivalAt: `2026-08-${String(index + 1).padStart(2, "0")}T11:00:00+08:00`,
    bufferRule: "test transport buffer"
  }));
}
