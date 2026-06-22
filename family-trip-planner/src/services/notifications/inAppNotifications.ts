import type { Notification } from "@/domain/types";

export type NotificationDraft = Omit<Notification, "channel" | "status"> & {
  channel?: Notification["channel"];
  status?: Notification["status"];
};

export function createInAppNotification(draft: NotificationDraft): Notification {
  return {
    ...draft,
    channel: "inApp",
    status: draft.status ?? "scheduled"
  };
}

export function createSubscribeNotification(draft: NotificationDraft): Notification {
  return {
    ...draft,
    channel: "subscribeMessage",
    status: "sent"
  };
}
