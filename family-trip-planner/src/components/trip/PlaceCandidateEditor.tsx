import { Text, Textarea, View } from "@tarojs/components";
import type { PlaceCandidate } from "@/domain/types";
import { parsePlaceLines } from "./trip-form-utils";
import "./trip-form.scss";

interface PlaceCandidateEditorProps {
  citySegmentId: string;
  value: string;
  candidates: PlaceCandidate[];
  onTextChange: (value: string) => void;
  onChange: (candidates: PlaceCandidate[]) => void;
}

export function PlaceCandidateEditor(props: PlaceCandidateEditorProps) {
  const handleInput = (value: string) => {
    props.onTextChange(value);
    props.onChange(parsePlaceLines(value, props.citySegmentId));
  };

  return (
    <View className="form-section">
      <Text className="section-title">候选景点</Text>
      <Text className="hint">每行：名称|优先级|开放时间|预计分钟|纬度|经度。优先级可填：必去、想去、可放弃。</Text>
      <Textarea
        className="field-textarea"
        value={props.value}
        placeholder="熊猫基地|必去|07:30-18:00|180|30.73|104.14"
        onInput={(event) => handleInput(event.detail.value)}
      />
      <Text className="hint">已录入 {props.candidates.length} 个景点，缺位置或开放时间会标记为待确认，生成前必须补全。</Text>
    </View>
  );
}
