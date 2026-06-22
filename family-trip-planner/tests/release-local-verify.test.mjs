import path from "node:path";
import { describe, expect, it } from "vitest";
import { createLocalVerifySteps } from "../scripts/release-local-verify.mjs";

describe("release local verify", () => {
  it("creates direct Node verification steps without requiring pnpm", () => {
    const projectRoot = path.resolve("project");
    const steps = createLocalVerifySteps(projectRoot, { nodeExecPath: "node" });

    expect(steps.map((step) => step.label)).toEqual([
      "tsc --noEmit",
      "vitest run",
      "node scripts/cloudfunctions-verify.mjs",
      "taro build --type weapp",
      "node scripts/release-preflight.mjs --strict-upload",
      "node scripts/release-artifact-manifest.mjs --write",
      "node scripts/release-doctor.mjs",
      "git diff --check"
    ]);
    expect(steps[0]).toMatchObject({ command: "node", shell: false });
    expect(normalize(steps[0].args.join("/"))).toContain("node_modules/typescript/bin/tsc");
    expect(normalize(steps[1].args.join("/"))).toContain("node_modules/vitest/vitest.mjs");
    expect(normalize(steps[3].args.join("/"))).toContain("node_modules/@tarojs/cli/bin/taro");
  });
});

function normalize(value) {
  return value.replaceAll("\\", "/");
}
