import { validatePreferenceInsight } from "@/services/ai/guardrails";
import type { PreferenceInsight } from "@/domain/types";

export interface InsightEditInput {
  labelsText: string;
  evidenceText: string;
}

export function updatePreferenceInsightFromText(insight: PreferenceInsight, input: InsightEditInput): PreferenceInsight {
  const updated: PreferenceInsight = {
    ...insight,
    labels: splitLines(input.labelsText),
    evidence: splitLines(input.evidenceText),
    status: "pendingReview"
  };
  const errors = validatePreferenceInsight(updated);
  if (errors.length > 0) {
    throw new Error(errors.join("; "));
  }
  return updated;
}

export function canGenerateAiItinerary(insight?: PreferenceInsight): boolean {
  return !insight || insight.status === "confirmed";
}

export function getActivePreferenceInsight(params: {
  storedInsight?: PreferenceInsight;
  draftInsight?: PreferenceInsight;
}): PreferenceInsight | undefined {
  if (params.storedInsight?.status === "deleted") return undefined;
  return params.storedInsight ?? params.draftInsight;
}

function splitLines(value: string): string[] {
  return value
    .split(/\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}
