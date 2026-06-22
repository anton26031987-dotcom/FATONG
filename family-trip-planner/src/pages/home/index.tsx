import { Button, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { useEffect } from "react";
import { StateView } from "@/components/common/StateView";
import { useWechatSignIn } from "@/hooks/useWechatSignIn";
import { useSessionStore } from "@/store/sessionStore";
import { useTripStore } from "@/store/tripStore";
import { useAutoTripAlerts } from "./useAutoTripAlerts";
import "./index.scss";

export default function HomePage() {
  const account = useSessionStore((state) => state.account);
  const isMockSession = useSessionStore((state) => state.isMockSession);
  const repository = useSessionStore((state) => state.repository);
  const { isSigningIn, handleSignIn } = useWechatSignIn();
  const trips = useTripStore((state) => state.trips);
  const offlineCaches = useTripStore((state) => state.offlineCaches);
  const setRepository = useTripStore((state) => state.setRepository);
  const loadOwnerData = useTripStore((state) => state.loadOwnerData);
  const saveNotification = useTripStore((state) => state.saveNotification);
  const deleteTrip = useTripStore((state) => state.deleteTrip);
  const tripCount = trips.length;
  useEffect(() => {
    setRepository(repository);
    if (account) {
      void loadOwnerData(account.id);
    }
  }, [account, loadOwnerData, repository, setRepository]);
  useAutoTripAlerts({
    enabled: Boolean(account),
    trips,
    offlineCaches,
    saveNotification
  });
  const handleCreateTrip = () => {
    Taro.navigateTo({ url: "/pages/trips/create/index" });
  };
  const handleOpenAccount = () => {
    Taro.navigateTo({ url: "/pages/settings/account" });
  };
  const handleOpenMembers = () => {
    Taro.navigateTo({ url: "/pages/members/index" });
  };
  const handleDeleteTrip = async (tripId: string, title: string) => {
    const result = await Taro.showModal({
      title: "确认删除旅行",
      content: `删除后将永久移除“${title}”及关联行程、重排、提醒和离线缓存，家庭成员档案会保留。`,
      confirmText: "永久删除",
      confirmColor: "#dc2626"
    });
    if (!result.confirm) return;
    try {
      await deleteTrip(tripId);
      await Taro.showToast({ title: "旅行已删除", icon: "success" });
    } catch {
      await Taro.showToast({ title: "删除失败，请重试", icon: "none" });
    }
  };

  return (
    <View className="home-page">
      <View className="hero-card">
        <Text className="eyebrow">家庭旅行计划</Text>
        <Text className="title">家庭旅行弹性规划助手</Text>
        <Text className="description">
          把家庭成员、体力、餐饮、天气和路线约束先钉住，再生成可确认、可调整的旅行方案。
        </Text>
        <Text className="trip-meta">登录状态：{account ? (isMockSession ? "本地体验登录" : "微信云登录") : "未登录"}</Text>
        {!account ? (
          <>
            <Text className="description">点击后使用当前微信身份进入负责人账号，不会弹出额外授权资料页。</Text>
            <Button className="secondary-button" disabled={isSigningIn} loading={isSigningIn} onClick={() => void handleSignIn()}>
              {isSigningIn ? "登录中..." : "微信一键登录"}
            </Button>
          </>
        ) : null}
        <Button className="secondary-button" onClick={handleOpenMembers}>
          家庭成员
        </Button>
        <Button className="primary-button" onClick={handleCreateTrip}>
          新建旅行
        </Button>
        <Button className="secondary-button" onClick={handleOpenAccount}>
          账号设置
        </Button>
      </View>

      <View className="section-card empty-card">
        <Text className="section-title">历史旅行</Text>
        {tripCount === 0 ? (
          <StateView status="empty" title="暂无历史旅行" description="这里会显示你确认过的旅行。先从新建旅行开始。" />
        ) : (
          <Text className="trip-name">已有 {tripCount} 趟旅行</Text>
        )}
        {trips.map((trip) => (
          <View key={trip.id} className="trip-actions">
            <Button
              className="secondary-button"
              onClick={() => Taro.navigateTo({ url: getTripEntryUrl(trip.id, trip.status) })}
            >
              {trip.status === "planned" || trip.status === "active" ? "地图：" : "预览："}{trip.title}
            </Button>
            {trip.status === "planned" || trip.status === "active" || trip.status === "archived" ? (
              <Button className="secondary-button" onClick={() => Taro.navigateTo({ url: `/pages/feedback/index?id=${trip.id}` })}>
                旅行复盘
              </Button>
            ) : null}
            <Button className="danger-button" onClick={() => void handleDeleteTrip(trip.id, trip.title)}>
              删除旅行
            </Button>
          </View>
        ))}
      </View>
    </View>
  );
}

function getTripEntryUrl(tripId: string, status: string): string {
  return status === "planned" || status === "active"
    ? `/pages/trips/detail/index?id=${tripId}`
    : `/pages/trips/preview/index?id=${tripId}`;
}
