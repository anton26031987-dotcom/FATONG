import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadReleaseEnv } from "./release-env.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
loadReleaseEnv(rootDir);
const strictUpload = process.argv.includes("--strict-upload");
const failures = [];
const warnings = [];

const uploadEnvRequirements = [
  {
    name: "TARO_APP_CLOUDBASE_ENV_ID",
    destination: "mini program build environment",
    note: "Production CloudBase environment id used by wx.cloud.callFunction."
  },
  {
    name: "TARO_APP_WECHAT_APP_ID",
    destination: "mini program build environment",
    note: "Must match project.config.json appid."
  },
  {
    name: "TARO_APP_TENCENT_MAP_KEY",
    destination: "mini program build environment",
    note: "Tencent Location Service WebService key with request-domain and quota restrictions."
  },
  {
    name: "TARO_APP_WEATHER_PROVIDER",
    destination: "mini program build environment",
    note: "Weather provider display/route name; provider secret stays in weatherProxy."
  },
  {
    name: "TARO_APP_SUBSCRIBE_WEATHER_TEMPLATE_ID",
    destination: "mini program build environment",
    note: "WeChat subscribe message template id used by the client request flow."
  }
];

const requiredUploadEnv = uploadEnvRequirements.map((item) => item.name);

function main() {
  checkProjectConfig();
  checkUploadEnv();
  checkProxyTransportEnv();
  checkCloudFunctions();
  checkDistOutput();
  checkForbiddenDistFiles();
  checkForbiddenDistStrings();
  printResult();
}

function checkProjectConfig() {
  const configPath = path.join(rootDir, "project.config.json");
  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  if (!config.miniprogramRoot || config.miniprogramRoot !== "dist/") {
    failures.push("project.config.json miniprogramRoot must be dist/.");
  }
  if (!config.appid || config.appid === "touristappid") {
    const message = "project.config.json appid is still the placeholder touristappid.";
    strictUpload ? failures.push(message) : warnings.push(message);
  }
  if (config.appid && process.env.TARO_APP_WECHAT_APP_ID && config.appid !== process.env.TARO_APP_WECHAT_APP_ID) {
    failures.push("project.config.json appid must match TARO_APP_WECHAT_APP_ID.");
  }
}

function checkUploadEnv() {
  const missing = requiredUploadEnv.filter((name) => !process.env[name]);
  if (missing.length === 0) return;
  const details = uploadEnvRequirements
    .filter((item) => missing.includes(item.name))
    .map((item) => `  - ${item.name}: ${item.destination}; ${item.note}`)
    .join("\n");
  const message = `Missing upload environment variables:\n${details}\nSee release.env.example and docs/release-checklist.md.`;
  strictUpload ? failures.push(message) : warnings.push(message);
}

function checkProxyTransportEnv() {
  const forbiddenHttpProxyEnv = ["TARO_APP_WEATHER_API_BASE_URL", "TARO_APP_AI_PROXY_BASE_URL"].filter((name) => process.env[name]);
  if (forbiddenHttpProxyEnv.length === 0) return;
  const message = `Production upload must call aiProxy/weatherProxy through wx.cloud.callFunction, not HTTP URL env vars: ${forbiddenHttpProxyEnv.join(", ")}.`;
  strictUpload ? failures.push(message) : warnings.push(message);
}

function checkCloudFunctions() {
  const requiredFunctions = [
    {
      name: "secureRepository",
      files: ["index.js", "package.json", ".env.example"]
    },
    {
      name: "sendSubscribeMessage",
      files: ["index.js", "package.json", "config.json", ".env.example"]
    },
    {
      name: "aiProxy",
      files: ["index.js", "package.json", ".env.example"]
    },
    {
      name: "weatherProxy",
      files: ["index.js", "package.json", ".env.example"]
    }
  ];
  for (const cloudFunction of requiredFunctions) {
    for (const file of cloudFunction.files) {
      const filePath = path.join(rootDir, "cloudfunctions", cloudFunction.name, file);
      if (!fs.existsSync(filePath)) {
        failures.push(`Missing cloud function artifact: cloudfunctions/${cloudFunction.name}/${file}.`);
      }
    }
  }
  const subscribeConfigPath = path.join(rootDir, "cloudfunctions", "sendSubscribeMessage", "config.json");
  if (fs.existsSync(subscribeConfigPath)) {
    const config = JSON.parse(fs.readFileSync(subscribeConfigPath, "utf8"));
    const permissions = config.permissions?.openapi ?? [];
    if (!permissions.includes("subscribeMessage.send")) {
      failures.push("cloudfunctions/sendSubscribeMessage/config.json must include subscribeMessage.send permission.");
    }
  }
}

