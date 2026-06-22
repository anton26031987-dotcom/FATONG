import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { loadReleaseEnv } from "./release-env.mjs";
import { createPnpmInvocation } from "./pnpm-invocation.mjs";
import { validateUploadPrivateKeyPath } from "./upload-private-key.mjs";
import { createReleaseReadyReport, formatReleaseReadyReport } from "./release-ready.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const requiredEnv = [
  "TARO_APP_WECHAT_APP_ID",
  "WECHAT_CI_PRIVATE_KEY_PATH",
  "WECHAT_CI_VERSION",
  "WECHAT_CI_DESC"
];

async function main() {
  loadReleaseEnv(rootDir);
  ensureReleaseReadyForUpload(rootDir);
  const privateKeyPath = ensureEnv();
  runPreflight();
  const ci = await loadMiniprogramCi();
  const project = new ci.Project({
    appid: process.env.TARO_APP_WECHAT_APP_ID,
    type: "miniProgram",
    projectPath: rootDir,
    privateKeyPath,
    ignores: ["node_modules/**/*", "tests/**/*", "docs/**/*", "scripts/**/*"]
  });

  await ci.upload({
    project,
    version: process.env.WECHAT_CI_VERSION,
    desc: process.env.WECHAT_CI_DESC,
    setting: {
      es6: true,
      minify: true,
      codeProtect: true
    },
    robot: Number(process.env.WECHAT_CI_ROBOT || "1")
  });
  console.log("WeChat Mini Program upload completed.");
}

export function ensureReleaseReadyForUpload(projectRoot, options = {}) {
  const report = createReleaseReadyReport(projectRoot, {
    env: options.env,
    fs: options.fs,
    require: options.require,
    uploadMode: true
  });
  if (!report.ready) {
    const error = new Error("Release is not ready for automated upload.");
    error.report = report;
    error.formatted = formatReleaseReadyReport(report);
    throw error;
  }
  return report;
}

function ensureEnv() {
  const missing = requiredEnv.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new Error(`Missing upload environment variables: ${missing.join(", ")}.`);
  }
  return validateUploadPrivateKeyPath(rootDir, process.env.WECHAT_CI_PRIVATE_KEY_PATH);
}

function runPreflight() {
  const pnpm = createPnpmInvocation();
  const command = pnpm.command;
  const args = [...pnpm.argsPrefix, "release:preflight"];
  const result = spawnSync(command, args, {
    cwd: rootDir,
    stdio: "inherit",
    shell: pnpm.shell
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

async function loadMiniprogramCi() {
  try {
    const module = await import("miniprogram-ci");
    return module.default ?? module;
  } catch (error) {
    throw new Error(
      "miniprogram-ci is not installed in this release environment. Install it only on the upload machine, then rerun pnpm release:upload."
    );
  }
}

if (isMainModule()) {
  main().catch((error) => {
    if (error?.formatted) {
      console.error(error.formatted);
    } else {
      console.error(error instanceof Error ? error.message : error);
    }
    process.exit(1);
  });
}

function isMainModule() {
  return process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}
