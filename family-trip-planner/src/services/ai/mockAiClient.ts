import { validatePreferenceInsight } from "./guardrails";
import type { AiClient, AiGenerationResult, AiPreferenceResult, AiRerouteResult } from "./aiClient";

export const mockAiClient: AiClient = {
  generateInitialItinerary: async ({ candidateItems }): Promise<AiGenerationResult> => {
    return { items: candidateItems, source: "mock" };
  },
  rerouteDay: async ({ candidateItems, triggerType }): Promise<AiRerouteResult> => {
    return { items: candidateItems, triggerType, source: "mock" };
  },
  summarizePreferences: async ({ payload, localTripId }): Promise<AiPreferenceResult> => {
    const insight = {
      id: `pref-${localTripId}`,
      tripId: localTripId,
      labels: payload.anonymousPreferences,
      evidence: ["基于城市、地点、时间和匿名偏好生成"],
      status: "pendingReview" as const,
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60_000).toISOString()
    };
    const errors = validatePreferenceInsight(insight);
    if (errors.length > 0) {
      throw new Error(errors.join("; "));
    }
    return {
      insight,
      questions: [],
      source: "mock"
    };
  }
};
