import { createRequire } from "node:module";
import { describe, expect, it, vi } from "vitest";
import { SAMPLE_MEMBERS, SAMPLE_TRIP } from "@/domain/fixtures";
import {
  canUseWechatCloudLogin,
  cancelAccountDeletion,
  createMockAccount,
  loginWithWechat,
  requestAccountDeletion,
  type WechatAuthHost
} from "@/services/auth/authService";
import { createMemoryStorage, LocalRepository } from "@/services/storage/localRepository";
import { runStartupMaintenance } from "@/services/startup/startupMaintenance";
import type { TripMemberSnapshot } from "@/domain/types";

const testRequire = createRequire(import.meta.url);

describe("auth and repository behavior", () => {
  it("logs in through the secureRepository cloud function when CloudBase is configured", async () => {
    const account = {
      id: "owner-hash-demo",
      wechatOpenId: "openid-hash-demo",
      status: "active" as const,
      createdAt: "2026-06-18T00:00:00.000Z",
      updatedAt: "2026-06-18T00:00:00.000Z"
    };
    const calls: CloudLoginCall[] = [];
    const initCalls: Array<{ env: string; traceUser: boolean }> = [];
    const host: WechatAuthHost = {
      cloud: {
        init: (options) => {
          initCalls.push(options);
        },
        callFunction: async (options) => {
          calls.push(options);
          return { result: { account } };
        }
      }
    };

    await expect(loginWithWechat(host, { envId: "cloudbase-login-test" })).resolves.toEqual({ account, isMock: false });

    expect(initCalls).toEqual([{ env: "cloudbase-login-test", traceUser: true }]);
    expect(calls).toEqual([{ name: "secureRepository", data: { action: "getSession" } }]);
    expect(account.wechatOpenId).not.toContain("raw-openid");
  });

  it("falls back to local mock login only when CloudBase login is unavailable", async () => {
    const host: WechatAuthHost = {};

    expect(canUseWechatCloudLogin(host, { envId: "cloudbase-login-test" })).toBe(false);
    await expect(loginWithWechat(host, { envId: "cloudbase-login-test" })).resolves.toEqual({
      account: expect.objectContaining({ id: "user-demo", wechatOpenId: "mock-openid-demo" }),
      isMock: true
    });
  });

  it("rejects malformed cloud login accounts instead of silently using them", async () => {
    const host: WechatAuthHost = {
      cloud: {
        callFunction: async () => ({ result: { account: { id: "broken-account" } as never } })
      }
    };

    await expect(loginWithWechat(host, { envId: "cloudbase-login-test-invalid" })).rejects.toThrow("valid account");
  });

  it("secureRepository getSession hashes trusted OPENID and ignores spoofed request identity", async () => {
    const rawOpenId = "raw-openid-from-wechat";
    const spoofedOpenId = "spoofed-openid-from-client";
    const cloudMock = {
      DYNAMIC_CURRENT_ENV: "test-env",
      init: vi.fn(),
      database: vi.fn(() => ({
        collection: vi.fn(() => ({
          doc: vi.fn(() => ({
            get: vi.fn(),
            set: vi.fn()
          }))
        }))
      })),
      getWXContext: vi.fn(() => ({ OPENID: rawOpenId }))
    };
    const modulePath = testRequire.resolve("../cloudfunctions/secureRepository/index.js");
    const moduleConstructor = (await import("node:module")).default as unknown as NodeModuleLoader;
    const originalLoad = moduleConstructor._load;
    moduleConstructor._load = (request, parent, isMain) =>
      request === "wx-server-sdk" ? cloudMock : originalLoad(request, parent, isMain);
    delete testRequire.cache[modulePath];
    try {
      const secureRepository = testRequire(modulePath) as SecureRepositoryModule;
      const result = await secureRepository.main({ action: "getSession", OPENID: spoofedOpenId });
      const serialized = JSON.stringify(result);

      expect(result.account.id).toMatch(/^owner-[0-9a-f]{64}$/);
      expect(result.account.wechatOpenId).toMatch(/^openid-hash-[0-9a-f]{64}$/);
      expect(serialized).not.toContain(rawOpenId);
      expect(serialized).not.toContain(spoofedOpenId);
      expect(cloudMock.getWXContext).toHaveBeenCalled();
    } finally {
      moduleConstructor._load = originalLoad;
      delete testRequire.cache[modulePath];
    }
  });

  it("sets a 7-day recovery period for account deletion and can cancel it", () => {
    const account = createMockAccount("2026-06-16T00:00:00.000Z");
    const requested = requestAccountDeletion(account, "2026-06-16T00:00:00.000Z");

    expect(requested.status).toBe("deletionRequested");
    expect(requested.deletionScheduledFor).toBe("2026-06-23T00:00:00.000Z");

    const cancelled = cancelAccountDeletion(requested, "2026-06-17T00:00:00.000Z");
    expect(cancelled.status).toBe("active");
    expect(cancelled.deletionScheduledFor).toBeUndefined();
  });

  it("deletes a trip and related records without deleting family members", async () => {
    const repository = createTestRepository();
    await repository.saveFamilyMember(SAMPLE_MEMBERS[0]!);
    await repository.saveTrip(SAMPLE_TRIP);
    await repository.saveTripMemberSnapshots(createSnapshots());
    await repository.saveReroutePlan(createReroutePlan());
    await repository.saveOfflineCache({
      id: "cache-delete-trip",
      tripId: SAMPLE_TRIP.id,
      version: 1,
      status: "ready"
    });

    await repository.deleteTrip(SAMPLE_TRIP.id);

    await expect(repository.listTrips(SAMPLE_TRIP.ownerId)).resolves.toHaveLength(0);
    await expect(repository.listFamilyMembers(SAMPLE_TRIP.ownerId)).resolves.toHaveLength(1);
    await expect(repository.listTripMemberSnapshots(SAMPLE_TRIP.id)).resolves.toHaveLength(0);
    await expect(repository.listReroutePlans(SAMPLE_TRIP.id)).resolves.toHaveLength(0);
    await expect(repository.listOfflineCaches(SAMPLE_TRIP.id)).resolves.toHaveLength(0);
  });

  it("deletes a family member while preserving historical trip snapshots", async () => {
    const repository = createTestRepository();
    await repository.saveFamilyMember(SAMPLE_MEMBERS[0]!);
    await repository.saveTrip(SAMPLE_TRIP);
    await repository.saveTripMemberSnapshots(createSnapshots());

    await repository.deleteFamilyMember(SAMPLE_MEMBERS[0]!.id);

    await expect(repository.listFamilyMembers(SAMPLE_TRIP.ownerId)).resolves.toHaveLength(0);
    const snapshots = await repository.listTripMemberSnapshots(SAMPLE_TRIP.id);
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0]?.snapshotData.name).toBe(SAMPLE_MEMBERS[0]!.name);
  });

  it("cleans up expired account deletions and all owned data", async () => {
    const repository = createTestRepository();
    const activeAccount = createMockAccount("2026-06-16T00:00:00.000Z");
    const pendingDeletion = requestAccountDeletion(activeAccount, "2026-06-16T00:00:00.000Z");
    await repository.upsertUserAccount(pendingDeletion);
    await repository.saveFamilyMember(SAMPLE_MEMBERS[0]!);
    await repository.saveTrip(SAMPLE_TRIP);
    await repository.saveTripMemberSnapshots(createSnapshots());
    await repository.saveReroutePlan(createReroutePlan());
    await repository.savePreferenceInsight({
      id: "insight-demo",
      tripId: SAMPLE_TRIP.id,
      labels: ["偏休闲"],
      evidence: ["选择休闲节奏"],
      status: "confirmed",
      expiresAt: "2027-06-16T00:00:00.000Z"
    });
    await repository.saveOfflineCache({
      id: "cache-demo",
      tripId: SAMPLE_TRIP.id,
      version: 1,
      status: "ready",
      cachedAt: "2026-06-16T00:00:00.000Z"
    });
    await repository.saveFeedback({
      id: "feedback-demo",
      tripId: SAMPLE_TRIP.id,
      disputeCount: 0,
      rerouteFeedback: []
    });

    await expect(repository.cleanupExpiredAccountDeletions("2026-06-22T23:59:59.000Z")).resolves.toEqual([]);
    const deletedAccountIds = await repository.cleanupExpiredAccountDeletions("2026-06-23T00:00:00.000Z");

    expect(deletedAccountIds).toEqual([activeAccount.id]);
    await expect(repository.listTrips(activeAccount.id)).resolves.toHaveLength(0);
    await expect(repository.listFamilyMembers(activeAccount.id)).resolves.toHaveLength(0);
    await expect(repository.listTripMemberSnapshots(SAMPLE_TRIP.id)).resolves.toHaveLength(0);
    await expect(repository.listReroutePlans(SAMPLE_TRIP.id)).resolves.toHaveLength(0);
    await expect(repository.listPreferenceInsights(SAMPLE_TRIP.id)).resolves.toHaveLength(0);
    await expect(repository.listOfflineCaches(SAMPLE_TRIP.id)).resolves.toHaveLength(0);
    await expect(repository.listFeedback(SAMPLE_TRIP.id)).resolves.toHaveLength(0);
  });

  it("runs expired account cleanup during startup maintenance", async () => {
    const repository = createTestRepository();
    const activeAccount = createMockAccount("2026-06-16T00:00:00.000Z");
    await repository.upsertUserAccount(requestAccountDeletion(activeAccount, "2026-06-16T00:00:00.000Z"));
    await repository.saveFamilyMember(SAMPLE_MEMBERS[0]!);
    await repository.saveTrip(SAMPLE_TRIP);

    await runStartupMaintenance(repository, "2026-06-23T00:00:00.000Z");

    await expect(repository.listTrips(activeAccount.id)).resolves.toHaveLength(0);
    await expect(repository.listFamilyMembers(activeAccount.id)).resolves.toHaveLength(0);
  });

  it("persists preference insights, offline caches and feedback", async () => {
    const repository = createTestRepository();
    await repository.savePreferenceInsight({
      id: "insight-demo",
      tripId: SAMPLE_TRIP.id,
      labels: ["排队耐受低"],
      evidence: ["排队超过 60 分钟触发替换"],
      status: "pendingReview",
      expiresAt: "2027-06-16T00:00:00.000Z"
    });
    await repository.saveOfflineCache({
      id: "cache-demo",
      tripId: SAMPLE_TRIP.id,
      version: 1,
      status: "pending"
    });
    await repository.saveFeedback({
      id: "feedback-demo",
      tripId: SAMPLE_TRIP.id,
      directAcceptRateSignal: true,
      rerouteFeedback: [{ reroutePlanId: "reroute-demo", effective: true }]
    });
    await repository.saveReroutePlan(createReroutePlan());

    await expect(repository.listPreferenceInsights(SAMPLE_TRIP.id)).resolves.toHaveLength(1);
    await expect(repository.listOfflineCaches(SAMPLE_TRIP.id)).resolves.toHaveLength(1);
    await expect(repository.listFeedback(SAMPLE_TRIP.id)).resolves.toHaveLength(1);
    await expect(repository.listReroutePlans(SAMPLE_TRIP.id)).resolves.toHaveLength(1);
  });

  it("recovers when local persisted state is corrupted", async () => {
    const repository = new LocalRepository(createMemoryStorage("{broken-json"));

    await expect(repository.listTrips(SAMPLE_TRIP.ownerId)).resolves.toHaveLength(0);
    await repository.saveTrip(SAMPLE_TRIP);

    await expect(repository.listTrips(SAMPLE_TRIP.ownerId)).resolves.toHaveLength(1);
  });
});

function createTestRepository(): LocalRepository {
  return new LocalRepository(createMemoryStorage());
}

function createSnapshots(): TripMemberSnapshot[] {
  return [
    {
      tripId: SAMPLE_TRIP.id,
      sourceMemberId: SAMPLE_MEMBERS[0]!.id,
      snapshotData: SAMPLE_MEMBERS[0]!
    }
  ];
}

function createReroutePlan() {
  return {
    id: "reroute-demo",
    tripId: SAMPLE_TRIP.id,
    triggerType: "queueTooLong" as const,
    oldItems: [],
    newItems: [],
    diff: { removedItemIds: ["lunch-1"], addedItemIds: ["lunch-1-replace-alt"] },
    status: "draft" as const
  };
}

type CloudLoginCall = Parameters<NonNullable<WechatAuthHost["cloud"]>["callFunction"]>[0];
type NodeModuleLoader = {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};
type SecureRepositoryModule = {
  main: (event: unknown) => Promise<{ account: { id: string; wechatOpenId: string } }>;
};
