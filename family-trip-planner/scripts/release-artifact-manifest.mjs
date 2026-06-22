import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifestRelativePath = path.join("docs", "release-artifact-manifest.json");

export function createArtifactManifest(projectRoot, options = {}) {
  const distDir = path.join(projectRoot, options.distRelativePath ?? "dist");
  if (!fs.existsSync(distDir)) {
    throw new Error("dist/ does not exist. Build the mini program before generating an artifact manifest.");
  }
  const files = listFiles(distDir).map((filePath) => {
    const buffer = fs.readFileSync(filePath);
    return {
      path: path.relative(distDir, filePath).replaceAll(path.sep, "/"),
      sizeBytes: buffer.length,
      sha256: sha256(buffer)
    };
  });
  files.sort((left, right) => left.path.localeCompare(right.path));
  const totalBytes = files.reduce((total, file) => total + file.sizeBytes, 0);
  const packageJson = readPackageJson(projectRoot);
  return {
    generatedAt: options.generatedAt ?? new Date().toISOString(),
    packageName: packageJson.name ?? "",
    packageVersion: packageJson.version ?? "",
    artifactRoot: options.distRelativePath ?? "dist",
    fileCount: files.length,
    totalBytes,
    manifestSha256: sha256(JSON.stringify(files)),
    files
  };
}

export function formatArtifactManifestSummary(manifest) {
  return [
    "Release artifact manifest",
    `package: ${manifest.packageName}@${manifest.packageVersion}`,
    `artifact root: ${manifest.artifactRoot}/`,
    `files: ${manifest.fileCount}`,
    `bytes: ${manifest.totalBytes}`,
    `manifest sha256: ${manifest.manifestSha256}`
  ].join("\n");
}

function runCli() {
  const write = process.argv.includes("--write");
  const manifest = createArtifactManifest(rootDir);
  console.log(formatArtifactManifestSummary(manifest));
  if (write) {
    const manifestPath = path.join(rootDir, manifestRelativePath);
    fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    console.log(`Wrote ${manifestRelativePath}.`);
  }
}

function readPackageJson(projectRoot) {
  try {
    return JSON.parse(fs.readFileSync(path.join(projectRoot, "package.json"), "utf8"));
  } catch {
    return {};
  }
}

function listFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const absolutePath = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(absolutePath) : [absolutePath];
  });
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

if (isMainModule()) {
  try {
    runCli();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

function isMainModule() {
  return process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}
