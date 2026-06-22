import { Button, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { useMemo, useState } from "react";
import { RerouteDiff } from "@/components/reroute/RerouteDiff";
import { getReplacementMealBudgetLimit, type MealBudgetSelection } from "@/domain/restaurant/budget";
import type { RestaurantWithRoute } from "@/domain/restaurant/filterRestaurants";
import { findQueueTooLongAlternatives } from "@/domain/restaurant/queueReplacement";
import { createQueueRestaurantReroutePlan } from "@/domain/restaurant/restaurantReroute";
import { createRestaurantClient } from "@/services/restaurant/clientFactory";
import type { RestaurantClient } from "@/services/restaurant/restaurantClient";
import type { CitySegment, GeoLocation, ItineraryItem, ReroutePlan, RestaurantCandidate, Trip } from "@/domain/types";
import { QueueTooLongSheet } from "./QueueTooLongSheet";
import { RestaurantAlternativeList } from "./RestaurantAlternativeList";
import "./restaurant-components.scss";

type BudgetMealType = MealBudgetSelection["mealType"];

interface QueueReplacementPanelProps {
  trip: Trip;
  items: ItineraryItem[];
  currentLocation?: GeoLocation;
  restaurantClient?: RestaurantClient;
  onSaveReroutePlan: (plan: ReroutePlan) => Promise<void>;
  onConfirmReroutePlan?: (planId: string) => Promise<void>;
}

interface QueueContext {
  city: CitySegment;
  item: ItineraryItem;
  restaurant: RestaurantWithRoute;
  restaurantBoundToItem: boolean;
}

export function QueueReplacementPanel({
  trip,
  items,
  currentLocation,
  restaurantClient = createRestaurantClient(),
  onSaveReroutePlan,
  onConfirmReroutePlan
}: QueueReplacementPanelProps) {
  const context = useMemo(() => findQueueContext(trip, items), [items, trip]);
  const [waitMinutes, setWaitMinutes] = useState("");
  const [alternatives, setAlternatives] = useState<RestaurantWithRoute[]>([]);
  const [conflictReasons, setConflictReasons] = useState<string[]>([]);
  const [draftPlan, setDraftPlan] = useState<ReroutePlan>();

  if (!context) {
    return (
      <View className="restaurant-panel">
        <Text className="restaurant-title">排队太久替换</Text>
        <Text className="restaurant-description">当前没有可替换的午餐或晚餐项目，请先填写指定餐厅或生成行程。</Text>
      </View>
    );
  }

  const handleFindAlternatives = async () => {
    if (!currentLocation) {
      await Taro.showToast({ title: "请先手动选择当前位置", icon: "none" });
      return;
    }
    const parsedWaitMinutes = Number(waitMinutes);
    if (!Number.isFinite(parsedWaitMinutes) || parsedWaitMinutes < 0) {
      await Taro.showToast({ title: "请输入有效等待分钟数", icon: "none" });
      return;
    }
    const clientAlternatives = await restaurantClient.listAlternatives(context.city.id);
    const candidates = dedupeRestaurants([context.restaurant, ...context.city.restaurantCandidates.map(toRestaurantWithRoute), ...clientAlternatives]);
    const result = findQueueTooLongAlternatives({
      currentRestaurant: context.restaurant,
      waitMinutes: parsedWaitMinutes,
      members: trip.members,
      candidates,
      remainingMealBudget: getReplacementBudgetLimit(trip, context.city, context.item.date, items, context)
    });
    setAlternatives(result.alternatives);
    setConflictReasons(result.conflictReasons);
    setDraftPlan(undefined);
    if (!result.shouldReplace) {
      await Taro.showToast({ title: "等待未超过 60 分钟，暂不替换", icon: "none" });
    }
  };

  const handleSelectAlternative = async (restaurant: RestaurantWithRoute) => {
    try {
      const draft = createQueueRestaurantReroutePlan({
        trip,
        items,
        currentItemId: context.item.id,
        replacementRestaurant: restaurant,
        currentLocation
      });
      await onSaveReroutePlan(draft.plan);
      setDraftPlan(draft.plan);
      await Taro.showToast({ title: "重排草稿已保存", icon: "success" });
    } catch (error) {
      await Taro.showToast({ title: error instanceof Error ? error.message : "生成重排草稿失败", icon: "none" });
    }
  };

  const handleConfirm = async () => {
    if (!draftPlan || !onConfirmReroutePlan) return;
    await onConfirmReroutePlan(draftPlan.id);
    await Taro.showToast({ title: "排队替换已生效", icon: "success" });
  };

  return (
    <View className="restaurant-panel">
      <Text className="restaurant-title">当前餐饮项目 · {getMealLabel(context.item)}</Text>
      <Text className="restaurant-description">
        当前餐厅：{context.restaurant.name}。排队超过 60 分钟时，先生成替换草稿，展示新旧差异，负责人确认后才更新行程。
      </Text>
      <QueueTooLongSheet waitMinutes={waitMinutes} onWaitMinutesChange={setWaitMinutes} onFindAlternatives={handleFindAlternatives} />
      {alternatives.length > 0 || conflictReasons.length > 0 ? (
        <RestaurantAlternativeList alternatives={alternatives} conflictReasons={conflictReasons} onSelect={handleSelectAlternative} />
      ) : null}
      {draftPlan ? (
        <View className="restaurant-block">
          <RerouteDiff trip={trip} plan={draftPlan} />
          <Button className="restaurant-primary" disabled={!onConfirmReroutePlan} onClick={handleConfirm}>
            确认排队替换并更新行程
          </Button>
        </View>
      ) : null}
    </View>
  );
}

function findQueueContext(trip: Trip, items: ItineraryItem[]): QueueContext | undefined {
  for (const item of getCurrentMealCandidates(items)) {
    const city = findCityForDate(trip, item.date);
    if (!city) continue;
    const boundRestaurant = item.restaurantRef ? city.restaurantCandidates.find((candidate) => candidate.id === item.restaurantRef) : undefined;
    const restaurant = boundRestaurant ?? chooseCurrentRestaurant(city.restaurantCandidates);
    if (restaurant) {
      return { city, item, restaurant: toRestaurantWithRoute(restaurant), restaurantBoundToItem: Boolean(boundRestaurant) };
    }
  }
  return undefined;
}

function getCurrentMealCandidates(items: ItineraryItem[]): ItineraryItem[] {
  const mealItems = items.filter(isMealItem);
  return [
    ...mealItems.filter((item) => item.status === "inProgress"),
    ...mealItems.filter((item) => item.status === "notStarted"),
    ...mealItems.filter((item) => item.status !== "inProgress" && item.status !== "notStarted")
  ];
}

function chooseCurrentRestaurant(restaurants: RestaurantCandidate[]): RestaurantCandidate | undefined {
  return [...restaurants].sort((a, b) => priorityScore(a) - priorityScore(b))[0];
}

function priorityScore(restaurant: RestaurantCandidate): number {
  if (restaurant.priority === "mustEat") return 0;
  if (restaurant.priority === "wantEat") return 1;
  return 2;
}

function findCityForDate(trip: Trip, date: string): CitySegment | undefined {
  return trip.citySegments.find((city) => city.startDate <= date && date <= city.endDate);
}

function isMealItem(item: ItineraryItem): boolean {
  return item.type === "lunch" || item.type === "dinner";
}

function getMealLabel(item: ItineraryItem): string {
  return item.type === "lunch" ? "午餐" : "晚餐";
}

function toRestaurantWithRoute(restaurant: RestaurantCandidate): RestaurantWithRoute {
  return { ...restaurant, extraCommuteMinutes: 10 };
}

function dedupeRestaurants(restaurants: RestaurantWithRoute[]): RestaurantWithRoute[] {
  const seen = new Set<string>();
  return restaurants.filter((restaurant) => {
    if (seen.has(restaurant.id)) return false;
    seen.add(restaurant.id);
    return true;
  });
}

function getReplacementBudgetLimit(trip: Trip, city: CitySegment, date: string, items: ItineraryItem[], context: QueueContext): number | undefined {
  return getReplacementMealBudgetLimit({
    trip,
    city,
    date,
    selections: getMealSelections(items, city.restaurantCandidates, date),
    currentRestaurant: context.restaurant,
    releaseCurrentRestaurantBudget: context.restaurantBoundToItem
  });
}

function getMealSelections(items: ItineraryItem[], restaurants: RestaurantCandidate[], date: string): MealBudgetSelection[] {
  return items
    .filter((item): item is ItineraryItem & { type: BudgetMealType } => item.date === date && isBudgetMealType(item.type))
    .flatMap((item) => {
      const restaurant = restaurants.find((candidate) => candidate.id === item.restaurantRef);
      return restaurant ? [{ mealType: item.type, restaurant }] : [];
    });
}

function isBudgetMealType(type: ItineraryItem["type"]): type is BudgetMealType {
  return type === "breakfast" || type === "lunch" || type === "dinner" || type === "snack";
}
