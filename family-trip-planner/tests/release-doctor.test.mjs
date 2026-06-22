import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createArtifactManifest } from "../scripts/release-artifact-manifest.mjs";
import { createReleaseDoctorReport, formatReleaseDoctorReport } from "../scripts/release-doctor.mjs";

describe("release doctor", () => {
  it("reports pass/manual status without printing configured secret values", () => {
    const rootDir = createReleaseRoot();
    createDist(rootDir);
    createCloudFunctionArtifacts(rootDir);
    createManualEvidenceRecord(rootDir, { complete: false, releaseChannel: "`pnpm release:upload`" });

    const report = createReleaseDoctorReport(rootDir, {
      env: {
        TARO_APP_WECHAT_APP_ID: "wx-test",
        TARO_APP_CLOUDBASE_ENV_ID: "cloud-test",
        TARO_APP_TENCENT_MAP_KEY: "map-secret",
        TARO_APP_WEATHER_PROVIDER: "qweather",
        TARO_APP_SUBSCRIBE_WEATHER_TEMPLATE_ID: "template-secret"
      },
      require: { resolve: () => "/tmp/miniprogram-ci/index.js" }
    });
    const formatted = formatReleaseDoctorReport(report);

    expect(report.status).toBe("manual-check-required");
    expect(formatted).toContain("CloudBase environment ownership must be verified in console");
    expect(formatted).toContain("docs/release-manual-evidence.md");
    expect(formatted).toContain("Manual release evidence record is incomplete");
    expect(formatted).toContain("Next manual path:");
    expect(formatted).toContain("docs/manual-upload-handoff.md section 1");
    expect(formatted).toContain("docs/real-device-smoke-test.md");
    expect(formatted).toContain("10 required fields blank: Date | Tester | Git commit");
    expect(formatted).toContain("20 production checklist items unchecked: WeChat Mini Program AppID is confirmed in the WeChat public platform and matches this release candidate.");
    expect(formatted).toContain("secureRepository: SECURE_REPOSITORY_KEY");
    expect(formatted).toContain("weatherProxy: WEATHER_PROVIDER_NAME");
    expect(formatted).not.toContain("map-secret");
    expect(formatted).not.toContain("template-secret");
  });

  it("fails when AppID mismatches or forbidden HTTP proxy env is set", () => {
    const rootDir = createReleaseRoot();
    createCloudFunctionArtifacts(rootDir);

    const report = createReleaseDoctorReport(rootDir, {
      env: {
        TARO_APP_WECHAT_APP_ID: "wx-other",
        TARO_APP_CLOUDBASE_ENV_ID: "cloud-test",
        TARO_APP_TENCENT_MAP_KEY: "map-secret",
        TARO_APP_WEATHER_PROVIDER: "qweather",
        TARO_APP_SUBSCRIBE_WEATHER_TEMPLATE_ID: "template-secret",
        TARO_APP_AI_PROXY_BASE_URL: "https://ai.example.test"
      },
      require: { resolve: () => { throw new Error("missing"); } }
    });

    expect(report.status).toBe("fail");
    expect(report.items.some((item) => item.title === "Project AppID does not match release env")).toBe(true);
    expect(report.items.some((item) => item.title === "Forbidden client-side HTTP proxy variables are set")).toBe(true);
  });

  it("treats missing upload credentials as failure only in upload mode", () => {
    const rootDir = createReleaseRoot();
    createDist(rootDir);
    createCloudFunctionArtifacts(rootDir);
    createManualEvidenceRecord(rootDir, { complete: false, releaseChannel: "`pnpm release:upload`" });
    const env = {
      TARO_APP_WECHAT_APP_ID: "wx-test",
      TARO_APP_CLOUDBASE_ENV_ID: "cloud-test",
      TARO_APP_TENCENT_MAP_KEY: "map-secret",
      TARO_APP_WEATHER_PROVIDER: "qweather",
      TARO_APP_SUBSCRIBE_WEATHER_TEMPLATE_ID: "template-secret"
    };

    const defaultReport = createReleaseDoctorReport(rootDir, { env, uploadMode: false });
    const uploadReport = createReleaseDoctorReport(rootDir, { env, uploadMode: true });

    expect(defaultReport.items.find((item) => item.title === "WeChat CI upload variables are not complete")?.status).toBe("warn");
    expect(uploadReport.items.find((item) => item.title === "WeChat CI upload variables are not complete")?.status).toBe("fail");
  });

  it("skips WeChat CI upload checks when manual upload is selected", () => {
    const rootDir = createReleaseRoot();
    createDist(rootDir);
    createCloudFunctionArtifacts(rootDir);
    createManualEvidenceRecord(rootDir, { complete: false, releaseChannel: "manual WeChat Developer Tools upload" });

    const report = createReleaseDoctorReport(rootDir, {
      env: completeClientEnv(),
      require: { resolve: () => { throw new Error("missing"); } }
    });

    expect(report.items.find((item) => item.title === "WeChat CI upload is skipped for manual upload")?.status).toBe("pass");
    expect(report.items.some((item) => item.title === "WeChat CI upload variables are not complete")).toBe(false);
    expect(report.items.some((item) => item.title === "miniprogram-ci is not installed")).toBe(false);
  });

  it("fails when subscribe message OpenAPI permission is missing", () => {
    const rootDir = createReleaseRoot();
    createDist(rootDir);
    createCloudFunctionArtifacts(rootDir, { subscribeOpenApi: [] });
    createManualEvidenceRecord(rootDir, { complete: false });

    const report = createReleaseDoctorReport(rootDir, {
      env: completeClientEnv(),
      require: { resolve: () => "/tmp/miniprogram-ci/index.js" }
    });

    expect(report.status).toBe("fail");
    expect(report.items.some((item) => item.title === "sendSubscribeMessage OpenAPI permission is missing")).toBe(true);
  });

  it("fails when manual release evidence record is missing", () => {
    const rootDir = createReleaseRoot();
    createDist(rootDir);
    createCloudFunctionArtifacts(rootDir);

    const report = createReleaseDoctorReport(rootDir, {
      env: completeClientEnv(),
      require: { resolve: () => "/tmp/miniprogram-ci/index.js" }
    });

    expect(report.status).toBe("fail");
    expect(report.items.some((item) => item.title === "Manual release evidence record is missing")).toBe(true);
  });

  it("passes manual evidence completeness when required fields and production checklist are filled", () => {
    const rootDir = createReleaseRoot();
    createDist(rootDir);
    createCloudFunctionArtifacts(rootDir);
    createManualEvidenceRecord(rootDir, { complete: true });

    const report = createReleaseDoctorReport(rootDir, {
      env: completeClientEnv(),
      require: { resolve: () => "/tmp/miniprogram-ci/index.js" }
    });

    expect(report.status).toBe("manual-check-required");
    expect(report.items.find((item) => item.title === "Manual release evidence record has required fields and production checklist items completed")?.status).toBe("pass");
  });

  it("requires real pnpm gate evidence instead of fallback evidence before upload", () => {
    const rootDir = createReleaseRoot();
    createDist(rootDir);
    createCloudFunctionArtifacts(rootDir);
    createManualEvidenceRecord(rootDir, { complete: true, pnpmFallback: true });

    const report = createReleaseDoctorReport(rootDir, {
      env: completeClientEnv(),
      require: { resolve: () => "/tmp/miniprogram-ci/index.js" }
    });
    const item = report.items.find((reportItem) => reportItem.title === "Manual release evidence record is incomplete");

    expect(report.status).toBe("manual-check-required");
    expect(item?.detail).toContain("formal pnpm gate fields still use fallback evidence");
    expect(item?.detail).toContain("`pnpm release:verify` | `pnpm release:preflight` | `pnpm release:doctor`");
  });

  it("passes manual evidence completeness for automated upload evidence", () => {
    const rootDir = createReleaseRoot();
    createDist(rootDir);
    createCloudFunctionArtifacts(rootDir);
    createManualEvidenceRecord(rootDir, { complete: true, releaseChannel: "`pnpm release:upload`" });

    const report = createReleaseDoctorReport(rootDir, {
      env: completeClientEnv(),
      require: { resolve: () => "/tmp/miniprogram-ci/index.js" }
    });

    expect(report.status).toBe("manual-check-required");
    expect(report.items.find((item) => item.title === "Manual release evidence record has required fields and production checklist items completed")?.status).toBe("pass");
  });

  it("requires manual upload checklist items for manual upload evidence", () => {
    const rootDir = createReleaseRoot();
    createDist(rootDir);
    createCloudFunctionArtifacts(rootDir);
    createManualEvidenceRecord(rootDir, { complete: true, includeUploadChecklist: false });

    const report = createReleaseDoctorReport(rootDir, {
      env: completeClientEnv(),
      require: { resolve: () => "/tmp/miniprogram-ci/index.js" }
    });
    const item = report.items.find((reportItem) => reportItem.title === "Manual release evidence record is incomplete");

    expect(report.status).toBe("manual-check-required");
    expect(item?.detail).toContain("3 manual upload checklist items unchecked");
    expect(item?.detail).toContain("WeChat Developer Tools upload account is the publisher/developer account for the AppID. | Upload version and description are recorded. | `dist/` is the selected mini program root.");
  });

  it("requires recommended version and description for manual upload evidence", () => {
    const rootDir = createReleaseRoot();
    createDist(rootDir);
    createCloudFunctionArtifacts(rootDir);
    createManualEvidenceRecord(rootDir, { complete: true, includeManualUploadRecommendations: false });

    const report = createReleaseDoctorReport(rootDir, {
      env: completeClientEnv(),
      require: { resolve: () => "/tmp/miniprogram-ci/index.js" }
    });
    const item = report.items.find((reportItem) => reportItem.title === "Manual release evidence record is incomplete");

    expect(report.status).toBe("manual-check-required");
    expect(item?.detail).toContain("2 manual upload recommended fields blank");
    expect(item?.detail).toContain("Recommended upload version | Recommended upload description");
  });

  it("fails when manual evidence appears to contain secret values", () => {
    const rootDir = createReleaseRoot();
    createDist(rootDir);
    createCloudFunctionArtifacts(rootDir);
    createManualEvidenceRecord(rootDir, { complete: true, extra: "\nMasked screenshot note accidentally includes ABCDEF-GHIJK-LMNOPQ-RSTUVW-XYZ12\n" });

    const report = createReleaseDoctorReport(rootDir, {
      env: completeClientEnv(),
      require: { resolve: () => "/tmp/miniprogram-ci/index.js" }
    });

    expect(report.status).toBe("fail");
    expect(report.items.some((item) => item.title === "Manual release evidence appears to contain secret values")).toBe(true);
  });

  it("fails when CHANGELOG.md is missing for the package version", () => {
    const rootDir = createReleaseRoot({ changelog: false });
    createDist(rootDir);
    createCloudFunctionArtifacts(rootDir);
    createManualEvidenceRecord(rootDir, { complete: true });

    const report = createReleaseDoctorReport(rootDir, {
      env: completeClientEnv(),
      require: { resolve: () => "/tmp/miniprogram-ci/index.js" }
    });

    expect(report.status).toBe("fail");
    expect(report.items.some((item) => item.title === "CHANGELOG.md missing")).toBe(true);
  });

  it("fails when release artifact manifest is missing or stale", () => {
    const rootDir = createReleaseRoot();
    fs.mkdirSync(path.join(rootDir, "dist"));
    fs.writeFileSync(path.join(rootDir, "dist", "app.js"), "Page({})");
    createCloudFunctionArtifacts(rootDir);
    createManualEvidenceRecord(rootDir, { complete: true });

    const missingReport = createReleaseDoctorReport(rootDir, {
      env: completeClientEnv(),
      require: { resolve: () => "/tmp/miniprogram-ci/index.js" }
    });

    expect(missingReport.status).toBe("fail");
    expect(missingReport.items.some((item) => item.title === "Release artifact manifest is missing")).toBe(true);

    writeArtifactManifest(rootDir);
    fs.writeFileSync(path.join(rootDir, "dist", "app.js"), "Page({ updated: true })");

    const staleReport = createReleaseDoctorReport(rootDir, {
      env: completeClientEnv(),
      require: { resolve: () => "/tmp/miniprogram-ci/index.js" }
    });

    expect(staleReport.status).toBe("fail");
    expect(staleReport.items.some((item) => item.title === "Release artifact manifest does not match current dist/")).toBe(true);
  });
});

