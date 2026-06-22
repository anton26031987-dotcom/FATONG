import { Button, Text, View } from "@tarojs/components";
import Taro, { getCurrentInstance } from "@tarojs/taro";
import { useEffect, useMemo, useState } from "react";
import { GenerationProgress } from "@/components/ai/GenerationProgress";
import { PreferenceInsightPanel } from "@/components/ai/PreferenceInsightPanel";
import { SnackRecommendationPanel } from "@/components/restaurant/SnackRecommendationPanel";
import { getItineraryItemLabel } from "@/domain/itinerary/itemLabels";
import { buildPreferenceInsightDraft } from "@/domain/preferences/insightEngine";
import { canGenerateAiItinerary, getActivePreferenceInsight, updatePreferenceInsightFromText, type InsightEditInput } from "@/domain/preferences/insightReview";
import type { PlanningConflict } from "@/domain/planning/conflictDetector";
import { detectPlanningConflicts } from "@/domain/planning/conflictDetector";
import { buildInitialItinerary, type ItineraryBuildResult, type SkippedPlaceReason } from "@/domain/planning/itineraryBuilder";
import { validateTripForGeneration } from "@/domain/tripValidation";
import { validateAiItinerary } from "@/services/ai/guardrails";
import { withTimeout } from "@/services/ai/aiClient";
import { createAiClient } from "@/services/ai/clientFactory";
import { buildMinimalTripPayload } from "@/services/privacy/dataMinimizer";
import { useSessionStore } from "@/store/sessionStore";
import { useTripStore } from "@/store/tripStore";
import type { ItineraryItem, PreferenceInsight, Trip } from "@/domain/types";
import "./index.scss";

type GenerationStatus = "idle" | "generating" | "timeout" | "failed" | "ready";

