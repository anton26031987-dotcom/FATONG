import { Button, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { requestAccountDeletion, cancelAccountDeletion } from "@/services/auth/authService";
import { useSessionStore } from "@/store/sessionStore";
import "./account.scss";

export default function AccountSettingsPage() {
  const account = useSessionStore((state) => state.account);
  const persistAccount = useSessionStore((state) => state.persistAccount);

  const handleRequestDeletion = async () => {
    if (!account) {
      return;
    }
    const result = await Taro.showModal({
      title: "确认注销账号",
      content: "注销后进入 7 天恢复期，到期将永久删除旅行、成员、位置和偏好数据。",
      confirmText: "确认注销",
      confirmColor: "#dc2626"
    });
    if (!result.confirm) {
      return;
    }
    await persistAccount(requestAccountDeletion(account, new Date().toISOString()));
  };

  const handleCancelDeletion = async () => {
    if (!account) {
      return;
    }
    await persistAccount(cancelAccountDeletion(account, new Date().toISOString()));
  };

  return (
    <View className="account-page">
      <View className="account-card">
        <Text className="title">账号与数据</Text>
        <Text className="description">
          注销本产品账号后进入 7 天恢复期，期间可撤销；小程序启动清理任务会在到期后永久删除旅行、成员、位置和偏好数据。
        </Text>
        <Text className="status">当前状态：{account?.status ?? "未登录"}</Text>
        {account?.deletionScheduledFor ? (
          <Text className="status">预计删除时间：{account.deletionScheduledFor}</Text>
        ) : null}
        <Button className="danger-button" onClick={handleRequestDeletion}>
          申请注销账号
        </Button>
        <Button className="secondary-button" onClick={handleCancelDeletion}>
          撤销注销
        </Button>
        <Button className="secondary-button" onClick={() => Taro.navigateTo({ url: "/pages/settings/privacy" })}>
          隐私和个性化历史
        </Button>
      </View>
    </View>
  );
}
