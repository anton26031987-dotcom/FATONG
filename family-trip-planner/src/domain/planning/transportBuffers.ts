import { formatChinaTime, HOTEL_SETTLE_MINUTES } from "./timeWindows";
import type { TransportSegment } from "@/domain/types";

export const DEFAULT_HUB_COMMUTE_MINUTES = 60;

export function getHubArrivalBufferMinutes(type: TransportSegment["type"]): number {
  if (type === "flight") return 120;
  if (type === "highSpeedRail") return 60;
  return 30;
}

export function getReturnDepartureCutoff(transport: TransportSegment, commuteMinutes = DEFAULT_HUB_COMMUTE_MINUTES): string {
  const bufferMinutes = getHubArrivalBufferMinutes(transport.type) + commuteMinutes;
  return formatChinaTime(new Date(new Date(transport.departureAt).getTime() - bufferMinutes * 60_000));
}

export function getSettleEndTime(arrivalAt: string, commuteMinutes = DEFAULT_HUB_COMMUTE_MINUTES): string {
  return formatChinaTime(new Date(new Date(arrivalAt).getTime() + (commuteMinutes + HOTEL_SETTLE_MINUTES) * 60_000));
}

export function hasEnoughFormalActivityTime(startAt: string, endAt: string): boolean {
  return new Date(endAt).getTime() - new Date(startAt).getTime() >= 120 * 60_000;
}
