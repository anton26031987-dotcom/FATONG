import { describe, expect, it } from "vitest";
import { createPnpmInvocation, isPnpmAvailable } from "../scripts/pnpm-invocation.mjs";

describe("createPnpmInvocation", () => {
  it("runs JavaScript pnpm entrypoints through the current Node executable", () => {
    expect(
      createPnpmInvocation({
        env: { npm_execpath: "C:/tools/pnpm/bin/pnpm.mjs" },
        platform: "win32",
        nodeExecPath: "C:/node/node.exe"
      })
    ).toEqual({
      command: "C:/node/node.exe",
      argsPrefix: ["C:/tools/pnpm/bin/pnpm.mjs"],
      shell: false
    });
  });

  it("runs pnpm executables directly instead of passing them to Node", () => {
    expect(
      createPnpmInvocation({
        env: { npm_execpath: "C:/tools/pnpm/pnpm.exe" },
        platform: "win32",
        nodeExecPath: "C:/node/node.exe"
      })
    ).toEqual({
      command: "C:/tools/pnpm/pnpm.exe",
      argsPrefix: [],
      shell: false
    });
  });

  it("uses a shell for Windows command shims", () => {
    expect(
      createPnpmInvocation({
        env: { npm_execpath: "C:/tools/pnpm/pnpm.cmd" },
        platform: "win32",
        nodeExecPath: "C:/node/node.exe"
      })
    ).toEqual({
      command: "C:/tools/pnpm/pnpm.cmd",
      argsPrefix: [],
      shell: true
    });
  });

  it("falls back to pnpm on PATH", () => {
    expect(createPnpmInvocation({ env: {}, platform: "win32", nodeExecPath: "node" })).toEqual({
      command: "pnpm",
      argsPrefix: [],
      shell: true
    });
  });

  it("detects whether the pnpm invocation can run", () => {
    const invocation = { command: "pnpm", argsPrefix: [], shell: true };

    expect(isPnpmAvailable(invocation, { spawnSync: () => ({ status: 0 }) })).toBe(true);
    expect(isPnpmAvailable(invocation, { spawnSync: () => ({ status: 1 }) })).toBe(false);
  });
});
