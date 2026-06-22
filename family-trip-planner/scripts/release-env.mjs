import fs from "node:fs";
import path from "node:path";

export function loadReleaseEnv(rootDir, options = {}) {
  const envPath = path.resolve(rootDir, process.env.RELEASE_ENV_FILE || options.fileName || "release.env");
  if (!fs.existsSync(envPath)) {
    return { loaded: false, path: envPath, keys: [] };
  }

  const keys = [];
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const normalized = line.startsWith("export ") ? line.slice("export ".length).trim() : line;
    const separatorIndex = normalized.indexOf("=");
    if (separatorIndex <= 0) continue;
    const key = normalized.slice(0, separatorIndex).trim();
    const value = stripQuotes(normalized.slice(separatorIndex + 1).trim());
    if (!key || process.env[key] !== undefined) continue;
    process.env[key] = value;
    keys.push(key);
  }

  return { loaded: true, path: envPath, keys };
}

function stripQuotes(value) {
  if (value.length < 2) return value;
  const first = value[0];
  const last = value[value.length - 1];
  if ((first === "\"" && last === "\"") || (first === "'" && last === "'")) {
    return value.slice(1, -1);
  }
  return value;
}
