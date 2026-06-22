import type { Feedback, ReroutePlan } from "@/domain/types";

export interface FeedbackInput {
  tripId: string;
  disputeCount?: number;
  directAcceptRateSignal?: boolean;
  rerouteFeedback: Feedback["rerouteFeedback"];
  skipped?: boolean;
}

export function createTripFeedback(input: FeedbackInput): Feedback | undefined {
  if (input.skipped) return undefined;
  if (input.disputeCount !== undefined && input.disputeCount < 0) {
    throw new Error("争执次数不能小于 0");
  }
  return {
    id: `feedback-${input.tripId}`,
    tripId: input.tripId,
    disputeCount: input.disputeCount,
    directAcceptRateSignal: input.directAcceptRateSignal,
    rerouteFeedback: input.rerouteFeedback
  };
}

export function createDefaultRerouteFeedback(plans: ReroutePlan[], tripId: string): Feedback["rerouteFeedback"] {
  return plans
    .filter((plan) => plan.tripId === tripId && plan.status === "confirmed")
    .map((plan) => ({ reroutePlanId: plan.id, effective: true }));
}
