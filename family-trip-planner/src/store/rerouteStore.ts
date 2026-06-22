import { create } from "zustand";
import type { ReroutePlan } from "@/domain/types";

export const MAX_DAILY_REROUTE_ATTEMPTS = 20;

interface RerouteState {
  attemptCounts: Record<string, number>;
  draft?: ReroutePlan;
  getAttemptCount: (tripId: string, date: string) => number;
  canUseAiReroute: (tripId: string, date: string) => boolean;
  recordAiRerouteAttempt: (tripId: string, date: string) => void;
  hydrateAttemptCounts: (plans: ReroutePlan[]) => void;
  setDraft: (plan: ReroutePlan) => void;
  clearDraft: () => void;
}

export const useRerouteStore = create<RerouteState>((set, get) => ({
  attemptCounts: {},
  getAttemptCount: (tripId, date) => get().attemptCounts[getAttemptKey(tripId, date)] ?? 0,
  canUseAiReroute: (tripId, date) => get().getAttemptCount(tripId, date) < MAX_DAILY_REROUTE_ATTEMPTS,
  recordAiRerouteAttempt: (tripId, date) =>
    set((state) => {
      const key = getAttemptKey(tripId, date);
      return {
        attemptCounts: {
          ...state.attemptCounts,
          [key]: (state.attemptCounts[key] ?? 0) + 1
        }
      };
    }),
  hydrateAttemptCounts: (plans) => set({ attemptCounts: buildAttemptCounts(plans) }),
  setDraft: (plan) => set({ draft: plan }),
  clearDraft: () => set({ draft: undefined })
}));

function getAttemptKey(tripId: string, date: string): string {
  return `${tripId}:${date}`;
}

function buildAttemptCounts(plans: ReroutePlan[]): Record<string, number> {
  return plans
    .filter((plan) => plan.countsTowardDailyLimit && plan.attemptDate)
    .reduce<Record<string, number>>((counts, plan) => {
      const key = getAttemptKey(plan.tripId, plan.attemptDate!);
      counts[key] = (counts[key] ?? 0) + 1;
      return counts;
    }, {});
}
