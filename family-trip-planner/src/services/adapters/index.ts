import type { ExternalServiceAdapters } from "@/domain/types";
import { getClientEnv, type ClientEnv } from "@/config/clientEnv";

export const DEFAULT_ADAPTERS: ExternalServiceAdapters = detectExternalServiceAdapters();

export interface ServiceResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

export function detectExternalServiceAdapters(env: ClientEnv = getClientEnv()): ExternalServiceAdapters {
  const hasCloudbase = hasValue(env.TARO_APP_CLOUDBASE_ENV_ID);
  return {
    map: hasValue(env.TARO_APP_TENCENT_MAP_KEY) ? "tencent" : "mock",
    weather: hasCloudbase ? "custom" : "mock",
    restaurant: "mock",
    ai: hasCloudbase ? "custom" : "mock",
    storage: hasCloudbase ? "cloudbase" : "mock"
  };
}

function hasValue(value: string | undefined): boolean {
  return Boolean(value?.trim());
}
