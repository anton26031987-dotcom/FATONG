import { Text, View } from "@tarojs/components";
import { useEffect, useState } from "react";
import { recommendSnackStops, type SnackCandidate } from "@/domain/restaurant/snacks";
import { createRestaurantClient } from "@/services/restaurant/clientFactory";
import type { RestaurantClient } from "@/services/restaurant/restaurantClient";
import type { Trip } from "@/domain/types";
import "./restaurant-components.scss";

interface SnackRecommendationPanelProps {
  trip: Trip;
  restaurantClient?: RestaurantClient;
}

export function SnackRecommendationPanel({ trip, restaurantClient = createRestaurantClient() }: SnackRecommendationPanelProps) {
  const [snacks, setSnacks] = useState<SnackCandidate[]>([]);

  useEffect(() => {
    let active = true;
    void loadSnacks(trip, restaurantClient).then((items) => {
      if (active) setSnacks(items);
    });
    return () => {
      active = false;
    };
  }, [restaurantClient, trip]);

  return (
    <View className="restaurant-panel">
      <Text className="restaurant-title">顺路可尝小吃</Text>
      <Text className="restaurant-description">只展示绕路不超过 10 分钟、符合所有成员饮食硬约束的小吃，不占用正餐预算。</Text>
      {snacks.length > 0 ? (
        snacks.map((snack) => (
          <View key={snack.id} className="restaurant-row">
            <Text className="restaurant-name">{snack.name}</Text>
            <Text className="restaurant-description">
              {snack.cuisine ?? "本地小吃"} · 绕路 {snack.detourMinutes ?? 0} 分钟 · {snack.representativeReason ?? "当地代表性推荐"}
            </Text>
          </View>
        ))
      ) : (
        <Text className="restaurant-warning">暂无符合 10 分钟绕路和饮食硬约束的小吃。</Text>
      )}
    </View>
  );
}

async function loadSnacks(trip: Trip, restaurantClient: RestaurantClient): Promise<SnackCandidate[]> {
  const groups = await Promise.all(trip.citySegments.map((city) => restaurantClient.listSnacks(city.id)));
  return recommendSnackStops({
    members: trip.members,
    snacks: groups.flat(),
    limit: 3
  });
}
