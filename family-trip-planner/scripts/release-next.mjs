import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createReleaseReadyReport } from "./release-ready.mjs";
import { loadReleaseEnv } from "./release-env.mjs";
import { manualEvidenceGroups, manualEvidenceMarks, summarizeManualEvidenceContent } from "./release-evidence-manual.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manualEvidenceRelativePath = path.join("docs", "release-manual-evidence.md");
const formalPnpmGateFields = [
  "`pnpm release:verify`",
  "`pnpm release:preflight`",
  "`pnpm release:doctor`"
];

const formalPnpmGateGroup = {
  id: "formal-pnpm-gates",
  title: "Formal pnpm release evidence",
  command: "pnpm release:evidence -- --manual-upload",
  portableArgs: ["scripts/portable-pnpm.mjs", "release:evidence", "--", "--manual-upload"],
  instruction:
    "Run this with pnpm on PATH or with the portable pnpm helper. This refreshes release evidence with real pnpm peers/audit gates; release:local-verify fallback is not sufficient for production upload."
};

const orderedGroups = [
  {
    id: "cloudbase-console",
    title: "CloudBase console evidence",
    command:
      'pnpm release:evidence:manual -- --mark cloudbase-console --note "CloudBase AppID and runtime variable names confirmed. Values not recorded."',
    fallbackArgs: [
      "scripts/release-evidence-manual.mjs",
      "--mark",
      "cloudbase-console",
      "--note",
      "CloudBase AppID and runtime variable names confirmed. Values not recorded."
    ],
    instruction: "Confirm AppID ownership and required cloud-function runtime variable names. Record names only, never values."
  },
  {
    id: "smoke-pass",
    title: "Phone smoke test evidence",
    command:
      'pnpm release:evidence:manual -- --mark smoke-pass --note "Real-device smoke test passed. Login status reached WeChat cloud login and Env Not Exists did not appear."',
    fallbackArgs: [
      "scripts/release-evidence-manual.mjs",
      "--mark",
      "smoke-pass",
      "--note",
      "Real-device smoke test passed. Login status reached WeChat cloud login and Env Not Exists did not appear."
    ],
    instruction: "Preview on a phone and complete docs/real-device-smoke-test.md. Judge login by result dialog and final status, not by an extra profile authorization sheet."
  },
  {
    id: "manual-upload",
    title: "Manual upload dialog evidence",
    command:
      'pnpm release:evidence:manual -- --mark manual-upload --decision approved --reason "Manual upload approved through WeChat Developer Tools with version 0.1.0."',
    fallbackArgs: [
      "scripts/release-evidence-manual.mjs",
      "--mark",
      "manual-upload",
      "--decision",
      "approved",
      "--reason",
      "Manual upload approved through WeChat Developer Tools with version 0.1.0."
    ],
    instruction: "Open the WeChat Developer Tools upload dialog, confirm publisher account, version/description, and dist/ root. Do not submit until release:ready passes."
  }
];

export function createReleaseNextSteps(projectRoot, options = {}) {
  const fsImpl = options.fs ?? fs;
  const evidencePath = path.join(projectRoot, manualEvidenceRelativePath);
  if (!fsImpl.existsSync(evidencePath)) {
    return {
      ready: false,
      missingEvidence: true,
      groups: orderedGroups.map((group) => ({
        ...group,
        pending: [...manualEvidenceGroups[group.id]]
      }))
    };
  }

  const content = fsImpl.readFileSync(evidencePath, "utf8");
  const summary = summarizeManualEvidenceContent(content);
  const checkedByKey = new Map(summary.map((item) => [item.key, item.checked]));
  const groups = [];
  const fallbackPnpmFields = formalPnpmGateFields.filter((field) => hasFallbackEvidence(readEvidenceField(content, field)));
  if (fallbackPnpmFields.length > 0) {
    groups.push({
      ...formalPnpmGateGroup,
      pending: fallbackPnpmFields
    });
  }
  groups.push(
    ...orderedGroups
    .map((group) => ({
      ...group,
      pending: manualEvidenceGroups[group.id].filter((key) => !checkedByKey.get(key))
    }))
    .filter((group) => group.pending.length > 0)
  );
  const readyReport = createReleaseReadyReport(projectRoot, options);

  return {
    ready: readyReport.ready,
    missingEvidence: false,
    groups,
    blockingItems: readyReport.blockingItems
  };
}

