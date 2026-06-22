import {
  cloneState,
  EMPTY_REPOSITORY_STATE,
  type AppRepository,
  type KeyValueStorage
} from "./repositories";
import { decryptRepositoryState, encryptRepositoryState } from "@/services/privacy/encryption";
import type {
  FamilyMember,
  Feedback,
  Notification,
  OfflineCache,
  PreferenceInsight,
  RepositoryState,
  ReroutePlan,
  Trip,
  TripMemberSnapshot,
  UserAccount
} from "@/domain/types";

const STORAGE_KEY = "family-trip-planner.repository.v1";

interface MiniProgramStorageHost {
  getStorageSync: <T = string>(key: string) => T;
  setStorageSync: (key: string, value: string) => void;
  removeStorageSync: (key: string) => void;
}

export function createMemoryStorage(initialValue?: string): KeyValueStorage {
  const data = new Map<string, string>();
  if (initialValue !== undefined) {
    data.set(STORAGE_KEY, initialValue);
  }
  return {
    getItem: async (key) => data.get(key),
    setItem: async (key, value) => {
      data.set(key, value);
    },
    removeItem: async (key) => {
      data.delete(key);
    }
  };
}

export function createTaroStorage(): KeyValueStorage {
  const globalStorage = globalThis as unknown as {
    wx?: MiniProgramStorageHost;
    Taro?: MiniProgramStorageHost;
  };
  const storage = globalStorage.wx ?? globalStorage.Taro;
  return {
    getItem: async (key) => {
      if (!storage) {
        return undefined;
      }
      try {
        return storage.getStorageSync<string>(key) || undefined;
      } catch {
        return undefined;
      }
    },
    setItem: async (key, value) => {
      if (!storage) {
        throw new Error("Mini program storage is unavailable");
      }
      storage.setStorageSync(key, value);
    },
    removeItem: async (key) => {
      if (!storage) {
        return;
      }
      storage.removeStorageSync(key);
    }
  };
}

export class LocalRepository implements AppRepository {
  constructor(private readonly storage: KeyValueStorage = createTaroStorage()) {}

  async loadState(): Promise<RepositoryState> {
    const raw = await this.storage.getItem(STORAGE_KEY);
    if (!raw) {
      return cloneState(EMPTY_REPOSITORY_STATE);
    }
    try {
      return await decryptRepositoryState({ ...cloneState(EMPTY_REPOSITORY_STATE), ...JSON.parse(raw) } as RepositoryState);
    } catch {
      await this.storage.removeItem(STORAGE_KEY);
      return cloneState(EMPTY_REPOSITORY_STATE);
    }
  }

  async saveState(state: RepositoryState): Promise<void> {
    await this.storage.setItem(STORAGE_KEY, JSON.stringify(await encryptRepositoryState(state)));
  }

  async upsertUserAccount(account: UserAccount): Promise<void> {
    const state = await this.loadState();
    state.userAccounts = upsertById(state.userAccounts, account);
    await this.saveState(state);
  }

  async deleteAccountData(accountId: string): Promise<void> {
    const state = await this.loadState();
    const tripIds = new Set(state.trips.filter((trip) => trip.ownerId === accountId).map((trip) => trip.id));
    state.userAccounts = state.userAccounts.filter((account) => account.id !== accountId);
    state.familyMembers = state.familyMembers.filter((member) => member.ownerId !== accountId);
    state.trips = state.trips.filter((trip) => trip.ownerId !== accountId);
    state.tripMemberSnapshots = state.tripMemberSnapshots.filter((snapshot) => !tripIds.has(snapshot.tripId));
    state.reroutePlans = state.reroutePlans.filter((plan) => !tripIds.has(plan.tripId));
    state.preferenceInsights = state.preferenceInsights.filter((insight) => !tripIds.has(insight.tripId));
    state.notifications = state.notifications.filter((notification) => !tripIds.has(notification.tripId));
    state.offlineCaches = state.offlineCaches.filter((cache) => !tripIds.has(cache.tripId));
    state.feedback = state.feedback.filter((feedback) => !tripIds.has(feedback.tripId));
    await this.saveState(state);
  }

  async listTrips(ownerId: string): Promise<Trip[]> {
    const state = await this.loadState();
    return state.trips.filter((trip) => trip.ownerId === ownerId && trip.status !== "deleted");
  }

  async saveTrip(trip: Trip): Promise<void> {
    const state = await this.loadState();
    state.trips = upsertById(state.trips, trip);
    await this.saveState(state);
  }

  async deleteTrip(tripId: string): Promise<void> {
    const state = await this.loadState();
    state.trips = state.trips.filter((trip) => trip.id !== tripId);
    state.reroutePlans = state.reroutePlans.filter((plan) => plan.tripId !== tripId);
    state.preferenceInsights = state.preferenceInsights.filter((insight) => insight.tripId !== tripId);
    state.notifications = state.notifications.filter((notification) => notification.tripId !== tripId);
    state.offlineCaches = state.offlineCaches.filter((cache) => cache.tripId !== tripId);
    state.feedback = state.feedback.filter((feedback) => feedback.tripId !== tripId);
    state.tripMemberSnapshots = state.tripMemberSnapshots.filter((snapshot) => snapshot.tripId !== tripId);
    await this.saveState(state);
  }

  async saveReroutePlan(plan: ReroutePlan): Promise<void> {
    const state = await this.loadState();
    state.reroutePlans = upsertById(state.reroutePlans, plan);
    await this.saveState(state);
  }

