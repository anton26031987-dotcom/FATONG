import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createArtifactManifest } from "../scripts/release-artifact-manifest.mjs";
import { manualEvidenceMarks } from "../scripts/release-evidence-manual.mjs";
import { createReleaseNextSteps, formatReleaseNextSteps } from "../scripts/release-next.mjs";

describe("release next steps", () => {
  it("summarizes remaining manual groups in execution order", () => {
    const rootDir = createReleaseRoot();
    createDist(rootDir);
    createCloudFunctionArtifacts(rootDir);
    createPartialManualEvidenceRecord(rootDir);

    const report = createReleaseNextSteps(rootDir, { env: completeClientEnv() });
    const formatted = formatReleaseNextSteps(report, { nodeExecPath: "C:/Program Files/Node/node.exe", platform: "win32" });

    expect(report.ready).toBe(false);
    expect(report.groups.map((group) => group.id)).toEqual(["cloudbase-console", "smoke-pass", "manual-upload"]);
    expect(formatted).toContain("Status: not ready for upload.");
    expect(formatted).toContain("CloudBase console evidence");
    expect(formatted).toContain("Phone smoke test evidence");
    expect(formatted).toContain("Manual upload dialog evidence");
    expect(formatted).toContain("pnpm release:ready");
    expect(formatted).toContain('Fallback if pnpm is unavailable (PowerShell): & "C:/Program Files/Node/node.exe" scripts/release-ready.mjs');
    expect(formatted).toContain('"C:/Program Files/Node/node.exe" scripts/release-evidence-manual.mjs --mark smoke-pass --note "Real-device smoke test passed.');
  });

  it("prints upload-ready instructions when ready gate passes", () => {
    const rootDir = createReleaseRoot();
    createDist(rootDir);
    createCloudFunctionArtifacts(rootDir);
    createCompleteManualEvidenceRecord(rootDir);

    const report = createReleaseNextSteps(rootDir, { env: completeClientEnv() });
    const formatted = formatReleaseNextSteps(report, { nodeExecPath: "C:/Program Files/Node/node.exe", platform: "win32" });

    expect(report.ready).toBe(true);
    expect(formatted).toContain("Status: ready for manual upload.");
    expect(formatted).toContain('Fallback if pnpm is unavailable (PowerShell): & "C:/Program Files/Node/node.exe" scripts/release-ready.mjs');
    expect(formatted).toContain("Release ready: yes");
  });

  it("prioritizes formal pnpm evidence when current evidence used fallback verification", () => {
    const rootDir = createReleaseRoot();
    createDist(rootDir);
    createCloudFunctionArtifacts(rootDir);
    createPartialManualEvidenceRecord(rootDir, { pnpmFallback: true });

    const report = createReleaseNextSteps(rootDir, { env: completeClientEnv() });
    const formatted = formatReleaseNextSteps(report, { nodeExecPath: "C:/Program Files/Node/node.exe", platform: "win32" });

    expect(report.groups[0].id).toBe("formal-pnpm-gates");
    expect(report.groups[0].pending).toEqual(["`pnpm release:verify`", "`pnpm release:preflight`", "`pnpm release:doctor`"]);
    expect(formatted).toContain("Formal pnpm release evidence");
    expect(formatted).toContain("Portable pnpm if pnpm is not on PATH");
    expect(formatted).toContain('"C:/Program Files/Node/node.exe" scripts/portable-pnpm.mjs release:evidence -- --manual-upload');
    expect(formatted).toContain("pnpm release:evidence -- --manual-upload");
  });

  it("prints portable pnpm evidence command when manual evidence is missing", () => {
    const rootDir = createReleaseRoot();
    createDist(rootDir);
    createCloudFunctionArtifacts(rootDir);

    const report = createReleaseNextSteps(rootDir, { env: completeClientEnv() });
    const formatted = formatReleaseNextSteps(report, { nodeExecPath: "C:/Program Files/Node/node.exe", platform: "win32" });

    expect(report.missingEvidence).toBe(true);
    expect(formatted).toContain("Missing docs\\release-manual-evidence.md");
    expect(formatted).toContain("Portable pnpm if pnpm is not on PATH");
    expect(formatted).toContain("Use the portable pnpm command for formal production evidence");
  });
});

function createReleaseRoot() {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), "release-next-"));
  fs.writeFileSync(path.join(rootDir, "package.json"), JSON.stringify({ name: "release-next-test", version: "0.1.0" }));
  fs.writeFileSync(path.join(rootDir, "CHANGELOG.md"), "# Changelog\n\n## 0.1.0 - test\n");
  fs.writeFileSync(path.join(rootDir, "project.config.json"), JSON.stringify({ appid: "wx-test", miniprogramRoot: "dist/" }));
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

function createPartialManualEvidenceRecord(rootDir, options = {}) {
  const docsDir = path.join(rootDir, "docs");
  fs.mkdirSync(docsDir, { recursive: true });
  const releaseVerifyValue = options.pnpmFallback
    ? "pass at 2026-06-22 12:34:56 +08:00 (exit 0; fallback direct local verification; pnpm unavailable; does not replace pnpm peers check or pnpm audit --prod)"
    : "recorded";
  const releasePreflightValue = options.pnpmFallback
    ? "pass at 2026-06-22 12:34:56 +08:00 (exit 0; covered by release-local-verify fallback; pnpm unavailable)"
    : "recorded";
  const releaseDoctorValue = options.pnpmFallback
    ? "pass at 2026-06-22 12:34:56 +08:00 (exit 0; covered by release-local-verify fallback; pnpm unavailable)"
    : "recorded";
  fs.writeFileSync(
    path.join(docsDir, "release-manual-evidence.md"),
    `# Release Manual Evidence Record

- Date: recorded
- Tester: recorded
- Git commit: recorded
- WeChat Developer Tools version: recorded
- Candidate output: \`dist/\`
- Release channel: manual WeChat Developer Tools upload
- \`pnpm release:verify\`: ${releaseVerifyValue}
- \`pnpm release:preflight\`: ${releasePreflightValue}
- \`pnpm release:doctor\`: ${releaseDoctorValue}
- \`git diff --check\`: recorded

${createChecklist(false)}

- Recommended upload version: recorded
- Recommended upload description: recorded
- Upload decision: approved / rejected
- Reason:
`
  );
}

function createCompleteManualEvidenceRecord(rootDir) {
  const docsDir = path.join(rootDir, "docs");
  fs.mkdirSync(docsDir, { recursive: true });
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

${createChecklist(true)}

- Recommended upload version: recorded
- Recommended upload description: recorded
- Upload decision: approved
- Reason: Manual evidence completed and release owner approved upload.
`
  );
}

function createChecklist(checked) {
  const mark = checked ? "x" : " ";
  const labels = [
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
    manualEvidenceMarks["smoke-privacy"],
    manualEvidenceMarks["upload-account"],
    manualEvidenceMarks["upload-metadata"],
    manualEvidenceMarks["upload-dist-root"]
  ];
  return labels.map((label) => `- [${mark}] ${label}`).join("\n");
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
