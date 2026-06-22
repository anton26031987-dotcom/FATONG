import type { MinimalTripPayload } from "@/services/privacy/dataMinimizer";
import type { ItineraryItem, PreferenceInsight, RerouteTrigger } from "@/domain/types";

export const AI_TIMEOUT_MS = 60_000;

export interface AiGenerationResult {
  items: ItineraryItem[];
  source: "mock" | "custom";
}

export interface AiRerouteResult extends AiGenerationResult {
  triggerType: RerouteTrigger;
}

export interface AiPreferenceResult {
  insight?: PreferenceInsight;
  questions: string[];
  source: "mock" | "custom";
}

export interface AiClient {
  generateInitialItinerary: (params: { payload: MinimalTripPayload; candidateItems: ItineraryItem[] }) => Promise<AiGenerationResult>;
  rerouteDay: (params: {
    payload: MinimalTripPayload;
    candidateItems: ItineraryItem[];
    triggerType: RerouteTrigger;
    currentItemId?: string;
  }) => Promise<AiRerouteResult>;
  summarizePreferences: (params: { payload: MinimalTripPayload; localTripId: string }) => Promise<AiPreferenceResult>;
}

export async function withTimeout<T>(operation: Promise<T>, timeoutMs = AI_TIMEOUT_MS): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error("AI generation timed out")), timeoutMs);
  });
  try {
    return await Promise.race([operation, timeout]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}
