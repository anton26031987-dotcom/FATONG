import { createInAppNotification, createSubscribeNotification, type NotificationDraft } from "./inAppNotifications";
import type { Notification } from "@/domain/types";
import { getClientEnv } from "@/config/clientEnv";

const FALLBACK_WEATHER_TEMPLATE_ID = "weatherRiskTemplate";

export interface SubscribeMessageHost {
  requestSubscribeMessage: (options: {
    tmplIds: string[];
    success: (result: Record<string, string>) => void;
    fail: () => void;
  }) => void;
}

export interface SubscribeMessageCloudHost {
  cloud?: {
    callFunction: (options: {
      name: string;
      data: SubscribeMessagePayload;
    }) => Promise<unknown>;
  };
}

export interface SubscribeMessagePayload {
  templateId: string;
  notificationId: string;
  tripId: string;
  type: Notification["type"];
  scheduledAt: string;
  title?: string;
  message?: string;
  actionUrl?: string;
}

export type SubscribeAuthorizationResult = "accepted" | "rejected" | "unavailable";

export async function requestSubscribeMessageAuthorization(
  templateIds: string[],
  host = getSubscribeMessageHost()
): Promise<SubscribeAuthorizationResult> {
  if (!host || templateIds.length === 0) return "unavailable";
  return new Promise((resolve) => {
    host.requestSubscribeMessage({
      tmplIds: templateIds,
      success: (result) => {
        const accepted = templateIds.some((templateId) => result[templateId] === "accept");
        resolve(accepted ? "accepted" : "rejected");
      },
      fail: () => resolve("unavailable")
    });
  });
}

export async function deliverNotificationWithFallback(params: {
  draft: NotificationDraft;
  templateIds?: string[];
  host?: SubscribeMessageHost;
  sendSubscribeMessage?: (notification: Notification) => Promise<void>;
}): Promise<Notification> {
  const authorization = await requestSubscribeMessageAuthorization(
    params.templateIds ?? getWeatherSubscribeTemplateIds(),
    params.host
  );
  if (authorization !== "accepted") {
    return createInAppNotification(params.draft);
  }
  if (!params.sendSubscribeMessage) {
    return createInAppNotification(params.draft);
  }

  const subscribeNotification = createSubscribeNotification(params.draft);
  try {
    await params.sendSubscribeMessage(subscribeNotification);
    return subscribeNotification;
  } catch {
    return createInAppNotification(params.draft);
  }
}

export async function sendWechatSubscribeMessage(
  notification: Notification,
  host = getSubscribeMessageCloudHost()
): Promise<void> {
  if (!host?.cloud?.callFunction) {
    throw new Error("微信订阅消息云发送能力不可用");
  }
  await host.cloud.callFunction({
    name: "sendSubscribeMessage",
    data: {
      templateId: getWeatherSubscribeTemplateIds()[0]!,
      notificationId: notification.id,
      tripId: notification.tripId,
      type: notification.type,
      scheduledAt: notification.scheduledAt,
      title: notification.title,
      message: notification.message,
      actionUrl: notification.actionUrl
    }
  });
}

export function getWeatherSubscribeTemplateIds(): string[] {
  return [(getClientEnv().TARO_APP_SUBSCRIBE_WEATHER_TEMPLATE_ID || FALLBACK_WEATHER_TEMPLATE_ID).trim()].filter(Boolean);
}

function getSubscribeMessageHost(): SubscribeMessageHost | undefined {
  const globalHost = globalThis as unknown as { wx?: SubscribeMessageHost };
  return globalHost.wx?.requestSubscribeMessage ? globalHost.wx : undefined;
}

function getSubscribeMessageCloudHost(): SubscribeMessageCloudHost | undefined {
  const globalHost = globalThis as unknown as { wx?: SubscribeMessageCloudHost };
  return globalHost.wx?.cloud?.callFunction ? globalHost.wx : undefined;
}
