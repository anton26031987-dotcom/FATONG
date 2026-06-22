import { Button, Input, Text, Textarea, View } from "@tarojs/components";
import { useEffect, useState } from "react";
import type { InsightEditInput } from "@/domain/preferences/insightReview";
import type { PreferenceInsight } from "@/domain/types";
import "./ai-components.scss";

interface PreferenceInsightPanelProps {
  insight?: PreferenceInsight;
  disabled?: boolean;
  questions: string[];
  onConfirm: () => void;
  onSaveEdit: (input: InsightEditInput) => void;
  onDelete: () => void;
  onClearHistory: () => void;
}

export function PreferenceInsightPanel({
  insight,
  disabled,
  questions,
  onConfirm,
  onSaveEdit,
  onDelete,
  onClearHistory
}: PreferenceInsightPanelProps) {
  const [editing, setEditing] = useState(false);
  const [labelsText, setLabelsText] = useState("");
  const [evidenceText, setEvidenceText] = useState("");

  useEffect(() => {
    setLabelsText(insight?.labels.join(", ") ?? "");
    setEvidenceText(insight?.evidence.join("\n") ?? "");
  }, [insight]);

  return (
    <View className="ai-panel">
      <Text className="ai-title">旅行偏好摘要</Text>
      {disabled ? (
        <Text className="ai-description">负责人已关闭、删除或清空旅行偏好摘要，本次将只使用显式输入生成候选行程。</Text>
      ) : insight ? (
        <>
          <Text className="ai-description">这些只是旅行偏好判断，确认前不会写入正式行程。</Text>
          {editing ? (
            <>
              <Input className="ai-input" value={labelsText} placeholder="用逗号分隔偏好标签" onInput={(event) => setLabelsText(event.detail.value)} />
              <Textarea className="ai-textarea" value={evidenceText} placeholder="每行一条依据" onInput={(event) => setEvidenceText(event.detail.value)} />
              <Button className="ai-primary-button" onClick={() => onSaveEdit({ labelsText, evidenceText })}>
                保存修改
              </Button>
            </>
          ) : (
            <>
              {insight.labels.map((label) => (
                <Text key={label} className="ai-chip">
                  {label}
                </Text>
              ))}
              {insight.evidence.map((item) => (
                <Text key={item} className="ai-description">
                  依据：{item}
                </Text>
              ))}
            </>
          )}
          <Button className="ai-primary-button" onClick={onConfirm}>
            确认摘要
          </Button>
          <Button className="ai-secondary-button" onClick={() => setEditing((value) => !value)}>
            {editing ? "取消修改" : "修改摘要"}
          </Button>
          <Button className="ai-secondary-button" onClick={onDelete}>
            删除摘要
          </Button>
          <Button className="ai-secondary-button" onClick={onClearHistory}>
            清空偏好历史
          </Button>
        </>
      ) : (
        <Text className="ai-description">偏好信息不足，先回答下面的问题再生成更稳。</Text>
      )}
      {questions.map((question) => (
        <Text key={question} className="ai-question">
          追问：{question}
        </Text>
      ))}
    </View>
  );
}
