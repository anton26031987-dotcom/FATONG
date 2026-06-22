import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createPortablePnpmPaths, readPnpmVersion } from "../scripts/portable-pnpm.mjs";

describe("portable pnpm helper", () => {
  it("reads the pinned pnpm version from packageManager", () => {
    const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), "portable-pnpm-"));
    fs.writeFileSync(path.join(rootDir, "package.json"), JSON.stringify({ packageManager: "pnpm@11.5.3" }));

    expect(readPnpmVersion(rootDir)).toBe("11.5.3");
  });

  it("rejects non-pnpm package managers", () => {
    const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), "portable-pnpm-"));
    fs.writeFileSync(path.join(rootDir, "package.json"), JSON.stringify({ packageManager: "npm@11.0.0" }));

    expect(() => readPnpmVersion(rootDir)).toThrow("packageManager must be set to pnpm");
  });

  it("creates deterministic cache paths outside the project", () => {
    const paths = createPortablePnpmPaths("11.5.3", "C:/Temp");

    expect(paths.url).toBe("https://registry.npmjs.org/pnpm/-/pnpm-11.5.3.tgz");
    expect(paths.archivePath).toContain("family-trip-pnpm-11.5.3");
    expect(paths.entrypoint).toContain(path.join("package", "bin", "pnpm.cjs"));
  });
});
