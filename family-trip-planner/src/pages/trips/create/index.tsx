import { Button, Input, Text, View } from "@tarojs/components";
import Taro, { getCurrentInstance } from "@tarojs/taro";
import { useEffect, useMemo, useRef, useState } from "react";
import { CitySegmentForm } from "@/components/trip/CitySegmentForm";
import { TransportForm } from "@/components/trip/TransportForm";
import { createTransportSegmentFromForm } from "@/components/trip/trip-form-utils";
import { useWechatSignIn } from "@/hooks/useWechatSignIn";
import {
  buildTripDraft,
  createTripMemberSnapshots,
  validateTripDraft
} from "@/domain/tripValidation";
import { useSessionStore } from "@/store/sessionStore";
import { useTripStore } from "@/store/tripStore";
import type { CitySegment, TransportSegment, TripPace } from "@/domain/types";
import {
  addCity,
  createDraftFormStateFromTrip,
  createDraftInput,
  createEmptyCity,
  createEmptyTransportForm,
  getTransportTitle,
  toggleMember,
  type TransportFormState
} from "./tripCreateHelpers";
import "./index.scss";

const INITIAL_CITY_ID = "city-0";

export default function TripCreatePage() {
  const tripId = getCurrentInstance().router?.params.id;
  const account = useSessionStore((state) => state.account);
  const repository = useSessionStore((state) => state.repository);
  const { isSigningIn, handleSignIn } = useWechatSignIn();
  const availableMembers = useTripStore((state) => state.members);
  const trips = useTripStore((state) => state.trips);
  const setRepository = useTripStore((state) => state.setRepository);
  const loadOwnerData = useTripStore((state) => state.loadOwnerData);
  const saveTripDraft = useTripStore((state) => state.saveTripDraft);
  const existingDraft = trips.find((item) => item.id === tripId && item.status === "draft");
  const initializedTripId = useRef<string>();
  const [title, setTitle] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [pace, setPace] = useState<TripPace>("leisure");
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [cities, setCities] = useState<CitySegment[]>([createEmptyCity(INITIAL_CITY_ID)]);
  const [placeTexts, setPlaceTexts] = useState<Record<string, string>>({ [INITIAL_CITY_ID]: "" });
  const [restaurantTexts, setRestaurantTexts] = useState<Record<string, string>>({ [INITIAL_CITY_ID]: "" });
  const [transportForms, setTransportForms] = useState<TransportFormState[]>([
    createEmptyTransportForm("transport-0"),
    createEmptyTransportForm("transport-1")
  ]);
  const transport = useMemo(
    () => transportForms.map((form) => createTransportSegmentFromForm({ ...form, id: form.id, tripId: "draft" })),
    [transportForms]
  );
  const memberOptions = useMemo(() => {
    const options = new Map((existingDraft?.members ?? []).map((member) => [member.id, member]));
    availableMembers.forEach((member) => options.set(member.id, member));
    return [...options.values()];
  }, [availableMembers, existingDraft]);
  const selectedMembers = useMemo(() => memberOptions.filter((member) => selectedMemberIds.includes(member.id)), [memberOptions, selectedMemberIds]);
  const draftInput = createDraftInput({
    accountId: account?.id,
    title,
    startDate,
    endDate,
    pace,
    selectedMembers,
    cities,
    transport
  });
  const validation = draftInput ? validateTripDraft(draftInput) : undefined;
  const isEditingDraft = Boolean(existingDraft);

  useEffect(() => {
    setRepository(repository);
    if (account) {
      void loadOwnerData(account.id);
    }
  }, [account, loadOwnerData, repository, setRepository]);

  useEffect(() => {
    if (!existingDraft || initializedTripId.current === existingDraft.id) return;
    const draftState = createDraftFormStateFromTrip(existingDraft);
    setTitle(draftState.title);
    setStartDate(draftState.startDate);
    setEndDate(draftState.endDate);
    setPace(draftState.pace);
    setSelectedMemberIds(draftState.selectedMemberIds);
    setCities(draftState.cities);
    setPlaceTexts(draftState.placeTexts);
    setRestaurantTexts(draftState.restaurantTexts);
    setTransportForms(draftState.transportForms);
    initializedTripId.current = existingDraft.id;
  }, [existingDraft]);

  if (!account) {
    return (
      <View className="trip-create-page">
        <View className="trip-card">
          <Text className="title">请先登录</Text>
          <Text className="description">旅行草稿需要归属到家庭旅行负责人账号。</Text>
          <Text className="description">点击后使用当前微信身份进入负责人账号，不会弹出额外授权资料页。</Text>
          <Button className="primary-button" disabled={isSigningIn} loading={isSigningIn} onClick={() => void handleSignIn()}>
            {isSigningIn ? "登录中..." : "微信一键登录"}
          </Button>
        </View>
      </View>
    );
  }

  const handleSave = async () => {
    if (!draftInput || !validation?.validDraft) {
      return;
    }
    const trip = buildTripDraft(draftInput, existingDraft);
    await saveTripDraft(trip, createTripMemberSnapshots(trip));
    await Taro.showToast({ title: isEditingDraft ? "旅行草稿已更新" : "旅行草稿已保存", icon: "success" });
    if (isEditingDraft) {
      await Taro.redirectTo({ url: `/pages/trips/preview/index?id=${trip.id}` });
      return;
    }
    await Taro.navigateBack();
  };

  return (
    <View className="trip-create-page">
      <View className="trip-card">
        <Text className="eyebrow">旅行草稿</Text>
        <Text className="title">{isEditingDraft ? "编辑旅行草稿" : "新建旅行草稿"}</Text>
        <Text className="description">先把城市、日期、成员、交通、景点和餐饮录清楚，再进入候选行程预览和负责人确认。</Text>
        <Text className="field-label">旅行名称，可留空</Text>
        <Input className="field-input" value={title} onInput={(event) => setTitle(event.detail.value)} />
        <Text className="field-label">开始日期</Text>
        <Input className="field-input" value={startDate} placeholder="2026-08-01" onInput={(event) => setStartDate(event.detail.value)} />
        <Text className="field-label">结束日期</Text>
        <Input className="field-input" value={endDate} placeholder="2026-08-04" onInput={(event) => setEndDate(event.detail.value)} />
        <Text className="field-label">节奏</Text>
        <View className="chip-row">
          {[
            { value: "leisure", label: "休闲" },
            { value: "balanced", label: "适中" },
            { value: "compact", label: "紧凑" }
          ].map((item) => (
            <Button
              key={item.value}
              className={pace === item.value ? "chip active" : "chip"}
              onClick={() => setPace(item.value as TripPace)}
            >
              {item.label}
            </Button>
          ))}
        </View>
      </View>

      <View className="trip-card">
        <Text className="section-title">同行成员</Text>
        {memberOptions.length === 0 ? (
          <Text className="description">还没有家庭成员档案，请先到“家庭成员”里添加。</Text>
        ) : null}
        <View className="chip-row">
          {memberOptions.map((member) => (
            <Button
              key={member.id}
              className={selectedMemberIds.includes(member.id) ? "chip active" : "chip"}
              onClick={() => toggleMember(member, selectedMemberIds, setSelectedMemberIds)}
            >
              {member.name}
            </Button>
          ))}
        </View>
      </View>

      {transportForms.map((form, index) => (
        <TransportForm
          key={form.id}
          segmentId={form.id}
          title={getTransportTitle(index, cities.length)}
          form={form}
          onChange={(nextForm, _segment) => {
            setTransportForms((items) => items.map((item) => (item.id === form.id ? { ...nextForm, id: form.id } : item)));
          }}
        />
      ))}

      {cities.map((city) => (
        <CitySegmentForm
          key={city.id}
          segment={city}
          placeText={placeTexts[city.id] ?? ""}
          restaurantText={restaurantTexts[city.id] ?? ""}
          onChange={(updatedCity) => setCities((items) => items.map((item) => (item.id === city.id ? updatedCity : item)))}
          onPlaceTextChange={(value) => setPlaceTexts((items) => ({ ...items, [city.id]: value }))}
          onRestaurantTextChange={(value) => setRestaurantTexts((items) => ({ ...items, [city.id]: value }))}
        />
      ))}

      <View className="trip-card">
        <Button
          className="secondary-button"
          onClick={() => addCity(cities, setCities, setPlaceTexts, setRestaurantTexts, setTransportForms)}
        >
          添加城市
        </Button>
        {cities.length > 1 ? (
          <Button
            className="danger-button"
            onClick={() => {
              setCities((items) => items.slice(0, -1));
              setTransportForms((items) => items.slice(0, Math.max(1, items.length - 1)));
            }}
          >
            删除最后一个城市
          </Button>
        ) : null}
        <Button
          className="secondary-button"
          onClick={() => setTransportForms((items) => [...items, createEmptyTransportForm(`transport-${items.length}`)])}
        >
          添加交通段
        </Button>
        <ValidationSummary validation={validation} cities={cities} />
        <Button className="primary-button" disabled={!validation?.validDraft} onClick={handleSave}>
          {isEditingDraft ? "更新旅行草稿" : "保存旅行草稿"}
        </Button>
      </View>
    </View>
  );
}

function ValidationSummary({
  validation,
  cities
}: {
  validation?: ReturnType<typeof validateTripDraft>;
  cities: CitySegment[];
}) {
  if (!validation) return null;
  const pendingPlaces = cities
    .flatMap((city) => city.placeCandidates.map((place) => ({ cityName: city.cityName, place })))
    .filter((item) => validation.pendingPlaceIds.includes(item.place.id));
  return (
    <View className="summary-box">
      <Text className="description">草稿状态：{validation.validDraft ? "可保存" : "缺少必填项"}</Text>
      <Text className="description">生成状态：{validation.canGenerate ? "输入完整" : "仍有待确认数据"}</Text>
      {validation.errors.map((error) => (
        <Text key={error} className="error-text">
          {error}
        </Text>
      ))}
      {validation.warnings.map((warning) => (
        <Text key={warning} className="warning-text">
          {warning}
        </Text>
      ))}
      {pendingPlaces.map((item) => (
        <Text key={item.place.id} className="warning-text">
          待确认景点：{item.cityName || "未填写城市"} · {item.place.name}
        </Text>
      ))}
    </View>
  );
}
