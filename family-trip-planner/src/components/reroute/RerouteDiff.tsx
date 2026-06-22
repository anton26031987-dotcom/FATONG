import { Text, View } from "@tarojs/components";
import { getItineraryItemLabel } from "@/domain/itinerary/itemLabels";
import type { ItineraryItem, ReroutePlan, Trip } from "@/domain/types";
import "./reroute-components.scss";

interface RerouteDiffProps {
  trip: Trip;
  plan: ReroutePlan;
}

export function RerouteDiff({ trip, plan }: RerouteDiffProps) {
  const removedItems = plan.oldItems.filter((item) => plan.diff.removedItemIds.includes(item.id));
  const addedItems = plan.newItems.filter((item) => plan.diff.addedItemIds.includes(item.id));
  return (
    <View className="reroute-card">
      <Text className="section-title">新旧方案差异</Text>
      <View className="diff-grid">
        <View className="diff-column removed">
          <Text className="diff-title">取消项目</Text>
          {removedItems.length === 0 ? <Text className="description">无取消项目</Text> : null}
          {removedItems.map((item) => (
            <Text key={item.id} className="diff-row">
              {formatItem(item, trip)}
            </Text>
          ))}
        </View>
        <View className="diff-column added">
          <Text className="diff-title">新增项目</Text>
          {addedItems.length === 0 ? <Text className="description">无新增项目</Text> : null}
          {addedItems.map((item) => (
            <Text key={item.id} className="diff-row">
              {formatItem(item, trip)}
            </Text>
          ))}
        </View>
      </View>
      {plan.warnings?.map((warning) => (
        <Text key={warning} className="warning-text">
          {warning}
        </Text>
      ))}
    </View>
  );
}

function formatItem(item: ItineraryItem, trip: Trip): string {
  return `${item.date} ${item.startAt.slice(11, 16)}-${item.endAt.slice(11, 16)} ${getItineraryItemLabel(item, trip)}`;
}
