import { spawnSync } from "node:child_process";

export function createPnpmInvocation(options = {}) {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const nodeExecPath = options.nodeExecPath ?? process.execPath;
  const pnpmExecPath = env.npm_execpath;

  if (!pnpmExecPath) {
    return {
      command: "pnpm",
      argsPrefix: [],
      shell: platform === "win32"
    };
  }

  if (isJavaScriptEntrypoint(pnpmExecPath)) {
    return {
      command: nodeExecPath,
      argsPrefix: [pnpmExecPath],
      shell: false
    };
  }

  return {
    command: pnpmExecPath,
    argsPrefix: [],
    shell: shouldUseShellForEntrypoint(pnpmExecPath, platform)
  };
}

export function isPnpmAvailable(invocation = createPnpmInvocation(), options = {}) {
  const spawnImpl = options.spawnSync ?? spawnSync;
  const args = [...invocation.argsPrefix, "--version"];
  const result = invocation.shell
    ? spawnImpl([quoteShellArg(invocation.command), ...args.map(quoteShellArg)].join(" "), {
        shell: true,
        stdio: "pipe",
        encoding: "utf8"
      })
    : spawnImpl(invocation.command, args, {
        shell: false,
        stdio: "pipe",
        encoding: "utf8"
      });
  return result.status === 0;
}

function quoteShellArg(value) {
  if (!/[\s"&|<>^]/.test(value)) return value;
  return `"${value.replaceAll('"', '\\"')}"`;
}

function isJavaScriptEntrypoint(filePath) {
  return /\.(?:cjs|mjs|js)$/i.test(filePath);
}

function shouldUseShellForEntrypoint(filePath, platform) {
  if (platform !== "win32") return false;
  return /\.(?:cmd|bat)$/i.test(filePath);
}
