import { Button, Text, View } from "@tarojs/components";
import Taro, { getCurrentInstance } from "@tarojs/taro";
import { useEffect, useMemo, useState } from "react";
import { FatigueTrigger } from "@/components/reroute/FatigueTrigger";
import { GroupPlanEditor } from "@/components/reroute/GroupPlanEditor";
import { RerouteDiff } from "@/components/reroute/RerouteDiff";
import { createFatigueReroutePlan } from "@/domain/reroute/fatigueStrategy";
import { withTimeout } from "@/services/ai/aiClient";
import { createAiClient } from "@/services/ai/clientFactory";
import { buildMinimalTripPayload } from "@/services/privacy/dataMinimizer";
import { useRerouteStore } from "@/store/rerouteStore";
import { useSessionStore } from "@/store/sessionStore";
import { useTripStore } from "@/store/tripStore";
import type { ReroutePlan, Trip } from "@/domain/types";
import "./index.scss";

type GenerationStatus = "idle" | "generating" | "timeout" | "failed" | "ready";

export default function ReroutePage() {
  const params = getCurrentInstance().router?.params;
  const tripId = params?.id;
  const currentItemId = params?.currentItemId;
  const planId = params?.planId;
  const currentLocation = parseCurrentLocation(params?.lat, params?.lng);
  const account = useSessionStore((state) => state.account);
  const repository = useSessionStore((state) => state.repository);
  const trips = useTripStore((state) => state.trips);
  const setRepository = useTripStore((state) => state.setRepository);
  const loadOwnerData = useTripStore((state) => state.loadOwnerData);
  const saveReroutePlan = useTripStore((state) => state.saveReroutePlan);
  const confirmReroutePlan = useTripStore((state) => state.confirmReroutePlan);
  const reroutePlans = useTripStore((state) => state.reroutePlans);
  const draft = useRerouteStore((state) => state.draft);
  const setDraft = useRerouteStore((state) => state.setDraft);
  const clearDraft = useRerouteStore((state) => state.clearDraft);
  const hydrateAttemptCounts = useRerouteStore((state) => state.hydrateAttemptCounts);
  const getAttemptCount = useRerouteStore((state) => state.getAttemptCount);
  const canUseAiReroute = useRerouteStore((state) => state.canUseAiReroute);
  const recordAiRerouteAttempt = useRerouteStore((state) => state.recordAiRerouteAttempt);
  const [selectedMemberId, setSelectedMemberId] = useState<string>();
  const [generationStatus, setGenerationStatus] = useState<GenerationStatus>("idle");
  const [message, setMessage] = useState<string>();
  const [groupConfirmed, setGroupConfirmed] = useState(false);
  const [offline, setOffline] = useState(false);
  const trip = trips.find((item) => item.id === tripId);
  const persistedDraft = reroutePlans.find((plan) => plan.id === planId && plan.status === "draft");
  const activeDraft = draft?.tripId === tripId ? draft : persistedDraft;
  const activeDate = useMemo(() => getActiveDate(trip, currentItemId), [currentItemId, trip]);
  const attemptCount = trip && activeDate ? getAttemptCount(trip.id, activeDate) : 0;
  const locationReady = Boolean(currentLocation);
  const canGenerate = Boolean(trip && activeDate && !offline && locationReady && canUseAiReroute(trip.id, activeDate));

  useEffect(() => {
    setRepository(repository);
    if (account) {
      void loadOwnerData(account.id);
    }
  }, [account, loadOwnerData, repository, setRepository]);

  useEffect(() => {
    if (!selectedMemberId && trip?.members[0]) {
      setSelectedMemberId(trip.members[0].id);
    }
  }, [selectedMemberId, trip]);

  useEffect(() => {
    void Taro.getNetworkType()
      .then((result) => setOffline(result.networkType === "none"))
      .catch(() => setOffline(false));
  }, []);

  useEffect(() => {
    hydrateAttemptCounts(reroutePlans);
  }, [hydrateAttemptCounts, reroutePlans]);

  if (!trip) {
    return (
      <View className="reroute-page">
        <View className="reroute-card">
          <Text className="title">未找到旅行</Text>
          <Text className="description">请先从当前旅行页进入重排。</Text>
        </View>
      </View>
    );
  }

  const handleGenerateFatiguePlan = async () => {
    if (!selectedMemberId || !activeDate) return;
    if (offline) {
      setGenerationStatus("failed");
      setMessage("离线时只能查看已缓存行程，不能使用 AI 重排。");
      return;
    }
    if (!currentLocation) {
      setGenerationStatus("failed");
      setMessage("缺少当前位置：请返回当前旅行页，先手动选择当前位置，再进行现场 AI 重排。");
      return;
    }
    if (!canUseAiReroute(trip.id, activeDate)) {
      setGenerationStatus("failed");
      setMessage("当天已触发 20 次途中 AI 重排，禁止继续 AI 重排；仍可查看已有方案并手动调整。");
      return;
    }

    setGenerationStatus("generating");
    setMessage("目标 30 秒内返回，最长 60 秒；超时会保留原行程。");
    try {
      await saveReroutePlan(createAiRerouteAttemptPlan(trip.id, activeDate, selectedMemberId));
      recordAiRerouteAttempt(trip.id, activeDate);
      const aiClient = createAiClient();
      await withTimeout(aiClient.rerouteDay({ payload: buildMinimalTripPayload(trip), candidateItems: trip.itineraryItems, triggerType: "fatigue", currentItemId }));
      const draftResult = createFatigueReroutePlan({ trip, fatigueMemberId: selectedMemberId, currentItemId, currentLocation });
      setDraft(draftResult.plan);
      await saveReroutePlan(draftResult.plan);
      setGroupConfirmed(!draftResult.plan.groupPlan);
      setGenerationStatus("ready");
      setMessage(draftResult.prioritySteps.join(" / "));
    } catch (error) {
      setGenerationStatus(error instanceof Error && error.message.includes("timed out") ? "timeout" : "failed");
      setMessage(error instanceof Error ? error.message : "重排失败");
    }
  };

  const handleConfirm = async (plan: ReroutePlan) => {
    if (plan.groupPlan && !groupConfirmed) {
      await Taro.showToast({ title: "请先确认分组成员名单", icon: "none" });
      return;
    }
    await confirmReroutePlan(plan.id);
    clearDraft();
    await Taro.showToast({ title: "重排已生效", icon: "success" });
    await Taro.redirectTo({ url: `/pages/trips/detail/index?id=${trip.id}` });
  };

  const handleMarkGroupArrived = async (groupId: string) => {
    if (!activeDraft?.groupPlan) return;
    const updatedDraft: ReroutePlan = {
      ...activeDraft,
      groupPlan: {
        ...activeDraft.groupPlan,
        groups: activeDraft.groupPlan.groups.map((group) => (group.id === groupId ? { ...group, arrivalStatus: "arrived" as const } : group))
      }
    };
    setDraft(updatedDraft);
    await saveReroutePlan(updatedDraft);
  };

  return (
    <View className="reroute-page">
      <View className="reroute-card hero-card">
        <Text className="eyebrow">途中重排</Text>
        <Text className="title">{trip.title}</Text>
        <Text className="description">先生成草稿，展示取消/新增项目和分组方案；负责人确认后才会改正式行程。</Text>
      </View>
      <FatigueTrigger
        members={trip.members}
        selectedMemberId={selectedMemberId}
        disabled={!canGenerate || generationStatus === "generating"}
        attemptText={getAttemptText({ offline, locationReady, attemptCount })}
        onSelectMember={setSelectedMemberId}
        onGenerate={handleGenerateFatiguePlan}
      />
      {!canGenerate ? (
        <View className="reroute-card warning-card">
          <Text className="section-title">手动调整仍可用</Text>
          <Text className="description">AI 重排不可用时，可回到当前旅行页手动标记完成、跳过、继续进行，或在餐饮项目使用排队替换。</Text>
          <Button className="secondary-button" onClick={() => void Taro.navigateBack()}>
            返回当前旅行页
          </Button>
        </View>
      ) : null}
      {generationStatus !== "idle" ? (
        <View className={`reroute-card status-card ${generationStatus}`}>
          <Text className="section-title">{getStatusTitle(generationStatus)}</Text>
          <Text className="description">{message}</Text>
        </View>
      ) : null}
      {activeDraft ? (
        <>
          <RerouteDiff trip={trip} plan={activeDraft} />
          <GroupPlanEditor
            members={trip.members}
            groupPlan={activeDraft.groupPlan}
            confirmed={groupConfirmed}
            onConfirm={() => setGroupConfirmed(true)}
            onMarkArrived={(groupId) => void handleMarkGroupArrived(groupId)}
          />
          <View className="reroute-card">
            <Button className="primary-button" disabled={activeDraft.groupPlan ? !groupConfirmed : false} onClick={() => void handleConfirm(activeDraft)}>
              确认并更新当天行程
            </Button>
          </View>
        </>
      ) : null}
    </View>
  );
}

