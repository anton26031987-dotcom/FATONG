import { validatePreferenceInsight } from "./guardrails";
import type { AiClient, AiGenerationResult, AiPreferenceResult, AiRerouteResult } from "./aiClient";
import { joinUrl, postJson, type JsonRequestHost } from "@/services/http/jsonRequest";
import type { ItineraryItem } from "@/domain/types";

export class ProxyAiClient implements AiClient {
  constructor(
    private readonly baseUrl: string,
    private readonly host: JsonRequestHost
  ) {}

  async generateInitialItinerary(params: Parameters<AiClient["generateInitialItinerary"]>[0]): Promise<AiGenerationResult> {
    const response = await postJson<Partial<AiGenerationResult>>(this.host, joinUrl(this.baseUrl, "/itinerary"), toExternalAiRequest(params));
    return {
      items: response.items ?? params.candidateItems,
      source: "custom"
    };
  }

  async rerouteDay(params: Parameters<AiClient["rerouteDay"]>[0]): Promise<AiRerouteResult> {
    const response = await postJson<Partial<AiRerouteResult>>(this.host, joinUrl(this.baseUrl, "/reroute"), toExternalAiRequest(params));
    return {
      items: response.items ?? params.candidateItems,
      triggerType: params.triggerType,
      source: "custom"
    };
  }

  async summarizePreferences(params: Parameters<AiClient["summarizePreferences"]>[0]): Promise<AiPreferenceResult> {
    const response = await postJson<AiPreferenceResult>(this.host, joinUrl(this.baseUrl, "/preferences"), { payload: params.payload });
    const errors = validatePreferenceInsight(response.insight);
    if (errors.length > 0) {
      throw new Error(errors.join("; "));
    }
    return {
      questions: response.questions ?? [],
      insight: response.insight,
      source: "custom"
    };
  }
}

function toExternalAiRequest<T extends { candidateItems: ItineraryItem[] }>(params: T): Omit<T, "candidateItems"> & { candidateItems: Array<Omit<ItineraryItem, "tripId">> } {
  return {
    ...params,
    candidateItems: params.candidateItems.map(({ tripId: _tripId, ...item }) => item)
  };
}
