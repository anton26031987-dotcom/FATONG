import { getRestaurantBlockingReasons } from "@/domain/memberRules";
import type { FamilyMember, RestaurantCandidate } from "@/domain/types";

export const MAX_SNACK_DETOUR_MINUTES = 10;

export interface SnackCandidate extends RestaurantCandidate {
  detourMinutes?: number;
  representativeReason?: string;
}

export function recommendSnackStops(params: {
  members: FamilyMember[];
  snacks: SnackCandidate[];
  limit?: number;
}): SnackCandidate[] {
  return params.snacks
    .filter((snack) => (snack.detourMinutes ?? 0) <= MAX_SNACK_DETOUR_MINUTES)
    .filter((snack) => params.members.every((member) => getRestaurantBlockingReasons(member, snack).length === 0))
    .sort((a, b) => (a.detourMinutes ?? 0) - (b.detourMinutes ?? 0))
    .slice(0, params.limit ?? 3);
}