export default function TripPreviewPage() {
  const tripId = getCurrentInstance().router?.params.id;
  const account = useSessionStore((state) => state.account);
  const repository = useSessionStore((state) => state.repository);
  const trips = useTripStore((state) => state.trips);
  const preferenceInsights = useTripStore((state) => state.preferenceInsights);
  const setRepository = useTripStore((state) => state.setRepository);
  const loadOwnerData = useTripStore((state) => state.loadOwnerData);
  const confirmItinerary = useTripStore((state) => state.confirmItinerary);
  const savePreferenceInsight = useTripStore((state) => state.savePreferenceInsight);
  const clearPreferenceInsights = useTripStore((state) => state.clearPreferenceInsights);
  const [aiItems, setAiItems] = useState<ItineraryItem[]>();
  const [generationStatus, setGenerationStatus] = useState<GenerationStatus>("idle");
  const [generationMessage, setGenerationMessage] = useState<string>();
  const trip = trips.find((item) => item.id === tripId);
  const storedInsight = preferenceInsights.find((item) => item.tripId === tripId);
  const personalizationEnabled = trip?.personalizationEnabled ?? false;
  const insightDraft = useMemo(
    () => (trip?.personalizationEnabled ? buildPreferenceInsightDraft(trip) : undefined),
    [trip]
  );
  const activeInsight = personalizationEnabled
    ? getActivePreferenceInsight({ storedInsight, draftInsight: insightDraft?.insight })
    : undefined;
  const insightDisabled = !personalizationEnabled || storedInsight?.status === "deleted";
  const deterministicResult = useMemo(() => (trip ? buildInitialItinerary(trip) : undefined), [trip]);
  const generationValidation = useMemo(() => (trip ? validateTripForGeneration(trip) : undefined), [trip]);
  const canGenerateAi = canGenerateAiItinerary(activeInsight);
  const canGenerateItinerary = generationValidation?.canGenerate ?? false;
  const result = useMemo(
    () => (trip && deterministicResult ? mergeAiItems(trip, deterministicResult, aiItems) : undefined),
    [aiItems, deterministicResult, trip]
  );

  useEffect(() => {
    setRepository(repository);
    if (account) {
      void loadOwnerData(account.id);
    }
  }, [account, loadOwnerData, repository, setRepository]);

  if (!trip || !result) {
    return (
      <View className="preview-page">
        <View className="preview-card">
          <Text className="title">未找到旅行草稿</Text>
          <Text className="description">请先从首页创建旅行草稿。</Text>
        </View>
      </View>
    );
  }

  const handleGenerateWithAi = async () => {
    if (!deterministicResult) return;
    if (!canGenerateItinerary) {
      setGenerationStatus("failed");
      setGenerationMessage("请先补全或删除待确认景点，再生成候选行程。");
      return;
    }
    if (!canGenerateAi) {
      setGenerationStatus("failed");
      setGenerationMessage("请先确认或删除旅行偏好摘要，再生成 AI 候选行程。");
      return;
    }
    setGenerationStatus("generating");
    setGenerationMessage("最长等待 60 秒，超时会保留当前预览。");
    try {
      const aiClient = createAiClient();
      const response = await withTimeout(aiClient.generateInitialItinerary({ payload: buildMinimalTripPayload(trip), candidateItems: deterministicResult.items }));
      const guardrail = validateAiItinerary(trip, response.items);
      if (!guardrail.accepted) {
        throw new Error([...guardrail.errors, ...guardrail.conflicts.map((conflict) => conflict.message)].join("; ") || "AI 候选行程未通过规则校验");
      }
      setAiItems(response.items);
      setGenerationStatus("ready");
      setGenerationMessage("候选行程已通过返程、时间、体力和儿童规则校验。");
    } catch (error) {
      setAiItems(undefined);
      setGenerationStatus(error instanceof Error && error.message.includes("timed out") ? "timeout" : "failed");
      setGenerationMessage(error instanceof Error ? error.message : "AI 生成失败");
    }
  };

  const handleConfirmInsight = async () => {
    if (!trip.personalizationEnabled || !activeInsight) return;
    await savePreferenceInsight({ ...activeInsight, status: "confirmed" });
  };

  const handleSaveInsightEdit = async (input: InsightEditInput) => {
    if (!trip.personalizationEnabled || !activeInsight) return;
    try {
      await savePreferenceInsight(updatePreferenceInsightFromText(activeInsight, input));
    } catch (error) {
      await Taro.showToast({ title: error instanceof Error ? error.message : "摘要修改失败", icon: "none" });
    }
  };

  const handleDeleteInsight = async () => {
    if (!trip.personalizationEnabled || !activeInsight) return;
    await savePreferenceInsight({ ...activeInsight, status: "deleted" });
  };

  const handleClearInsightHistory = async () => {
    await clearPreferenceInsights(trip.id);
    if (trip.personalizationEnabled) {
      await savePreferenceInsight(createDeletedPreferenceInsight(trip));
    }
  };

  const handleConfirm = async () => {
    if (!canGenerateItinerary) {
      await Taro.showToast({ title: "请先处理待确认景点", icon: "none" });
      return;
    }
    if (result.conflicts.length > 0) return;
    await confirmItinerary(trip.id, result.items);
    await Taro.showToast({ title: "行程已确认", icon: "success" });
    await Taro.redirectTo({ url: `/pages/trips/detail/index?id=${trip.id}` });
  };

  const handleEditDraft = async () => {
    await Taro.navigateTo({ url: `/pages/trips/create/index?id=${trip.id}` });
  };

  return (
    <View className="preview-page">
      <View className="preview-card">
        <Text className="eyebrow">AI 候选 + 硬规则护栏</Text>
        <Text className="title">{trip.title}</Text>
        <Text className="description">AI 只能生成候选行程，负责人确认前不会写入正式行程；所有结果都要经过确定性规则校验。</Text>
        {trip.status === "draft" ? (
          <Button className="secondary-button" onClick={handleEditDraft}>
            编辑草稿
          </Button>
        ) : null}
        <Button className="secondary-button" disabled={generationStatus === "generating" || !canGenerateAi || !canGenerateItinerary} onClick={handleGenerateWithAi}>
          生成 AI 候选行程
        </Button>
        {!canGenerateItinerary ? <Text className="danger-text">请先补全或删除待确认景点，再生成候选行程。</Text> : null}
        {!canGenerateAi ? <Text className="danger-text">请先确认、修改后确认，或删除旅行偏好摘要。</Text> : null}
      </View>
      <PreferenceInsightPanel
        insight={activeInsight}
        disabled={insightDisabled}
        questions={insightDisabled ? [] : insightDraft?.questions.map((question) => question.question) ?? []}
        onConfirm={handleConfirmInsight}
        onSaveEdit={handleSaveInsightEdit}
        onDelete={handleDeleteInsight}
        onClearHistory={handleClearInsightHistory}
      />
      <GenerationProgress status={generationStatus} message={generationMessage} />
      {result.conflicts.length > 0 ? (
        <View className="preview-card danger-card">
          <Text className="section-title">保存前必须处理的冲突</Text>
          {result.conflicts.map((conflict) => (
            <Text key={`${conflict.type}-${conflict.itemIds.join("-")}`} className="danger-text">
              {formatConflictDetail(conflict, result.items, trip)}
            </Text>
          ))}
        </View>
      ) : null}
      {result.skippedPlaces.length > 0 ? (
        <View className="preview-card warning-card">
          <Text className="section-title">未排入正式行程</Text>
          {result.skippedPlaces.map((place) => (
            <Text key={`${place.placeId}-${place.reason}`} className="description">
              {getPlaceName(place.placeId, trip)}: {getSkippedReasonLabel(place.reason)}
            </Text>
          ))}
        </View>
      ) : null}
      {result.warnings.length > 0 ? (
        <View className="preview-card warning-card">
          <Text className="section-title">预算和餐饮提醒</Text>
          {result.warnings.map((warning) => (
            <Text key={warning} className="description">
              {warning}
            </Text>
          ))}
        </View>
      ) : null}
      <View className="preview-card">
        <SnackRecommendationPanel trip={trip} />
      </View>
      {groupItemsByDate(result.items).map((group) => (
        <View key={group.date} className="preview-card">
          <Text className="section-title">{group.date}</Text>
          {group.items.map((item) => (
            <Text key={item.id} className="itinerary-row">
              {formatTime(item.startAt)}-{formatTime(item.endAt)} · {getItineraryItemLabel(item, trip)}
            </Text>
          ))}
        </View>
      ))}
      <View className="preview-card">
        <Button className="primary-button" disabled={result.conflicts.length > 0 || !canGenerateItinerary} onClick={handleConfirm}>
          确认并保存行程
        </Button>
      </View>
    </View>
  );
}

