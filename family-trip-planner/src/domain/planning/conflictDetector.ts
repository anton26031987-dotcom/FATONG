import { exceedsDailyStamina, getHouseholdStaminaRules } from "./stamina";
import { combineDateTime, getDailyEndTime } from "./timeWindows";
import { getReturnDepartureCutoff } from "./transportBuffers";
import type { FamilyMember, ItineraryItem, TransportSegment } from "@/domain/types";

export interface PlanningConflict {
  type: "timeOverlap" | "dailyEnd" | "stamina" | "continuousStamina" | "returnRisk";
  itemIds: string[];
  message: string;
}

export function detectPlanningConflicts(params: {
  items: ItineraryItem[];
  members: FamilyMember[];
  returnTransport?: TransportSegment;
}): PlanningConflict[] {
  return [
    ...detectTimeOverlaps(params.items),
    ...detectDailyEndViolations(params.items, params.members),
    ...detectContinuousStaminaViolations(params.items, params.members),
    ...detectDailyStaminaViolations(params.items, params.members),
    ...detectReturnRisk(params.items, params.returnTransport)
  ];
}

function detectTimeOverlaps(items: ItineraryItem[]): PlanningConflict[] {
  const sorted = [...items].sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
  const conflicts: PlanningConflict[] = [];
  for (let index = 1; index < sorted.length; index += 1) {
    const previous = sorted[index - 1]!;
    const current = sorted[index]!;
    if (new Date(current.startAt).getTime() < new Date(previous.endAt).getTime()) {
      conflicts.push({
        type: "timeOverlap",
        itemIds: [previous.id, current.id],
        message: "存在时间冲突"
      });
    }
  }
  return conflicts;
}

function detectDailyEndViolations(items: ItineraryItem[], members: FamilyMember[]): PlanningConflict[] {
  const endTime = getDailyEndTime(members);
  return items
    .filter((item) => new Date(item.endAt).getTime() > new Date(combineDateTime(item.date, endTime)).getTime())
    .map((item) => ({
      type: "dailyEnd" as const,
      itemIds: [item.id],
      message: `超过每日最晚结束时间 ${endTime}`
    }));
}

function detectDailyStaminaViolations(items: ItineraryItem[], members: FamilyMember[]): PlanningConflict[] {
  const dates = [...new Set(items.map((item) => item.date))];
  return dates
    .filter((date) => exceedsDailyStamina(sumStaminaMinutes(items.filter((item) => item.date === date)), members))
    .map((date) => ({
      type: "stamina" as const,
      itemIds: items.filter((item) => item.date === date).map((item) => item.id),
      message: `${date} 体力负荷超过家庭最低上限`
    }));
}

function detectContinuousStaminaViolations(items: ItineraryItem[], members: FamilyMember[]): PlanningConflict[] {
  const rules = getHouseholdStaminaRules(members);
  const dates = [...new Set(items.map((item) => item.date))];
  const conflicts: PlanningConflict[] = [];
  for (const date of dates) {
    let continuousMinutes = 0;
    let activityIds: string[] = [];
    const sorted = items.filter((item) => item.date === date).sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
    for (const item of sorted) {
      if (item.type === "rest" || item.type === "lunch" || item.type === "dinner") {
        continuousMinutes = 0;
        activityIds = [];
        continue;
      }
      if (item.type !== "place") continue;
      continuousMinutes += item.staminaLoad;
      activityIds.push(item.id);
      if (continuousMinutes > rules.continuousHoursLimit * 60) {
        conflicts.push({
          type: "continuousStamina",
          itemIds: [...activityIds],
          message: `连续游玩超过 ${rules.continuousHoursLimit} 小时，需要先安排休息`
        });
        continuousMinutes = item.staminaLoad;
        activityIds = [item.id];
      }
    }
  }
  return conflicts;
}

function detectReturnRisk(items: ItineraryItem[], returnTransport?: TransportSegment): PlanningConflict[] {
  if (!returnTransport) return [];
  const cutoff = getReturnDepartureCutoff(returnTransport);
  return items
    .filter((item) => item.date === returnTransport.departureAt.slice(0, 10))
    .filter((item) => new Date(item.endAt).getTime() > new Date(cutoff).getTime())
    .map((item) => ({
      type: "returnRisk" as const,
      itemIds: [item.id],
      message: "返程日项目结束过晚，可能赶不上返程交通"
    }));
}

function sumStaminaMinutes(items: ItineraryItem[]): number {
  return items.reduce((total, item) => total + item.staminaLoad, 0);
}
