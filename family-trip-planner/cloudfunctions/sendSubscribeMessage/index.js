const cloud = require("wx-server-sdk");

const DEFAULT_PAGE = "pages/home/index";
const DEFAULT_TEMPLATE_FIELDS = {
  title: "thing1",
  message: "thing2",
  scheduledAt: "time3"
};

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

exports.main = async (event) => {
  const context = cloud.getWXContext();
  if (!context.OPENID) {
    throw new Error("Missing WeChat OPENID");
  }

  const templateId = event.templateId || process.env.SUBSCRIBE_WEATHER_TEMPLATE_ID;
  if (!templateId) {
    throw new Error("Missing subscribe message templateId");
  }

  const result = await cloud.openapi.subscribeMessage.send({
    touser: context.OPENID,
    templateId,
    page: normalizePage(event.actionUrl),
    data: buildTemplateData(event),
    miniprogramState: process.env.WECHAT_MINIPROGRAM_STATE || "formal",
    lang: "zh_CN"
  });

  return {
    ok: true,
    notificationId: event.notificationId,
    result
  };
};

function buildTemplateData(event) {
  const fields = readFieldMap();
  return {
    [fields.title]: { value: truncateForField(fields.title, event.title || getDefaultTitle(event.type)) },
    [fields.message]: { value: truncateForField(fields.message, event.message || "请查看旅行提醒") },
    [fields.scheduledAt]: { value: formatDateTime(event.scheduledAt) }
  };
}

function readFieldMap() {
  if (!process.env.SUBSCRIBE_MESSAGE_FIELD_MAP) {
    return DEFAULT_TEMPLATE_FIELDS;
  }
  try {
    return {
      ...DEFAULT_TEMPLATE_FIELDS,
      ...JSON.parse(process.env.SUBSCRIBE_MESSAGE_FIELD_MAP)
    };
  } catch {
    throw new Error("SUBSCRIBE_MESSAGE_FIELD_MAP must be valid JSON");
  }
}

function normalizePage(actionUrl) {
  if (typeof actionUrl !== "string" || actionUrl.trim() === "") {
    return DEFAULT_PAGE;
  }
  const page = actionUrl.replace(/^\//, "");
  if (!page.startsWith("pages/")) {
    return DEFAULT_PAGE;
  }
  return page;
}

function getDefaultTitle(type) {
  const titles = {
    rain: "降雨提醒",
    heat: "高温提醒",
    offlineCache: "离线缓存提醒",
    reroute: "行程调整提醒"
  };
  return titles[type] || "旅行提醒";
}

function formatDateTime(value) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) {
    return "请查看行程时间";
  }
  const pad = (number) => `${number}`.padStart(2, "0");
  return `${date.getFullYear()}年${pad(date.getMonth() + 1)}月${pad(date.getDate())}日 ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function truncateForField(fieldName, value) {
  const text = `${value}`;
  const limits = [
    [/^thing/, 20],
    [/^phrase/, 5],
    [/^name/, 10],
    [/^character_string/, 32],
    [/^time/, 20]
  ];
  const limit = limits.find(([pattern]) => pattern.test(fieldName))?.[1] || 20;
  return text.length > limit ? text.slice(0, limit) : text;
}
