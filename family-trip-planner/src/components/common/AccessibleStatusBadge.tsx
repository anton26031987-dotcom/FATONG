import { Text, View } from "@tarojs/components";
import "./common-components.scss";

interface AccessibleStatusBadgeProps {
  tone: "neutral" | "success" | "warning" | "danger";
  text: string;
}

export function AccessibleStatusBadge({ tone, text }: AccessibleStatusBadgeProps) {
  return (
    <View className={`accessible-status ${tone}`}>
      <Text className="accessible-status-icon">{getToneIcon(tone)}</Text>
      <Text className="accessible-status-text">{text}</Text>
    </View>
  );
}

function getToneIcon(tone: AccessibleStatusBadgeProps["tone"]): string {
  const icons: Record<AccessibleStatusBadgeProps["tone"], string> = {
    neutral: "i",
    success: "✓",
    warning: "!",
    danger: "×"
  };
  return icons[tone];
}
