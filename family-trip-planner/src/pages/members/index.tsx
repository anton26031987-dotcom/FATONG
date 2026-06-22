import { Button, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { useEffect } from "react";
import { useWechatSignIn } from "@/hooks/useWechatSignIn";
import { useMemberStore } from "@/store/memberStore";
import { useSessionStore } from "@/store/sessionStore";
import "./index.scss";

export default function MembersPage() {
  const account = useSessionStore((state) => state.account);
  const repository = useSessionStore((state) => state.repository);
  const { isSigningIn, handleSignIn } = useWechatSignIn();
  const members = useMemberStore((state) => state.members);
  const status = useMemberStore((state) => state.status);
  const errors = useMemberStore((state) => state.errors);
  const setRepository = useMemberStore((state) => state.setRepository);
  const loadMembers = useMemberStore((state) => state.loadMembers);
  const deleteMember = useMemberStore((state) => state.deleteMember);

  useEffect(() => {
    setRepository(repository);
    if (account) {
      void loadMembers(account.id);
    }
  }, [account, loadMembers, repository, setRepository]);

  const handleDelete = async (memberId: string) => {
    const result = await Taro.showModal({
      title: "删除成员档案",
      content: "删除后新旅行不能再选择该成员，历史旅行会保留当时的成员快照。",
      confirmText: "删除"
    });
    if (result.confirm) {
      await deleteMember(memberId);
    }
  };

  if (!account) {
    return (
      <View className="members-page">
        <View className="member-card">
          <Text className="title">先登录负责人账号</Text>
          <Text className="description">家庭成员档案归负责人账号管理，首版不开放同行者独立账号。</Text>
          <Text className="description">点击后使用当前微信身份进入负责人账号，不会弹出额外授权资料页。</Text>
          <Button className="primary-button" disabled={isSigningIn} loading={isSigningIn} onClick={() => void handleSignIn()}>
            {isSigningIn ? "登录中..." : "微信一键登录"}
          </Button>
        </View>
      </View>
    );
  }

  return (
    <View className="members-page">
      <View className="member-card">
        <Text className="eyebrow">可复用档案</Text>
        <Text className="title">家庭成员</Text>
        <Text className="description">保存体力、儿童安全和餐饮硬约束，后续每趟旅行直接复用。</Text>
        <Button className="primary-button" onClick={() => Taro.navigateTo({ url: "/pages/members/edit" })}>
          新增成员
        </Button>
      </View>

      {status === "loading" ? <Text className="description">加载成员档案中...</Text> : null}
      {errors.map((error) => (
        <Text key={error} className="error-text">
          {error}
        </Text>
      ))}
      {members.length === 0 ? (
        <View className="member-card empty-card">
          <Text className="description">还没有成员档案。先添加本人、配偶和孩子，后续排程会直接使用这些约束。</Text>
        </View>
      ) : null}
      {members.map((member) => (
        <View key={member.id} className="member-card">
          <Text className="member-name">
            {member.name} · {member.relationship}
          </Text>
          <Text className="description">
            {member.age} 岁 · {member.isAdult ? "成年人" : `儿童，监护关系：${member.guardianRelation}`}
          </Text>
          <Text className="description">
            连续活动 {member.staminaRules.continuousHoursLimit} 小时，休息 {member.staminaRules.restMinutesMin}-
            {member.staminaRules.restMinutesMax} 分钟
          </Text>
          <Text className="description">
            偏好：{member.cuisinePreferences.join("、") || "未填写"}；禁忌：
            {[...member.allergies, ...member.dietaryRestrictions, ...member.dislikedFoods, ...member.dislikedCuisines].join("、") ||
              "未填写"}
          </Text>
          <View className="action-row">
            <Button
              className="secondary-button"
              onClick={() => Taro.navigateTo({ url: `/pages/members/edit?id=${member.id}` })}
            >
              编辑
            </Button>
            <Button className="danger-button" onClick={() => void handleDelete(member.id)}>
              删除
            </Button>
          </View>
        </View>
      ))}
    </View>
  );
}
