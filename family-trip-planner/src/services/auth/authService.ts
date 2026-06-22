import type { UserAccount } from "@/domain/types";
import { getCloudbaseConfig, type CloudbaseConfig } from "@/services/storage/repositories";

const RECOVERY_DAYS = 7;
const SECURE_REPOSITORY_FUNCTION = "secureRepository";

export interface AuthSession {
  account: UserAccount;
  isMock: boolean;
}

export interface WechatAuthHost {
  cloud?: {
    init?: (options: { env: string; traceUser: boolean }) => void;
    callFunction: (options: {
      name: string;
      data: {
        action: "getSession";
      };
    }) => Promise<{ result?: { account?: UserAccount } }>;
  };
}

let initializedAuthEnvId: string | undefined;

export function getDeletionSchedule(requestedAt: string): string {
  const requestedDate = new Date(requestedAt);
  requestedDate.setDate(requestedDate.getDate() + RECOVERY_DAYS);
  return requestedDate.toISOString();
}

export function createMockAccount(now = new Date().toISOString()): UserAccount {
  return {
    id: "user-demo",
    wechatOpenId: "mock-openid-demo",
    status: "active",
    createdAt: now,
    updatedAt: now
  };
}

export async function loginWithWechatMock(now = new Date().toISOString()): Promise<AuthSession> {
  return {
    account: createMockAccount(now),
    isMock: true
  };
}

export function canUseWechatCloudLogin(host = getWechatAuthHost(), config = getCloudbaseConfig()): boolean {
  return Boolean(config.envId && host?.cloud?.callFunction);
}

export async function loginWithWechat(
  host = getWechatAuthHost(),
  config = getCloudbaseConfig()
): Promise<AuthSession> {
  if (!canUseWechatCloudLogin(host, config)) {
    return loginWithWechatMock();
  }
  initializeCloudbase(host!, config);
  const response = await host!.cloud!.callFunction({
    name: SECURE_REPOSITORY_FUNCTION,
    data: { action: "getSession" }
  });
  const account = response.result?.account;
  if (!isValidUserAccount(account)) {
    throw new Error("Wechat cloud login did not return a valid account");
  }
  return { account, isMock: false };
}

export function requestAccountDeletion(account: UserAccount, requestedAt: string): UserAccount {
  return {
    ...account,
    status: "deletionRequested",
    deletionRequestedAt: requestedAt,
    deletionScheduledFor: getDeletionSchedule(requestedAt),
    updatedAt: requestedAt
  };
}

export function cancelAccountDeletion(account: UserAccount, now: string): UserAccount {
  return {
    ...account,
    status: "active",
    deletionRequestedAt: undefined,
    deletionScheduledFor: undefined,
    updatedAt: now
  };
}

function getWechatAuthHost(): WechatAuthHost | undefined {
  const globalHost = globalThis as unknown as { wx?: WechatAuthHost };
  return globalHost.wx?.cloud?.callFunction ? globalHost.wx : undefined;
}

function initializeCloudbase(host: WechatAuthHost, config: CloudbaseConfig): void {
  if (!config.envId || !host.cloud?.init || initializedAuthEnvId === config.envId) {
    return;
  }
  host.cloud.init({ env: config.envId, traceUser: true });
  initializedAuthEnvId = config.envId;
}

function isValidUserAccount(account: unknown): account is UserAccount {
  if (!account || typeof account !== "object") {
    return false;
  }
  const candidate = account as Partial<UserAccount>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.wechatOpenId === "string" &&
    candidate.status === "active" &&
    typeof candidate.createdAt === "string" &&
    typeof candidate.updatedAt === "string"
  );
}
