import fs from "node:fs";
import path from "node:path";

export function validateUploadPrivateKeyPath(rootDir, privateKeyPath, options = {}) {
  if (!privateKeyPath) {
    throw new Error("WECHAT_CI_PRIVATE_KEY_PATH is required.");
  }

  const keyPath = path.resolve(rootDir, privateKeyPath);
  if (isInsidePath(rootDir, keyPath)) {
    throw new Error("WECHAT_CI_PRIVATE_KEY_PATH must point outside the project directory.");
  }

  const fsImpl = options.fs ?? fs;
  if (!fsImpl.existsSync(keyPath)) {
    throw new Error(`WECHAT_CI_PRIVATE_KEY_PATH does not exist: ${keyPath}`);
  }

  return keyPath;
}

export function isInsidePath(parentDir, targetPath) {
  const relativePath = path.relative(path.resolve(parentDir), path.resolve(targetPath));
  return relativePath === "" || (relativePath !== "" && !relativePath.startsWith("..") && !path.isAbsolute(relativePath));
}
