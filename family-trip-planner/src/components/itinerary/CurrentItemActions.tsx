import { Button, Text, View } from "@tarojs/components";
import type { ItineraryItem } from "@/domain/types";
import "./itinerary-components.scss";

interface CurrentItemActionsProps {
  item?: ItineraryItem;
  started: boolean;
  routeReady: boolean;
  offline: boolean;
  locationHint?: string;
  reminder?: string;
  onStart: () => void;
  onComplete: () => void;
  onKeepGoing: () => void;
  onSkip: () => void;
  onNavigate: () => void;
  onChooseManualLocation: () => void;
  onFatigueReroute: () => void;
}

export function CurrentItemActions(props: CurrentItemActionsProps) {
  if (!props.item) {
    return (
      <View className="current-actions">
        <Text className="drawer-title">暂无可执行项目</Text>
        {props.locationHint ? <Text className="warning-text">{props.locationHint}</Text> : null}
      </View>
    );
  }

  const navigationDisabled = !props.started || !props.routeReady;
  const rerouteDisabled = !props.started || !props.routeReady || props.offline;

  return (
    <View className="current-actions">
      <Text className="drawer-title">{props.started ? "当前项目" : "待开始项目"}</Text>
      {props.reminder ? <Text className="warning-text">{props.reminder}</Text> : null}
      {props.locationHint ? <Text className="warning-text">{props.locationHint}</Text> : null}
      <View className="action-grid">
        <Button className="primary-action" onClick={props.onStart} disabled={props.started}>
          开始行程
        </Button>
        <Button className="secondary-action" onClick={props.onNavigate} disabled={navigationDisabled}>
          导航到当前项目
        </Button>
        <Button className="secondary-action" onClick={props.onComplete} disabled={!props.started}>
          已完成
        </Button>
        <Button className="secondary-action" onClick={props.onKeepGoing} disabled={!props.started}>
          仍在进行
        </Button>
        <Button className="danger-action" onClick={props.onSkip} disabled={!props.started}>
          跳过
        </Button>
        <Button className="secondary-action" onClick={props.onChooseManualLocation}>
          手动当前位置
        </Button>
        <Button className="secondary-action" onClick={props.onFatigueReroute} disabled={rerouteDisabled}>
          太累了重排
        </Button>
      </View>
    </View>
  );
}
