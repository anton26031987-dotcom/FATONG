import type { FamilyMember, RestaurantCandidate, StaminaRules } from "./types";

export const DEFAULT_STAMINA_RULES: StaminaRules = {
  continuousHoursLimit: 4,
  restMinutesMin: 30,
  restMinutesMax: 60,
  afterRestHoursLimit: 2,
  dailyHoursLimit: 8
};

export interface MemberValidationResult {
  valid: boolean;
  errors: string[];
}

export interface RestaurantRuleInput
  extends Pick<RestaurantCandidate, "cuisine" | "childFriendlyStatus" | "dishOptions" | "environmentType"> {
  dishes?: string[];
}

export function createFamilyMember(params: {
  ownerId: string;
  name: string;
  relationship: string;
  age: number;
  isAdult?: boolean;
  guardianRelation?: string;
  staminaRules?: StaminaRules;
  allergies?: string[];
  dietaryRestrictions?: string[];
  cuisinePreferences?: string[];
  spiceLevel?: FamilyMember["spiceLevel"];
  dislikedFoods?: string[];
  dislikedCuisines?: string[];
  now?: string;
}): FamilyMember {
  const now = params.now ?? new Date().toISOString();
  return {
    id: `member-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ownerId: params.ownerId,
    name: params.name.trim(),
    relationship: params.relationship.trim(),
    age: params.age,
    isAdult: params.isAdult ?? params.age >= 18,
    guardianRelation: params.guardianRelation?.trim() || undefined,
    staminaRules: params.staminaRules ?? DEFAULT_STAMINA_RULES,
    allergies: normalizeTextList(params.allergies ?? []),
    dietaryRestrictions: normalizeTextList(params.dietaryRestrictions ?? []),
    cuisinePreferences: normalizeTextList(params.cuisinePreferences ?? []),
    spiceLevel: params.spiceLevel,
    dislikedFoods: normalizeTextList(params.dislikedFoods ?? []),
    dislikedCuisines: normalizeTextList(params.dislikedCuisines ?? [])
  };
}

export function validateFamilyMember(member: FamilyMember, household: FamilyMember[] = []): MemberValidationResult {
  const errors: string[] = [];
  if (!member.name.trim()) {
    errors.push("姓名必填");
  }
  if (!member.relationship.trim()) {
    errors.push("关系必填");
  }
  if (!Number.isInteger(member.age) || member.age < 0 || member.age > 120) {
    errors.push("年龄必须在 0-120 岁之间");
  }
  if (member.isAdult !== (member.age >= 18)) {
    errors.push("成年人状态必须和年龄一致");
  }
  if (!member.isAdult && !member.guardianRelation?.trim()) {
    errors.push("儿童必须填写监护关系");
  }
  if (!member.isAdult && !household.some((item) => item.id !== member.id && item.isAdult)) {
    errors.push("儿童成员需要至少一名成年人同行档案");
  }
  if (member.staminaRules.restMinutesMax < member.staminaRules.restMinutesMin) {
    errors.push("最长休息时长不能小于最短休息时长");
  }
  if (member.staminaRules.continuousHoursLimit <= 0 || member.staminaRules.afterRestHoursLimit <= 0) {
    errors.push("体力活动时长必须大于 0");
  }
  if (member.staminaRules.dailyHoursLimit < member.staminaRules.continuousHoursLimit) {
    errors.push("全天活动上限不能小于连续活动上限");
  }
  return { valid: errors.length === 0, errors };
}

export function validateChildrenHaveAdult(members: FamilyMember[]): MemberValidationResult {
  const hasChild = members.some((member) => !member.isAdult);
  const hasAdult = members.some((member) => member.isAdult);
  return {
    valid: !hasChild || hasAdult,
    errors: hasChild && !hasAdult ? ["儿童必须跟随至少一名成年人"] : []
  };
}

export function validateMemberDeletion(members: FamilyMember[], memberId: string): MemberValidationResult {
  const remainingMembers = members.filter((member) => member.id !== memberId);
  const result = validateChildrenHaveAdult(remainingMembers);
  if (result.valid) {
    return result;
  }
  return {
    valid: false,
    errors: ["至少保留一名成年人，或先删除/调整儿童档案"]
  };
}

export function restaurantHasFoodForAll(members: FamilyMember[], restaurant: RestaurantRuleInput): boolean {
  return members.every((member) => getRestaurantBlockingReasons(member, restaurant).length === 0);
}

export function getRestaurantBlockingReasons(member: FamilyMember, restaurant: RestaurantRuleInput): string[] {
  const reasons: string[] = [];
  const cuisine = restaurant.cuisine?.trim();
  if (!member.isAdult && restaurant.childFriendlyStatus === "notFriendly") {
    reasons.push("儿童不友好");
  }
  if (!member.isAdult && isChildUnsafeEnvironment(restaurant.environmentType)) {
    reasons.push("儿童不适合酒吧或夜店环境");
  }
  if (!member.isAdult && !hasChildSafeNonSpicyDish(restaurant)) {
    reasons.push("儿童没有可吃的非辣菜");
  }
  if (cuisine && includesText(member.dislikedCuisines, cuisine)) {
    reasons.push(`不喜欢${cuisine}`);
  }
  if (cuisine && includesText(member.dietaryRestrictions, cuisine)) {
    reasons.push(`饮食禁忌包含${cuisine}`);
  }
  for (const dish of getDishNames(restaurant)) {
    if (includesText(member.allergies, dish)) {
      reasons.push(`过敏冲突：${dish}`);
    }
    if (includesText(member.dietaryRestrictions, dish)) {
      reasons.push(`饮食禁忌冲突：${dish}`);
    }
    if (includesText(member.dislikedFoods, dish)) {
      reasons.push(`不喜欢食物：${dish}`);
    }
  }
  return reasons;
}

export function normalizeTextList(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function includesText(values: string[], target: string): boolean {
  const normalizedTarget = target.trim().toLowerCase();
  return values.some((value) => normalizedTarget.includes(value.trim().toLowerCase()));
}

function isChildUnsafeEnvironment(environmentType: RestaurantCandidate["environmentType"]): boolean {
  return environmentType === "bar" || environmentType === "nightclub";
}

function hasChildSafeNonSpicyDish(restaurant: RestaurantRuleInput): boolean {
  return restaurant.dishOptions?.some((dish) => dish.childFriendly && dish.spiceLevel === "none") ?? false;
}

function getDishNames(restaurant: RestaurantRuleInput): string[] {
  return [...(restaurant.dishes ?? []), ...(restaurant.dishOptions?.map((dish) => dish.name) ?? [])];
}
