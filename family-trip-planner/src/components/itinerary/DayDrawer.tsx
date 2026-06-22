import { Button, Text, View } from "@tarojs/components";
import { getItineraryItemLabel } from "@/domain/itinerary/itemLabels";
import type { ItineraryItem, Trip } from "@/domain/types";
import "./itinerary-components.scss";

interface DayDrawerProps {
  trip: Trip;
  date: string;
  items: ItineraryItem[];
  currentItemId?: string;
  onNavigate: (item: ItineraryItem) => void;
}

export function DayDrawer({ trip, date, items, currentItemId, onNavigate }: DayDrawerProps) {
  return (
    <View className="day-drawer">
      <Text className="drawer-title">{date}</Text>
      {items.length === 0 ? <Text className="drawer-status">当天暂无行程</Text> : null}
      {items.map((item) => (
        <View key={item.id} className={item.id === currentItemId ? "drawer-row current" : "drawer-row"}>
          <View className="drawer-row-main">
            <Text className="drawer-time">
              {formatTime(item.startAt)}-{formatTime(item.endAt)}
            </Text>
            <Text className="drawer-name">{getItineraryItemLabel(item, trip)}</Text>
            <Text className="drawer-status">{getStatusLabel(item.status)}</Text>
          </View>
          <Button className="drawer-action" onClick={() => onNavigate(item)}>
            导航
          </Button>
        </View>
      ))}
    </View>
  );
}

function formatTime(value: string): string {
  return value.slice(11, 16);
}

function getStatusLabel(status: ItineraryItem["status"]): string {
  const labels: Record<ItineraryItem["status"], string> = {
    notStarted: "未开始",
    inProgress: "进行中",
    completed: "已完成",
    skipped: "已跳过"
  };
  return labels[status];
}
