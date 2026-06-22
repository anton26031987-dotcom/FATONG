import { Button, Text, View } from "@tarojs/components";
import type { RestaurantWithRoute } from "@/domain/restaurant/filterRestaurants";
import "./restaurant-components.scss";

interface RestaurantAlternativeListProps {
  alternatives: RestaurantWithRoute[];
  conflictReasons: string[];
  onSelect?: (restaurant: RestaurantWithRoute) => void;
}

export function RestaurantAlternativeList({ alternatives, conflictReasons, onSelect }: RestaurantAlternativeListProps) {
  return (
    <View className="restaurant-panel">
      <Text className="restaurant-title">替代餐厅</Text>
      {alternatives.length > 0 ? (
        alternatives.map((restaurant) => (
          <View key={restaurant.id} className="restaurant-row">
            <Text className="restaurant-name">{restaurant.name}</Text>
            <Text className="restaurant-description">
              {restaurant.cuisine ?? "菜系待确认"} · 评分 {restaurant.rating?.toFixed(1) ?? "待确认"} · 额外通勤 {restaurant.extraCommuteMinutes ?? 0} 分钟
            </Text>
            {onSelect ? (
              <Button className="restaurant-secondary-button" onClick={() => onSelect(restaurant)}>
                生成重排草案
              </Button>
            ) : null}
          </View>
        ))
      ) : (
        <>
          <Text className="restaurant-description">无合适结果，请负责人调整评分、预算、菜系或等待条件。</Text>
          {conflictReasons.map((reason) => (
            <Text key={reason} className="restaurant-warning">
              {reason}
            </Text>
          ))}
        </>
      )}
    </View>
  );
}
