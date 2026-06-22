import { Text, View } from "@tarojs/components";
import Taro, { getCurrentInstance } from "@tarojs/taro";
import { useEffect, useMemo, useState } from "react";
import { CurrentItemActions } from "@/components/itinerary/CurrentItemActions";
import { DayDrawer } from "@/components/itinerary/DayDrawer";
import { TripMap } from "@/components/map/TripMap";
import { NotificationPanel } from "@/components/notifications/NotificationPanel";
import { QueueReplacementPanel } from "@/components/restaurant/QueueReplacementPanel";
import { GroupArrivalPanel } from "@/components/reroute/GroupArrivalPanel";
import { findCurrentItem, findNextStartableItem, getUnfinishedPreviousItemReminder } from "@/domain/itinerary/statusRules";
import { createWeatherReroutePlan } from "@/domain/weather/weatherRules";
import {
  addManualOriginToMapData,
  canCalculateRoutes,
  createManualOriginFromLocationChoice,
  createManualOriginFromMarker,
  type ManualLocationChoice,
  type ManualOrigin
} from "@/services/map/manualLocation";
import { createMapClient } from "@/services/map/tencentMapClient";
import type { TripMapData } from "@/services/map/mapClient";
import { launchNavigationToItem } from "@/services/navigation/navigationLauncher";
import { checkTripAlerts } from "@/services/alerts/tripAlertChecks";
import { createOfflineCache, getLatestReadyOfflineCache, getOfflineDisabledCapabilities, getOfflineTripMapData } from "@/services/offline/offlineCache";
import { createWeatherClient } from "@/services/weather/clientFactory";
import { useRerouteStore } from "@/store/rerouteStore";
import { useSessionStore } from "@/store/sessionStore";
import { useTripStore } from "@/store/tripStore";
import { chooseMarkerIndex, getActiveGroupPlan, getDisplayItems, getLocationHint, isMealItem } from "./detailHelpers";
import type { GeoLocation, ItineraryItem, Notification } from "@/domain/types";
import "./index.scss";

