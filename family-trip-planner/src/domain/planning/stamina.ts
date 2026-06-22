import type { FamilyMember, StaminaRules } from "@/domain/types";

export function getHouseholdStaminaRules(members: FamilyMember[]): StaminaRules {
  if (members.length === 0) {
    return {
      continuousHoursLimit: 4,
      restMinutesMin: 30,
      restMinutesMax: 60,
      afterRestHoursLimit: 2,
      dailyHoursLimit: 8
    };
  }
  return {
    continuousHoursLimit: Math.min(...members.map((member) => member.staminaRules.continuousHoursLimit)),
    restMinutesMin: Math.max(...members.map((member) => member.staminaRules.restMinutesMin)),
    restMinutesMax: Math.max(...members.map((member) => member.staminaRules.restMinutesMax)),
    afterRestHoursLimit: Math.min(...members.map((member) => member.staminaRules.afterRestHoursLimit)),
    dailyHoursLimit: Math.min(...members.map((member) => member.staminaRules.dailyHoursLimit))
  };
}

export function exceedsDailyStamina(minutes: number, members: FamilyMember[]): boolean {
  return minutes > getHouseholdStaminaRules(members).dailyHoursLimit * 60;
}

export function shouldInsertRest(continuousMinutes: number, members: FamilyMember[]): boolean {
  return continuousMinutes >= getHouseholdStaminaRules(members).continuousHoursLimit * 60;
}
