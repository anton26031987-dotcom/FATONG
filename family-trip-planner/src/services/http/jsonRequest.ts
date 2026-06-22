export type JsonRequestMethod = "GET" | "POST";

export interface JsonRequestOptions {
  url: string;
  method: JsonRequestMethod;
  data?: unknown;
  header?: Record<string, string>;
}

export interface JsonResponse<T> {
  statusCode?: number;
  data: T;
}

export interface JsonRequestHost {
  request: <T>(options: JsonRequestOptions) => Promise<JsonResponse<T>>;
}

export function createTaroJsonRequestHost(): JsonRequestHost {
  return {
    async request<T>(options: JsonRequestOptions) {
      const Taro = await import("@tarojs/taro");
      const taro = Taro.default ?? Taro;
      return taro.request({
        ...options,
        header: {
          "content-type": "application/json",
          ...options.header
        }
      }) as Promise<JsonResponse<T>>;
    }
  };
}

export async function requestJson<T>(host: JsonRequestHost, options: JsonRequestOptions): Promise<T> {
  const response = await host.request<T>(options);
  if (response.statusCode !== undefined && (response.statusCode < 200 || response.statusCode >= 300)) {
    throw new Error(`HTTP ${response.statusCode} from ${options.url}`);
  }
  return normalizeJsonData<T>(response.data);
}

export async function getJson<T>(host: JsonRequestHost, url: string): Promise<T> {
  return requestJson<T>(host, { url, method: "GET" });
}

export async function postJson<T>(host: JsonRequestHost, url: string, data: unknown): Promise<T> {
  return requestJson<T>(host, { url, method: "POST", data });
}

export function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}

export function appendQuery(url: string, params: Record<string, string | number | undefined>): string {
  const query = Object.entries(params)
    .filter((entry): entry is [string, string | number] => entry[1] !== undefined && entry[1] !== "")
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join("&");
  return query ? `${url}${url.includes("?") ? "&" : "?"}${query}` : url;
}

function normalizeJsonData<T>(data: T | string): T {
  if (typeof data === "string") {
    return JSON.parse(data) as T;
  }
  if (isIntegrationResponse(data)) {
    if (data.statusCode < 200 || data.statusCode >= 300) {
      throw new Error(`HTTP ${data.statusCode} from cloud function response`);
    }
    return typeof data.body === "string" ? (JSON.parse(data.body) as T) : (data.body as T);
  }
  return data as T;
}

function isIntegrationResponse(data: unknown): data is { statusCode: number; body: unknown } {
  return Boolean(data && typeof data === "object" && "statusCode" in data && "body" in data);
}
