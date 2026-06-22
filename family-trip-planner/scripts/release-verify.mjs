import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadReleaseEnv } from "./release-env.mjs";
import { createPnpmInvocation } from "./pnpm-invocation.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
loadReleaseEnv(rootDir);
const pnpm = createPnpmInvocation();

const steps = [
  [pnpm.command, [...pnpm.argsPrefix, "peers", "check"], pnpm.shell],
  [pnpm.command, [...pnpm.argsPrefix, "typecheck"], pnpm.shell],
  [pnpm.command, [...pnpm.argsPrefix, "test"], pnpm.shell],
  [pnpm.command, [...pnpm.argsPrefix, "cloudfunctions:verify"], pnpm.shell],
  [pnpm.command, [...pnpm.argsPrefix, "build:weapp"], pnpm.shell],
  [pnpm.command, [...pnpm.argsPrefix, "audit", "--prod"], pnpm.shell],
  [process.execPath, ["scripts/release-preflight.mjs"], false]
];

for (const [command, args, shell] of steps) {
  console.log(`\n> ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

console.log("\nRelease verification passed.");
