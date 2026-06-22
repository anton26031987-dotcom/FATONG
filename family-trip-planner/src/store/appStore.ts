import { create } from "zustand";
import { DEFAULT_ADAPTERS } from "@/services/adapters";
import type { ExternalServiceAdapters, Trip } from "@/domain/types";

interface AppState {
  hydrationStatus: "idle" | "loading" | "ready" | "error";
  currentTripId?: string;
  trips: Trip[];
  adapters: ExternalServiceAdapters;
  setHydrationStatus: (status: AppState["hydrationStatus"]) => void;
  setTrips: (trips: Trip[]) => void;
  setCurrentTripId: (tripId?: string) => void;
}

export const useAppStore = create<AppState>((set) => ({
  hydrationStatus: "idle",
  currentTripId: undefined,
  trips: [],
  adapters: DEFAULT_ADAPTERS,
  setHydrationStatus: (hydrationStatus) => set({ hydrationStatus }),
  setTrips: (trips) => set({ trips }),
  setCurrentTripId: (currentTripId) => set({ currentTripId })
}));
