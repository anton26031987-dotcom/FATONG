import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { createReleaseDoctorReport, formatReleaseDoctorReport } from "./release-doctor.mjs";
import { loadReleaseEnv } from "./release-env.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function createReleaseReadyReport(projectRoot, options = {}) {
  const doctor = createReleaseDoctorReport(projectRoot, {
    fs: options.fs,
    env: options.env,
    require: options.require ?? createRequire(import.meta.url),
    uploadMode: options.uploadMode
  });
  const blockingItems = doctor.items.filter((item) => isBlockingItem(item));
  return {
    ready: blockingItems.length === 0,
    blockingItems,
    doctor
  };
}

export function formatReleaseReadyReport(report) {
  const lines = [
    report.ready ? "Release ready: yes" : "Release ready: no",
    ""
  ];
  if (report.blockingItems.length > 0) {
    lines.push("Blocking items:");
    for (const item of report.blockingItems) {
      lines.push(`- ${item.title}`);
      if (item.detail) lines.push(`  ${item.detail}`);
      if (item.action) lines.push(`  Action: ${item.action}`);
    }
    lines.push("");
  }
  lines.push(formatReleaseDoctorReport(report.doctor));
  return lines.join("\n");
}

function isBlockingItem(item) {
  if (item.status === "fail" || item.status === "warn") return true;
  return [
    "Manual release evidence record is missing",
    "Manual release evidence record is incomplete"
  ].includes(item.title);
}

function runCli() {
  loadReleaseEnv(rootDir);
  const report = createReleaseReadyReport(rootDir, {
    uploadMode: process.argv.includes("--upload")
  });
  console.log(formatReleaseReadyReport(report));
  if (!report.ready) {
    process.exitCode = 1;
  }
}

if (isMainModule()) {
  runCli();
}

function isMainModule() {
  return process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}
