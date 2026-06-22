export const CLIENT_ENV_KEYS = [
  "TARO_APP_CLOUDBASE_ENV_ID",
  "TARO_APP_WECHAT_APP_ID",
  "TARO_APP_TENCENT_MAP_KEY",
  "TARO_APP_WEATHER_PROVIDER",
  "TARO_APP_SUBSCRIBE_WEATHER_TEMPLATE_ID",
  "TARO_APP_AI_PROXY_FUNCTION_NAME",
  "TARO_APP_WEATHER_PROXY_FUNCTION_NAME"
] as const;

export type ClientEnvKey = (typeof CLIENT_ENV_KEYS)[number];
export type ClientEnv = Partial<Record<ClientEnvKey, string>>;

declare const __FAMILY_TRIP_CLIENT_ENV__: ClientEnv | undefined;

export function getClientEnv(): ClientEnv {
  return {
    ...readRuntimeProcessEnv(),
    ...readInjectedClientEnv()
  };
}

function readInjectedClientEnv(): ClientEnv {
  if (typeof __FAMILY_TRIP_CLIENT_ENV__ === "undefined") {
    return {};
  }
  return __FAMILY_TRIP_CLIENT_ENV__;
}

function readRuntimeProcessEnv(): ClientEnv {
  if (typeof process === "undefined") {
    return {};
  }
  const runtimeProcess = process as unknown as { env?: Record<string, string | undefined> };
  const env: ClientEnv = {};
  for (const key of CLIENT_ENV_KEYS) {
    const value = runtimeProcess.env?.[key];
    if (value !== undefined) {
      env[key] = value;
    }
  }
  return env;
}
