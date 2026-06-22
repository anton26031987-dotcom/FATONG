import { Button, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { StateView } from "@/components/common/StateView";
import { useSessionStore } from "@/store/sessionStore";
import { useTripStore } from "@/store/tripStore";
import { useEffect } from "react";
import "./privacy.scss";

export default function PrivacySettingsPage() {
  const account = useSessionStore((state) => state.account);
  const repository = useSessionStore((state) => state.repository);
  const trips = useTripStore((state) => state.trips);
  const preferenceInsights = useTripStore((state) => state.preferenceInsights);
  const setRepository = useTripStore((state) => state.setRepository);
  const loadOwnerData = useTripStore((state) => state.loadOwnerData);
  const updateTripPersonalization = useTripStore((state) => state.updateTripPersonalization);
  const clearPreferenceInsights = useTripStore((state) => state.clearPreferenceInsights);

  useEffect(() => {
    setRepository(repository);
    if (account) {
      void loadOwnerData(account.id);
    }
  }, [account, loadOwnerData, repository, setRepository]);

  if (!account) {
    return (
      <View className="privacy-page">
        <StateView status="empty" title="请先登录" description="隐私设置需要归属到负责人账号。" />
      </View>
    );
  }

  const handleToggle = async (tripId: string, enabled: boolean) => {
    await updateTripPersonalization(tripId, enabled);
    await Taro.showToast({ title: enabled ? "已开启个性化历史" : "已关闭并清空历史", icon: "none" });
  };

  const handleClear = async (tripId: string) => {
    await clearPreferenceInsights(tripId);
    await Taro.showToast({ title: "偏好历史已清空", icon: "success" });
  };

  return (
    <View className="privacy-page">
      <View className="privacy-card">
        <Text className="title">隐私和个性化历史</Text>
        <Text className="description">
          第三方服务只接收城市、地点、时间和匿名偏好，不发送成员姓名。个性化历史默认关闭，开启后保留 1 年，可随时关闭或清空。
        </Text>
      </View>
      {trips.length === 0 ? (
        <StateView status="empty" title="暂无旅行" description="创建旅行后，可以在这里管理每趟旅行的个性化历史。" />
      ) : null}
      {trips.map((trip) => {
        const insightCount = preferenceInsights.filter((insight) => insight.tripId === trip.id).length;
        return (
          <View key={trip.id} className="privacy-card">
            <Text className="section-title">{trip.title}</Text>
            <Text className="privacy-row">个性化历史：{trip.personalizationEnabled ? "已开启" : "已关闭"}</Text>
            <Text className="privacy-row">当前偏好摘要记录：{insightCount} 条</Text>
            <Button
              className={trip.personalizationEnabled ? "danger-button" : "primary-button"}
              onClick={() => void handleToggle(trip.id, !trip.personalizationEnabled)}
            >
              {trip.personalizationEnabled ? "关闭并清空历史" : "开启个性化历史"}
            </Button>
            <Button className="secondary-button" onClick={() => void handleClear(trip.id)}>
              清空偏好历史
            </Button>
          </View>
        );
      })}
    </View>
  );
}
