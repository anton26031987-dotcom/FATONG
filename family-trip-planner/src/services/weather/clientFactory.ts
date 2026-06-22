import { CustomWeatherClient } from "./customWeatherClient";
import { mockWeatherClient } from "./mockWeatherClient";
import type { WeatherClient } from "./weatherClient";
import { createTaroJsonRequestHost, type JsonRequestHost } from "@/services/http/jsonRequest";
import { createCloudFunctionJsonRequestHost, hasCloudFunctionHost, type CloudFunctionJsonHost } from "@/services/cloudbase/cloudFunctionJsonHost";
import { getClientEnv } from "@/config/clientEnv";

export function createWeatherClient(params: { baseUrl?: string; host?: JsonRequestHost; cloudHost?: CloudFunctionJsonHost } = {}): WeatherClient {
  const baseUrl = (params.baseUrl ?? "").trim();
  if (baseUrl) {
    return new CustomWeatherClient(baseUrl, params.host ?? createTaroJsonRequestHost());
  }
  const env = getClientEnv();
  if (!params.host && env.TARO_APP_CLOUDBASE_ENV_ID && hasCloudFunctionHost(params.cloudHost)) {
    const functionName = (env.TARO_APP_WEATHER_PROXY_FUNCTION_NAME || "weatherProxy").trim();
    return new CustomWeatherClient(
      `cloud://${functionName}`,
      createCloudFunctionJsonRequestHost({
        functionName,
        envId: env.TARO_APP_CLOUDBASE_ENV_ID,
        host: params.cloudHost
      })
    );
  }
  return mockWeatherClient;
}
