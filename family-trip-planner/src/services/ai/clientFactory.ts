import { mockAiClient } from "./mockAiClient";
import { ProxyAiClient } from "./proxyAiClient";
import type { AiClient } from "./aiClient";
import { createTaroJsonRequestHost, type JsonRequestHost } from "@/services/http/jsonRequest";
import { createCloudFunctionJsonRequestHost, hasCloudFunctionHost, type CloudFunctionJsonHost } from "@/services/cloudbase/cloudFunctionJsonHost";
import { getClientEnv } from "@/config/clientEnv";

export function createAiClient(params: { baseUrl?: string; host?: JsonRequestHost; cloudHost?: CloudFunctionJsonHost } = {}): AiClient {
  const baseUrl = (params.baseUrl ?? "").trim();
  if (baseUrl) {
    return new ProxyAiClient(baseUrl, params.host ?? createTaroJsonRequestHost());
  }
  const env = getClientEnv();
  if (!params.host && env.TARO_APP_CLOUDBASE_ENV_ID && hasCloudFunctionHost(params.cloudHost)) {
    const functionName = (env.TARO_APP_AI_PROXY_FUNCTION_NAME || "aiProxy").trim();
    return new ProxyAiClient(
      `cloud://${functionName}`,
      createCloudFunctionJsonRequestHost({
        functionName,
        envId: env.TARO_APP_CLOUDBASE_ENV_ID,
        host: params.cloudHost
      })
    );
  }
  return mockAiClient;
}
