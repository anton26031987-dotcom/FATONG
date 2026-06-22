import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createPnpmInvocation, isPnpmAvailable } from "./pnpm-invocation.mjs";
import { loadReleaseEnv } from "./release-env.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manualEvidenceRelativePath = path.join("docs", "release-manual-evidence.md");
const forbiddenEvidenceValuePatterns = [
  /\b[A-Z0-9]{6}-[A-Z0-9]{5}-[A-Z0-9]{6}-[A-Z0-9]{6}-[A-Z0-9]{5}\b/,
  /\b[a-f0-9]{32}\b/i,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(?:sk-proj-|sk-ant-|sk-)[A-Za-z0-9_-]{20,}/
];

export function updateReleaseEvidenceContent(content, evidence) {
  const updates = [
    ["Date", evidence.date],
    ["Tester", evidence.tester],
    ["Git commit", evidence.gitCommit],
    ["WeChat Developer Tools version", evidence.wechatDevToolsVersion],
    ["Candidate output", evidence.candidateOutput],
    ["`pnpm release:verify`", evidence.releaseVerify],
    ["`pnpm release:preflight`", evidence.releasePreflight],
    ["`pnpm release:doctor`", evidence.releaseDoctor],
    ["`git diff --check`", evidence.gitDiffCheck],
    ["Recommended upload version", evidence.recommendedUploadVersion],
    ["Recommended upload description", evidence.recommendedUploadDescription]
  ];
  if (evidence.releaseChannel) {
    updates.push(["Release channel", evidence.releaseChannel]);
  }

  let nextContent = content;
  for (const [label, value] of updates) {
    if (!value) continue;
    assertSafeEvidenceValue(value);
    nextContent = replaceEvidenceField(nextContent, label, value);
  }
  return nextContent;
}

export function createLocalEvidenceSnapshot(projectRoot, options = {}) {
  const now = options.now ?? new Date();
  const tester = options.tester ?? "release owner";
  const commandResults = options.commandResults ?? {};
  return {
    date: formatTimestamp(now),
    tester,
    gitCommit: options.gitCommit ?? describeGitCommit(projectRoot),
    wechatDevToolsVersion: options.wechatDevToolsVersion ?? detectWeChatDeveloperToolsVersion(),
    candidateOutput: options.candidateOutput ?? describeCandidateOutput(projectRoot),
    recommendedUploadVersion: options.recommendedUploadVersion ?? readPackageVersion(projectRoot),
    recommendedUploadDescription: options.recommendedUploadDescription ?? describeManualUploadDescription(projectRoot),
    releaseChannel: options.releaseChannel,
    releaseVerify: formatGateResult(commandResults.releaseVerify, now),
    releasePreflight: formatGateResult(commandResults.releasePreflight, now),
    releaseDoctor: formatGateResult(commandResults.releaseDoctor, now),
    gitDiffCheck: formatGateResult(commandResults.gitDiffCheck, now)
  };
}

function runReleaseEvidence() {
  loadReleaseEnv(rootDir);
  const args = parseArgs(process.argv.slice(2));
  const evidencePath = path.join(rootDir, manualEvidenceRelativePath);
  if (!fs.existsSync(evidencePath)) {
    console.error(`Missing ${manualEvidenceRelativePath}.`);
    process.exitCode = 1;
    return;
  }

  const startedAt = new Date();
  const pnpm = createPnpmInvocation();
  const pnpmReady = isPnpmAvailable(pnpm);
  const commandResults = {};

  if (pnpmReady) {
    commandResults.releaseVerify = runCommand("pnpm release:verify", pnpm.command, [...pnpm.argsPrefix, "release:verify"], pnpm.shell);
    commandResults.releasePreflight = runCommand("pnpm release:preflight", pnpm.command, [...pnpm.argsPrefix, "release:preflight"], pnpm.shell);
  } else {
    commandResults.releaseVerify = runCommand(
      "node scripts/release-local-verify.mjs",
      process.execPath,
      ["scripts/release-local-verify.mjs"],
      false,
      "fallback direct local verification; pnpm unavailable; does not replace pnpm peers check or pnpm audit --prod"
    );
    commandResults.releasePreflight = createCoveredFallbackResult(
      commandResults.releaseVerify,
      "covered by release-local-verify fallback; pnpm unavailable"
    );
  }
  if (pnpmReady && commandResults.releaseVerify.ok) {
    commandResults.artifactManifest = runCommand(
      "node scripts/release-artifact-manifest.mjs --write",
      process.execPath,
      ["scripts/release-artifact-manifest.mjs", "--write"],
      false
    );
  }
  commandResults.gitDiffCheck = runCommand("git diff --check", "git", ["diff", "--check"], false);

  const preliminaryEvidence = createLocalEvidenceSnapshot(rootDir, {
    now: startedAt,
    tester: process.env.RELEASE_TESTER || "release owner",
    releaseChannel: args.releaseChannel,
    commandResults: {
      ...commandResults,
      releaseDoctor: { ok: true, status: 0, note: "pending final doctor run" }
    }
  });
  writeEvidence(evidencePath, preliminaryEvidence);

  commandResults.releaseDoctor = pnpmReady
    ? runCommand("pnpm release:doctor", pnpm.command, [...pnpm.argsPrefix, "release:doctor"], pnpm.shell)
    : createCoveredFallbackResult(commandResults.releaseVerify, "covered by release-local-verify fallback; pnpm unavailable");
  const finalEvidence = createLocalEvidenceSnapshot(rootDir, {
    now: startedAt,
    tester: process.env.RELEASE_TESTER || "release owner",
    releaseChannel: args.releaseChannel,
    commandResults
  });
  writeEvidence(evidencePath, finalEvidence);

  console.log(`\nUpdated ${manualEvidenceRelativePath} with local release evidence.`);
  if (Object.values(commandResults).some((result) => !result.ok)) {
    process.exitCode = 1;
  }
}

