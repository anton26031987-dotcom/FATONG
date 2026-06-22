const DEFAULT_TIMEOUT_MS = 10_000;
const cloud = loadCloudSdk();
const FORBIDDEN_WEATHER_KEYS = ["owneropenid", "wechatopenid", "member", "hotelname", "hoteladdress", "relationship", "allergies"];

if (cloud?.init) {
  cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
}

exports.main = async (event, context = {}) => {
  try {
    requireAuthenticatedWechatContext(context);
    const path = normalizePath(context.httpContext?.url || event.path || event.__path || event.action || "/forecast");
    if (path !== "/forecast") {
      return jsonResponse(404, { error: `Unsupported weather proxy path: ${path}` });
    }
    const request = sanitizeWeatherRequest(parseBody(event));
    if (isQWeatherProvider()) {
      return jsonResponse(200, await fetchQWeatherForecast(request));
    }
    const baseUrl = requiredEnv("WEATHER_PROVIDER_BASE_URL");
    const upstream = await postJson(joinUrl(baseUrl, process.env.WEATHER_PROVIDER_FORECAST_PATH || "/forecast"), request.providerBody, {
      authorization: process.env.WEATHER_PROVIDER_API_KEY ? `Bearer ${process.env.WEATHER_PROVIDER_API_KEY}` : undefined,
      "x-provider": process.env.WEATHER_PROVIDER_NAME
    });
    return jsonResponse(200, normalizeForecast(upstream, request.metadata));
  } catch (error) {
    return jsonResponse(toStatusCode(error), { error: toClientErrorMessage(error, "Weather proxy failed") });
  }
};

function sanitizeWeatherRequest(body) {
  if (!body || typeof body !== "object") {
    throw httpError(400, "Weather proxy requires a JSON object body.");
  }
  assertNoForbiddenKeys(body, FORBIDDEN_WEATHER_KEYS, "Weather proxy request contains forbidden sensitive fields.");
  const cityName = toRequiredString(body.cityName, "cityName");
  const forecastAt = toRequiredString(body.forecastAt, "forecastAt");
  const place = toSafePlace(body.place);
  return {
    metadata: {
      citySegmentId: toOptionalString(body.citySegmentId),
      itemId: toOptionalString(body.itemId),
      forecastAt
    },
    providerBody: stripUndefined({
      cityName,
      forecastAt,
      place
    })
  };
}

function normalizeForecast(upstream, request) {
  const rainProbability = Number(upstream.rainProbability);
  const maxTemperatureCelsius = Number(upstream.maxTemperatureCelsius);
  if (Number.isNaN(rainProbability) || Number.isNaN(maxTemperatureCelsius)) {
    throw httpError(502, "Weather provider response missing required forecast fields.");
  }
  return {
    itemId: request.itemId,
    citySegmentId: request.citySegmentId,
    forecastAt: request.forecastAt,
    rainProbability: Math.min(100, Math.max(0, rainProbability)),
    maxTemperatureCelsius,
    available: upstream.available !== false
  };
}

async function fetchQWeatherForecast(request) {
  const baseUrl = requiredEnv("WEATHER_PROVIDER_BASE_URL");
  const apiKey = requiredEnv("WEATHER_PROVIDER_API_KEY");
  const endpoint = new URL(joinUrl(baseUrl, process.env.WEATHER_PROVIDER_FORECAST_PATH || "/v7/weather/24h"));
  endpoint.searchParams.set("location", toQWeatherLocation(request.providerBody));
  endpoint.searchParams.set("lang", "zh");
  endpoint.searchParams.set("unit", "m");

  const upstream = await getJson(endpoint.toString(), {
    "X-QW-Api-Key": apiKey,
    accept: "application/json"
  });
  return normalizeQWeatherForecast(upstream, request.metadata);
}

