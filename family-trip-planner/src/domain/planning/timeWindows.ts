import type { FamilyMember } from "@/domain/types";

export const MEAL_WINDOWS = {
  breakfast: { start: "07:00", end: "08:00" },
  lunch: { start: "12:00", end: "13:30" },
  dinner: { start: "18:00", end: "19:30" }
};

export const HOTEL_SETTLE_MINUTES = 60;

export function getDailyEndTime(members: FamilyMember[]): string {
  return members.some((member) => !member.isAdult) ? "20:00" : "21:00";
}

export function combineDateTime(date: string, time: string): string {
  return `${date}T${time}:00+08:00`;
}

export function addMinutes(isoLike: string, minutes: number): string {
  return formatChinaTime(new Date(new Date(isoLike).getTime() + minutes * 60_000));
}

export function minutesBetween(start: string, end: string): number {
  return Math.floor((new Date(end).getTime() - new Date(start).getTime()) / 60_000);
}

export function isSameDate(isoLike: string, date: string): boolean {
  return isoLike.slice(0, 10) === date;
}

export function getDatesBetween(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  for (let cursor = start; cursor.getTime() <= end.getTime(); cursor = new Date(cursor.getTime() + 86_400_000)) {
    dates.push(cursor.toISOString().slice(0, 10));
  }
  return dates;
}

export function formatChinaTime(date: Date): string {
  const chinaTime = new Date(date.getTime() + 8 * 60 * 60_000);
  return `${chinaTime.toISOString().slice(0, 19)}+08:00`;
}
