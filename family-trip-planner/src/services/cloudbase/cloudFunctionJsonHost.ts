import { type JsonRequestHost, type JsonRequestOptions, type JsonResponse } from "@/services/http/jsonRequest";

export interface CloudFunctionJsonHost {
  cloud?: {
    init?: (options: { env: string; traceUser: boolean }) => void;
    callFunction: (options: {
      name: string;
      data: {
        action: string;
        body?: unknown;
      };
    }) => Promise<{ result?: unknown }>;
  };
}

let initializedEnvId: string | undefined;

export function createCloudFunctionJsonRequestHost(params: {
  functionName: string;
  envId?: string;
  host?: CloudFunctionJsonHost;
}): JsonRequestHost {
  const host = params.host ?? getCloudFunctionHost();
  if (!host?.cloud?.callFunction) {
    throw new Error("微信云函数调用能力不可用");
  }
  initializeCloudbase(host, params.envId);
  return {
    async request<T>(options: JsonRequestOptions): Promise<JsonResponse<T>> {
      const response = await host.cloud!.callFunction({
        name: params.functionName,
        data: {
          action: extractAction(options.url),
          body: options.data
        }
      });
      return normalizeCloudFunctionResult<T>(response.result);
    }
  };
}

export function hasCloudFunctionHost(host = getCloudFunctionHost()): boolean {
  return Boolean(host?.cloud?.callFunction);
}

function normalizeCloudFunctionResult<T>(result: unknown): JsonResponse<T> {
  if (isIntegrationResponse<T>(result)) {
    return {
      statusCode: result.statusCode,
      data: result.body as T
    };
  }
  return {
    statusCode: 200,
    data: result as T
  };
}

function isIntegrationResponse<T>(result: unknown): result is { statusCode: number; body: T } {
  return Boolean(result && typeof result === "object" && "statusCode" in result && "body" in result);
}

function extractAction(url: string): string {
  const pathname = url.split("?")[0] ?? "/";
  const action = pathname.split("/").filter(Boolean).at(-1);
  return action ? `/${action}` : "/";
}

function getCloudFunctionHost(): CloudFunctionJsonHost | undefined {
  const globalHost = globalThis as unknown as { wx?: CloudFunctionJsonHost };
  return globalHost.wx?.cloud?.callFunction ? globalHost.wx : undefined;
}

function initializeCloudbase(host: CloudFunctionJsonHost, envId?: string): void {
  if (!envId || !host.cloud?.init || initializedEnvId === envId) {
    return;
  }
  host.cloud.init({ env: envId, traceUser: true });
  initializedEnvId = envId;
}