function createDeletedPreferenceInsight(trip: Trip): PreferenceInsight {
  return {
    id: `pref-${trip.id}`,
    tripId: trip.id,
    labels: [],
    evidence: ["负责人已选择不使用旅行偏好摘要"],
    status: "deleted",
    expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60_000).toISOString()
  };
}

function mergeAiItems(trip: Trip, base: ItineraryBuildResult, aiItems?: ItineraryItem[]): ItineraryBuildResult {
  if (!aiItems) return base;
  const conflicts = detectPlanningConflicts({ items: aiItems, members: trip.members, returnTransport: trip.transportSegments.at(-1) });
  return { ...base, items: aiItems, conflicts };
}

function groupItemsByDate(items: ItineraryItem[]): Array<{ date: string; items: ItineraryItem[] }> {
  const dates = [...new Set(items.map((item) => item.date))];
  return dates.map((date) => ({ date, items: items.filter((item) => item.date === date) }));
}

function formatTime(value: string): string {
  return value.slice(11, 16);
}

function formatConflictDetail(conflict: PlanningConflict, items: ItineraryItem[], trip: Trip): string {
  const itemDetails = conflict.itemIds.map((id) => {
    const item = items.find((candidate) => candidate.id === id);
    return item ? `${getItineraryItemLabel(item, trip)} ${formatTime(item.startAt)}-${formatTime(item.endAt)}` : id;
  });
  return itemDetails.length > 0 ? `${conflict.message}: ${itemDetails.join("; ")}` : conflict.message;
}

function getPlaceName(placeId: string, trip: Trip): string {
  const place = trip.citySegments.flatMap((city) => city.placeCandidates).find((candidate) => candidate.id === placeId);
  return place?.name ?? placeId;
}

function getSkippedReasonLabel(reason: SkippedPlaceReason): string {
  const labels: Record<SkippedPlaceReason, string> = {
    missingLocation: "缺少位置",
    missingOpeningHours: "缺少开放时间",
    needsConfirmation: "待负责人确认",
    noTimeSlot: "当前节奏或时间窗排不下"
  };
  return labels[reason];
}
