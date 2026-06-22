import { Text, View } from "@tarojs/components";
import Taro, { getCurrentInstance } from "@tarojs/taro";
import { useEffect } from "react";
import { MemberForm } from "@/components/member/MemberForm";
import { useMemberStore } from "@/store/memberStore";
import { useSessionStore } from "@/store/sessionStore";
import "./index.scss";

export default function MemberEditPage() {
  const account = useSessionStore((state) => state.account);
  const repository = useSessionStore((state) => state.repository);
  const members = useMemberStore((state) => state.members);
  const status = useMemberStore((state) => state.status);
  const setRepository = useMemberStore((state) => state.setRepository);
  const loadMembers = useMemberStore((state) => state.loadMembers);
  const saveMember = useMemberStore((state) => state.saveMember);
  const memberId = getCurrentInstance().router?.params.id;
  const currentMember = members.find((member) => member.id === memberId);

  useEffect(() => {
    setRepository(repository);
    if (account) {
      void loadMembers(account.id);
    }
  }, [account, loadMembers, repository, setRepository]);

  if (!account) {
    return (
      <View className="members-page">
        <View className="member-card">
          <Text className="title">请先从首页登录</Text>
          <Text className="description">成员档案需要归属到负责人账号。</Text>
        </View>
      </View>
    );
  }

  if (memberId && !currentMember && status === "loading") {
    return (
      <View className="members-page">
        <View className="member-card">
          <Text className="title">加载成员档案中...</Text>
        </View>
      </View>
    );
  }

  return (
    <View className="members-page">
      <View className="member-card">
        <Text className="eyebrow">{currentMember ? "编辑档案" : "新增档案"}</Text>
        <Text className="title">{currentMember ? currentMember.name : "家庭成员"}</Text>
        <MemberForm
          key={currentMember?.id ?? "new-member"}
          ownerId={account.id}
          household={members}
          initialMember={currentMember}
          onSubmit={async (member) => {
            const saved = await saveMember(member);
            if (saved) {
              await Taro.navigateBack();
            }
            return saved;
          }}
        />
      </View>
    </View>
  );
}
