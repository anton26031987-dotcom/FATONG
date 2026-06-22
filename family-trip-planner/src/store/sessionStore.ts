import { create } from "zustand";
import { loginWithWechat, loginWithWechatMock } from "@/services/auth/authService";
import { createCloudbaseRepository } from "@/services/storage/cloudbaseRepository";
import { LocalRepository } from "@/services/storage/localRepository";
import type { AppRepository } from "@/services/storage/repositories";
import type { UserAccount } from "@/domain/types";

const CLOUD_LOGIN_TIMEOUT_MS = 2500;
export type SignInResult = "cloud" | "mock" | "error";

interface SessionState {
  account?: UserAccount;
  isMockSession: boolean;
  repository: AppRepository;
  status: "signedOut" | "signingIn" | "signedIn" | "error";
  signInWithWechat: () => Promise<SignInResult>;
  signInWithMockWechat: () => Promise<SignInResult>;
  setAccount: (account?: UserAccount) => void;
  persistAccount: (account: UserAccount) => Promise<void>;
}

export const useSessionStore = create<SessionState>((set, get) => ({
  account: undefined,
  isMockSession: false,
  repository: createCloudbaseRepository(),
  status: "signedOut",
  signInWithWechat: async () => {
    set({ status: "signingIn" });
    try {
      const session = await withTimeout(loginWithWechat(), CLOUD_LOGIN_TIMEOUT_MS);
      await get().repository.upsertUserAccount(session.account);
      set({ account: session.account, isMockSession: session.isMock, status: "signedIn" });
      return session.isMock ? "mock" : "cloud";
    } catch (error) {
      console.warn("WeChat cloud login failed; falling back to local demo session.", error);
      try {
        const fallbackRepository = new LocalRepository();
        const session = await loginWithWechatMock();
        await fallbackRepository.upsertUserAccount(session.account);
        set({ account: session.account, isMockSession: true, repository: fallbackRepository, status: "signedIn" });
        return "mock";
      } catch {
        set({ status: "error" });
        return "error";
      }
    }
  },
  signInWithMockWechat: async () => {
    set({ status: "signingIn" });
    try {
      const session = await loginWithWechatMock();
      await get().repository.upsertUserAccount(session.account);
      set({ account: session.account, isMockSession: session.isMock, status: "signedIn" });
      return "mock";
    } catch {
      set({ status: "error" });
      return "error";
    }
  },
  setAccount: (account) => set({ account, isMockSession: false, status: account ? "signedIn" : "signedOut" }),
  persistAccount: async (account) => {
    await get().repository.upsertUserAccount(account);
    set({ account, isMockSession: false, status: "signedIn" });
  }
}));

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      reject(new Error("WeChat cloud login timed out."));
    }, timeoutMs);

    promise.then(resolve, reject).finally(() => clearTimeout(timeoutId));
  });
}