function normalizeQWeatherForecast(upstream, request) {
  if (!upstream || upstream.code !== "200" || !Array.isArray(upstream.hourly)) {
    throw httpError(502, `QWeather provider returned code ${upstream?.code || "unknown"}.`);
  }

  const hourly = upstream.hourly
    .map((item) => ({
      time: Date.parse(item.fxTime),
      rainProbability: toFiniteNumber(item.pop),
      temperature: toFiniteNumber(item.temp)
    }))
    .filter((item) => Number.isFinite(item.time));
  const temperatureSamples = hourly.map((item) => item.temperature).filter((value) => value !== undefined);
  const rainSamples = hourly.map((item) => item.rainProbability).filter((value) => value !== undefined);
  const targetTime = Date.parse(request.forecastAt);
  const closest = Number.isFinite(targetTime)
    ? hourly.reduce((best, item) => {
        if (!best) return item;
        return Math.abs(item.time - targetTime) < Math.abs(best.time - targetTime) ? item : best;
      }, undefined)
    : undefined;

  if (temperatureSamples.length === 0) {
    throw httpError(502, "QWeather provider response missing temperature fields.");
  }

  return {
    itemId: request.itemId,
    citySegmentId: request.citySegmentId,
    forecastAt: request.forecastAt,
    rainProbability: Math.min(100, Math.max(0, closest?.rainProbability ?? Math.max(0, ...rainSamples))),
    maxTemperatureCelsius: Math.max(...temperatureSamples),
    available: true
  };
}

function parseBody(event) {
  if (event && typeof event.body === "string") {
    return JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body);
  }
  return event && typeof event === "object" && "body" in event ? event.body : event;
}

function requireAuthenticatedWechatContext(context) {
  const wxContext = cloud?.getWXContext ? cloud.getWXContext() : {};
  const openId = wxContext.OPENID || context.wxContext?.OPENID || context.OPENID || context.openId;
  if (!openId) {
    throw httpError(401, "WeChat cloud function authentication required.");
  }
  return { openId, appId: wxContext.APPID || context.wxContext?.APPID || context.APPID };
}

function assertNoForbiddenKeys(value, forbiddenKeys, message) {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) assertNoForbiddenKeys(item, forbiddenKeys, message);
    return;
  }
  for (const [key, nested] of Object.entries(value)) {
    const normalizedKey = key.toLowerCase();
    if (forbiddenKeys.some((forbiddenKey) => normalizedKey.includes(forbiddenKey))) {
      throw httpError(400, message);
    }
    assertNoForbiddenKeys(nested, forbiddenKeys, message);
  }
}

function toSafePlace(place) {
  if (!place || typeof place !== "object") {
    throw httpError(400, "Weather proxy requires place.");
  }
  return stripUndefined({
    name: toRequiredString(place.name, "place.name"),
    address: toOptionalString(place.address),
    location: toSafeLocation(place.location)
  });
}

function toSafeLocation(location) {
  if (!location || typeof location !== "object") return undefined;
  const latitude = toOptionalNumber(location.latitude);
  const longitude = toOptionalNumber(location.longitude);
  return latitude === undefined || longitude === undefined ? undefined : { latitude, longitude };
}

function toRequiredString(value, fieldName) {
  const text = toOptionalString(value);
  if (!text) throw httpError(400, `Weather proxy requires ${fieldName}.`);
  return text;
}

function toOptionalString(value) {
  return typeof value === "string" ? value.trim() || undefined : undefined;
}

function toOptionalNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function toFiniteNumber(value) {
  if (value === null || value === undefined || value === "") return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function toQWeatherLocation(body) {
  const location = body.place?.location;
  if (location) {
    return `${formatCoordinate(location.longitude)},${formatCoordinate(location.latitude)}`;
  }
  return body.cityName;
}

function formatCoordinate(value) {
  return Number(value).toFixed(2);
}

function isQWeatherProvider() {
  const providerName = String(process.env.WEATHER_PROVIDER_NAME || "")
    .trim()
    .toLowerCase();
  return providerName === "qweather" || providerName === "heweather" || providerName === "和风天气";
}

function stripUndefined(value) {
  return Object.fromEntries(Object.entries(value).filter((entry) => entry[1] !== undefined));
}

function postJson(url, body, headers) {
  return requestJson(url, {
    method: "POST",
    headers: Object.fromEntries(
      Object.entries({
        "content-type": "application/json",
        ...headers
      }).filter((entry) => Boolean(entry[1]))
    ),
    body: JSON.stringify(body),
    timeoutMs: Number(process.env.WEATHER_PROXY_TIMEOUT_MS || DEFAULT_TIMEOUT_MS)
  });
}

function getJson(url, headers) {
  return requestJson(url, {
    method: "GET",
    headers: Object.fromEntries(Object.entries(headers).filter((entry) => Boolean(entry[1]))),
    timeoutMs: Number(process.env.WEATHER_PROXY_TIMEOUT_MS || DEFAULT_TIMEOUT_MS)
  });
}

function requestJson(url, options) {
  if (typeof fetch === "function") {
    return requestJsonWithFetch(url, options);
  }
  return requestJsonWithNodeHttp(url, options);
}

function requestJsonWithFetch(url, options) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs);
  return fetch(url, {
    method: options.method,
    headers: options.headers,
    body: options.body,
    signal: controller.signal
  })
    .then(async (response) => {
      const text = await response.text();
      const data = text ? JSON.parse(text) : {};
      if (!response.ok) {
        throw httpError(response.status, data.error || data.message || `Weather provider returned ${response.status}`);
      }
      return data;
    })
    .finally(() => clearTimeout(timeout));
}

function requestJsonWithNodeHttp(url, options) {
  const target = new URL(url);
  const transport = target.protocol === "http:" ? require("http") : require("https");
  const headers = { ...options.headers };
  if (options.body) {
    headers["content-length"] = Buffer.byteLength(options.body);
  }

  return new Promise((resolve, reject) => {
    const request = transport.request(
      {
        method: options.method,
        hostname: target.hostname,
        port: target.port || undefined,
        path: `${target.pathname}${target.search}`,
        headers
      },
      (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let data = {};
          try {
            data = text ? JSON.parse(text) : {};
          } catch {
            reject(httpError(502, "Weather provider returned invalid JSON."));
            return;
          }
          if ((response.statusCode || 500) < 200 || (response.statusCode || 500) >= 300) {
            reject(httpError(response.statusCode || 500, data.error || data.message || `Weather provider returned ${response.statusCode}`));
            return;
          }
          resolve(data);
        });
      }
    );
    request.on("error", reject);
    request.setTimeout(options.timeoutMs, () => request.destroy(httpError(504, "Weather provider request timed out.")));
    if (options.body) request.write(options.body);
    request.end();
  });
}

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) throw httpError(500, `Missing cloud function env: ${name}`);
  return value;
}

function normalizePath(url) {
  const pathname = String(url).split("?")[0] || "/forecast";
  if (!pathname.startsWith("/")) return normalizePath(`/${pathname}`);
  const normalized = pathname.endsWith("/") && pathname.length > 1 ? pathname.slice(0, -1) : pathname;
  return normalized.endsWith("/forecast") ? "/forecast" : normalized;
}

function joinUrl(baseUrl, path) {
  const normalizedBaseUrl = /^https?:\/\//i.test(baseUrl) ? baseUrl : `https://${baseUrl}`;
  return `${normalizedBaseUrl.replace(/\/+$/, "")}/${String(path).replace(/^\/+/, "")}`;
}

function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: {
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  };
}

function toStatusCode(error) {
  return error && Number.isInteger(error.statusCode) ? error.statusCode : 500;
}

function toClientErrorMessage(error, fallback) {
  const statusCode = toStatusCode(error);
  return statusCode >= 500 ? fallback : error.message || fallback;
}

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function loadCloudSdk() {
  try {
    return require("wx-server-sdk");
  } catch {
    return undefined;
  }
}
