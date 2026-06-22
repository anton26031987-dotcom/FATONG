import { Text, Textarea, View } from "@tarojs/components";
import type { RestaurantCandidate } from "@/domain/types";
import { parseRestaurantLines } from "./trip-form-utils";
import "./trip-form.scss";

interface RestaurantCandidateEditorProps {
  citySegmentId: string;
  value: string;
  candidates: RestaurantCandidate[];
  onTextChange: (value: string) => void;
  onChange: (candidates: RestaurantCandidate[]) => void;
}

export function RestaurantCandidateEditor(props: RestaurantCandidateEditorProps) {
  const handleInput = (value: string) => {
    props.onTextChange(value);
    props.onChange(parseRestaurantLines(value, props.citySegmentId));
  };

  return (
    <View className="form-section">
      <Text className="section-title">指定餐厅和美食</Text>
      <Text className="hint">每行：餐厅|优先级|菜系|评分|预算。优先级可填：必吃、想吃、可放弃。可留空。</Text>
      <Textarea
        className="field-textarea"
        value={props.value}
        placeholder="花吃嘴儿|必吃|川菜|4.6|300"
        onInput={(event) => handleInput(event.detail.value)}
      />
      <Text className="hint">已录入 {props.candidates.length} 个餐厅，将用于餐厅推荐、预算校验和排队太久替换。</Text>
    </View>
  );
}
