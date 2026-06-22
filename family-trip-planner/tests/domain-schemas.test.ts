import { describe, expect, it } from "vitest";
import { SAMPLE_MEMBERS, SAMPLE_TRIP } from "@/domain/fixtures";
import {
  feedbackSchema,
  familyMemberSchema,
  notificationSchema,
  offlineCacheSchema,
  itineraryItemSchema,
  placeCandidateSchema,
  preferenceInsightSchema,
  restaurantCandidateSchema,
  reroutePlanSchema,
  tripMemberSnapshotSchema,
  tripSchema,
  userAccountSchema
} from "@/domain/schemas";

describe("domain schemas", () => {
  it("accepts the sample trip", () => {
    expect(() => tripSchema.parse(SAMPLE_TRIP)).not.toThrow();
  });

  it("requires minors to have guardian relation", () => {
    const minor = {
      ...SAMPLE_MEMBERS[2],
      guardianRelation: undefined
    };

    const result = familyMemberSchema.safeParse(minor);

    expect(result.success).toBe(false);
  });

  it("rejects mismatched adult status", () => {
    const adultMarkedAsChild = {
      ...SAMPLE_MEMBERS[0],
      isAdult: false
    };

    const result = familyMemberSchema.safeParse(adultMarkedAsChild);

    expect(result.success).toBe(false);
  });

  it("covers the phase 1 persisted entity schemas", () => {
    expect(() =>
      userAccountSchema.parse({
        id: "user-demo",
        wechatOpenId: "openid-demo",
        status: "active",
        createdAt: "2026-06-16T00:00:00+08:00",
        updatedAt: "2026-06-16T00:00:00+08:00"
      })
    ).not.toThrow();
    expect(() =>
      tripMemberSnapshotSchema.parse({
        tripId: SAMPLE_TRIP.id,
        sourceMemberId: SAMPLE_MEMBERS[0]?.id,
        snapshotData: SAMPLE_MEMBERS[0]
      })
    ).not.toThrow();
    expect(() =>
      reroutePlanSchema.parse({
        id: "reroute-demo",
        tripId: SAMPLE_TRIP.id,
        triggerType: "fatigue",
        oldItems: [],
        newItems: [],
        diff: { removedItemIds: [], addedItemIds: [] },
        status: "draft"
      })
    ).not.toThrow();
    expect(() =>
      preferenceInsightSchema.parse({
        id: "insight-demo",
        tripId: SAMPLE_TRIP.id,
        labels: ["偏休闲"],
        evidence: ["选择休闲节奏"],
        status: "pendingReview",
        expiresAt: "2027-06-16T00:00:00+08:00"
      })
    ).not.toThrow();
    expect(() =>
      notificationSchema.parse({
        id: "notification-demo",
        tripId: SAMPLE_TRIP.id,
        type: "rain",
        scheduledAt: "2026-08-01T09:00:00+08:00",
        channel: "inApp",
        status: "scheduled"
      })
    ).not.toThrow();
    expect(() =>
      offlineCacheSchema.parse({
        id: "cache-demo",
        tripId: SAMPLE_TRIP.id,
        version: 1,
        status: "pending"
      })
    ).not.toThrow();
    expect(() =>
      feedbackSchema.parse({
        id: "feedback-demo",
        tripId: SAMPLE_TRIP.id,
        rerouteFeedback: []
      })
    ).not.toThrow();
  });

  it("validates newly added field boundaries", () => {
    expect(() =>
      placeCandidateSchema.parse({
        id: "place-valid",
        citySegmentId: "city-demo",
        name: "有效地点",
        priority: "must",
        location: { latitude: 30.67, longitude: 104.06 },
        source: "custom",
        confirmationStatus: "confirmed"
      })
    ).not.toThrow();
    expect(
      placeCandidateSchema.safeParse({
        id: "place-invalid",
        citySegmentId: "city-demo",
        name: "无效地点",
        priority: "must",
        location: { latitude: 120, longitude: 104.06 },
        source: "custom",
        confirmationStatus: "confirmed"
      }).success
    ).toBe(false);
    expect(() =>
      restaurantCandidateSchema.parse({
        id: "restaurant-valid",
        citySegmentId: "city-demo",
        name: "有效餐厅",
        priority: "wantEat",
        rating: 4.6,
        childFriendlyStatus: "confirmed",
        waitTime: 30,
        budgetImpact: 200
      })
    ).not.toThrow();
    expect(() =>
      itineraryItemSchema.parse({
        id: "item-valid",
        tripId: SAMPLE_TRIP.id,
        date: "2026-08-01",
        startAt: "2026-08-01T09:00:00+08:00",
        endAt: "2026-08-01T10:00:00+08:00",
        type: "place",
        placeRef: "place-valid",
        transport: { mode: "taxi", durationMinutes: 20 },
        status: "notStarted",
        staminaLoad: 60
      })
    ).not.toThrow();
  });
});
