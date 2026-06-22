import { assertNoMemberNamesInPayload, buildMinimalTripPayload } from "@/services/privacy/dataMinimizer";
import type { RerouteTrigger, Trip } from "@/domain/types";

export function buildInitialItineraryPrompt(trip: Trip): string {
  return [
    "你是家庭旅行排程助手，只能基于已提供事实生成候选行程。",
    buildTripFacts(trip),
    "硬规则：返程缓冲、儿童结束时间、体力上限、餐饮窗口和待确认项目不得突破。",
    "禁止推断心理健康信息，禁止对儿童做心理画像。"
  ].join("\n");
}

export function buildReroutePrompt(params: { trip: Trip; triggerType: RerouteTrigger; currentItemId?: string }): string {
  return [
    "请只重排当天剩余候选行程，输出必须等待负责人确认。",
    `触发类型：${params.triggerType}`,
    params.currentItemId ? `当前项目：${params.currentItemId}` : "当前项目：未指定",
    buildTripFacts(params.trip),
    "如果无法满足硬约束，请说明原因，不要编造地点、天气、排队或评分。"
  ].join("\n");
}

export function buildPreferenceSummaryPrompt(trip: Trip): string {
  return [
    "请从显式旅行数据中提炼可解释的旅行偏好标签。",
    buildTripFacts(trip),
    "只允许输出旅行偏好，例如休闲优先、排队耐受低、儿童友好、偏好当地早餐。",
    "禁止输出焦虑、抑郁、控制欲等心理健康或性格诊断；禁止对儿童做画像。"
  ].join("\n");
}

function buildTripFacts(trip: Trip): string {
  const payload = buildMinimalTripPayload(trip);
  assertNoMemberNamesInPayload(payload, trip.members.map((member) => member.name));
  const cities = payload.cities.map((city) => `${city.cityName} ${city.startDate}至${city.endDate}`).join("；");
  const places = payload.cities.flatMap((city) => city.places.map((place) => `${city.cityName}:${place.name}/${place.priority}`)).join("；");
  return [
    `日期：${payload.dateRange.startDate}至${payload.dateRange.endDate}`,
    `城市：${cities}`,
    `景点：${places}`,
    `匿名偏好：${payload.anonymousPreferences.join("、") || "无"}`
  ].join("\n");
}