export default function TripDetailPage() {
  const tripId = getCurrentInstance().router?.params.id;
  const account = useSessionStore((state) => state.account);
  const repository = useSessionStore((state) => state.repository);
  const trips = useTripStore((state) => state.trips);
  const offlineCaches = useTripStore((state) => state.offlineCaches);
  const reroutePlans = useTripStore((state) => state.reroutePlans);
  const notifications = useTripStore((state) => state.notifications);
  const setRepository = useTripStore((state) => state.setRepository);
  const loadOwnerData = useTripStore((state) => state.loadOwnerData);
  const updateItineraryItemStatus = useTripStore((state) => state.updateItineraryItemStatus);
  const saveReroutePlan = useTripStore((state) => state.saveReroutePlan);
  const confirmReroutePlan = useTripStore((state) => state.confirmReroutePlan);
  const markRerouteGroupArrived = useTripStore((state) => state.markRerouteGroupArrived);
  const saveNotification = useTripStore((state) => state.saveNotification);
  const saveOfflineCache = useTripStore((state) => state.saveOfflineCache);
  const setRerouteDraft = useRerouteStore((state) => state.setDraft);
  const [baseMapData, setBaseMapData] = useState<TripMapData>({ markers: [], routes: [] });
  const [offline, setOffline] = useState(false);
  const [locationDenied, setLocationDenied] = useState(false);
  const [currentLocation, setCurrentLocation] = useState<GeoLocation>();
  const [manualOrigin, setManualOrigin] = useState<ManualOrigin>();
  const [checkingAlerts, setCheckingAlerts] = useState(false);
  const trip = trips.find((item) => item.id === tripId);
  const readyCache = tripId ? getLatestReadyOfflineCache(offlineCaches, tripId) : undefined;
  const displayItems = useMemo(() => getDisplayItems(trip, offline, readyCache), [offline, readyCache, trip]);
  const currentItem = findCurrentItem(displayItems);
  const nextStartableItem = findNextStartableItem(displayItems);
  const actionItem = currentItem ?? nextStartableItem;
  const activeDate = currentItem?.date ?? nextStartableItem?.date ?? displayItems[0]?.date ?? trip?.startDate;
  const dayItems = activeDate ? displayItems.filter((item) => item.date === activeDate) : [];
  const disabledCapabilities = getOfflineDisabledCapabilities(offline);
  const reminder = getUnfinishedPreviousItemReminder(displayItems, new Date().toISOString());
  const routeReady = canCalculateRoutes(locationDenied, manualOrigin) && Boolean(currentLocation ?? manualOrigin);
  const mapData = useMemo(() => addManualOriginToMapData(baseMapData, manualOrigin), [baseMapData, manualOrigin]);
  const locationHint = getLocationHint(locationDenied, manualOrigin);
  const liveRerouteLocation = manualOrigin?.location ?? currentLocation;
  const activeGroupPlan = getActiveGroupPlan(reroutePlans, trip?.id);
  const tripNotifications = notifications.filter((notification) => notification.tripId === trip?.id);

  useEffect(() => {
    setRepository(repository);
    if (account) {
      void loadOwnerData(account.id);
    }
  }, [account, loadOwnerData, repository, setRepository]);

  useEffect(() => {
    void Taro.getNetworkType()
      .then((result) => setOffline(result.networkType === "none"))
      .catch(() => setOffline(false));
  }, []);

  useEffect(() => {
    void Taro.getLocation({ type: "gcj02" })
      .then((result) => setCurrentLocation({ latitude: result.latitude, longitude: result.longitude }))
      .catch(() => setLocationDenied(true));
  }, []);

  useEffect(() => {
    let alive = true;

    async function buildMapData() {
      if (!trip) {
        setBaseMapData({ markers: [], routes: [] });
        return;
      }
      if (offline && readyCache) {
        setBaseMapData(getOfflineTripMapData(readyCache));
        return;
      }
      if (offline && !readyCache) {
        setBaseMapData({ markers: [], routes: [] });
        return;
      }

      const nextMapData = await createMapClient().buildTripMapData(trip, displayItems);
      if (alive) {
        setBaseMapData(nextMapData);
      }
    }

    void buildMapData();
    return () => {
      alive = false;
    };
  }, [displayItems, offline, readyCache, trip]);

  if (!trip) {
    return (
      <View className="detail-page">
        <View className="detail-overlay">
          <Text className="detail-title">未找到旅行</Text>
          <Text className="detail-description">请先从首页选择已确认的旅行。</Text>
        </View>
      </View>
    );
  }

  const handleStatus = async (status: ItineraryItem["status"]) => {
    const target = status === "inProgress" ? actionItem : currentItem;
    if (!target || offline) return;
    await updateItineraryItemStatus(trip.id, target.id, status);
  };

  const handleNavigate = async (item: ItineraryItem | undefined, requireStarted: boolean) => {
    if (requireStarted && !currentItem) {
      await Taro.showToast({ title: "请先点击开始行程", icon: "none" });
      return;
    }
    if (!item) return;
    if (!routeReady) {
      await Taro.showToast({ title: "请先手动选择当前位置", icon: "none" });
      return;
    }
    await launchNavigationToItem(trip, item);
  };

  const handleChooseManualOrigin = async () => {
    const chooseLocation = (Taro as unknown as { chooseLocation?: () => Promise<ManualLocationChoice> }).chooseLocation;
    if (chooseLocation) {
      try {
        const origin = createManualOriginFromLocationChoice(await chooseLocation());
        if (!origin) {
          await Taro.showToast({ title: "未选择有效位置", icon: "none" });
          return;
        }
        setManualOrigin(origin);
        await Taro.showToast({ title: "已设置当前位置", icon: "success" });
      } catch {
        await Taro.showToast({ title: "已取消手动定位", icon: "none" });
      }
      return;
    }

    const candidates = baseMapData.markers.slice(0, 6);
    if (candidates.length === 0) {
      await Taro.showToast({ title: "暂无可选地点", icon: "none" });
      return;
    }

    const selectedIndex = await chooseMarkerIndex(candidates.map((marker) => marker.title), Taro.showActionSheet);
    if (selectedIndex === undefined) return;

    const origin = createManualOriginFromMarker(candidates[selectedIndex]);
    if (!origin) return;
    setManualOrigin(origin);
    await Taro.showToast({ title: "已设置当前位置", icon: "success" });
  };

  const handleFatigueReroute = async () => {
    if (offline) {
      await Taro.showToast({ title: "离线时不能 AI 重排", icon: "none" });
      return;
    }
    if (!currentItem) {
      await Taro.showToast({ title: "请先点击开始行程", icon: "none" });
      return;
    }
    if (!routeReady) {
      await Taro.showToast({ title: "请先手动选择当前位置", icon: "none" });
      return;
    }
    const origin = manualOrigin?.location ?? currentLocation;
    if (!origin) {
      await Taro.showToast({ title: "请先手动选择当前位置", icon: "none" });
      return;
    }
    const locationQuery = `&lat=${origin.latitude}&lng=${origin.longitude}`;
    await Taro.navigateTo({ url: `/pages/reroute/index?id=${trip.id}&currentItemId=${currentItem.id}${locationQuery}` });
  };

  const handleCheckAlerts = async () => {
    if (offline) {
      await Taro.showToast({ title: "离线时不能更新天气提醒", icon: "none" });
      return;
    }
    setCheckingAlerts(true);
    try {
      const nextNotifications = await checkTripAlerts({
        trip,
        items: displayItems,
        caches: offlineCaches,
        weatherClient: createWeatherClient()
      });
      await Promise.all(nextNotifications.map((notification) => saveNotification(notification)));
      await Taro.showToast({ title: nextNotifications.length > 0 ? "提醒已更新" : "暂无天气风险", icon: "none" });
    } catch {
      await Taro.showToast({ title: "天气服务不可用", icon: "none" });
    } finally {
      setCheckingAlerts(false);
    }
  };

  const handleCreateWeatherReroute = async (notification: Notification) => {
    try {
      const plan = createWeatherReroutePlan({ trip, notification });
      await saveReroutePlan(plan);
      setRerouteDraft(plan);
      await saveNotification({ ...notification, status: "read" });
      await Taro.navigateTo({ url: `/pages/reroute/index?id=${trip.id}&planId=${plan.id}` });
    } catch (error) {
      await Taro.showToast({ title: error instanceof Error ? error.message : "生成天气重排失败", icon: "none" });
    }
  };

  const handleRetryOfflineCache = async () => {
    const cache = await createOfflineCache(trip, displayItems);
    await saveOfflineCache(cache);
    const offlineNotification = tripNotifications.find((notification) => notification.type === "offlineCache" && notification.status !== "read");
    if (offlineNotification) {
      await saveNotification({ ...offlineNotification, status: "read" });
    }
    await Taro.showToast({ title: "离线缓存已更新", icon: "success" });
  };

  return (
    <View className="detail-page">
      <TripMap mapData={mapData} offline={offline} onMapError={() => setLocationDenied(true)} />
      <View className="detail-overlay">
        <Text className="detail-title">{trip.title}</Text>
        <Text className="detail-description">
          {offline ? `离线可查看已缓存日程和基础路线；禁用：${disabledCapabilities.join("、")}` : "地图路线为主，底部抽屉上拉查看当天日程。"}
        </Text>
        {offline && !readyCache ? <Text className="warning-text">当前旅行没有可用离线缓存。</Text> : null}
      </View>
      <View className="bottom-drawer">
        <View className="drawer-grip" />
        <NotificationPanel
          notifications={tripNotifications}
          checking={checkingAlerts}
          onCheckAlerts={() => void handleCheckAlerts()}
          onCreateReroute={(notification) => void handleCreateWeatherReroute(notification)}
          onRetryOfflineCache={() => void handleRetryOfflineCache()}
        />
        <CurrentItemActions
          item={actionItem}
          started={Boolean(currentItem)}
          routeReady={routeReady}
          offline={offline}
          locationHint={locationHint}
          reminder={reminder}
          onStart={() => void handleStatus("inProgress")}
          onComplete={() => void handleStatus("completed")}
          onKeepGoing={() => void handleStatus("inProgress")}
          onSkip={() => void handleStatus("skipped")}
          onNavigate={() => void handleNavigate(currentItem, true)}
          onChooseManualLocation={() => void handleChooseManualOrigin()}
          onFatigueReroute={() => void handleFatigueReroute()}
        />
        {currentItem && isMealItem(currentItem) && !offline && liveRerouteLocation ? (
          <QueueReplacementPanel
            trip={trip}
            items={displayItems}
            currentLocation={liveRerouteLocation}
            onSaveReroutePlan={saveReroutePlan}
            onConfirmReroutePlan={confirmReroutePlan}
          />
        ) : null}
        <GroupArrivalPanel
          members={trip.members}
          plan={activeGroupPlan}
          onMarkArrived={(planId, groupId) => void markRerouteGroupArrived(planId, groupId)}
        />
        <DayDrawer
          trip={trip}
          date={activeDate ?? trip.startDate}
          items={dayItems}
          currentItemId={currentItem?.id}
          onNavigate={(item) => void handleNavigate(item, false)}
        />
      </View>
    </View>
  );
}