  async listReroutePlans(tripId: string): Promise<ReroutePlan[]> {
    const state = await this.loadState();
    return state.reroutePlans.filter((plan) => plan.tripId === tripId);
  }

  async listFamilyMembers(ownerId: string): Promise<FamilyMember[]> {
    const state = await this.loadState();
    return state.familyMembers.filter((member) => member.ownerId === ownerId);
  }

  async saveFamilyMember(member: FamilyMember): Promise<void> {
    const state = await this.loadState();
    state.familyMembers = upsertById(state.familyMembers, member);
    await this.saveState(state);
  }

  async deleteFamilyMember(memberId: string): Promise<void> {
    const state = await this.loadState();
    state.familyMembers = state.familyMembers.filter((member) => member.id !== memberId);
    await this.saveState(state);
  }

  async saveTripMemberSnapshots(snapshots: TripMemberSnapshot[]): Promise<void> {
    const state = await this.loadState();
    const keys = new Set(snapshots.map((snapshot) => `${snapshot.tripId}:${snapshot.sourceMemberId}`));
    state.tripMemberSnapshots = [
      ...state.tripMemberSnapshots.filter((snapshot) => !keys.has(`${snapshot.tripId}:${snapshot.sourceMemberId}`)),
      ...snapshots
    ];
    await this.saveState(state);
  }

  async listTripMemberSnapshots(tripId: string): Promise<TripMemberSnapshot[]> {
    const state = await this.loadState();
    return state.tripMemberSnapshots.filter((snapshot) => snapshot.tripId === tripId);
  }

  async savePreferenceInsight(insight: PreferenceInsight): Promise<void> {
    const state = await this.loadState();
    const trip = state.trips.find((item) => item.id === insight.tripId);
    if (trip && !trip.personalizationEnabled) {
      return;
    }
    state.preferenceInsights = upsertById(state.preferenceInsights, insight);
    await this.saveState(state);
  }

  async listPreferenceInsights(tripId: string): Promise<PreferenceInsight[]> {
    const state = await this.loadState();
    const now = Date.now();
    const activeInsights = state.preferenceInsights.filter((insight) => new Date(insight.expiresAt).getTime() > now);
    if (activeInsights.length !== state.preferenceInsights.length) {
      state.preferenceInsights = activeInsights;
      await this.saveState(state);
    }
    return activeInsights.filter((insight) => insight.tripId === tripId);
  }

  async clearPreferenceInsights(tripId: string): Promise<void> {
    const state = await this.loadState();
    state.preferenceInsights = state.preferenceInsights.filter((insight) => insight.tripId !== tripId);
    await this.saveState(state);
  }

  async saveNotification(notification: Notification): Promise<void> {
    const state = await this.loadState();
    state.notifications = upsertById(state.notifications, notification);
    await this.saveState(state);
  }

  async listNotifications(tripId: string): Promise<Notification[]> {
    const state = await this.loadState();
    return state.notifications.filter((notification) => notification.tripId === tripId);
  }

  async saveOfflineCache(cache: OfflineCache): Promise<void> {
    const state = await this.loadState();
    state.offlineCaches = upsertById(state.offlineCaches, cache);
    await this.saveState(state);
  }

  async listOfflineCaches(tripId: string): Promise<OfflineCache[]> {
    const state = await this.loadState();
    return state.offlineCaches.filter((cache) => cache.tripId === tripId);
  }

  async saveFeedback(feedback: Feedback): Promise<void> {
    const state = await this.loadState();
    state.feedback = upsertById(state.feedback, feedback);
    await this.saveState(state);
  }

  async listFeedback(tripId: string): Promise<Feedback[]> {
    const state = await this.loadState();
    return state.feedback.filter((feedback) => feedback.tripId === tripId);
  }

  async cleanupExpiredAccountDeletions(now: string): Promise<string[]> {
    const state = await this.loadState();
    const nowTime = new Date(now).getTime();
    const expiredAccountIds = state.userAccounts
      .filter((account) => account.status === "deletionRequested")
      .filter((account) => account.deletionScheduledFor && new Date(account.deletionScheduledFor).getTime() <= nowTime)
      .map((account) => account.id);

    for (const accountId of expiredAccountIds) {
      const latestState = await this.loadState();
      const tripIds = new Set(latestState.trips.filter((trip) => trip.ownerId === accountId).map((trip) => trip.id));
      latestState.userAccounts = latestState.userAccounts.filter((account) => account.id !== accountId);
      latestState.familyMembers = latestState.familyMembers.filter((member) => member.ownerId !== accountId);
      latestState.trips = latestState.trips.filter((trip) => trip.ownerId !== accountId);
      latestState.tripMemberSnapshots = latestState.tripMemberSnapshots.filter(
        (snapshot) => !tripIds.has(snapshot.tripId)
      );
      latestState.reroutePlans = latestState.reroutePlans.filter((plan) => !tripIds.has(plan.tripId));
      latestState.preferenceInsights = latestState.preferenceInsights.filter((insight) => !tripIds.has(insight.tripId));
      latestState.notifications = latestState.notifications.filter((notification) => !tripIds.has(notification.tripId));
      latestState.offlineCaches = latestState.offlineCaches.filter((cache) => !tripIds.has(cache.tripId));
      latestState.feedback = latestState.feedback.filter((feedback) => !tripIds.has(feedback.tripId));
      await this.saveState(latestState);
    }

    return expiredAccountIds;
  }
}

function upsertById<T extends { id: string }>(items: T[], item: T): T[] {
  return [...items.filter((existing) => existing.id !== item.id), item];
}
