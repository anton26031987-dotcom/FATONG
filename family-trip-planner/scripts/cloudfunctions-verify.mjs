import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cloudFunctions = [
  {
    name: "secureRepository",
    requiredFiles: ["index.js", "package.json", ".env.example"],
    requiredEnv: ["SECURE_REPOSITORY_KEY"],
    requiredDependencies: ["wx-server-sdk"]
  },
  {
    name: "sendSubscribeMessage",
    requiredFiles: ["index.js", "package.json", "config.json", ".env.example"],
    requiredEnv: ["SUBSCRIBE_WEATHER_TEMPLATE_ID", "SUBSCRIBE_MESSAGE_FIELD_MAP"],
    requiredOpenApi: ["subscribeMessage.send"],
    requiredDependencies: ["wx-server-sdk"]
  },
  {
    name: "aiProxy",
    requiredFiles: ["index.js", "package.json", ".env.example"],
    requiredEnv: [
      "AI_PROVIDER_NAME",
      "AI_PROVIDER_BASE_URL",
      "AI_PROVIDER_API_KEY",
      "AI_PROVIDER_ITINERARY_PATH",
      "AI_PROVIDER_REROUTE_PATH",
      "AI_PROVIDER_PREFERENCES_PATH",
      "AI_PROXY_TIMEOUT_MS"
    ],
    requiredDependencies: ["wx-server-sdk"]
  },
  {
    name: "weatherProxy",
    requiredFiles: ["index.js", "package.json", ".env.example"],
    requiredEnv: [
      "WEATHER_PROVIDER_NAME",
      "WEATHER_PROVIDER_BASE_URL",
      "WEATHER_PROVIDER_API_KEY",
      "WEATHER_PROVIDER_FORECAST_PATH",
      "WEATHER_PROXY_TIMEOUT_MS"
    ],
    requiredDependencies: ["wx-server-sdk"]
  }
];

const failures = [];

verifyProjectConfig();
for (const item of cloudFunctions) {
  verifyCloudFunction(item);
}

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(`FAIL ${failure}`);
  }
  process.exit(1);
}

console.log("Cloud function verification passed.");

function verifyProjectConfig() {
  const configPath = path.join(rootDir, "project.config.json");
  if (!fs.existsSync(configPath)) {
    failures.push("Missing project.config.json.");
    return;
  }

  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  if (config.cloudfunctionRoot !== "cloudfunctions/") {
    failures.push("project.config.json cloudfunctionRoot must be cloudfunctions/.");
  }
}

function verifyCloudFunction(item) {
  const dir = path.join(rootDir, "cloudfunctions", item.name);
  if (!fs.existsSync(dir)) {
    failures.push(`Missing cloud function directory: cloudfunctions/${item.name}`);
    return;
  }

  for (const file of item.requiredFiles) {
    const filePath = path.join(dir, file);
    if (!fs.existsSync(filePath)) {
      failures.push(`Missing cloud function file: cloudfunctions/${item.name}/${file}`);
    }
  }

  verifyPackage(item, dir);
  verifyEnvExample(item, dir);
  verifyOpenApiPermissions(item, dir);
  verifySyntax(item, dir);
}

function verifyPackage(item, dir) {
  const packagePath = path.join(dir, "package.json");
  if (!fs.existsSync(packagePath)) return;
  const pkg = JSON.parse(fs.readFileSync(packagePath, "utf8"));
  if (pkg.private !== true) {
    failures.push(`cloudfunctions/${item.name}/package.json must be private.`);
  }
  for (const dependency of item.requiredDependencies ?? []) {
    if (!pkg.dependencies?.[dependency]) {
      failures.push(`cloudfunctions/${item.name}/package.json must depend on ${dependency}.`);
    }
  }
}

function verifyEnvExample(item, dir) {
  const envPath = path.join(dir, ".env.example");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const envName of item.requiredEnv) {
    if (!content.includes(`${envName}=`)) {
      failures.push(`cloudfunctions/${item.name}/.env.example must include ${envName}.`);
    }
  }
}

function verifyOpenApiPermissions(item, dir) {
  if (!item.requiredOpenApi) return;
  const configPath = path.join(dir, "config.json");
  if (!fs.existsSync(configPath)) return;
  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const permissions = config.permissions?.openapi ?? [];
  for (const permission of item.requiredOpenApi) {
    if (!permissions.includes(permission)) {
      failures.push(`cloudfunctions/${item.name}/config.json must include ${permission}.`);
    }
  }
}

function verifySyntax(item, dir) {
  const indexPath = path.join(dir, "index.js");
  if (!fs.existsSync(indexPath)) return;
  const result = spawnSync(process.execPath, ["--check", indexPath], { stdio: "pipe" });
  if (result.status !== 0) {
    failures.push(`cloudfunctions/${item.name}/index.js syntax check failed: ${result.stderr.toString().trim()}`);
  }
}
