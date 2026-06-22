import { useEffect, useRef } from "react";
import { runAutoTripAlertChecks } from "@/services/alerts/autoTripAlerts";
import { createWeatherClient } from "@/services/weather/clientFactory";
import type { Notification, OfflineCache, Trip } from "@/domain/types";

export function useAutoTripAlerts(params: {
  enabled: boolean;
  trips: Trip[];
  offlineCaches: OfflineCache[];
  saveNotification: (notification: Notification) => Promise<void>;
}) {
  const checkedTripIds = useRef(new Set<string>());

  useEffect(() => {
    if (!params.enabled) return;
    const eligibleTrips = params.trips.filter((trip) => trip.status === "planned" || trip.status === "active");
    const uncheckedTrips = eligibleTrips.filter((trip) => !checkedTripIds.current.has(trip.id));
    if (uncheckedTrips.length === 0) return;

    let cancelled = false;
    async function runChecks() {
      uncheckedTrips.forEach((trip) => checkedTripIds.current.add(trip.id));
      if (cancelled) return;
      await runAutoTripAlertChecks({
        trips: uncheckedTrips,
        offlineCaches: params.offlineCaches,
        weatherClient: createWeatherClient(),
        saveNotification: params.saveNotification
      });
    }

    void runChecks();
    return () => {
      cancelled = true;
    };
  }, [params.enabled, params.offlineCaches, params.saveNotification, params.trips]);
}
