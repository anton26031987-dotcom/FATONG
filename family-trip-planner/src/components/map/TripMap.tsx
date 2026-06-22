import { Map, Text, View } from "@tarojs/components";
import { AccessibleStatusBadge } from "@/components/common/AccessibleStatusBadge";
import { StateView } from "@/components/common/StateView";
import type { RouteSummary, TripMapData } from "@/services/map/mapClient";
import "./trip-map.scss";

interface TripMapProps {
  mapData: TripMapData;
  offline: boolean;
  onMapError?: () => void;
}

export function TripMap({ mapData, offline, onMapError }: TripMapProps) {
  const center = mapData.center ?? mapData.markers[0]?.location;
  return (
    <View className="trip-map-shell">
      {center ? (
        <Map
          className="trip-map"
          latitude={center.latitude}
          longitude={center.longitude}
          markers={mapData.markers.map((marker, index) => ({
            id: index,
            title: marker.title,
            latitude: marker.location.latitude,
            longitude: marker.location.longitude,
            iconPath: "/assets/map-marker.svg",
            width: 32,
            height: 32
          }))}
          showLocation
          onError={() => onMapError?.()}
        />
      ) : (
        <View className="trip-map-empty">
          <StateView status="empty" title="暂无可显示地点" description="补充景点位置后，地图会显示路线和标记。" />
        </View>
      )}
      {offline ? (
        <View className="trip-map-badge">
          <AccessibleStatusBadge tone="warning" text="离线缓存模式" />
        </View>
      ) : null}
      {mapData.routes.length > 0 ? (
        <View className="route-summary-panel">
          <Text className="route-summary-title">基础路线</Text>
          {mapData.routes.slice(0, 3).map((route, index) => (
            <Text key={`${route.fromItemId}-${route.toItemId}-${index}`} className="route-summary-row">
              {formatRoute(route, index)}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function formatRoute(route: RouteSummary, index: number): string {
  return `路线 ${index + 1} · ${getModeLabel(route.mode)} · ${route.durationMinutes} 分钟 · ${formatDistance(route.distanceMeters)}`;
}

function formatDistance(distanceMeters: number): string {
  return distanceMeters >= 1000 ? `${(distanceMeters / 1000).toFixed(1)} 公里` : `${distanceMeters} 米`;
}

function getModeLabel(mode: RouteSummary["mode"]): string {
  const labels: Record<RouteSummary["mode"], string> = {
    taxi: "打车",
    transit: "公共交通",
    walking: "步行",
    none: "无需通勤"
  };
  return labels[mode];
}
