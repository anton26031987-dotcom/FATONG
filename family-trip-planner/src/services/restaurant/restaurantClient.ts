import type { SnackCandidate } from "@/domain/restaurant/snacks";
import type { RestaurantWithRoute } from "@/domain/restaurant/filterRestaurants";

export interface RestaurantClient {
  listAlternatives: (citySegmentId: string) => Promise<RestaurantWithRoute[]>;
  listSnacks: (citySegmentId: string) => Promise<SnackCandidate[]>;
}
