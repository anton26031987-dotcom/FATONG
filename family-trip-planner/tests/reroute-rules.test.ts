import { describe, expect, it } from "vitest";
import { SAMPLE_MEMBERS, SAMPLE_TRIP } from "@/domain/fixtures";
import { createFatigueReroutePlan } from "@/domain/reroute/fatigueStrategy";
import { buildSafeFatigueGroupPlan, validateGroupSafety } from "@/domain/reroute/groupSafety";
import { useRerouteStore, MAX_DAILY_REROUTE_ATTEMPTS } from "@/store/rerouteStore";
import { createItem, createPlace } from "./planning-test-factories";
import type { FamilyMember, ItineraryItem, Trip } from "@/domain/types";

describe("fatigue reroute rules", () => {
  it("prioritizes low stamina items, safe grouping, then hotel fallback", () => {
    const trip = createFatigueTrip();
    const draft = createFatigueReroutePlan({
      trip,
      fatigueMemberId: "member-owner",
      currentItemId: "item-high-must",
      currentLocation: { latitude: 30.67, longitude: 104.06 },
      now: "2026-08-01T10:00:00+08:00"
    });

    expect(draft.prioritySteps[0]).toBe("优先附近低体力项目");
    expect(draft.plan.diff.removedItemIds).toContain("item-high-must");
    expect(draft.plan.newItems[1]?.id).toBe("item-low-near");
    expect(draft.plan.diff.addedItemIds.some((id) => id.includes("carry-2026-08-02"))).toBe(true);
    expect(draft.plan.groupPlan?.groups).toHaveLength(2);
    expect(draft.plan.groupPlan?.reminderAt).toBeTruthy();
  });

  it("rejects live fatigue reroute without a current location", () => {
    expect(() =>
      createFatigueReroutePlan({
        trip: createFatigueTrip(),
        fatigueMemberId: "member-owner",
        currentItemId: "item-high-must",
        now: "2026-08-01T10:00:00+08:00"
      })
    ).toThrow("缺少当前位置");
  });

  it("rejects groups where a child has no adult and skips splitting with one adult", () => {
    const childOnly = validateGroupSafety(
      [
        {
          id: "child",
          name: "孩子组",
          memberIds: ["member-son"],
          routeSummary: "bad",
          meetingPoint: "酒店",
          meetingTime: "2026-08-01T15:00:00+08:00",
          arrivalStatus: "pending"
        }
      ],
      SAMPLE_MEMBERS
    );
    const oneAdultTrip = { ...SAMPLE_TRIP, members: [SAMPLE_MEMBERS[0]!, SAMPLE_MEMBERS[2]!] };

    expect(childOnly.valid).toBe(false);
    expect(buildSafeFatigueGroupPlan({ trip: oneAdultTrip, fatigueMemberId: "member-owner", anchorTime: "2026-08-01T13:00:00+08:00" })).toBeUndefined();
  });

  it("stops AI reroute attempts after hydrating the persisted daily limit", () => {
    useRerouteStore.setState({ attemptCounts: {}, draft: undefined });

    useRerouteStore.getState().hydrateAttemptCounts(
      Array.from({ length: MAX_DAILY_REROUTE_ATTEMPTS }, (_, index) => ({
        id: `attempt-${index}`,
        tripId: "trip",
        triggerType: "fatigue" as const,
        attemptDate: "2026-08-01",
        attemptedAt: `2026-08-01T10:${String(index).padStart(2, "0")}:00+08:00`,
        countsTowardDailyLimit: true,
        oldItems: [],
        newItems: [],
        diff: { removedItemIds: [], addedItemIds: [] },
        status: "rejected" as const
      }))
    );

    expect(useRerouteStore.getState().getAttemptCount("trip", "2026-08-01")).toBe(20);
    expect(useRerouteStore.getState().canUseAiReroute("trip", "2026-08-01")).toBe(false);
  });

  it("removes optional before want when a cancelled must place needs room later", () => {
    const must = { ...createPlace("must", 180), priority: "must" as const };
    const optional = { ...createPlace("optional", 180), priority: "optional" as const };
    const want = { ...createPlace("want", 60), priority: "want" as const };
    const trip: Trip = {
      ...SAMPLE_TRIP,
      id: "trip-carryover",
      startDate: "2026-08-01",
      endDate: "2026-08-02",
      citySegments: [{ ...SAMPLE_TRIP.citySegments[0]!, placeCandidates: [must, optional, want] }],
      itineraryItems: [
        { ...createItem("must-current", "2026-08-01", "14:00", "17:00", 180), placeRef: must.id, status: "inProgress" },
        { ...createItem("want-next", "2026-08-02", "09:00", "10:00", 60), placeRef: want.id },
        { ...createItem("optional-next", "2026-08-02", "16:00", "20:00", 240), placeRef: optional.id }
      ]
    };

    const draft = createFatigueReroutePlan({
      trip,
      fatigueMemberId: "member-owner",
      currentItemId: "must-current",
      currentLocation: { latitude: 30.67, longitude: 104.06 },
      now: "2026-08-01T14:00:00+08:00"
    });

    expect(draft.plan.diff.removedItemIds).toContain("optional-next");
    expect(draft.plan.diff.removedItemIds).not.toContain("want-next");
    expect(draft.plan.diff.addedItemIds.some((id) => id.includes("carry-2026-08-02"))).toBe(true);
  });
});

function createFatigueTrip(): Trip {
  const highMust = { ...createPlace("place-high-must", 180), priority: "must" as const };
  const lowNear = { ...createPlace("place-low-near", 60), priority: "want" as const, location: { latitude: 30.671, longitude: 104.061 } };
  const lowFar = { ...createPlace("place-low-far", 60), priority: "want" as const, location: { latitude: 31.2, longitude: 104.8 } };
  const highWant = { ...createPlace("place-high-want", 180), priority: "want" as const };
  const items: ItineraryItem[] = [
    { ...createItem("item-high-must", "2026-08-01", "09:00", "12:00", 180), placeRef: highMust.id, status: "inProgress" },
    { ...createItem("item-low-far", "2026-08-01", "13:00", "14:00", 60), placeRef: lowFar.id },
    { ...createItem("item-low-near", "2026-08-01", "14:30", "15:30", 60), placeRef: lowNear.id },
    { ...createItem("item-high-want", "2026-08-01", "15:00", "18:00", 180), placeRef: highWant.id }
  ];
  return {
    ...SAMPLE_TRIP,
    id: "trip-fatigue",
    startDate: "2026-08-01",
    endDate: "2026-08-03",
    members: SAMPLE_MEMBERS as FamilyMember[],
    citySegments: [
      {
        ...SAMPLE_TRIP.citySegments[0]!,
        placeCandidates: [highMust, lowNear, lowFar, highWant]
      }
    ],
    itineraryItems: items
  };
}
