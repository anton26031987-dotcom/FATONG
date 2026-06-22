import { describe, expect, it } from "vitest";
import { SAMPLE_TRIP } from "@/domain/fixtures";
import { buildPreferenceInsightDraft } from "@/domain/preferences/insightEngine";
import { canGenerateAiItinerary, getActivePreferenceInsight, updatePreferenceInsightFromText } from "@/domain/preferences/insightReview";
import { withTimeout } from "@/services/ai/aiClient";
import { validateAiItinerary, validatePreferenceInsight } from "@/services/ai/guardrails";
import { mockAiClient } from "@/services/ai/mockAiClient";
import { buildPreferenceSummaryPrompt } from "@/services/ai/promptBuilders";
import { buildMinimalTripPayload } from "@/services/privacy/dataMinimizer";
import { createMemoryStorage, LocalRepository } from "@/services/storage/localRepository";
import { createItem } from "./planning-test-factories";

describe("AI guardrails and preference insights", () => {
  it("rejects AI itinerary items that violate hard planning rules", () => {
    const invalidItems = [createItem("late-ai-item", "2026-08-04", "20:30", "21:30", 60)];

    const result = validateAiItinerary(SAMPLE_TRIP, invalidItems);

    expect(result.accepted).toBe(false);
    expect(result.conflicts.map((conflict) => conflict.type)).toContain("dailyEnd");
  });

  it("rejects AI meal choices that violate dietary hard constraints", () => {
    const trip = {
      ...SAMPLE_TRIP,
      members: [
        { ...SAMPLE_TRIP.members[1]!, relationship: "wife", dislikedCuisines: ["Shanghai"], dislikedFoods: ["fatty pork"] },
        { ...SAMPLE_TRIP.members[2]!, relationship: "son", isAdult: false }
      ],
      citySegments: [
        {
          ...SAMPLE_TRIP.citySegments[0]!,
          restaurantCandidates: [
            {
              id: "restaurant-risky",
              citySegmentId: SAMPLE_TRIP.citySegments[0]!.id,
              name: "Risky Shanghai Food",
              priority: "wantEat" as const,
              cuisine: "Shanghai",
              dishes: ["fatty pork"],
              childFriendlyStatus: "notFriendly" as const
            }
          ]
        }
      ]
    };
    const items = [
      {
        ...createItem("ai-lunch", "2026-08-01", "12:00", "13:30", 0),
        type: "lunch" as const,
        restaurantRef: "restaurant-risky"
      }
    ];

    const result = validateAiItinerary(trip, items);

    expect(result.accepted).toBe(false);
    expect(result.errors.join(" ")).toContain("Risky Shanghai Food");
    expect(result.errors.join(" ")).toContain("wife");
    expect(result.errors.join(" ")).toContain("son");
  });

  it("rejects AI meal choices that reference unknown restaurants", () => {
    const items = [
      {
        ...createItem("ai-dinner", "2026-08-01", "18:00", "19:30", 0),
        type: "dinner" as const,
        restaurantRef: "restaurant-missing"
      }
    ];

    const result = validateAiItinerary(SAMPLE_TRIP, items);

    expect(result.accepted).toBe(false);
    expect(result.errors.join(" ")).toContain("restaurant-missing");
  });

  it("accepts the mock AI itinerary only after deterministic guardrails pass", async () => {
    const trip = createConfirmedTrip();

    const localResult = validateAiItinerary(trip, trip.itineraryItems);
    const response = await mockAiClient.generateInitialItinerary({ payload: buildMinimalTripPayload(trip), candidateItems: trip.itineraryItems });
    const guardrail = validateAiItinerary(trip, response.items);

    expect(response.source).toBe("mock");
    expect(localResult.accepted).toBe(true);
    expect(guardrail.accepted).toBe(true);
  });

  it("uses minimized payload at the AI client boundary", async () => {
    const trip = createConfirmedTrip();
    const payload = buildMinimalTripPayload(trip);
    const serialized = JSON.stringify(payload);

    await expect(mockAiClient.generateInitialItinerary({ payload, candidateItems: trip.itineraryItems })).resolves.toEqual(
      expect.objectContaining({ source: "mock" })
    );
    expect(Object.keys(payload).sort()).toEqual(["anonymousPreferences", "cities", "dateRange"]);
    expect(serialized).not.toContain(trip.id);
    expect(serialized).not.toContain("traveler");
    expect(serialized).not.toContain(trip.members[1]!.name);
  });

  it("creates explainable travel preference labels without psychological profiling", () => {
    const draft = buildPreferenceInsightDraft(SAMPLE_TRIP, new Date("2026-06-16T00:00:00+08:00"));
    const combinedText = [...(draft.insight?.labels ?? []), ...(draft.insight?.evidence ?? [])].join(" ");

    expect(draft.insight?.status).toBe("pendingReview");
    expect(combinedText).not.toMatch(/焦虑|抑郁|心理健康|诊断|人格/);
  });

  it("rejects forbidden preference insight wording", () => {
    const errors = validatePreferenceInsight({
      id: "pref-bad",
      tripId: SAMPLE_TRIP.id,
      labels: ["心理健康"],
      evidence: ["诊断"],
      status: "pendingReview",
      expiresAt: "2027-06-16T00:00:00+08:00"
    });

    expect(errors).toHaveLength(1);
  });

  it("updates preference insight from owner input and keeps it pending review", () => {
    const draft = buildPreferenceInsightDraft(SAMPLE_TRIP, new Date("2026-06-16T00:00:00+08:00"));

    const updated = updatePreferenceInsightFromText(draft.insight!, {
      labelsText: "leisure-first, low-queue-tolerance",
      evidenceText: "owner prefers rest\nowner avoids long queues"
    });

    expect(updated.labels).toEqual(["leisure-first", "low-queue-tolerance"]);
    expect(updated.evidence).toEqual(["owner prefers rest", "owner avoids long queues"]);
    expect(updated.status).toBe("pendingReview");
  });

  it("blocks forbidden wording when owner edits preference insight", () => {
    const draft = buildPreferenceInsightDraft(SAMPLE_TRIP, new Date("2026-06-16T00:00:00+08:00"));

    expect(() =>
      updatePreferenceInsightFromText(draft.insight!, {
        labelsText: "心理健康",
        evidenceText: "诊断"
      })
    ).toThrow();
  });

  it("requires confirmed preference insight before AI generation", () => {
    const draft = buildPreferenceInsightDraft(SAMPLE_TRIP, new Date("2026-06-16T00:00:00+08:00"));

    expect(canGenerateAiItinerary(draft.insight)).toBe(false);
    expect(canGenerateAiItinerary({ ...draft.insight!, status: "confirmed" })).toBe(true);
    expect(canGenerateAiItinerary(undefined)).toBe(true);
  });

  it("does not recreate a draft insight after owner deletes it", () => {
    const draft = buildPreferenceInsightDraft(SAMPLE_TRIP, new Date("2026-06-16T00:00:00+08:00"));
    const deleted = { ...draft.insight!, status: "deleted" as const };

    expect(getActivePreferenceInsight({ storedInsight: deleted, draftInsight: draft.insight })).toBeUndefined();
  });

  it("keeps AI prompts inside factual travel preference boundaries", () => {
    const prompt = buildPreferenceSummaryPrompt(SAMPLE_TRIP);

    expect(prompt).toContain("只允许输出旅行偏好");
    expect(prompt).toContain("禁止输出");
    expect(prompt).toContain("匿名偏好");
    expect(prompt).not.toContain("匿名成员");
    expect(prompt).not.toContain(SAMPLE_TRIP.id);
    expect(prompt).not.toContain(SAMPLE_TRIP.members[1]!.name);
  });

  it("surfaces timeout errors for callers to preserve the original plan", async () => {
    await expect(withTimeout(new Promise((resolve) => setTimeout(resolve, 20)), 1)).rejects.toThrow("timed out");
  });

  it("removes expired preference insights when they are listed", async () => {
    const repository = new LocalRepository(createMemoryStorage());
    await repository.savePreferenceInsight({
      id: "expired-pref",
      tripId: SAMPLE_TRIP.id,
      labels: ["leisure-first"],
      evidence: ["old-data"],
      status: "confirmed",
      expiresAt: "2020-01-01T00:00:00+08:00"
    });

    await expect(repository.listPreferenceInsights(SAMPLE_TRIP.id)).resolves.toHaveLength(0);
  });
});

function createConfirmedTrip() {
  return {
    ...SAMPLE_TRIP,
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
  };
}
