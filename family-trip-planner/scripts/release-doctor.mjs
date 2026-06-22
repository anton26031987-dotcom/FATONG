import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { loadReleaseEnv } from "./release-env.mjs";
import { validateUploadPrivateKeyPath } from "./upload-private-key.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const uploadMode = process.argv.includes("--upload");

const clientEnvRequirements = [
  "TARO_APP_WECHAT_APP_ID",
  "TARO_APP_CLOUDBASE_ENV_ID",
  "TARO_APP_TENCENT_MAP_KEY",
  "TARO_APP_WEATHER_PROVIDER",
  "TARO_APP_SUBSCRIBE_WEATHER_TEMPLATE_ID"
];

const uploadEnvRequirements = ["WECHAT_CI_PRIVATE_KEY_PATH", "WECHAT_CI_VERSION", "WECHAT_CI_DESC"];
const forbiddenClientEnv = ["TARO_APP_AI_PROXY_BASE_URL", "TARO_APP_WEATHER_API_BASE_URL"];
const changelogRelativePath = "CHANGELOG.md";
const artifactManifestRelativePath = path.join("docs", "release-artifact-manifest.json");
const manualEvidenceRelativePath = path.join("docs", "release-manual-evidence.md");
const manualUploadHandoffRelativePath = "docs/manual-upload-handoff.md";
const manualEvidenceRequiredFields = [
  "Date",
  "Tester",
  "Git commit",
  "WeChat Developer Tools version",
  "Candidate output",
  "Release channel",
  "`pnpm release:verify`",
  "`pnpm release:preflight`",
  "`pnpm release:doctor`",
  "`git diff --check`",
  "Upload decision",
  "Reason"
];
const manualEvidencePnpmGateFields = [
  "`pnpm release:verify`",
  "`pnpm release:preflight`",
  "`pnpm release:doctor`"
];
const manualEvidenceRequiredChecklist = [
  "WeChat Mini Program AppID is confirmed in the WeChat public platform and matches this release candidate.",
  "CloudBase environment belongs to the current mini program AppID.",
  "WeChat Developer Tools selected environment matches the release environment.",
  "Real-device preview no longer reports `Env Not Exists`.",
  "`secureRepository` is deployed.",
  "`sendSubscribeMessage` is deployed.",
  "`aiProxy` is deployed, or mock/fallback AI behavior is explicitly accepted for this candidate.",
  "`weatherProxy` is deployed.",
  "Required runtime variable names are present; values are not pasted into this file.",
  "Home page renders.",
  "Login result is visible.",
  "Production candidate uses `微信云登录`, not only `本地体验登录`.",
  "Family members flow works.",
  "Create-trip draft flow works.",
  "Itinerary preview opens.",
  "Map/navigation entry opens or shows a visible missing-coordinate message.",
  "Fatigue reroute asks which member is tired.",
  "Restaurant queue replacement fallback is visible when needed.",
  "Weather reminder flow and subscribe-message denial fallback work.",
  "Privacy/account/feedback pages open."
];
const manualEvidenceManualUploadChecklist = [
  "WeChat Developer Tools upload account is the publisher/developer account for the AppID.",
  "Upload version and description are recorded.",
  "`dist/` is the selected mini program root."
];
const manualEvidenceManualUploadFields = ["Recommended upload version", "Recommended upload description"];
const manualEvidenceAutomatedUploadChecklist = [
  "`WECHAT_CI_PRIVATE_KEY_PATH` points to a file outside the project directory.",
  "`WECHAT_CI_VERSION` is set.",
  "`WECHAT_CI_DESC` is set.",
  "`miniprogram-ci` is installed only on the isolated upload machine.",
  "`pnpm release:doctor -- --upload` passes."
];
const manualEvidenceSecretPatterns = [
  { label: "Tencent map key", pattern: /\b[A-Z0-9]{6}-[A-Z0-9]{5}-[A-Z0-9]{6}-[A-Z0-9]{6}-[A-Z0-9]{5}\b/ },
  { label: "QWeather API key", pattern: /\b[a-f0-9]{32}\b/i },
  { label: "WeChat upload private key", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { label: "OpenAI or Anthropic key", pattern: /\b(?:sk-proj-|sk-ant-|sk-)[A-Za-z0-9_-]{20,}/ }
];
const cloudFunctionRuntimeEnv = {
  secureRepository: ["SECURE_REPOSITORY_KEY"],
  sendSubscribeMessage: ["SUBSCRIBE_WEATHER_TEMPLATE_ID", "SUBSCRIBE_MESSAGE_FIELD_MAP", "WECHAT_MINIPROGRAM_STATE"],
  aiProxy: [
    "AI_PROVIDER_NAME",
    "AI_PROVIDER_BASE_URL",
    "AI_PROVIDER_API_KEY",
    "AI_PROVIDER_ITINERARY_PATH",
    "AI_PROVIDER_REROUTE_PATH",
    "AI_PROVIDER_PREFERENCES_PATH",
    "AI_PROXY_TIMEOUT_MS"
  ],
  weatherProxy: [
    "WEATHER_PROVIDER_NAME",
    "WEATHER_PROVIDER_BASE_URL",
    "WEATHER_PROVIDER_API_KEY",
    "WEATHER_PROVIDER_FORECAST_PATH",
    "WEATHER_PROXY_TIMEOUT_MS"
  ]
};

export function createReleaseDoctorReport(projectRoot, options = {}) {
  const fsImpl = options.fs ?? fs;
  const env = options.env ?? process.env;
  const requireImpl = options.require ?? createRequire(import.meta.url);
  const strictUpload = options.uploadMode ?? false;
  const items = [];

  checkReleaseMetadata({ projectRoot, fsImpl, items });
  checkProjectConfig({ projectRoot, fsImpl, env, items });
  checkClientEnv({ env, items });
  checkDist({ projectRoot, fsImpl, items });
  checkArtifactManifest({ projectRoot, fsImpl, items });
  checkCloudFunctionArtifacts({ projectRoot, fsImpl, items });
  checkExternalCloudbase({ env, items });
  checkManualEvidenceRecord({ projectRoot, fsImpl, items });
  checkUploadReadiness({ projectRoot, fsImpl, env, requireImpl, strictUpload, items });

  return {
    status: summarizeStatus(items),
    items
  };
}

export function formatReleaseDoctorReport(report) {
  const lines = ["Release doctor report", ""];
  for (const item of report.items) {
    lines.push(`${statusIcon(item.status)} ${item.title}`);
    if (item.detail) lines.push(`   ${item.detail}`);
    if (item.action) lines.push(`   Action: ${item.action}`);
  }
  lines.push("");
  lines.push(`Overall: ${report.status}`);
  if (report.status === "manual-check-required") {
    lines.push("");
    lines.push("Next manual path:");
    lines.push(`1. Follow ${manualUploadHandoffRelativePath} section 1 to confirm CloudBase function runtime variable names.`);
    lines.push("2. Follow docs/real-device-smoke-test.md on a phone and confirm `微信云登录` with no `Env Not Exists`.");
    lines.push("3. Fill docs/release-manual-evidence.md, then upload `dist/` manually from WeChat Developer Tools.");
  }
  return lines.join("\n");
}

function checkReleaseMetadata({ projectRoot, fsImpl, items }) {
  const packagePath = path.join(projectRoot, "package.json");
  if (!fsImpl.existsSync(packagePath)) {
    items.push({
      status: "fail",
      title: "package.json missing",
      action: "Restore package.json before release verification."
    });
    return;
  }

  let version = "";
  try {
    const packageJson = JSON.parse(fsImpl.readFileSync(packagePath, "utf8"));
    version = typeof packageJson.version === "string" ? packageJson.version.trim() : "";
  } catch (error) {
    items.push({
      status: "fail",
      title: "package.json is invalid",
      detail: error instanceof Error ? error.message : String(error),
      action: "Fix package.json before release verification."
    });
    return;
  }

  if (!version) {
    items.push({
      status: "fail",
      title: "package.json version is missing",
      action: "Set package.json version before release verification."
    });
    return;
  }

  const changelogPath = path.join(projectRoot, changelogRelativePath);
  if (!fsImpl.existsSync(changelogPath)) {
    items.push({
      status: "fail",
      title: "CHANGELOG.md missing",
      action: "Create CHANGELOG.md and add an entry for the package version."
    });
    return;
  }

  const changelog = fsImpl.readFileSync(changelogPath, "utf8");
  const versionHeading = new RegExp(`^## \\[?${escapeRegex(version)}\\]?\\b`, "m");
  if (!versionHeading.test(changelog)) {
    items.push({
      status: "fail",
      title: "CHANGELOG.md does not include the package version",
      detail: `package.json version is ${version}`,
      action: "Add a CHANGELOG.md section for the release version before upload."
    });
    return;
  }

  items.push({ status: "pass", title: "Package version has a CHANGELOG.md entry", detail: version });
}

function checkProjectConfig({ projectRoot, fsImpl, env, items }) {
  const configPath = path.join(projectRoot, "project.config.json");
  if (!fsImpl.existsSync(configPath)) {
    items.push({
      status: "fail",
      title: "project.config.json missing",
      action: "Restore project.config.json before preview or upload."
    });
    return;
  }
  const config = JSON.parse(fsImpl.readFileSync(configPath, "utf8"));
  if (config.miniprogramRoot !== "dist/") {
    items.push({
      status: "fail",
      title: "Mini program root is not dist/",
      detail: "WeChat Developer Tools must preview the built release artifact.",
      action: "Set project.config.json miniprogramRoot to dist/."
    });
  } else {
    items.push({ status: "pass", title: "Mini program root points to dist/" });
  }
  if (!config.appid || config.appid === "touristappid") {
    items.push({
      status: "fail",
      title: "Project AppID is not configured",
      action: "Set project.config.json appid to the production mini program AppID."
    });
    return;
  }
  if (env.TARO_APP_WECHAT_APP_ID && config.appid !== env.TARO_APP_WECHAT_APP_ID) {
    items.push({
      status: "fail",
      title: "Project AppID does not match release env",
      action: "Make project.config.json appid and TARO_APP_WECHAT_APP_ID identical."
    });
    return;
  }
  items.push({ status: "pass", title: "Project AppID is configured and consistent" });
}

function checkClientEnv({ env, items }) {
  const missing = clientEnvRequirements.filter((name) => !env[name]);
  if (missing.length > 0) {
    items.push({
      status: "fail",
      title: "Missing mini program release environment variables",
      detail: missing.join(", "),
      action: "Fill these variables in ignored release.env or CI secrets, then rebuild."
    });
  } else {
    items.push({ status: "pass", title: "Mini program release environment variables are present" });
  }
  const forbidden = forbiddenClientEnv.filter((name) => env[name]);
  if (forbidden.length > 0) {
    items.push({
      status: "fail",
      title: "Forbidden client-side HTTP proxy variables are set",
      detail: forbidden.join(", "),
      action: "Remove these from release env. AI and weather production traffic must use wx.cloud.callFunction."
    });
  } else {
    items.push({ status: "pass", title: "No forbidden client-side HTTP proxy variables are set" });
  }
}

function checkDist({ projectRoot, fsImpl, items }) {
  const distDir = path.join(projectRoot, "dist");
  if (!fsImpl.existsSync(distDir)) {
    items.push({
      status: "fail",
      title: "dist/ is missing",
      action: "Run pnpm build:weapp or pnpm release:verify."
    });
    return;
  }
  const files = listFiles(fsImpl, distDir);
  if (files.length === 0) {
    items.push({
      status: "fail",
      title: "dist/ is empty",
      action: "Run pnpm build:weapp."
    });
    return;
  }
  const totalBytes = files.reduce((total, file) => total + fsImpl.statSync(file).size, 0);
  items.push({ status: "pass", title: "dist/ exists", detail: `${files.length} files, ${totalBytes} bytes` });
}

function checkArtifactManifest({ projectRoot, fsImpl, items }) {
  const distDir = path.join(projectRoot, "dist");
  if (!fsImpl.existsSync(distDir)) return;

  const manifestPath = path.join(projectRoot, artifactManifestRelativePath);
  if (!fsImpl.existsSync(manifestPath)) {
    items.push({
      status: "fail",
      title: "Release artifact manifest is missing",
      action: "Run node scripts/release-artifact-manifest.mjs --write after building dist/."
    });
    return;
  }

  let manifest;
  try {
    manifest = JSON.parse(fsImpl.readFileSync(manifestPath, "utf8"));
  } catch (error) {
    items.push({
      status: "fail",
      title: "Release artifact manifest is invalid",
      detail: error instanceof Error ? error.message : String(error),
      action: "Regenerate docs/release-artifact-manifest.json."
    });
    return;
  }

  if (manifest.artifactRoot !== "dist") {
    items.push({
      status: "fail",
      title: "Release artifact manifest does not point to dist/",
      detail: `artifactRoot is ${String(manifest.artifactRoot || "")}`,
      action: "Regenerate docs/release-artifact-manifest.json for dist/."
    });
    return;
  }

  const files = listFiles(fsImpl, distDir).map((filePath) => {
    const buffer = fsImpl.readFileSync(filePath);
    return {
      path: path.relative(distDir, filePath).replaceAll(path.sep, "/"),
      sizeBytes: buffer.length,
      sha256: sha256(buffer)
    };
  });
  files.sort((left, right) => left.path.localeCompare(right.path));

  const totalBytes = files.reduce((total, file) => total + file.sizeBytes, 0);
  const expectedDigest = sha256(JSON.stringify(files));
  const storedFilesDigest = Array.isArray(manifest.files) ? sha256(JSON.stringify(manifest.files)) : "";
  const mismatches = [];
  if (manifest.fileCount !== files.length) mismatches.push(`fileCount ${manifest.fileCount} != ${files.length}`);
  if (manifest.totalBytes !== totalBytes) mismatches.push(`totalBytes ${manifest.totalBytes} != ${totalBytes}`);
  if (manifest.manifestSha256 !== expectedDigest) mismatches.push("manifestSha256 does not match current dist/");
  if (storedFilesDigest !== manifest.manifestSha256) mismatches.push("files list does not match manifestSha256");

  if (mismatches.length > 0) {
    items.push({
      status: "fail",
      title: "Release artifact manifest does not match current dist/",
      detail: mismatches.join("; "),
      action: "Run node scripts/release-artifact-manifest.mjs --write after the final build, then preview/upload that dist/."
    });
    return;
  }

  items.push({
    status: "pass",
    title: "Release artifact manifest matches current dist/",
    detail: `${files.length} files, ${totalBytes} bytes, sha256 ${expectedDigest}`
  });
}

function checkCloudFunctionArtifacts({ projectRoot, fsImpl, items }) {
  const functions = [
    {
      name: "secureRepository",
      files: ["index.js", "package.json", ".env.example"]
    },
    {
      name: "sendSubscribeMessage",
      files: ["index.js", "package.json", ".env.example", "config.json"]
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
  const missing = [];
  for (const cloudFunction of functions) {
    for (const file of cloudFunction.files) {
      if (!fsImpl.existsSync(path.join(projectRoot, "cloudfunctions", cloudFunction.name, file))) {
        missing.push(`cloudfunctions/${cloudFunction.name}/${file}`);
      }
    }
  }
  if (missing.length > 0) {
    items.push({
      status: "fail",
      title: "Cloud function artifacts are incomplete",
      detail: missing.join(", "),
      action: "Restore the missing files before deployment."
    });
    return;
  }
  const subscribeConfigPath = path.join(projectRoot, "cloudfunctions", "sendSubscribeMessage", "config.json");
  try {
    const config = JSON.parse(fsImpl.readFileSync(subscribeConfigPath, "utf8"));
    const openapi = config.permissions?.openapi ?? [];
    if (!openapi.includes("subscribeMessage.send")) {
      items.push({
        status: "fail",
        title: "sendSubscribeMessage OpenAPI permission is missing",
        action: "Add subscribeMessage.send to cloudfunctions/sendSubscribeMessage/config.json."
      });
      return;
    }
  } catch (error) {
    items.push({
      status: "fail",
      title: "sendSubscribeMessage config.json is invalid",
      detail: error instanceof Error ? error.message : String(error),
      action: "Fix cloudfunctions/sendSubscribeMessage/config.json before deployment."
    });
    return;
  }
  items.push({ status: "pass", title: "Cloud function artifacts and OpenAPI permissions are present" });
}

function checkExternalCloudbase({ env, items }) {
  if (!env.TARO_APP_CLOUDBASE_ENV_ID) return;
  items.push({
    status: "manual",
    title: "CloudBase environment ownership must be verified in console",
    detail: "Local files cannot prove that the EnvId belongs to the current AppID or publisher account.",
    action: `If preview reports Env Not Exists, follow docs/cloudbase-console-setup.md section 7 and ${manualUploadHandoffRelativePath} section 1, then record evidence in docs/release-manual-evidence.md.`
  });
  items.push({
    status: "manual",
    title: "Cloud function runtime variables must be verified in CloudBase",
    detail: formatCloudFunctionRuntimeEnv(),
    action: `Open each cloud function configuration, confirm required variable names are present, and record evidence in docs/release-manual-evidence.md without pasting values. See ${manualUploadHandoffRelativePath} section 1.`
  });
  items.push({
    status: "manual",
    title: "Real-device smoke test must be completed",
    detail: "Local build cannot prove WeChat runtime behavior, map handoff, subscribe messages, or CloudBase ownership.",
    action: `Follow docs/real-device-smoke-test.md and ${manualUploadHandoffRelativePath} section 2, then record the result in docs/release-manual-evidence.md before production upload.`
  });
}

function checkManualEvidenceRecord({ projectRoot, fsImpl, items }) {
  const evidencePath = path.join(projectRoot, manualEvidenceRelativePath);
  if (!fsImpl.existsSync(evidencePath)) {
    items.push({
      status: "fail",
      title: "Manual release evidence record is missing",
      action: `Create ${manualEvidenceRelativePath} before production upload.`
    });
    return;
  }

  const content = fsImpl.readFileSync(evidencePath, "utf8");
  const secretHits = manualEvidenceSecretPatterns.filter(({ pattern }) => pattern.test(content)).map(({ label }) => label);
  if (secretHits.length > 0) {
    items.push({
      status: "fail",
      title: "Manual release evidence appears to contain secret values",
      detail: secretHits.join(", "),
      action: "Remove credential values from docs/release-manual-evidence.md. Keep screenshots masked and record variable names only."
    });
    return;
  }

  const missingFields = manualEvidenceRequiredFields.filter((label) => !hasFilledEvidenceField(content, label));
  const fallbackPnpmGateFields = manualEvidencePnpmGateFields.filter((label) => hasFallbackEvidence(readEvidenceField(content, label)));
  const uncheckedRequiredItems = manualEvidenceRequiredChecklist.filter((label) => !hasCheckedEvidenceItem(content, label));
  const releaseChannel = readEvidenceField(content, "Release channel");
  const releaseChannelSelected = hasFilledEvidenceField(content, "Release channel");
  const isManualUpload = releaseChannelSelected && isManualUploadChannel(releaseChannel);
  const isAutomatedUpload = releaseChannelSelected && isAutomatedUploadChannel(releaseChannel);
  const invalidReleaseChannel = releaseChannelSelected && isManualUpload === isAutomatedUpload;
  const missingManualUploadFields = isManualUpload ? manualEvidenceManualUploadFields.filter((label) => !hasFilledEvidenceField(content, label)) : [];
  const uncheckedManualUploadItems = isManualUpload ? manualEvidenceManualUploadChecklist.filter((label) => !hasCheckedEvidenceItem(content, label)) : [];
  const uncheckedAutomatedUploadItems = isAutomatedUpload ? manualEvidenceAutomatedUploadChecklist.filter((label) => !hasCheckedEvidenceItem(content, label)) : [];
  const evidenceIssues = [];
  if (missingFields.length > 0) evidenceIssues.push(formatEvidenceIssue(`${missingFields.length} required fields blank`, missingFields));
  if (fallbackPnpmGateFields.length > 0) {
    evidenceIssues.push(
      formatEvidenceIssue(`${fallbackPnpmGateFields.length} formal pnpm gate fields still use fallback evidence`, fallbackPnpmGateFields)
    );
  }
  if (invalidReleaseChannel) evidenceIssues.push("release channel must choose exactly one upload path");
  if (uncheckedRequiredItems.length > 0) evidenceIssues.push(formatEvidenceIssue(`${uncheckedRequiredItems.length} production checklist items unchecked`, uncheckedRequiredItems));
  if (missingManualUploadFields.length > 0) evidenceIssues.push(formatEvidenceIssue(`${missingManualUploadFields.length} manual upload recommended fields blank`, missingManualUploadFields));
  if (uncheckedManualUploadItems.length > 0) evidenceIssues.push(formatEvidenceIssue(`${uncheckedManualUploadItems.length} manual upload checklist items unchecked`, uncheckedManualUploadItems));
  if (uncheckedAutomatedUploadItems.length > 0) evidenceIssues.push(formatEvidenceIssue(`${uncheckedAutomatedUploadItems.length} automated upload checklist items unchecked`, uncheckedAutomatedUploadItems));

  if (evidenceIssues.length > 0) {
    items.push({
      status: "manual",
      title: "Manual release evidence record is incomplete",
      detail: evidenceIssues.join("; "),
      action: `Fill docs/release-manual-evidence.md after CloudBase console checks and real-device smoke testing. Follow ${manualUploadHandoffRelativePath}; do not paste secret values.`
    });
    return;
  }

  items.push({
    status: "pass",
    title: "Manual release evidence record has required fields and production checklist items completed",
    detail: "This checks record completeness only; screenshots and console state must still be reviewed by the release owner."
  });
}

function checkUploadReadiness({ projectRoot, fsImpl, env, requireImpl, strictUpload, items }) {
  if (!strictUpload && isManualUploadSelected({ projectRoot, fsImpl })) {
    items.push({
      status: "pass",
      title: "WeChat CI upload is skipped for manual upload",
      detail: "Release channel is manual WeChat Developer Tools upload."
    });
    return;
  }

  const missing = uploadEnvRequirements.filter((name) => !env[name]);
  if (missing.length > 0) {
    items.push({
      status: strictUpload ? "fail" : "warn",
      title: "WeChat CI upload variables are not complete",
      detail: missing.join(", "),
      action: "Only needed for pnpm release:upload. Manual upload through WeChat Developer Tools can skip this."
    });
  } else {
    try {
      validateUploadPrivateKeyPath(projectRoot, env.WECHAT_CI_PRIVATE_KEY_PATH);
      items.push({ status: "pass", title: "WeChat CI private key path is outside the project and exists" });
    } catch (error) {
      items.push({
        status: strictUpload ? "fail" : "warn",
        title: "WeChat CI private key path is not ready",
        detail: error instanceof Error ? error.message : String(error),
        action: "Place the upload private key outside the project directory and update WECHAT_CI_PRIVATE_KEY_PATH."
      });
    }
  }

  try {
    requireImpl.resolve("miniprogram-ci", { paths: [projectRoot] });
    items.push({ status: "pass", title: "miniprogram-ci is installed for automated upload" });
  } catch {
    items.push({
      status: strictUpload ? "fail" : "warn",
      title: "miniprogram-ci is not installed",
      action: "Only install it on the isolated upload machine before running pnpm release:upload."
    });
  }
}

function isManualUploadSelected({ projectRoot, fsImpl }) {
  const evidencePath = path.join(projectRoot, manualEvidenceRelativePath);
  if (!fsImpl.existsSync(evidencePath)) return false;
  const content = fsImpl.readFileSync(evidencePath, "utf8");
  const releaseChannel = readEvidenceField(content, "Release channel");
  return hasFilledEvidenceField(content, "Release channel") && isManualUploadChannel(releaseChannel) && !isAutomatedUploadChannel(releaseChannel);
}

function summarizeStatus(items) {
  if (items.some((item) => item.status === "fail")) return "fail";
  if (items.some((item) => item.status === "manual")) return "manual-check-required";
  if (items.some((item) => item.status === "warn")) return "warning";
  return "pass";
}

function statusIcon(status) {
  return {
    pass: "PASS",
    warn: "WARN",
    fail: "FAIL",
    manual: "MANUAL"
  }[status];
}

function formatCloudFunctionRuntimeEnv() {
  return Object.entries(cloudFunctionRuntimeEnv)
    .map(([functionName, envNames]) => `${functionName}: ${envNames.join(", ")}`)
    .join(" | ");
}

function formatEvidenceIssue(summary, labels) {
  return `${summary}: ${labels.join(" | ")}`;
}

function readEvidenceField(content, label) {
  const regex = new RegExp(`^- ${escapeRegex(label)}:[ \\t]*(.+)$`, "m");
  const match = content.match(regex);
  return match?.[1]?.trim() ?? "";
}

function hasFilledEvidenceField(content, label) {
  const value = readEvidenceField(content, label);
  return Boolean(value) && !value.includes("approved / rejected") && !value.includes("manual WeChat Developer Tools upload /");
}

function hasFallbackEvidence(value) {
  return /fallback|pnpm unavailable|does not replace pnpm/i.test(value);
}

function hasCheckedEvidenceItem(content, label) {
  return new RegExp(`^- \\[x\\] ${escapeRegex(label)}$`, "m").test(content);
}

function isManualUploadChannel(value) {
  return /manual WeChat Developer Tools upload/i.test(value);
}

function isAutomatedUploadChannel(value) {
  return /pnpm release:upload/i.test(value);
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function listFiles(fsImpl, dir) {
  return fsImpl.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const absolutePath = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(fsImpl, absolutePath) : [absolutePath];
  });
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

if (isMainModule()) {
  loadReleaseEnv(rootDir);
  const report = createReleaseDoctorReport(rootDir, { uploadMode });
  console.log(formatReleaseDoctorReport(report));
  if (report.status === "fail") {
    process.exitCode = 1;
  }
}

function isMainModule() {
  return process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}