function checkDistOutput() {
  const distDir = path.join(rootDir, "dist");
  if (!fs.existsSync(distDir)) {
    failures.push("dist/ does not exist. Run pnpm build:weapp first.");
    return;
  }
  const files = listFiles(distDir);
  if (files.length === 0) {
    failures.push("dist/ is empty.");
    return;
  }
  const totalBytes = files.reduce((total, file) => total + fs.statSync(file).size, 0);
  if (totalBytes > 10 * 1024 * 1024) {
    warnings.push(`dist/ size is ${totalBytes} bytes; check WeChat package limits before upload.`);
  }
  console.log(`dist files: ${files.length}`);
  console.log(`dist size bytes: ${totalBytes}`);
}

function checkForbiddenDistFiles() {
  const forbiddenFilePattern = /(^|[\\/])(\.env|credentials?|.*\.pem|.*\.key|.*\.db|.*sqlite.*|.*session.*|.*cookie.*)$/i;
  const matches = listFiles(path.join(rootDir, "dist")).filter((file) => forbiddenFilePattern.test(file));
  if (matches.length > 0) {
    failures.push(`Forbidden files in dist/: ${matches.map(toRelative).join(", ")}`);
  }
}

function checkForbiddenDistStrings() {
  const forbiddenPatterns = [
    { label: "developer path", pattern: /\/Users\/|C:\\Users\\|D:\\AI\u667a\u80fd\u4f53/ },
    { label: "OpenAI or Anthropic key", pattern: /sk-ant-|sk-proj-|OPENAI_API_KEY|ANTHROPIC_API_KEY/ },
    { label: "secure repository key", pattern: /SECURE_REPOSITORY_KEY/ },
    { label: "AI HTTP proxy env", pattern: /TARO_APP_AI_PROXY_BASE_URL/ },
    { label: "weather HTTP proxy env", pattern: /TARO_APP_WEATHER_API_BASE_URL/ },
    { label: "uncompiled client environment", pattern: /process\.env\.TARO_APP_/ },
    { label: "AI HTTP proxy URL", pattern: /https?:\/\/[^\/"'`\s]*(?:ai|llm|openai|anthropic|model|proxy)[^"'`\s]*/i },
    { label: "weather HTTP proxy URL", pattern: /https?:\/\/[^\/"'`\s]*(?:weather|forecast|meteorological)[^"'`\s]*/i },
    { label: "owner openid field", pattern: /ownerOpenId/ },
    { label: "fixture sensitive openid", pattern: /openid-sensitive/ },
    { label: "fixture sensitive hotel", pattern: /Sensitive Hotel|Sensitive Address/ }
  ];
  const matches = [];
  for (const file of listFiles(path.join(rootDir, "dist"))) {
    const content = readText(file);
    if (content === undefined) continue;
    for (const item of forbiddenPatterns) {
      if (item.pattern.test(content)) {
        matches.push(`${toRelative(file)} (${item.label})`);
      }
    }
  }
  if (matches.length > 0) {
    failures.push(`Forbidden strings in dist/: ${matches.join(", ")}`);
  }
}

function listFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const absolutePath = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(absolutePath) : [absolutePath];
  });
}

function readText(file) {
  const buffer = fs.readFileSync(file);
  if (buffer.includes(0)) return undefined;
  return buffer.toString("utf8");
}

function toRelative(file) {
  return path.relative(rootDir, file).replaceAll(path.sep, "/");
}

function printResult() {
  for (const warning of warnings) {
    console.warn(`WARN ${warning}`);
  }
  for (const failure of failures) {
    console.error(`FAIL ${failure}`);
  }
  if (failures.length > 0) {
    process.exitCode = 1;
    return;
  }
  console.log(strictUpload ? "Strict upload preflight passed." : "Release artifact preflight passed.");
}

main();
