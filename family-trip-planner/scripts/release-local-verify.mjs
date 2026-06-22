import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadReleaseEnv } from "./release-env.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
loadReleaseEnv(rootDir);

export function createLocalVerifySteps(projectRoot, options = {}) {
  const nodeExecPath = options.nodeExecPath ?? process.execPath;
  return [
    {
      label: "tsc --noEmit",
      command: nodeExecPath,
      args: [path.join(projectRoot, "node_modules", "typescript", "bin", "tsc"), "--noEmit"],
      shell: false
    },
    {
      label: "vitest run",
      command: nodeExecPath,
      args: [path.join(projectRoot, "node_modules", "vitest", "vitest.mjs"), "run"],
      shell: false
    },
    {
      label: "node scripts/cloudfunctions-verify.mjs",
      command: nodeExecPath,
      args: [path.join(projectRoot, "scripts", "cloudfunctions-verify.mjs")],
      shell: false
    },
    {
      label: "taro build --type weapp",
      command: nodeExecPath,
      args: [path.join(projectRoot, "node_modules", "@tarojs", "cli", "bin", "taro"), "build", "--type", "weapp"],
      shell: false
    },
    {
      label: "node scripts/release-preflight.mjs --strict-upload",
      command: nodeExecPath,
      args: [path.join(projectRoot, "scripts", "release-preflight.mjs"), "--strict-upload"],
      shell: false
    },
    {
      label: "node scripts/release-artifact-manifest.mjs --write",
      command: nodeExecPath,
      args: [path.join(projectRoot, "scripts", "release-artifact-manifest.mjs"), "--write"],
      shell: false
    },
    {
      label: "node scripts/release-doctor.mjs",
      command: nodeExecPath,
      args: [path.join(projectRoot, "scripts", "release-doctor.mjs")],
      shell: false
    },
    {
      label: "git diff --check",
      command: "git",
      args: ["diff", "--check"],
      shell: false
    }
  ];
}

function runReleaseLocalVerify() {
  console.log("WARN pnpm is not required for this fallback verifier.");
  console.log("WARN This does not replace pnpm peers check or pnpm audit --prod before production upload.");
  for (const step of createLocalVerifySteps(rootDir)) {
    console.log(`\n> ${step.label}`);
    const result = spawnSync(step.command, step.args, {
      cwd: rootDir,
      stdio: "inherit",
      shell: step.shell
    });
    if (result.status !== 0) {
      process.exit(result.status ?? 1);
    }
  }
  console.log("\nLocal release fallback verification passed.");
}

if (isMainModule()) {
  runReleaseLocalVerify();
}

function isMainModule() {
  return process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}
