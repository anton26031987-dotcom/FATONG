import { describe, expect, it } from "vitest";
import { generateCloudbaseSecret } from "../scripts/generate-cloudbase-secret.mjs";

describe("generateCloudbaseSecret", () => {
  it("generates a hex secret with at least 32 random bytes", () => {
    const secret = generateCloudbaseSecret();

    expect(secret).toMatch(/^[0-9a-f]+$/);
    expect(secret.length).toBeGreaterThanOrEqual(64);
  });

  it("rejects weak byte counts", () => {
    expect(() => generateCloudbaseSecret({ bytes: 31 })).toThrow("at least 32 random bytes");
  });

  it("generates different values", () => {
    expect(generateCloudbaseSecret()).not.toBe(generateCloudbaseSecret());
  });
});
