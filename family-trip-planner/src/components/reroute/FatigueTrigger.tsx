import { Button, Picker, Text, View } from "@tarojs/components";
import type { FamilyMember } from "@/domain/types";
import "./reroute-components.scss";

interface FatigueTriggerProps {
  members: FamilyMember[];
  selectedMemberId?: string;
  disabled?: boolean;
  attemptText: string;
  onSelectMember: (memberId: string) => void;
  onGenerate: () => void;
}

export function FatigueTrigger({ members, selectedMemberId, disabled, attemptText, onSelectMember, onGenerate }: FatigueTriggerProps) {
  const selectedIndex = Math.max(0, members.findIndex((member) => member.id === selectedMemberId));
  return (
    <View className="reroute-card">
      <Text className="section-title">太累了</Text>
      <Text className="description">先选当前谁累了。系统会优先低体力项目，其次安全分组，最后才回酒店。</Text>
      <Picker
        mode="selector"
        range={members.map((member) => `${member.name} · ${member.relationship}`)}
        value={selectedIndex}
        onChange={(event) => onSelectMember(members[Number(event.detail.value)]?.id ?? members[0]?.id ?? "")}
      >
        <View className="picker-field">
          <Text>{getSelectedLabel(members, selectedMemberId)}</Text>
        </View>
      </Picker>
      <Text className="description">{attemptText}</Text>
      <Button className="primary-button" disabled={disabled || !selectedMemberId} onClick={onGenerate}>
        生成重排方案
      </Button>
    </View>
  );
}

function getSelectedLabel(members: FamilyMember[], selectedMemberId?: string): string {
  const selected = members.find((member) => member.id === selectedMemberId);
  return selected ? `${selected.name} · ${selected.relationship}` : "请选择疲劳成员";
}
