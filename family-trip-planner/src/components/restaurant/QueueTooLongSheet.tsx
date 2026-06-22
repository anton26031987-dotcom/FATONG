import { Button, Input, Text, View } from "@tarojs/components";
import { QUEUE_TOO_LONG_MINUTES } from "@/domain/restaurant/queueReplacement";
import "./restaurant-components.scss";

interface QueueTooLongSheetProps {
  waitMinutes: string;
  onWaitMinutesChange: (value: string) => void;
  onFindAlternatives: () => void;
}

export function QueueTooLongSheet({ waitMinutes, onWaitMinutesChange, onFindAlternatives }: QueueTooLongSheetProps) {
  return (
    <View className="restaurant-panel">
      <Text className="restaurant-title">排队太久</Text>
      <Text className="restaurant-description">超过 {QUEUE_TOO_LONG_MINUTES} 分钟时，系统会寻找同菜系或相近口味、评分不低于 4.5 的替代餐厅。</Text>
      <Input
        className="restaurant-input"
        type="number"
        value={waitMinutes}
        placeholder="预计等待分钟数"
        onInput={(event) => onWaitMinutesChange(event.detail.value)}
      />
      <Button className="restaurant-primary-button" onClick={onFindAlternatives}>
        查找替代餐厅
      </Button>
    </View>
  );
}
