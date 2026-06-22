import { Button, Text, View } from "@tarojs/components";
import type { Notification } from "@/domain/types";
import "./notification-components.scss";

interface NotificationPanelProps {
  notifications: Notification[];
  checking?: boolean;
  onCheckAlerts: () => void;
  onCreateReroute: (notification: Notification) => void;
  onRetryOfflineCache: () => void;
}

export function NotificationPanel(props: NotificationPanelProps) {
  const visibleNotifications = props.notifications.filter((notification) => notification.status !== "read");
  return (
    <View className="notification-panel">
      <Text className="notification-title">天气、缓存和会合提醒</Text>
      <Text className="notification-description">降雨 70% 或 35°C 以上会提前提醒；订阅消息未授权时自动留在这里。</Text>
      <Button className="notification-secondary" disabled={props.checking} onClick={props.onCheckAlerts}>
        {props.checking ? "检查中..." : "开启订阅并检查提醒"}
      </Button>
      {visibleNotifications.length === 0 ? <Text className="notification-description">暂无需要处理的提醒。</Text> : null}
      {visibleNotifications.map((notification) => (
        <View key={notification.id} className="notification-item">
          <Text className="notification-item-title">{notification.title ?? getNotificationTitle(notification)}</Text>
          <Text className="notification-description">{notification.message ?? getNotificationDescription(notification)}</Text>
          <Text className="notification-meta">
            {notification.channel === "inApp" ? "站内提醒" : "订阅消息"} · {notification.status}
          </Text>
          {notification.type === "rain" || notification.type === "heat" ? (
            <Button className="notification-primary" onClick={() => props.onCreateReroute(notification)}>
              生成备选方案
            </Button>
          ) : null}
          {notification.type === "offlineCache" ? (
            <Button className="notification-primary" onClick={props.onRetryOfflineCache}>
              重试离线缓存
            </Button>
          ) : null}
        </View>
      ))}
    </View>
  );
}

function getNotificationTitle(notification: Notification): string {
  const labels: Record<Notification["type"], string> = {
    rain: "降雨提醒",
    heat: "高温提醒",
    offlineCache: "离线缓存提醒",
    meetingDelay: "会合提醒"
  };
  return labels[notification.type];
}

function getNotificationDescription(notification: Notification): string {
  if (notification.type === "meetingDelay") return "分组会合已超过 15 分钟，仍有人未点已到达。";
  if (notification.type === "offlineCache") return "出发前 24 小时未发现可用离线缓存，请重试。";
  return "点击后生成重排草稿，负责人确认前不会改正式行程。";
}
