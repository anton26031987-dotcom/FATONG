import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createArtifactManifest, formatArtifactManifestSummary } from "../scripts/release-artifact-manifest.mjs";

describe("release artifact manifest", () => {
  it("summarizes dist files with stable ordering and hashes", () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "artifact-manifest-"));
    fs.writeFileSync(path.join(projectRoot, "package.json"), JSON.stringify({ name: "demo", version: "1.2.3" }));
    fs.mkdirSync(path.join(projectRoot, "dist", "pages"), { recursive: true });
    fs.writeFileSync(path.join(projectRoot, "dist", "app.js"), "App({});");
    fs.writeFileSync(path.join(projectRoot, "dist", "pages", "home.js"), "Page({});");

    const manifest = createArtifactManifest(projectRoot, { generatedAt: "2026-06-22T00:00:00.000Z" });
    const summary = formatArtifactManifestSummary(manifest);

    expect(manifest).toMatchObject({
      generatedAt: "2026-06-22T00:00:00.000Z",
      packageName: "demo",
      packageVersion: "1.2.3",
      artifactRoot: "dist",
      fileCount: 2,
      totalBytes: 17
    });
    expect(manifest.files.map((file) => file.path)).toEqual(["app.js", "pages/home.js"]);
    expect(manifest.files[0].sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(manifest.manifestSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(summary).toContain("demo@1.2.3");
    expect(summary).toContain("files: 2");
  });
});