function writeEvidence(evidencePath, evidence) {
  const content = fs.readFileSync(evidencePath, "utf8");
  fs.writeFileSync(evidencePath, updateReleaseEvidenceContent(content, evidence));
}

function parseArgs(args) {
  const manualUpload = args.includes("--manual-upload");
  const automatedUpload = args.includes("--automated-upload");
  if (manualUpload && automatedUpload) {
    throw new Error("Choose only one release channel flag: --manual-upload or --automated-upload.");
  }
  if (manualUpload) return { releaseChannel: "manual WeChat Developer Tools upload" };
  if (automatedUpload) return { releaseChannel: "`pnpm release:upload`" };
  return {};
}

function detectWeChatDeveloperToolsVersion() {
  if (process.platform !== "win32") return "";
  const result = spawnSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-Command",
      [
        "$title = Get-Process wechatdevtools -ErrorAction SilentlyContinue",
        "| Where-Object { $_.MainWindowTitle -match '微信开发者工具|WeChat Web DevTools|Stable v|Nightly v|RC v' }",
        "| Select-Object -First 1 -ExpandProperty MainWindowTitle;",
        "if ($title) { Write-Output $title }"
      ].join(" ")
    ],
    {
      encoding: "utf8"
    }
  );
  if (result.status !== 0) return "";
  const title = result.stdout.trim();
  const match = title.match(/\b(?:Stable|Nightly|RC)\s+v[0-9.]+/i) ?? title.match(/\bv[0-9.]+\b/i);
  return match ? `${match[0]} (from running WeChat Developer Tools window)` : "";
}

function runCommand(label, command, args, shell, note = "") {
  console.log(`\n> ${label}`);
  const result = spawnSync(command, args, {
    cwd: rootDir,
    stdio: "inherit",
    shell
  });
  const status = result.status ?? 1;
  return {
    ok: status === 0,
    status,
    note
  };
}

function createCoveredFallbackResult(sourceResult, note) {
  return {
    ok: sourceResult.ok,
    status: sourceResult.status,
    note
  };
}

function formatGateResult(result, now) {
  if (!result) return "";
  const outcome = result.ok ? "pass" : "fail";
  const exitCode = `exit ${result.status}`;
  const note = result.note ? `; ${result.note}` : "";
  return `${outcome} at ${formatTimestamp(now)} (${exitCode}${note})`;
}

function describeGitCommit(projectRoot) {
  const hash = runGit(projectRoot, ["rev-parse", "--short", "HEAD"]);
  if (!hash.ok) return "unavailable";
  const status = runGit(projectRoot, ["status", "--porcelain"]);
  const dirtyNote = status.ok && status.stdout ? "; working tree has uncommitted changes" : "";
  return `${hash.stdout}${dirtyNote}`;
}

function describeCandidateOutput(projectRoot) {
  const distDir = path.join(projectRoot, "dist");
  if (!fs.existsSync(distDir)) return "`dist/` missing";
  const files = listFiles(distDir);
  const totalBytes = files.reduce((total, file) => total + fs.statSync(file).size, 0);
  return `\`dist/\` (${files.length} files, ${totalBytes} bytes)`;
}

function describeManualUploadDescription(projectRoot) {
  const packageJson = readPackageJson(projectRoot);
  const version = packageJson.version || "0.1.0";
  const description = packageJson.description || "Family trip planner";
  return `${version} release candidate - ${description}`;
}

function readPackageVersion(projectRoot) {
  return readPackageJson(projectRoot).version || "";
}

function readPackageJson(projectRoot) {
  const packagePath = path.join(projectRoot, "package.json");
  try {
    return JSON.parse(fs.readFileSync(packagePath, "utf8"));
  } catch {
    return {};
  }
}

function runGit(projectRoot, args) {
  const result = spawnSync("git", args, {
    cwd: projectRoot,
    encoding: "utf8"
  });
  return {
    ok: result.status === 0,
    stdout: result.stdout.trim()
  };
}

function replaceEvidenceField(content, label, value) {
  const regex = new RegExp(`^- ${escapeRegex(label)}:.*$`, "m");
  if (!regex.test(content)) {
    throw new Error(`Missing evidence field: ${label}`);
  }
  return content.replace(regex, `- ${label}: ${value}`);
}

function assertSafeEvidenceValue(value) {
  if (forbiddenEvidenceValuePatterns.some((pattern) => pattern.test(value))) {
    throw new Error("Refusing to write a value that looks like a credential into release evidence.");
  }
}

function formatTimestamp(date) {
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absoluteOffset = Math.abs(offsetMinutes);
  const offsetHours = String(Math.floor(absoluteOffset / 60)).padStart(2, "0");
  const offsetRemainder = String(absoluteOffset % 60).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())} ${sign}${offsetHours}:${offsetRemainder}`;
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function listFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const absolutePath = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(absolutePath) : [absolutePath];
  });
}

if (isMainModule()) {
  try {
    runReleaseEvidence();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

function isMainModule() {
  return process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}
