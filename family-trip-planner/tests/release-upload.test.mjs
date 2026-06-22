import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createArtifactManifest } from "../scripts/release-artifact-manifest.mjs";
import { manualEvidenceMarks } from "../scripts/release-evidence-manual.mjs";
import { ensureReleaseReadyForUpload } from "../scripts/release-upload.mjs";

describe("release upload gate", () => {
  it("blocks automated upload when final release evidence is incomplete", () => {
    const rootDir = createReleaseRoot();
    createDist(rootDir);
    createCloudFunctionArtifacts(rootDir);

    expect(() =>
      ensureReleaseReadyForUpload(rootDir, {
        env: completeAutomatedEnv(rootDir),
        require: fakeRequire()
      })
    ).toThrow("Release is not ready for automated upload.");
  });

  it("allows automated upload only when release-ready upload evidence passes", () => {
    const rootDir = createReleaseRoot();
    createDist(rootDir);
    createCloudFunctionArtifacts(rootDir);
    createCompleteAutomatedEvidenceRecord(rootDir);

    const report = ensureReleaseReadyForUpload(rootDir, {
      env: completeAutomatedEnv(rootDir),
      require: fakeRequire()
    });

    expect(report.ready).toBe(true);
    expect(report.blockingItems).toEqual([]);
  });
});

function createReleaseRoot() {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), "release-upload-"));
  fs.writeFileSync(
    path.join(rootDir, "package.json"),
    JSON.stringify({
      name: "release-upload-test",
      version: "0.1.0"
    })
  );
  fs.writeFileSync(path.join(rootDir, "CHANGELOG.md"), "# Changelog\n\n## 0.1.0 - test\n");
  fs.writeFileSync(
    path.join(rootDir, "project.config.json"),
    JSON.stringify({
      appid: "wx-test",
      miniprogramRoot: "dist/"
    })
  );
  return rootDir;
}

function createDist(rootDir) {
  fs.mkdirSync(path.join(rootDir, "dist"), { recursive: true });
  fs.writeFileSync(path.join(rootDir, "dist", "app.js"), "Page({})");
  const manifest = createArtifactManifest(rootDir, { generatedAt: "2026-06-22T00:00:00.000Z" });
  fs.mkdirSync(path.join(rootDir, "docs"), { recursive: true });
  fs.writeFileSync(path.join(rootDir, "docs", "release-artifact-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
}

function createCloudFunctionArtifacts(rootDir) {
  for (const name of ["secureRepository", "sendSubscribeMessage", "aiProxy", "weatherProxy"]) {
    const dir = path.join(rootDir, "cloudfunctions", name);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "index.js"), "exports.main = async () => ({});");
    fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ private: true }));
    fs.writeFileSync(path.join(dir, ".env.example"), "");
    if (name === "sendSubscribeMessage") {
      fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify({ permissions: { openapi: ["subscribeMessage.send"] } }));
    }
  }
}

function createCompleteAutomatedEvidenceRecord(rootDir) {
  const docsDir = path.join(rootDir, "docs");
  fs.mkdirSync(docsDir, { recursive: true });
  const productionChecklist = [
    manualEvidenceMarks["app-id"],
    "CloudBase environment belongs to the current mini program AppID.",
    "WeChat Developer Tools selected environment matches the release environment.",
    manualEvidenceMarks["cloudbase-fixed"],
    "`secureRepository` is deployed.",
    "`sendSubscribeMessage` is deployed.",
    "`aiProxy` is deployed, or mock/fallback AI behavior is explicitly accepted for this candidate.",
    "`weatherProxy` is deployed.",
    manualEvidenceMarks["runtime-vars"],
    manualEvidenceMarks["smoke-home"],
    manualEvidenceMarks["smoke-login-result"],
    manualEvidenceMarks["smoke-cloud-login"],
    manualEvidenceMarks["smoke-members"],
    manualEvidenceMarks["smoke-create-trip"],
    manualEvidenceMarks["smoke-itinerary"],
    manualEvidenceMarks["smoke-map"],
    manualEvidenceMarks["smoke-reroute"],
    manualEvidenceMarks["smoke-restaurant"],
    manualEvidenceMarks["smoke-weather"],
    manualEvidenceMarks["smoke-privacy"]
  ];
  const automatedUploadChecklist = [
    "`WECHAT_CI_PRIVATE_KEY_PATH` points to a file outside the project directory.",
    "`WECHAT_CI_VERSION` is set.",
    "`WECHAT_CI_DESC` is set.",
    "`miniprogram-ci` is installed only on the isolated upload machine.",
    "`pnpm release:doctor -- --upload` passes."
  ];

  fs.writeFileSync(
    path.join(docsDir, "release-manual-evidence.md"),
    `# Release Manual Evidence Record

- Date: recorded
- Tester: recorded
- Git commit: recorded
- WeChat Developer Tools version: recorded
- Candidate output: \`dist/\`
- Release channel: \`pnpm release:upload\`
- \`pnpm release:verify\`: recorded
- \`pnpm release:preflight\`: recorded
- \`pnpm release:doctor\`: recorded
- \`git diff --check\`: recorded

${productionChecklist.map((item) => `- [x] ${item}`).join("\n")}
${automatedUploadChecklist.map((item) => `- [x] ${item}`).join("\n")}

- Upload decision: approved
- Reason: Automated upload evidence completed and release owner approved upload.
`
  );
}

function completeAutomatedEnv(rootDir) {
  const keyDir = fs.mkdtempSync(path.join(os.tmpdir(), "release-upload-key-"));
  const keyPath = path.join(keyDir, "private.key");
  fs.writeFileSync(keyPath, "private-key", "utf8");
  return {
    TARO_APP_WECHAT_APP_ID: "wx-test",
    TARO_APP_CLOUDBASE_ENV_ID: "cloud-test",
    TARO_APP_TENCENT_MAP_KEY: "map-secret",
    TARO_APP_WEATHER_PROVIDER: "qweather",
    TARO_APP_SUBSCRIBE_WEATHER_TEMPLATE_ID: "template-secret",
    WECHAT_CI_PRIVATE_KEY_PATH: keyPath,
    WECHAT_CI_VERSION: "0.1.0",
    WECHAT_CI_DESC: "Automated upload test"
  };
}

function fakeRequire() {
  return {
    resolve(specifier) {
      if (specifier === "miniprogram-ci") return path.join(os.tmpdir(), "miniprogram-ci");
      throw new Error(`Unexpected module resolution: ${specifier}`);
    }
  };
}
