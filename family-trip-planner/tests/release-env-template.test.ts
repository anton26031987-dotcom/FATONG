import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("release environment templates", () => {
  it("does not advertise production-forbidden HTTP proxy env assignments", () => {
    const envExample = fs.readFileSync(path.join(rootDir, ".env.example"), "utf8");

    expect(envExample).not.toMatch(/^TARO_APP_AI_PROXY_BASE_URL=/m);
    expect(envExample).not.toMatch(/^TARO_APP_WEATHER_API_BASE_URL=/m);
  });

  it("keeps copied release env files out of git", () => {
    const gitignore = fs.readFileSync(path.join(rootDir, ".gitignore"), "utf8");

    expect(gitignore).toMatch(/^release\.env$/m);
    expect(gitignore).toMatch(/^release\.env\.local$/m);
    expect(gitignore).toMatch(/^\.env\.production$/m);
  });

  it("keeps the committed release checklist template discoverable", () => {
    const releaseEnvExample = fs.readFileSync(path.join(rootDir, "release.env.example"), "utf8");

    expect(releaseEnvExample).toContain("TARO_APP_WECHAT_APP_ID=");
    expect(releaseEnvExample).toContain("WECHAT_CI_PRIVATE_KEY_PATH=");
    expect(releaseEnvExample).toContain("Configure these only in CloudBase cloud function environments");
  });

  it("keeps manual release evidence free of credential value prompts", () => {
    const manualEvidence = fs.readFileSync(path.join(rootDir, "docs", "release-manual-evidence.md"), "utf8");

    expect(manualEvidence).toContain("Do not paste API keys");
    expect(manualEvidence).toContain("values are not pasted");
    expect(manualEvidence).not.toMatch(/actual\s+(api\s+)?key/i);
    expect(manualEvidence).not.toMatch(/<.*(api|secret|token|key).*>/i);
    expect(manualEvidence).not.toContain("secret-value");
  });
});
