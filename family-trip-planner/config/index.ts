import { defineConfig } from "@tarojs/cli";
import fs from "node:fs";
import path from "node:path";

const rootDir = path.resolve(__dirname, "..");
loadReleaseEnv(rootDir);

const CLIENT_ENV_KEYS = [
  "TARO_APP_CLOUDBASE_ENV_ID",
  "TARO_APP_WECHAT_APP_ID",
  "TARO_APP_TENCENT_MAP_KEY",
  "TARO_APP_WEATHER_PROVIDER",
  "TARO_APP_SUBSCRIBE_WEATHER_TEMPLATE_ID",
  "TARO_APP_AI_PROXY_FUNCTION_NAME",
  "TARO_APP_WEATHER_PROXY_FUNCTION_NAME"
] as const;

export default defineConfig({
  projectName: "family-trip-planner",
  date: "2026-06-16",
  designWidth: 750,
  deviceRatio: {
    640: 2.34 / 2,
    750: 1,
    828: 1.81 / 2
  },
  sourceRoot: "src",
  outputRoot: "dist",
  alias: {
    "@": path.resolve(__dirname, "..", "src")
  },
  defineConstants: {
    __FAMILY_TRIP_CLIENT_ENV__: JSON.stringify(readClientEnv())
  },
  framework: "react",
  compiler: "webpack5",
  plugins: ["@tarojs/plugin-framework-react"],
  mini: {
    postcss: {
      pxtransform: {
        enable: true,
        config: {}
      },
      cssModules: {
        enable: false,
        config: {
          namingPattern: "module",
          generateScopedName: "[name]__[local]___[hash:base64:5]"
        }
      }
    }
  }
});

function readClientEnv(): Record<(typeof CLIENT_ENV_KEYS)[number], string> {
  return Object.fromEntries(CLIENT_ENV_KEYS.map((key) => [key, process.env[key] ?? ""])) as Record<
    (typeof CLIENT_ENV_KEYS)[number],
    string
  >;
}

function loadReleaseEnv(projectRoot: string): void {
  const envPath = path.resolve(projectRoot, process.env.RELEASE_ENV_FILE || "release.env");
  if (!fs.existsSync(envPath)) {
    return;
  }
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const normalized = line.startsWith("export ") ? line.slice("export ".length).trim() : line;
    const separatorIndex = normalized.indexOf("=");
    if (separatorIndex <= 0) continue;
    const key = normalized.slice(0, separatorIndex).trim();
    const value = stripQuotes(normalized.slice(separatorIndex + 1).trim());
    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

function stripQuotes(value: string): string {
  if (value.length < 2) return value;
  const first = value[0];
  const last = value[value.length - 1];
  return (first === "\"" && last === "\"") || (first === "'" && last === "'") ? value.slice(1, -1) : value;
}
