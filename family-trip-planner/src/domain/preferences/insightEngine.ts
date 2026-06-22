import type { PreferenceInsight, Trip } from "@/domain/types";

const ONE_YEAR_MS = 365 * 24 * 60 * 60_000;

export interface PreferenceQuestion {
  id: string;
  question: string;
}

export interface PreferenceInsightDraft {
  insight?: PreferenceInsight;
  questions: PreferenceQuestion[];
}

export function buildPreferenceInsightDraft(trip: Trip, now = new Date()): PreferenceInsightDraft {
  const labels = collectPreferenceLabels(trip);
  const evidence = collectPreferenceEvidence(trip);
  const questions = collectPreferenceQuestions(trip);
  if (labels.length === 0 || evidence.length === 0) {
    return { questions: questions.length > 0 ? questions : [createQuestion("pace", "这趟更想休闲、均衡还是紧凑？")] };
  }
  return {
    insight: {
      id: `pref-${trip.id}`,
      tripId: trip.id,
      labels,
      evidence,
      status: "pendingReview",
      expiresAt: new Date(now.getTime() + ONE_YEAR_MS).toISOString()
    },
    questions
  };
}

function collectPreferenceLabels(trip: Trip): string[] {
  const labels = new Set<string>();
  if (trip.pace === "leisure") labels.add("休闲优先");
  if (trip.pace === "balanced") labels.add("均衡节奏");
  if (trip.pace === "compact") labels.add("紧凑打卡");
  if (trip.members.some((member) => !member.isAdult)) labels.add("儿童友好");
  if (trip.citySegments.some((city) => city.restaurantCandidates.some((restaurant) => restaurant.priority === "mustEat"))) {
    labels.add("有必吃餐厅");
  }
  if (trip.citySegments.some((city) => city.placeCandidates.some((place) => place.priority === "must"))) {
    labels.add("优先保障必去景点");
  }
  return [...labels];
}

function collectPreferenceEvidence(trip: Trip): string[] {
  const evidence: string[] = [`负责人选择了 ${trip.pace} 节奏`];
  const childCount = trip.members.filter((member) => !member.isAdult).length;
  if (childCount > 0) evidence.push(`同行包含 ${childCount} 名儿童，行程需提前结束并保留休息`);
  const mustPlaces = trip.citySegments.flatMap((city) => city.placeCandidates).filter((place) => place.priority === "must");
  if (mustPlaces.length > 0) evidence.push(`填写了 ${mustPlaces.length} 个必去景点`);
  const mustRestaurants = trip.citySegments.flatMap((city) => city.restaurantCandidates).filter((restaurant) => restaurant.priority === "mustEat");
  if (mustRestaurants.length > 0) evidence.push(`填写了 ${mustRestaurants.length} 个必吃餐厅`);
  return evidence;
}

function collectPreferenceQuestions(trip: Trip): PreferenceQuestion[] {
  const questions: PreferenceQuestion[] = [];
  if (trip.citySegments.every((city) => city.restaurantCandidates.length === 0)) {
    questions.push(createQuestion("food", "还没有餐饮偏好，要不要补充想吃的菜系或必吃餐厅？"));
  }
  if (trip.citySegments.some((city) => city.placeCandidates.every((place) => place.priority !== "must"))) {
    questions.push(createQuestion("mustPlaces", "是否需要标出每个城市的必去景点？"));
  }
  return questions;
}

function createQuestion(id: string, question: string): PreferenceQuestion {
  return { id, question };
}
