import { Text, View } from "@tarojs/components";
import "./ai-components.scss";

interface GenerationProgressProps {
  status: "idle" | "generating" | "timeout" | "failed" | "ready";
  message?: string;
}

export function GenerationProgress({ status, message }: GenerationProgressProps) {
  if (status === "idle") return null;
  const titleMap: Record<GenerationProgressProps["status"], string> = {
    idle: "",
    generating: "AI 正在生成候选行程",
    timeout: "生成超时，已保留原计划",
    failed: "生成失败，已保留原计划",
    ready: "候选行程已通过护栏"
  };
  return (
    <View className={`ai-progress ai-progress-${status}`}>
      <Text className="ai-title">{titleMap[status]}</Text>
      {message ? <Text className="ai-description">{message}</Text> : null}
    </View>
  );
}
