import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manualEvidenceRelativePath = path.join("docs", "release-manual-evidence.md");
const manualEvidencePath = path.join(rootDir, manualEvidenceRelativePath);
const forbiddenEvidenceValuePatterns = [
  /\b[A-Z0-9]{6}-[A-Z0-9]{5}-[A-Z0-9]{6}-[A-Z0-9]{6}-[A-Z0-9]{5}\b/,
  /\b[a-f0-9]{32}\b/i,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(?:sk-proj-|sk-ant-|sk-)[A-Za-z0-9_-]{20,}/
];

export const manualEvidenceMarks = {
  "app-id": "WeChat Mini Program AppID is confirmed in the WeChat public platform and matches this release candidate.",
  "runtime-vars": "Required runtime variable names are present; values are not pasted into this file.",
  "cloudbase-fixed": "Real-device preview no longer reports `Env Not Exists`.",
  "smoke-home": "Home page renders.",
  "smoke-login-result": "Login result is visible.",
  "smoke-cloud-login": "Production candidate uses `微信云登录`, not only `本地体验登录`.",
  "smoke-members": "Family members flow works.",
  "smoke-create-trip": "Create-trip draft flow works.",
  "smoke-itinerary": "Itinerary preview opens.",
  "smoke-map": "Map/navigation entry opens or shows a visible missing-coordinate message.",
  "smoke-reroute": "Fatigue reroute asks which member is tired.",
  "smoke-restaurant": "Restaurant queue replacement fallback is visible when needed.",
  "smoke-weather": "Weather reminder flow and subscribe-message denial fallback work.",
  "smoke-privacy": "Privacy/account/feedback pages open.",
  "upload-account": "WeChat Developer Tools upload account is the publisher/developer account for the AppID.",
  "upload-metadata": "Upload version and description are recorded.",
  "upload-dist-root": "`dist/` is the selected mini program root."
};

export const manualEvidenceGroups = {
  "cloudbase-console": ["app-id", "runtime-vars"],
  "smoke-pass": [
    "cloudbase-fixed",
    "smoke-home",
    "smoke-login-result",
    "smoke-cloud-login",
    "smoke-members",
    "smoke-create-trip",
    "smoke-itinerary",
    "smoke-map",
    "smoke-reroute",
    "smoke-restaurant",
    "smoke-weather",
    "smoke-privacy"
  ],
  "manual-upload": ["upload-account", "upload-metadata", "upload-dist-root"]
};

export function summarizeManualEvidenceContent(content) {
  return Object.entries(manualEvidenceMarks).map(([key, label]) => ({
    key,
    label,
    checked: hasCheckedEvidenceItem(content, label)
  }));
}

export function updateManualEvidenceContent(content, options = {}) {
  let nextContent = content;
  const marks = expandMarkKeys(options.marks ?? []);
  if (marks.length > 0 && !options.note && !(options.decision && options.reason)) {
    throw new Error("Manual evidence marks require a note, or both decision and reason.");
  }
  for (const key of marks) {
    const label = manualEvidenceMarks[key];
    if (!label) throw new Error(`Unknown manual evidence mark: ${key}`);
    nextContent = checkEvidenceItem(nextContent, label);
  }
  if (options.decision) {
    if (!["approved", "rejected"].includes(options.decision)) {
      throw new Error("Decision must be approved or rejected.");
    }
    nextContent = replaceEvidenceField(nextContent, "Upload decision", options.decision);
  }
  if (options.reason) {
    assertSafeEvidenceValue(options.reason);
    nextContent = replaceEvidenceField(nextContent, "Reason", options.reason);
  }
  if (options.note) {
    assertSafeEvidenceValue(options.note);
    const noteKey = marks.length > 0 ? marks.join(", ") : "manual-note";
    nextContent = appendManualEvidenceNote(nextContent, noteKey, options.note, options.now ?? new Date());
  }
  return nextContent;
}

