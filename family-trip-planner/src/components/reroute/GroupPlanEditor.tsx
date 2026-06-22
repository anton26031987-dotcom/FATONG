import { Button, Text, View } from "@tarojs/components";
import type { FamilyMember, RerouteGroupPlan } from "@/domain/types";
import "./reroute-components.scss";

interface GroupPlanEditorProps {
  members: FamilyMember[];
  groupPlan?: RerouteGroupPlan;
  confirmed: boolean;
  onConfirm: () => void;
  onMarkArrived: (groupId: string) => void;
}

export function GroupPlanEditor({ members, groupPlan, confirmed, onConfirm, onMarkArrived }: GroupPlanEditorProps) {
  if (!groupPlan) {
    return (
      <View className="reroute-card warning-card">
        <Text className="section-title">不生成分组</Text>
        <Text className="description">当前成员结构不适合安全分组，系统只提供全家一起执行的低体力方案。</Text>
      </View>
    );
  }

  return (
    <View className="reroute-card">
      <Text className="section-title">分组方案</Text>
      <Text className="description">
        会合地点：{groupPlan.meetingPoint}；会合时间：{groupPlan.meetingTime.slice(11, 16)}；超时 15 分钟提醒负责人。
      </Text>
      {groupPlan.groups.map((group) => (
        <View key={group.id} className="group-box">
          <Text className="diff-title">{group.name}</Text>
          <Text className="description">成员：{group.memberIds.map((memberId) => getMemberName(members, memberId)).join("、")}</Text>
          <Text className="description">{group.routeSummary}</Text>
          <Text className="description">到达状态：{group.arrivalStatus === "arrived" ? "已到达" : "待确认"}</Text>
          <Button className="secondary-button" disabled={group.arrivalStatus === "arrived"} onClick={() => onMarkArrived(group.id)}>
            点一下“已到达”
          </Button>
        </View>
      ))}
      <Button className="secondary-button" disabled={confirmed} onClick={onConfirm}>
        {confirmed ? "已确认成员名单" : "确认成员名单"}
      </Button>
    </View>
  );
}

function getMemberName(members: FamilyMember[], memberId: string): string {
  return members.find((member) => member.id === memberId)?.name ?? memberId;
}
