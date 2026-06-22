import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isInsidePath, validateUploadPrivateKeyPath } from "../scripts/upload-private-key.mjs";

describe("validateUploadPrivateKeyPath", () => {
  it("accepts an existing private key outside the project directory", () => {
    const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), "upload-root-"));
    const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), "upload-key-"));
    const keyPath = path.join(outsideDir, "private.key");
    fs.writeFileSync(keyPath, "private-key", "utf8");

    expect(validateUploadPrivateKeyPath(rootDir, keyPath)).toBe(keyPath);
  });

  it("rejects private keys inside the project directory even when ignored", () => {
    const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), "upload-root-"));
    const keyPath = path.join(rootDir, "private.upload.key");
    fs.writeFileSync(keyPath, "private-key", "utf8");

    expect(() => validateUploadPrivateKeyPath(rootDir, keyPath)).toThrow("outside the project directory");
  });

  it("rejects missing private key files", () => {
    const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), "upload-root-"));
    const keyPath = path.join(os.tmpdir(), "missing-private.key");

    expect(() => validateUploadPrivateKeyPath(rootDir, keyPath)).toThrow("does not exist");
  });
});

describe("isInsidePath", () => {
  it("detects child paths", () => {
    expect(isInsidePath("/project", "/project/private.key")).toBe(true);
    expect(isInsidePath("/project", "/outside/private.key")).toBe(false);
  });
});
