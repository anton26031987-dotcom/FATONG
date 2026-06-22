import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(rootDir, "dist");
const markerFile = path.join(distDir, "__preflight_proxy_marker.js");

describe("release preflight", () => {
  afterEach(() => {
    if (fs.existsSync(markerFile)) {
      fs.rmSync(markerFile);
    }
  });

  it("fails strict upload when HTTP proxy env vars are configured", () => {
    const result = runPreflight({
      TARO_APP_CLOUDBASE_ENV_ID: "cloud-env",
      TARO_APP_WECHAT_APP_ID: "real-appid",
      TARO_APP_TENCENT_MAP_KEY: "map-key",
      TARO_APP_WEATHER_PROVIDER: "custom",
      TARO_APP_SUBSCRIBE_WEATHER_TEMPLATE_ID: "template-id",
      TARO_APP_AI_PROXY_BASE_URL: "https://ai.example.test",
      TARO_APP_WEATHER_API_BASE_URL: "https://weather.example.test"
    });

    expect(result.status).toBe(1);
    expect(`${result.stdout}${result.stderr}`).toContain("Production upload must call aiProxy/weatherProxy through wx.cloud.callFunction");
  });

  it("fails strict upload when dist contains a baked HTTP proxy URL", () => {
    fs.mkdirSync(distDir, { recursive: true });
    fs.writeFileSync(markerFile, 'const proxy = "https://ai.example.test/proxy";\n', "utf8");

    const result = runPreflight({
      TARO_APP_CLOUDBASE_ENV_ID: "cloud-env",
      TARO_APP_WECHAT_APP_ID: "real-appid",
      TARO_APP_TENCENT_MAP_KEY: "map-key",
      TARO_APP_WEATHER_PROVIDER: "custom",
      TARO_APP_SUBSCRIBE_WEATHER_TEMPLATE_ID: "template-id"
    });

    expect(result.status).toBe(1);
    expect(`${result.stdout}${result.stderr}`).toContain("__preflight_proxy_marker.js (AI HTTP proxy URL)");
  });
});

function runPreflight(env: NodeJS.ProcessEnv) {
  return spawnSync(process.execPath, ["scripts/release-preflight.mjs", "--strict-upload"], {
    cwd: rootDir,
    env: {
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      RELEASE_ENV_FILE: path.join(rootDir, "tests", "__missing_release.env"),
      ...env
    },
    encoding: "utf8"
  });
}
