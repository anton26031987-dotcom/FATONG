import { Button, Text, View } from "@tarojs/components";
import type { FamilyMember, ReroutePlan } from "@/domain/types";
import "./reroute-components.scss";

interface GroupArrivalPanelProps {
  members: FamilyMember[];
  plan?: ReroutePlan;
  onMarkArrived: (planId: string, groupId: string) => void;
}

export function GroupArrivalPanel({ members, plan, onMarkArrived }: GroupArrivalPanelProps) {
  if (!plan?.groupPlan) return null;
  return (
    <View className="reroute-card">
      <Text className="section-title">分组会合确认</Text>
      <Text className="description">
        会合地点：{plan.groupPlan.meetingPoint}；会合时间：{plan.groupPlan.meetingTime.slice(11, 16)}。超过 15 分钟仍有组未到达时提醒负责人。
      </Text>
      {plan.groupPlan.groups.map((group) => (
        <View key={group.id} className="group-box">
          <Text className="diff-title">{group.name}</Text>
          <Text className="description">成员：{group.memberIds.map((memberId) => getMemberName(members, memberId)).join("、")}</Text>
          <Text className="description">状态：{group.arrivalStatus === "arrived" ? "已到达" : "待确认"}</Text>
          <Button className="secondary-button" disabled={group.arrivalStatus === "arrived"} onClick={() => onMarkArrived(plan.id, group.id)}>
            点一下“已到达”
          </Button>
        </View>
      ))}
    </View>
  );
}

function getMemberName(members: FamilyMember[], memberId: string): string {
  return members.find((member) => member.id === memberId)?.name ?? memberId;
}
