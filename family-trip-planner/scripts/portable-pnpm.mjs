import fs from "node:fs";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function readPnpmVersion(projectRoot) {
  const packageJsonPath = path.join(projectRoot, "package.json");
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));
  const packageManager = typeof packageJson.packageManager === "string" ? packageJson.packageManager.trim() : "";
  const match = packageManager.match(/^pnpm@([^+\s]+)$/);
  if (!match) {
    throw new Error("package.json packageManager must be set to pnpm@<version>.");
  }
  return match[1];
}

export function createPortablePnpmPaths(version, tempDir = os.tmpdir()) {
  const cacheRoot = path.join(tempDir, `family-trip-pnpm-${version}`);
  const archivePath = path.join(cacheRoot, `pnpm-${version}.tgz`);
  const extractDir = path.join(cacheRoot, "extract");
  return {
    cacheRoot,
    archivePath,
    extractDir,
    entrypoint: path.join(extractDir, "package", "bin", "pnpm.cjs"),
    url: `https://registry.npmjs.org/pnpm/-/pnpm-${version}.tgz`
  };
}

export async function ensurePortablePnpm(version, options = {}) {
  const fsImpl = options.fs ?? fs;
  const paths = createPortablePnpmPaths(version, options.tempDir);
  if (fsImpl.existsSync(paths.entrypoint)) return paths;

  fsImpl.mkdirSync(paths.cacheRoot, { recursive: true });
  if (!fsImpl.existsSync(paths.archivePath)) {
    await downloadFile(paths.url, paths.archivePath);
  }

  if (fsImpl.existsSync(paths.extractDir)) {
    fsImpl.rmSync(paths.extractDir, { recursive: true, force: true });
  }
  fsImpl.mkdirSync(paths.extractDir, { recursive: true });
  const tarResult = spawnSync("tar", ["-xzf", paths.archivePath, "-C", paths.extractDir], {
    stdio: "inherit",
    shell: process.platform === "win32"
  });
  if (tarResult.status !== 0) {
    throw new Error("Failed to extract portable pnpm archive. Ensure the tar command is available.");
  }
  if (!fsImpl.existsSync(paths.entrypoint)) {
    throw new Error("Portable pnpm archive did not contain package/bin/pnpm.cjs.");
  }
  return paths;
}

async function downloadFile(url, outputPath, redirects = 0) {
  if (redirects > 5) throw new Error(`Too many redirects while downloading ${url}.`);
  await new Promise((resolve, reject) => {
    const request = https.get(url, (response) => {
      if ([301, 302, 303, 307, 308].includes(response.statusCode ?? 0) && response.headers.location) {
        response.resume();
        const nextUrl = new URL(response.headers.location, url).toString();
        downloadFile(nextUrl, outputPath, redirects + 1).then(resolve, reject);
        return;
      }
      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error(`Failed to download ${url}: HTTP ${response.statusCode}`));
        return;
      }
      const file = fs.createWriteStream(outputPath);
      response.pipe(file);
      file.on("finish", () => file.close(resolve));
      file.on("error", reject);
    });
    request.on("error", reject);
  });
}

async function runCli() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.log("Usage: node scripts/portable-pnpm.mjs <pnpm-args...>");
    console.log("Example: node scripts/portable-pnpm.mjs release:evidence -- --manual-upload");
    process.exitCode = 1;
    return;
  }

  const version = readPnpmVersion(rootDir);
  const paths = await ensurePortablePnpm(version);
  const nodeDir = path.dirname(process.execPath);
  const result = spawnSync(process.execPath, [paths.entrypoint, ...args], {
    cwd: rootDir,
    stdio: "inherit",
    shell: false,
    env: {
      ...process.env,
      PATH: `${nodeDir}${path.delimiter}${process.env.PATH ?? ""}`
    }
  });
  process.exitCode = result.status ?? 1;
}

if (isMainModule()) {
  runCli().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}

function isMainModule() {
  return process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}