function expandMarkKeys(keys) {
  const expanded = [];
  for (const key of keys) {
    if (manualEvidenceGroups[key]) {
      expanded.push(...manualEvidenceGroups[key]);
    } else {
      expanded.push(key);
    }
  }
  return [...new Set(expanded)];
}

function checkEvidenceItem(content, label) {
  const checkedPattern = new RegExp(`^- \\[x\\] ${escapeRegex(label)}$`, "m");
  if (checkedPattern.test(content)) return content;
  const uncheckedPattern = new RegExp(`^- \\[ \\] ${escapeRegex(label)}$`, "m");
  if (!uncheckedPattern.test(content)) {
    throw new Error(`Missing manual evidence checklist item: ${label}`);
  }
  return content.replace(uncheckedPattern, `- [x] ${label}`);
}

function appendManualEvidenceNote(content, key, note, now) {
  const sectionTitle = "## Manual Evidence Notes";
  const entry = `- ${formatDate(now)} ${key}: ${note}`;
  if (content.includes(sectionTitle)) {
    return content.replace(new RegExp(`^${escapeRegex(sectionTitle)}\\n`, "m"), `${sectionTitle}\n\n${entry}\n`);
  }
  return `${content.replace(/\s*$/, "\n\n")}${sectionTitle}\n\n${entry}\n`;
}

function replaceEvidenceField(content, label, value) {
  const regex = new RegExp(`^- ${escapeRegex(label)}:.*$`, "m");
  if (!regex.test(content)) {
    throw new Error(`Missing evidence field: ${label}`);
  }
  assertSafeEvidenceValue(value);
  return content.replace(regex, `- ${label}: ${value}`);
}

function hasCheckedEvidenceItem(content, label) {
  return new RegExp(`^- \\[x\\] ${escapeRegex(label)}$`, "m").test(content);
}

function assertSafeEvidenceValue(value) {
  if (forbiddenEvidenceValuePatterns.some((pattern) => pattern.test(value))) {
    throw new Error("Refusing to write a value that looks like a credential into release evidence.");
  }
}

function formatDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseArgs(args) {
  const marks = [];
  let note = "";
  let decision = "";
  let reason = "";
  let list = false;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--list") {
      list = true;
    } else if (arg === "--mark") {
      const value = args[index + 1];
      if (!value) throw new Error("--mark requires a key or group.");
      marks.push(value);
      index += 1;
    } else if (arg === "--note") {
      note = args[index + 1] ?? "";
      if (!note) throw new Error("--note requires text.");
      index += 1;
    } else if (arg === "--decision") {
      decision = args[index + 1] ?? "";
      if (!decision) throw new Error("--decision requires approved or rejected.");
      index += 1;
    } else if (arg === "--reason") {
      reason = args[index + 1] ?? "";
      if (!reason) throw new Error("--reason requires text.");
      index += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return { list, marks, note, decision, reason };
}

function runCli() {
  if (!fs.existsSync(manualEvidencePath)) {
    console.error(`Missing ${manualEvidenceRelativePath}.`);
    process.exitCode = 1;
    return;
  }
  const args = parseArgs(process.argv.slice(2));
  const content = fs.readFileSync(manualEvidencePath, "utf8");
  if (args.list || (args.marks.length === 0 && !args.decision && !args.reason && !args.note)) {
    console.log("Manual evidence status");
    for (const item of summarizeManualEvidenceContent(content)) {
      console.log(`${item.checked ? "DONE" : "TODO"} ${item.key}: ${item.label}`);
    }
    console.log("");
    console.log("Groups:");
    for (const [group, keys] of Object.entries(manualEvidenceGroups)) {
      console.log(`${group}: ${keys.join(", ")}`);
    }
    return;
  }
  const updated = updateManualEvidenceContent(content, args);
  fs.writeFileSync(manualEvidencePath, updated);
  console.log(`Updated ${manualEvidenceRelativePath}.`);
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