function createReleaseRoot(options = {}) {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), "release-doctor-"));
  fs.writeFileSync(
    path.join(rootDir, "package.json"),
    JSON.stringify({
      name: "release-doctor-test",
      version: "0.1.0"
    })
  );
  if (options.changelog !== false) {
    fs.writeFileSync(path.join(rootDir, "CHANGELOG.md"), "# Changelog\n\n## 0.1.0 - test\n");
  }
  fs.writeFileSync(
    path.join(rootDir, "project.config.json"),
    JSON.stringify({
      appid: "wx-test",
      miniprogramRoot: "dist/"
    })
  );
  return rootDir;
}

function createCloudFunctionArtifacts(rootDir, options = {}) {
  for (const name of ["secureRepository", "sendSubscribeMessage", "aiProxy", "weatherProxy"]) {
    const dir = path.join(rootDir, "cloudfunctions", name);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "index.js"), "exports.main = async () => ({});");
    fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ private: true }));
    fs.writeFileSync(path.join(dir, ".env.example"), "");
    if (name === "sendSubscribeMessage") {
      fs.writeFileSync(
        path.join(dir, "config.json"),
        JSON.stringify({ permissions: { openapi: options.subscribeOpenApi ?? ["subscribeMessage.send"] } })
      );
    }
  }
}