export function formatReleaseNextSteps(report, options = {}) {
  const nodeExecPath = options.nodeExecPath ?? process.execPath;
  const platform = options.platform ?? process.platform;
  if (report.ready) {
    return [
      "Release next steps",
      "",
      "Status: ready for manual upload.",
      "Run: pnpm release:ready",
      `Fallback if pnpm is unavailable (PowerShell): ${formatNodeCommand(nodeExecPath, ["scripts/release-ready.mjs"], platform)}`,
      "Expected: Release ready: yes",
      "Then submit the prepared WeChat Developer Tools upload dialog."
    ].join("\n");
  }

  const lines = [
    "Release next steps",
    "",
    "Status: not ready for upload."
  ];
  if (report.missingEvidence) {
    lines.push(`Missing ${manualEvidenceRelativePath}. Run pnpm release:evidence -- --manual-upload first.`);
    lines.push(`Portable pnpm if pnpm is not on PATH (PowerShell): ${formatNodeCommand(nodeExecPath, ["scripts/portable-pnpm.mjs", "release:evidence", "--", "--manual-upload"], platform)}`);
    lines.push(`Fallback if pnpm is unavailable (PowerShell): ${formatNodeCommand(nodeExecPath, ["scripts/release-evidence.mjs", "--manual-upload"], platform)}`);
    lines.push("Use the portable pnpm command for formal production evidence; the fallback is only for local diagnostics.");
    return lines.join("\n");
  }

  for (const [index, group] of report.groups.entries()) {
    lines.push("");
    lines.push(`${index + 1}. ${group.title}`);
    lines.push(`   ${group.instruction}`);
    lines.push(`   Pending: ${formatPendingLabels(group)}`);
    lines.push(`   After confirming, run: ${group.command}`);
    if (group.fallbackArgs) {
      lines.push(`   Fallback if pnpm is unavailable (PowerShell): ${formatNodeCommand(nodeExecPath, group.fallbackArgs, platform)}`);
    } else if (group.portableArgs) {
      lines.push(`   Portable pnpm if pnpm is not on PATH (PowerShell): ${formatNodeCommand(nodeExecPath, group.portableArgs, platform)}`);
    } else {
      lines.push("   No production fallback: fix Windows PATH/Corepack first; do not use Node fallback for this gate.");
    }
  }

  lines.push("");
  lines.push("Final gate:");
  lines.push("   pnpm release:ready");
  lines.push(`   Fallback if pnpm is unavailable (PowerShell): ${formatNodeCommand(nodeExecPath, ["scripts/release-ready.mjs"], platform)}`);
  lines.push("   Continue only when it prints: Release ready: yes");
  return lines.join("\n");
}

function formatPendingLabels(group) {
  if (group.id === "formal-pnpm-gates") return group.pending.join(" | ");
  return group.pending.map((key) => manualEvidenceMarks[key]).join(" | ");
}

function readEvidenceField(content, label) {
  const regex = new RegExp(`^- ${escapeRegex(label)}:[ \\t]*(.+)$`, "m");
  const match = content.match(regex);
  return match?.[1]?.trim() ?? "";
}

function hasFallbackEvidence(value) {
  return /fallback|pnpm unavailable|does not replace pnpm/i.test(value);
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function formatNodeCommand(nodeExecPath, args, platform) {
  const command = [nodeExecPath, ...args].map(quoteCommandPart).join(" ");
  return platform === "win32" ? `& ${command}` : command;
}

function quoteCommandPart(value) {
  if (!/[\s"]/.test(value)) return value;
  return `"${value.replaceAll('"', '\\"')}"`;
}

function runCli() {
  loadReleaseEnv(rootDir);
  console.log(formatReleaseNextSteps(createReleaseNextSteps(rootDir)));
}

if (isMainModule()) {
  runCli();
}

function isMainModule() {
  return process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}
