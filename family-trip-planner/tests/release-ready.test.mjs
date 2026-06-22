import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createArtifactManifest } from "../scripts/release-artifact-manifest.mjs";
import { manualEvidenceMarks } from "../scripts/release-evidence-manual.mjs";
import { createReleaseReadyReport, formatReleaseReadyReport } from "../scripts/release-ready.mjs";

describe("release ready gate", () => {
  it("blocks upload when manual evidence is incomplete", () => {
    const rootDir = createReleaseRoot();
    createDist(rootDir);
    createCloudFunctionArtifacts(rootDir);

    const report = createReleaseReadyReport(rootDir, { env: completeClientEnv() });
    const formatted = formatReleaseReadyReport(report);

    expect(report.ready).toBe(false);
    expect(formatted).toContain("Release ready: no");
    expect(formatted).toContain("Manual release evidence record is missing");
  });

  it("allows manual upload when local checks pass and manual evidence is complete", () => {
    const rootDir = createReleaseRoot();
    createDist(rootDir);
    createCloudFunctionArtifacts(rootDir);
    createCompleteManualEvidenceRecord(rootDir);

    const report = createReleaseReadyReport(rootDir, { env: completeClientEnv() });
    const formatted = formatReleaseReadyReport(report);

    expect(report.ready).toBe(true);
    expect(report.blockingItems).toEqual([]);
    expect(formatted).toContain("Release ready: yes");
    expect(report.doctor.status).toBe("manual-check-required");
  });
});

function createReleaseRoot() {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), "release-ready-"));
  fs.writeFileSync(
    path.join(rootDir, "package.json"),
    JSON.stringify({
      name: "release-ready-test",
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

function createCompleteManualEvidenceRecord(rootDir) {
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
  const manualUploadChecklist = [
    manualEvidenceMarks["upload-account"],
    manualEvidenceMarks["upload-metadata"],
    manualEvidenceMarks["upload-dist-root"]
  ];

  fs.writeFileSync(
    path.join(docsDir, "release-manual-evidence.md"),
    `# Release Manual Evidence Record

- Date: recorded
- Tester: recorded
- Git commit: recorded
- WeChat Developer Tools version: recorded
- Candidate output: \`dist/\`
- Release channel: manual WeChat Developer Tools upload
- \`pnpm release:verify\`: recorded
- \`pnpm release:preflight\`: recorded
- \`pnpm release:doctor\`: recorded
- \`git diff --check\`: recorded

${productionChecklist.map((item) => `- [x] ${item}`).join("\n")}

- Recommended upload version: recorded
- Recommended upload description: recorded
${manualUploadChecklist.map((item) => `- [x] ${item}`).join("\n")}

- Upload decision: approved
- Reason: Manual evidence completed and release owner approved upload.
`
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