function createDist(rootDir) {
  fs.mkdirSync(path.join(rootDir, "dist"), { recursive: true });
  fs.writeFileSync(path.join(rootDir, "dist", "app.js"), "Page({})");
  writeArtifactManifest(rootDir);
}

function writeArtifactManifest(rootDir) {
  const manifest = createArtifactManifest(rootDir, { generatedAt: "2026-06-22T00:00:00.000Z" });
  const docsDir = path.join(rootDir, "docs");
  fs.mkdirSync(docsDir, { recursive: true });
  fs.writeFileSync(path.join(docsDir, "release-artifact-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
}

function createManualEvidenceRecord(rootDir, options = {}) {
  const docsDir = path.join(rootDir, "docs");
  fs.mkdirSync(docsDir, { recursive: true });
  const checked = options.complete ? "x" : " ";
  const fieldValue = options.complete ? "recorded" : "";
  const releaseChannel = options.releaseChannel ?? "manual WeChat Developer Tools upload";
  const releaseVerifyValue = options.pnpmFallback
    ? "pass at 2026-06-22 12:34:56 +08:00 (exit 0; fallback direct local verification; pnpm unavailable; does not replace pnpm peers check or pnpm audit --prod)"
    : fieldValue;
  const releasePreflightValue = options.pnpmFallback
    ? "pass at 2026-06-22 12:34:56 +08:00 (exit 0; covered by release-local-verify fallback; pnpm unavailable)"
    : fieldValue;
  const releaseDoctorValue = options.pnpmFallback
    ? "pass at 2026-06-22 12:34:56 +08:00 (exit 0; covered by release-local-verify fallback; pnpm unavailable)"
    : fieldValue;
  const manualUploadChecked = options.complete && options.includeUploadChecklist !== false && releaseChannel === "manual WeChat Developer Tools upload" ? "x" : " ";
  const automatedUploadChecked = options.complete && releaseChannel.includes("pnpm release:upload") ? "x" : " ";
  const manualUploadRecommendationValue = options.includeManualUploadRecommendations === false ? "" : fieldValue;
  fs.writeFileSync(
    path.join(docsDir, "release-manual-evidence.md"),
    `# Release Manual Evidence Record

Do not paste API keys, private keys, tokens, template secrets, or full credential values into this file.

- Date: ${fieldValue}
- Tester: ${fieldValue}
- Git commit: ${fieldValue}
- WeChat Developer Tools version: ${fieldValue}
- WeChat Mini Program AppID: confirmed in console, value not pasted
- CloudBase EnvId: confirmed in console, value not pasted
- Candidate output: \`dist/\`
- Release channel: ${releaseChannel}

- \`pnpm release:verify\`: ${releaseVerifyValue}
- \`pnpm release:preflight\`: ${releasePreflightValue}
- \`pnpm release:doctor\`: ${releaseDoctorValue}
- \`git diff --check\`: ${fieldValue}

- [${checked}] WeChat Mini Program AppID is confirmed in the WeChat public platform and matches this release candidate.
- [${checked}] CloudBase environment belongs to the current mini program AppID.
- [${checked}] WeChat Developer Tools selected environment matches the release environment.
- [${checked}] Real-device preview no longer reports \`Env Not Exists\`.
- [${checked}] \`secureRepository\` is deployed.
- [${checked}] \`sendSubscribeMessage\` is deployed.
- [${checked}] \`aiProxy\` is deployed, or mock/fallback AI behavior is explicitly accepted for this candidate.
- [${checked}] \`weatherProxy\` is deployed.
- [${checked}] Required runtime variable names are present; values are not pasted into this file.
- [${checked}] Home page renders.
- [${checked}] Login result is visible.
- [${checked}] Production candidate uses \`微信云登录\`, not only \`本地体验登录\`.
- [${checked}] Family members flow works.
- [${checked}] Create-trip draft flow works.
- [${checked}] Itinerary preview opens.
- [${checked}] Map/navigation entry opens or shows a visible missing-coordinate message.
- [${checked}] Fatigue reroute asks which member is tired.
- [${checked}] Restaurant queue replacement fallback is visible when needed.
- [${checked}] Weather reminder flow and subscribe-message denial fallback work.
- [${checked}] Privacy/account/feedback pages open.

- Recommended upload version: ${manualUploadRecommendationValue}
- Recommended upload description: ${manualUploadRecommendationValue}
- [${manualUploadChecked}] WeChat Developer Tools upload account is the publisher/developer account for the AppID.
- [${manualUploadChecked}] Upload version and description are recorded.
- [${manualUploadChecked}] \`dist/\` is the selected mini program root.
- [${automatedUploadChecked}] \`WECHAT_CI_PRIVATE_KEY_PATH\` points to a file outside the project directory.
- [${automatedUploadChecked}] \`WECHAT_CI_VERSION\` is set.
- [${automatedUploadChecked}] \`WECHAT_CI_DESC\` is set.
- [${automatedUploadChecked}] \`miniprogram-ci\` is installed only on the isolated upload machine.
- [${automatedUploadChecked}] \`pnpm release:doctor -- --upload\` passes.

- Upload decision: ${fieldValue}
- Reason: ${fieldValue}
- Follow-up issues:
${options.extra ?? ""}`
  );
}

function completeClientEnv() {
  return {
    TARO_APP_WECHAT_APP_ID: "wx-test",
    TARO_APP_CLOUDBASE_ENV_ID: "cloud-test",
    TARO_APP_TENCENT_MAP_KEY: "map-secret",
    TARO_APP_WEATHER_PROVIDER: "qweather",
    TARO_APP_SUBSCRIBE_WEATHER_TEMPLATE_ID: "template-secret"
  };
}
