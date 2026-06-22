import type { ItineraryItem, ItineraryStatus } from "@/domain/types";

export function findCurrentItem(items: ItineraryItem[]): ItineraryItem | undefined {
  return items.find((item) => item.status === "inProgress");
}

export function findNextStartableItem(items: ItineraryItem[]): ItineraryItem | undefined {
  return [...items]
    .filter((item) => item.status === "notStarted")
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())[0];
}

export function updateItemStatus(items: ItineraryItem[], itemId: string, status: ItineraryStatus): ItineraryItem[] {
  return items.map((item) => (item.id === itemId ? { ...item, status } : item));
}

export function getUnfinishedPreviousItemReminder(items: ItineraryItem[], now: string): string | undefined {
  const sorted = [...items].sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
  const nowTime = new Date(now).getTime();
  for (let index = 1; index < sorted.length; index += 1) {
    const previous = sorted[index - 1]!;
    const current = sorted[index]!;
    if (new Date(current.startAt).getTime() <= nowTime && previous.status !== "completed" && previous.status !== "skipped") {
      return "上一项未完成且已到下一项计划时间，请负责人确认状态";
    }
  }
  return undefined;
}
