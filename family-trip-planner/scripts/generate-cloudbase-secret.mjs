import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const DEFAULT_BYTES = 48;

export function generateCloudbaseSecret(options = {}) {
  const bytes = options.bytes ?? DEFAULT_BYTES;
  if (!Number.isInteger(bytes) || bytes < 32) {
    throw new Error("CloudBase secret must use at least 32 random bytes.");
  }
  return crypto.randomBytes(bytes).toString("hex");
}

function main() {
  const secret = generateCloudbaseSecret();
  console.log("# Copy this value into the secureRepository cloud function environment.");
  console.log("# Do not commit it to git.");
  console.log(`SECURE_REPOSITORY_KEY=${secret}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
