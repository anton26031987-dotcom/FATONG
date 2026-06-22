import { Button, Input, Text, View } from "@tarojs/components";
import Taro, { getCurrentInstance } from "@tarojs/taro";
import { useEffect, useMemo, useState } from "react";
import { createDefaultRerouteFeedback, createTripFeedback } from "@/domain/metrics/qualitySignals";
import { useSessionStore } from "@/store/sessionStore";
import { useTripStore } from "@/store/tripStore";
import type { Feedback } from "@/domain/types";
import "./index.scss";

export default function FeedbackPage() {
  const tripId = getCurrentInstance().router?.params.id;
  const account = useSessionStore((state) => state.account);
  const repository = useSessionStore((state) => state.repository);
  const trips = useTripStore((state) => state.trips);
  const reroutePlans = useTripStore((state) => state.reroutePlans);
  const feedback = useTripStore((state) => state.feedback);
  const setRepository = useTripStore((state) => state.setRepository);
  const loadOwnerData = useTripStore((state) => state.loadOwnerData);
  const saveFeedback = useTripStore((state) => state.saveFeedback);
  const [disputeCount, setDisputeCount] = useState("0");
  const [directAcceptRateSignal, setDirectAcceptRateSignal] = useState(true);
  const trip = trips.find((item) => item.id === tripId);
  const existingFeedback = feedback.find((item) => item.tripId === tripId);
  const defaultRerouteFeedback = useMemo(
    () => (tripId ? createDefaultRerouteFeedback(reroutePlans, tripId) : []),
    [reroutePlans, tripId]
  );
  const [rerouteFeedback, setRerouteFeedback] = useState<Feedback["rerouteFeedback"]>([]);

  useEffect(() => {
    setRepository(repository);
    if (account) {
      void loadOwnerData(account.id);
    }
  }, [account, loadOwnerData, repository, setRepository]);

  useEffect(() => {
    setRerouteFeedback(existingFeedback?.rerouteFeedback ?? defaultRerouteFeedback);
    if (existingFeedback?.disputeCount !== undefined) {
      setDisputeCount(String(existingFeedback.disputeCount));
    }
    if (existingFeedback?.directAcceptRateSignal !== undefined) {
      setDirectAcceptRateSignal(existingFeedback.directAcceptRateSignal);
    }
  }, [defaultRerouteFeedback, existingFeedback]);

  if (!trip) {
    return (
      <View className="feedback-page">
        <View className="feedback-card">
          <Text className="title">未找到旅行</Text>
          <Text className="description">请从历史旅行进入复盘。</Text>
        </View>
      </View>
    );
  }

  const handleSave = async () => {
    const parsedDisputeCount = Number(disputeCount);
    if (!Number.isInteger(parsedDisputeCount) || parsedDisputeCount < 0) {
      await Taro.showToast({ title: "请输入有效争执次数", icon: "none" });
      return;
    }
    const nextFeedback = createTripFeedback({
      tripId: trip.id,
      disputeCount: parsedDisputeCount,
      directAcceptRateSignal,
      rerouteFeedback
    });
    if (!nextFeedback) return;
    await saveFeedback(nextFeedback);
    await Taro.showToast({ title: "复盘已保存", icon: "success" });
    await Taro.navigateBack();
  };

  const handleSkip = async () => {
    await Taro.showToast({ title: "已跳过，本次不计入指标", icon: "none" });
    await Taro.navigateBack();
  };

  return (
    <View className="feedback-page">
      <View className="feedback-card">
        <Text className="eyebrow">旅行结束复盘</Text>
        <Text className="title">{trip.title}</Text>
        <Text className="description">只记录质量信号，不评价谁对谁错。跳过不会写入指标。</Text>
      </View>
      <View className="feedback-card">
        <Text className="field-label">这次旅行中发生争执的次数</Text>
        <Input className="field-input" type="number" value={disputeCount} onInput={(event) => setDisputeCount(event.detail.value)} />
        <Text className="section-title">AI 方案接受情况</Text>
        <Button className={directAcceptRateSignal ? "primary-button" : "secondary-button"} onClick={() => setDirectAcceptRateSignal(true)}>
          基本直接接受
        </Button>
        <Button className={!directAcceptRateSignal ? "primary-button" : "secondary-button"} onClick={() => setDirectAcceptRateSignal(false)}>
          修改后才接受
        </Button>
      </View>
      <View className="feedback-card">
        <Text className="section-title">途中重排是否有效</Text>
        {rerouteFeedback.length === 0 ? <Text className="description">本次旅行没有已确认重排。</Text> : null}
        {rerouteFeedback.map((item) => (
          <View key={item.reroutePlanId}>
            <Text className="description">{item.reroutePlanId}</Text>
            <Button className={item.effective ? "primary-button" : "secondary-button"} onClick={() => toggleRerouteFeedback(item.reroutePlanId, true)}>
              有效
            </Button>
            <Button className={!item.effective ? "primary-button" : "secondary-button"} onClick={() => toggleRerouteFeedback(item.reroutePlanId, false)}>
              无效
            </Button>
          </View>
        ))}
      </View>
      <View className="feedback-card">
        <Button className="primary-button" onClick={() => void handleSave()}>
          保存复盘
        </Button>
        <Button className="danger-button" onClick={() => void handleSkip()}>
          跳过，不计入指标
        </Button>
      </View>
    </View>
  );

  function toggleRerouteFeedback(reroutePlanId: string, effective: boolean) {
    setRerouteFeedback((current) => current.map((item) => (item.reroutePlanId === reroutePlanId ? { ...item, effective } : item)));
  }
}
