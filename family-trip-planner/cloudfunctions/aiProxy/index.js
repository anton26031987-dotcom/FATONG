const DEFAULT_TIMEOUT_MS = 55_000;
const cloud = loadCloudSdk();
const ROUTES = {
  "/itinerary": "AI_PROVIDER_ITINERARY_PATH",
  "/reroute": "AI_PROVIDER_REROUTE_PATH",
  "/preferences": "AI_PROVIDER_PREFERENCES_PATH"
};

const FORBIDDEN_AI_KEYS = [
  "tripid",
  "owneropenid",
  "wechatopenid",
  "hotelname",
  "hoteladdress",
  "familymembers",
  "membernames",
  "members",
  "relationship",
  "allergies",
  "dietaryrestrictions",
  "birthdate"
];

const ALLOWED_PLACE_PRIORITIES = new Set(["must", "want", "optional"]);

if (cloud?.init) {
  cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
}

exports.main = async (event, context = {}) => {
  try {
    requireAuthenticatedWechatContext(context);
    const path = normalizePath(context.httpContext?.url || event.path || event.__path || event.action || "/");
    const routeEnvName = ROUTES[path];
    if (!routeEnvName) {
      return jsonResponse(404, { error: `Unsupported AI proxy path: ${path}` });
    }
    const baseUrl = requiredEnv("AI_PROVIDER_BASE_URL");
    const body = sanitizeAiRequest(parseBody(event));
    const upstream = await postJson(joinUrl(baseUrl, process.env[routeEnvName] || path), body, {
      authorization: process.env.AI_PROVIDER_API_KEY ? `Bearer ${process.env.AI_PROVIDER_API_KEY}` : undefined,
      "x-provider": process.env.AI_PROVIDER_NAME
    });
    return jsonResponse(200, upstream);
  } catch (error) {
    return jsonResponse(toStatusCode(error), { error: toClientErrorMessage(error, "AI proxy failed") });
  }
};

function sanitizeAiRequest(body) {
  if (!body || typeof body !== "object") {
    throw httpError(400, "AI proxy requires a JSON object body.");
  }
  const payload = body.payload;
  if (!payload || typeof payload !== "object") {
    throw httpError(400, "AI proxy requires minimized payload.");
  }
  assertNoForbiddenKeys(body, FORBIDDEN_AI_KEYS, "AI proxy request contains forbidden sensitive fields.");
  const candidateItems = Array.isArray(body.candidateItems) ? body.candidateItems.map(toSafeItineraryItem) : undefined;
  return stripUndefined({
    payload: toSafeMinimalPayload(payload),
    candidateItems,
    triggerType: toOptionalString(body.triggerType),
    currentItemId: toOptionalString(body.currentItemId)
  });
}

function toSafeMinimalPayload(payload) {
  if (!payload.dateRange || typeof payload.dateRange !== "object") {
    throw httpError(400, "AI proxy requires payload.dateRange.");
  }
  return {
    cities: Array.isArray(payload.cities) ? payload.cities.map(toSafePayloadCity) : [],
    dateRange: {
      startDate: toRequiredString(payload.dateRange.startDate, "payload.dateRange.startDate"),
      endDate: toRequiredString(payload.dateRange.endDate, "payload.dateRange.endDate")
    },
    anonymousPreferences: Array.isArray(payload.anonymousPreferences) ? payload.anonymousPreferences.map(toString).filter(Boolean) : []
  };
}

function toSafePayloadCity(city) {
  if (!city || typeof city !== "object") {
    throw httpError(400, "AI proxy payload.cities must contain JSON objects.");
  }
  return {
    cityName: toRequiredString(city.cityName, "payload.cities.cityName"),
    startDate: toRequiredString(city.startDate, "payload.cities.startDate"),
    endDate: toRequiredString(city.endDate, "payload.cities.endDate"),
    places: Array.isArray(city.places) ? city.places.map(toSafePayloadPlace) : []
  };
}

function toSafePayloadPlace(place) {
  if (!place || typeof place !== "object") {
    throw httpError(400, "AI proxy payload.cities.places must contain JSON objects.");
  }
  const priority = toRequiredString(place.priority, "payload.cities.places.priority");
  if (!ALLOWED_PLACE_PRIORITIES.has(priority)) {
    throw httpError(400, "AI proxy payload.cities.places.priority is invalid.");
  }
  return stripUndefined({
    name: toRequiredString(place.name, "payload.cities.places.name"),
    priority,
    hasLocation: Boolean(place.hasLocation),
    estimatedDurationMinutes: toOptionalNumber(place.estimatedDurationMinutes)
  });
}

function toSafeItineraryItem(item) {
  if (!item || typeof item !== "object") {
    throw httpError(400, "AI proxy candidateItems must contain JSON objects.");
  }
  return stripUndefined({
    id: toRequiredString(item.id, "candidateItems.id"),
    date: toRequiredString(item.date, "candidateItems.date"),
    startAt: toRequiredString(item.startAt, "candidateItems.startAt"),
    endAt: toRequiredString(item.endAt, "candidateItems.endAt"),
    type: toRequiredString(item.type, "candidateItems.type"),
    placeRef: toOptionalString(item.placeRef),
    restaurantRef: toOptionalString(item.restaurantRef),
    status: toOptionalString(item.status),
    staminaLoad: toOptionalNumber(item.staminaLoad),
    transport: toSafeTransport(item.transport)
  });
}

function toSafeTransport(transport) {
  if (!transport || typeof transport !== "object") return undefined;
  return stripUndefined({
    mode: toOptionalString(transport.mode),
    durationMinutes: toOptionalNumber(transport.durationMinutes),
    reason: toOptionalString(transport.reason)
  });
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

function toRequiredString(value, fieldName) {
  const text = toString(value);
  if (!text) throw httpError(400, `AI proxy requires ${fieldName}.`);
  return text;
}

function toOptionalString(value) {
  const text = toString(value);
  return text || undefined;
}

function toString(value) {
  return typeof value === "string" ? value.trim() : "";
}

function toOptionalNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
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
    timeoutMs: Number(process.env.AI_PROXY_TIMEOUT_MS || DEFAULT_TIMEOUT_MS)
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
        throw httpError(response.status, data.error || data.message || `AI provider returned ${response.status}`);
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
            reject(httpError(502, "AI provider returned invalid JSON."));
            return;
          }
          if ((response.statusCode || 500) < 200 || (response.statusCode || 500) >= 300) {
            reject(httpError(response.statusCode || 500, data.error || data.message || `AI provider returned ${response.statusCode}`));
            return;
          }
          resolve(data);
        });
      }
    );
    request.on("error", reject);
    request.setTimeout(options.timeoutMs, () => request.destroy(httpError(504, "AI provider request timed out.")));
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
  const pathname = String(url).split("?")[0] || "/";
  if (!pathname.startsWith("/")) return normalizePath(`/${pathname}`);
  const normalized = pathname.endsWith("/") && pathname.length > 1 ? pathname.slice(0, -1) : pathname;
  return Object.keys(ROUTES).find((route) => normalized.endsWith(route)) || normalized;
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
