import { Button, Text, View } from "@tarojs/components";
import "./common-components.scss";

interface StateViewProps {
  status: "empty" | "loading" | "error" | "success";
  title: string;
  description?: string;
  actionText?: string;
  onAction?: () => void;
}

export function StateView({ status, title, description, actionText, onAction }: StateViewProps) {
  return (
    <View className={`state-view ${status}`}>
      <Text className="state-icon">{getStatusIcon(status)}</Text>
      <Text className="state-title">{title}</Text>
      {description ? <Text className="state-description">{description}</Text> : null}
      {actionText && onAction ? (
        <Button className="state-action" onClick={onAction}>
          {actionText}
        </Button>
      ) : null}
    </View>
  );
}

function getStatusIcon(status: StateViewProps["status"]): string {
  const icons: Record<StateViewProps["status"], string> = {
    empty: "○",
    loading: "…",
    error: "!",
    success: "✓"
  };
  return icons[status];
}
