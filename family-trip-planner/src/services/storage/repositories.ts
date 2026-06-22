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
import { getClientEnv } from "@/config/clientEnv";

export interface KeyValueStorage {
  getItem: (key: string) => Promise<string | undefined>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
}

export interface CloudbaseConfig {
  envId?: string;
  appId?: string;
}

export interface AppRepository {
  loadState: () => Promise<RepositoryState>;
  saveState: (state: RepositoryState) => Promise<void>;
  upsertUserAccount: (account: UserAccount) => Promise<void>;
  deleteAccountData: (accountId: string) => Promise<void>;
  listTrips: (ownerId: string) => Promise<Trip[]>;
  saveTrip: (trip: Trip) => Promise<void>;
  deleteTrip: (tripId: string) => Promise<void>;
  saveReroutePlan: (plan: ReroutePlan) => Promise<void>;
  listReroutePlans: (tripId: string) => Promise<ReroutePlan[]>;
  listFamilyMembers: (ownerId: string) => Promise<FamilyMember[]>;
  saveFamilyMember: (member: FamilyMember) => Promise<void>;
  deleteFamilyMember: (memberId: string) => Promise<void>;
  saveTripMemberSnapshots: (snapshots: TripMemberSnapshot[]) => Promise<void>;
  listTripMemberSnapshots: (tripId: string) => Promise<TripMemberSnapshot[]>;
  savePreferenceInsight: (insight: PreferenceInsight) => Promise<void>;
  listPreferenceInsights: (tripId: string) => Promise<PreferenceInsight[]>;
  clearPreferenceInsights: (tripId: string) => Promise<void>;
  saveNotification: (notification: Notification) => Promise<void>;
  listNotifications: (tripId: string) => Promise<Notification[]>;
  saveOfflineCache: (cache: OfflineCache) => Promise<void>;
  listOfflineCaches: (tripId: string) => Promise<OfflineCache[]>;
  saveFeedback: (feedback: Feedback) => Promise<void>;
  listFeedback: (tripId: string) => Promise<Feedback[]>;
  cleanupExpiredAccountDeletions: (now: string) => Promise<string[]>;
}

export const EMPTY_REPOSITORY_STATE: RepositoryState = {
  userAccounts: [],
  familyMembers: [],
  trips: [],
  tripMemberSnapshots: [],
  reroutePlans: [],
  preferenceInsights: [],
  notifications: [],
  offlineCaches: [],
  feedback: []
};

export function cloneState(state: RepositoryState): RepositoryState {
  return {
    userAccounts: [...state.userAccounts],
    familyMembers: [...state.familyMembers],
    trips: [...state.trips],
    tripMemberSnapshots: [...state.tripMemberSnapshots],
    reroutePlans: [...state.reroutePlans],
    preferenceInsights: [...state.preferenceInsights],
    notifications: [...state.notifications],
    offlineCaches: [...state.offlineCaches],
    feedback: [...state.feedback]
  };
}

export type PersistedEntity =
  | UserAccount
  | FamilyMember
  | Trip
  | TripMemberSnapshot
  | ReroutePlan
  | PreferenceInsight
  | Notification
  | OfflineCache
  | Feedback;

export function getCloudbaseConfig(): CloudbaseConfig {
  const env = getClientEnv();
  return {
    envId: env.TARO_APP_CLOUDBASE_ENV_ID,
    appId: env.TARO_APP_WECHAT_APP_ID
  };
}
