import { Input, Text, View } from "@tarojs/components";
import "./trip-form.scss";

interface BudgetFormProps {
  value?: number;
  onChange: (value?: number) => void;
}

export function BudgetForm({ value, onChange }: BudgetFormProps) {
  return (
    <View className="form-section">
      <Text className="section-title">每日全家正餐预算</Text>
      <Text className="hint">只用于午餐和晚餐。早餐、饮料和顺路小吃不计入。</Text>
      <Input
        className="field-input"
        type="digit"
        value={value === undefined ? "" : String(value)}
        placeholder="例如：600"
        onInput={(event) => onChange(event.detail.value ? Number(event.detail.value) : undefined)}
      />
    </View>
  );
}
