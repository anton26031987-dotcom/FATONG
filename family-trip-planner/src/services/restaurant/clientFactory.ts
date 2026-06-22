import { mockRestaurantClient } from "./mockRestaurantClient";
import type { RestaurantClient } from "./restaurantClient";

export interface RestaurantClientFactoryParams {
  client?: RestaurantClient;
}

export function createRestaurantClient(params: RestaurantClientFactoryParams = {}): RestaurantClient {
  return params.client ?? mockRestaurantClient;
}
