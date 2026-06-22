import { afterEach, describe, expect, it, vi } from "vitest";

describe("session store", () => {
  afterEach(() => {
    delete process.env.TARO_APP_CLOUDBASE_ENV_ID;
    delete (globalThis as { wx?: unknown }).wx;
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("falls back to a local demo session when CloudBase login rejects", async () => {
    process.env.TARO_APP_CLOUDBASE_ENV_ID = "missing-env";
    const callFunction = vi.fn(async () => {
      throw new Error("Env Not Exists");
    });
    (globalThis as MiniProgramGlobal).wx = {
      cloud: {
        init: vi.fn(),
        callFunction
      },
      getStorageSync: vi.fn(() => ""),
      setStorageSync: vi.fn(),
      removeStorageSync: vi.fn()
    };
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    const { useSessionStore } = await import("@/store/sessionStore");
    await expect(useSessionStore.getState().signInWithWechat()).resolves.toBe("mock");

    const state = useSessionStore.getState();
    expect(state.status).toBe("signedIn");
    expect(state.isMockSession).toBe(true);
    expect(state.account).toEqual(expect.objectContaining({ id: "user-demo", wechatOpenId: "mock-openid-demo" }));
    expect(warnSpy).toHaveBeenCalledWith(
      "WeChat cloud login failed; falling back to local demo session.",
      expect.any(Error)
    );
  });

  it("falls back to a local demo session when CloudBase login times out", async () => {
    vi.useFakeTimers();
    process.env.TARO_APP_CLOUDBASE_ENV_ID = "slow-env";
    (globalThis as MiniProgramGlobal).wx = {
      cloud: {
        init: vi.fn(),
        callFunction: vi.fn(() => new Promise(() => undefined))
      },
      getStorageSync: vi.fn(() => ""),
      setStorageSync: vi.fn(),
      removeStorageSync: vi.fn()
    };
    vi.spyOn(console, "warn").mockImplementation(() => undefined);

    const { useSessionStore } = await import("@/store/sessionStore");
    const login = useSessionStore.getState().signInWithWechat();
    expect(useSessionStore.getState().status).toBe("signingIn");

    await vi.advanceTimersByTimeAsync(2500);
    await expect(login).resolves.toBe("mock");

    const state = useSessionStore.getState();
    expect(state.status).toBe("signedIn");
    expect(state.isMockSession).toBe(true);
    expect(state.account).toEqual(expect.objectContaining({ id: "user-demo" }));
  });
});

interface MiniProgramGlobal {
  wx?: {
    cloud: {
      init: ReturnType<typeof vi.fn>;
      callFunction: ReturnType<typeof vi.fn>;
    };
    getStorageSync: ReturnType<typeof vi.fn>;
    setStorageSync: ReturnType<typeof vi.fn>;
    removeStorageSync: ReturnType<typeof vi.fn>;
  };
}
