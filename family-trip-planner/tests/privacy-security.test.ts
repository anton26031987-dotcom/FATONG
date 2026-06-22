import { describe, expect, it, vi } from "vitest";
import { SAMPLE_TRIP } from "@/domain/fixtures";
import { buildInitialItineraryPrompt } from "@/services/ai/promptBuilders";
import { assertNoMemberNamesInPayload, buildMinimalTripPayload } from "@/services/privacy/dataMinimizer";
import { decryptField, encryptField, isEncrypted } from "@/services/privacy/encryption";
import { CloudbaseRepository, createCloudbaseRepository, type CloudFunctionHost } from "@/services/storage/cloudbaseRepository";
import { createMemoryStorage, LocalRepository } from "@/services/storage/localRepository";
import type { RepositoryState } from "@/domain/types";

describe("privacy minimization and sensitive field encryption", () => {
  it("builds third-party payload with only allowed travel facts", () => {
    const payload = buildMinimalTripPayload(SAMPLE_TRIP);
    const serialized = JSON.stringify(payload);

    expect(Object.keys(payload).sort()).toEqual(["anonymousPreferences", "cities", "dateRange"]);
    expect(serialized).toContain(SAMPLE_TRIP.citySegments[0]!.cityName);
    expect(serialized).toContain(SAMPLE_TRIP.citySegments[0]!.placeCandidates[0]!.name);
    expect(serialized).not.toContain(SAMPLE_TRIP.id);
    expect(serialized).not.toContain("traveler");
    expect(serialized).not.toContain("continuousHoursLimit");
    expect(serialized).not.toContain("dailyHoursLimit");
    expect(serialized).not.toContain(SAMPLE_TRIP.members[0]!.name);
    expect(serialized).not.toContain(SAMPLE_TRIP.members[1]!.name);
    expect(() => assertNoMemberNamesInPayload(payload, SAMPLE_TRIP.members.map((member) => member.name))).not.toThrow();
  });

  it("keeps AI prompt inside minimized travel facts", () => {
    const prompt = buildInitialItineraryPrompt(SAMPLE_TRIP);

    expect(prompt).toContain("城市");
    expect(prompt).toContain("景点");
    expect(prompt).toContain("匿名偏好");
    expect(prompt).not.toContain("旅行ID");
    expect(prompt).not.toContain("匿名成员");
    expect(prompt).not.toContain(SAMPLE_TRIP.id);
    for (const member of SAMPLE_TRIP.members) {
      expect(prompt).not.toContain(member.name);
    }
  });

  it("encrypts and decrypts sensitive fields through the adapter", async () => {
    const encrypted = await encryptField("hotel-address-and-openid", "user-demo-key");

    expect(isEncrypted(encrypted)).toBe(true);
    expect(encrypted).not.toContain("hotel-address");
    await expect(decryptField(encrypted, "user-demo-key")).resolves.toBe("hotel-address-and-openid");
  });

  it("encrypts sensitive repository fields at rest and decrypts on load", async () => {
    const storage = createMemoryStorage();
    const repository = new LocalRepository(storage);
    const trip = {
      ...SAMPLE_TRIP,
      citySegments: [
        {
          ...SAMPLE_TRIP.citySegments[0]!,
          hotelName: "Sensitive Hotel",
          hotelAddress: "Sensitive Address"
        }
      ]
    };

    await repository.upsertUserAccount({
      id: "user-demo",
      wechatOpenId: "openid-sensitive",
      status: "active",
      createdAt: "2026-06-16T00:00:00+08:00",
      updatedAt: "2026-06-16T00:00:00+08:00"
    });
    await repository.saveFamilyMember(SAMPLE_TRIP.members[0]!);
    await repository.saveTrip(trip);

    const raw = await storage.getItem("family-trip-planner.repository.v1");
    expect(raw).toBeDefined();
    expect(raw).not.toContain("openid-sensitive");
    expect(raw).not.toContain(SAMPLE_TRIP.members[0]!.name);
    expect(raw).not.toContain("Sensitive Hotel");
    await expect(repository.listTrips(SAMPLE_TRIP.ownerId)).resolves.toEqual([
      expect.objectContaining({
        citySegments: [expect.objectContaining({ hotelName: "Sensitive Hotel", hotelAddress: "Sensitive Address" })]
      })
    ]);
  });

  it("delegates production persistence to the secureRepository cloud function", async () => {
    const previousEnvId = process.env.TARO_APP_CLOUDBASE_ENV_ID;
    process.env.TARO_APP_CLOUDBASE_ENV_ID = "cloudbase-prod";

    try {
      const calls: CloudCallOptions[] = [];
      const initCalls: Array<{ env: string; traceUser: boolean }> = [];
      let serverState: RepositoryState | undefined;
      const host: CloudFunctionHost = {
        cloud: {
          init: (options) => {
            initCalls.push(options);
          },
          callFunction: async (options) => {
            calls.push(options);
            if (options.data.action === "saveState") {
              serverState = options.data.state;
              return { result: {} };
            }
            return { result: { state: serverState } };
          }
        }
      };

      const repository = createCloudbaseRepository(host);

      expect(repository).toBeInstanceOf(CloudbaseRepository);
      await repository.saveTrip(SAMPLE_TRIP);
      await expect(repository.listTrips(SAMPLE_TRIP.ownerId)).resolves.toHaveLength(1);
      expect(initCalls).toEqual([{ env: "cloudbase-prod", traceUser: true }]);
      expect(calls.every((call) => call.name === "secureRepository")).toBe(true);
      expect(calls.map((call) => call.data.action)).toEqual(["loadState", "saveState", "loadState"]);
    } finally {
      if (previousEnvId === undefined) {
        delete process.env.TARO_APP_CLOUDBASE_ENV_ID;
      } else {
        process.env.TARO_APP_CLOUDBASE_ENV_ID = previousEnvId;
      }
    }
  });

  it("falls back to local persistence when CloudBase initialization throws", async () => {
    const previousEnvId = process.env.TARO_APP_CLOUDBASE_ENV_ID;
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    process.env.TARO_APP_CLOUDBASE_ENV_ID = "cloudbase-prod-init-fails";

    try {
      const host: CloudFunctionHost = {
        cloud: {
          init: () => {
            throw new Error("cloud init unavailable");
          },
          callFunction: async () => ({ result: {} })
        }
      };

      const repository = createCloudbaseRepository(host);

      expect(repository).toBeInstanceOf(LocalRepository);
      await expect(repository.listTrips(SAMPLE_TRIP.ownerId)).resolves.toEqual([]);
      expect(warnSpy).toHaveBeenCalledWith(
        "CloudBase repository initialization failed; falling back to local repository.",
        expect.any(Error)
      );
    } finally {
      warnSpy.mockRestore();
      if (previousEnvId === undefined) {
        delete process.env.TARO_APP_CLOUDBASE_ENV_ID;
      } else {
        process.env.TARO_APP_CLOUDBASE_ENV_ID = previousEnvId;
      }
    }
  });
});

type CloudCallOptions = Parameters<NonNullable<CloudFunctionHost["cloud"]>["callFunction"]>[0];
