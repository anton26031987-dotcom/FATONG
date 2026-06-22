import {
  cloneState,
  EMPTY_REPOSITORY_STATE,
  getCloudbaseConfig,
  type AppRepository,
  type CloudbaseConfig
} from "./repositories";
import { LocalRepository } from "./localRepository";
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

export interface CloudbaseRepositoryOptions {
  envId?: string;
  appId?: string;
}

export interface CloudFunctionHost {
  cloud?: {
    init?: (options: { env: string; traceUser: boolean }) => void;
    callFunction: (options: {
      name: string;
      data: {
        action: "loadState" | "saveState";
        state?: RepositoryState;
      };
    }) => Promise<{ result?: { state?: RepositoryState } }>;
  };
}

const SECURE_REPOSITORY_FUNCTION = "secureRepository";
let initializedEnvId: string | undefined;

export function createCloudbaseRepository(host = getCloudFunctionHost()): AppRepository {
  const config = getCloudbaseConfig();
  if (!config.envId || !host?.cloud?.callFunction) {
    return new LocalRepository();
  }
  try {
    initializeCloudbase(host, config);
    return new CloudbaseRepository(host, config);
  } catch (error) {
    console.warn("CloudBase repository initialization failed; falling back to local repository.", error);
    return new LocalRepository();
  }
}

export function readCloudbaseRepositoryOptions(): CloudbaseRepositoryOptions {
  return getCloudbaseConfig();
}

export class CloudbaseRepository implements AppRepository {
  constructor(
    private readonly host: CloudFunctionHost,
    private readonly config: CloudbaseConfig
  ) {}

  async loadState(): Promise<RepositoryState> {
    const response = await this.host.cloud!.callFunction({
      name: SECURE_REPOSITORY_FUNCTION,
      data: { action: "loadState" }
    });
    return { ...cloneState(EMPTY_REPOSITORY_STATE), ...(response.result?.state ?? {}) } as RepositoryState;
  }

  async saveState(state: RepositoryState): Promise<void> {
    await this.host.cloud!.callFunction({
      name: SECURE_REPOSITORY_FUNCTION,
      data: { action: "saveState", state }
    });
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
    return (await this.loadState()).trips.filter((trip) => trip.ownerId === ownerId && trip.status !== "deleted");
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
    return (await this.loadState()).reroutePlans.filter((plan) => plan.tripId === tripId);
  }

  async listFamilyMembers(ownerId: string): Promise<FamilyMember[]> {
    return (await this.loadState()).familyMembers.filter((member) => member.ownerId === ownerId);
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
    return (await this.loadState()).tripMemberSnapshots.filter((snapshot) => snapshot.tripId === tripId);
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
    return (await this.loadState()).notifications.filter((notification) => notification.tripId === tripId);
  }

  async saveOfflineCache(cache: OfflineCache): Promise<void> {
    const state = await this.loadState();
    state.offlineCaches = upsertById(state.offlineCaches, cache);
    await this.saveState(state);
  }

  async listOfflineCaches(tripId: string): Promise<OfflineCache[]> {
    return (await this.loadState()).offlineCaches.filter((cache) => cache.tripId === tripId);
  }

  async saveFeedback(feedback: Feedback): Promise<void> {
    const state = await this.loadState();
    state.feedback = upsertById(state.feedback, feedback);
    await this.saveState(state);
  }

  async listFeedback(tripId: string): Promise<Feedback[]> {
    return (await this.loadState()).feedback.filter((feedback) => feedback.tripId === tripId);
  }

  async cleanupExpiredAccountDeletions(now: string): Promise<string[]> {
    const state = await this.loadState();
    const nowTime = new Date(now).getTime();
    const expiredAccountIds = state.userAccounts
      .filter((account) => account.status === "deletionRequested")
      .filter((account) => account.deletionScheduledFor && new Date(account.deletionScheduledFor).getTime() <= nowTime)
      .map((account) => account.id);
    for (const accountId of expiredAccountIds) {
      await this.deleteAccountData(accountId);
    }
    return expiredAccountIds;
  }

  getConfig(): CloudbaseConfig {
    return this.config;
  }
}

function getCloudFunctionHost(): CloudFunctionHost | undefined {
  const globalHost = globalThis as unknown as { wx?: CloudFunctionHost };
  return globalHost.wx?.cloud?.callFunction ? globalHost.wx : undefined;
}

function initializeCloudbase(host: CloudFunctionHost, config: CloudbaseConfig): void {
  if (!config.envId || !host.cloud?.init || initializedEnvId === config.envId) {
    return;
  }
  host.cloud.init({ env: config.envId, traceUser: true });
  initializedEnvId = config.envId;
}

function upsertById<T extends { id: string }>(items: T[], item: T): T[] {
  return [...items.filter((existing) => existing.id !== item.id), item];
}
