import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadReleaseEnv } from "../scripts/release-env.mjs";

const managedKeys = ["TARO_APP_CLOUDBASE_ENV_ID", "TARO_APP_WECHAT_APP_ID", "WECHAT_CI_DESC"];
let previousValues;

describe("release env loader", () => {
  beforeEach(() => {
    previousValues = new Map(managedKeys.map((key) => [key, process.env[key]]));
    for (const key of managedKeys) {
      delete process.env[key];
    }
  });

  afterEach(() => {
    delete process.env.RELEASE_ENV_FILE;
    for (const key of managedKeys) {
      const previous = previousValues.get(key);
      if (previous === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = previous;
      }
    }
  });

  it("loads release.env without overriding existing shell values", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "release-env-"));
    fs.writeFileSync(
      path.join(dir, "release.env"),
      [
        "# local release values",
        "TARO_APP_CLOUDBASE_ENV_ID=cloud1-d2gns0049ac0028d5",
        "TARO_APP_WECHAT_APP_ID=wx-from-file",
        "WECHAT_CI_DESC=\"Release candidate\""
      ].join("\n"),
      "utf8"
    );
    process.env.TARO_APP_WECHAT_APP_ID = "wx-from-shell";

    const result = loadReleaseEnv(dir);

    expect(result.loaded).toBe(true);
    expect(result.keys).toEqual(["TARO_APP_CLOUDBASE_ENV_ID", "WECHAT_CI_DESC"]);
    expect(process.env.TARO_APP_CLOUDBASE_ENV_ID).toBe("cloud1-d2gns0049ac0028d5");
    expect(process.env.TARO_APP_WECHAT_APP_ID).toBe("wx-from-shell");
    expect(process.env.WECHAT_CI_DESC).toBe("Release candidate");
  });
});