function getActiveDate(trip: Trip | undefined, currentItemId?: string): string | undefined {
  if (!trip) return undefined;
  const item =
    trip.itineraryItems.find((candidate) => candidate.id === currentItemId) ??
    trip.itineraryItems.find((candidate) => candidate.status === "inProgress") ??
    trip.itineraryItems.find((candidate) => candidate.status === "notStarted");
  return item?.date;
}

function getStatusTitle(status: GenerationStatus): string {
  const labels: Record<GenerationStatus, string> = {
    idle: "",
    generating: "生成中",
    timeout: "生成超时",
    failed: "生成失败",
    ready: "方案已生成"
  };
  return labels[status];
}

function getAttemptText(params: { offline: boolean; locationReady: boolean; attemptCount: number }): string {
  if (params.offline) return "当前离线：AI 重排已禁用";
  if (!params.locationReady) return "缺少当前位置：请先手动选择当前位置";
  return `当天 AI 重排次数：${params.attemptCount}/20`;
}

function parseCurrentLocation(lat?: string, lng?: string) {
  const latitude = lat ? Number(lat) : undefined;
  const longitude = lng ? Number(lng) : undefined;
  if (latitude === undefined || longitude === undefined || Number.isNaN(latitude) || Number.isNaN(longitude)) return undefined;
  return { latitude, longitude };
}

function createAiRerouteAttemptPlan(tripId: string, date: string, fatigueMemberId: string): ReroutePlan {
  const attemptedAt = new Date().toISOString();
  return {
    id: `reroute-attempt-${tripId}-${date}-${attemptedAt.replace(/[^0-9]/g, "")}`,
    tripId,
    triggerType: "fatigue",
    fatigueMemberId,
    attemptDate: date,
    attemptedAt,
    countsTowardDailyLimit: true,
    oldItems: [],
    newItems: [],
    diff: { removedItemIds: [], addedItemIds: [] },
    warnings: ["AI 重排尝试记录，用于每日 20 次限制"],
    status: "rejected"
  };
}
