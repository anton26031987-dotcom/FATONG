import { describe, expect, it } from "vitest";
import { createLocalEvidenceSnapshot, updateReleaseEvidenceContent } from "../scripts/release-evidence.mjs";

describe("release evidence", () => {
  it("fills local release evidence without checking manual items", () => {
    const snapshot = createLocalEvidenceSnapshot("unused", {
      now: new Date(2026, 5, 22, 12, 34, 56),
      tester: "release owner",
      gitCommit: "abc1234; working tree has uncommitted changes",
      wechatDevToolsVersion: "Stable v2.01.2510290 (from running WeChat Developer Tools window)",
      candidateOutput: "`dist/` (56 files, 577099 bytes)",
      recommendedUploadVersion: "0.1.0",
      recommendedUploadDescription: "0.1.0 release candidate - 微信小程序：家庭旅行弹性规划助手",
      releaseChannel: "manual WeChat Developer Tools upload",
      commandResults: {
        releaseVerify: { ok: true, status: 0 },
        releasePreflight: { ok: true, status: 0 },
        releaseDoctor: { ok: true, status: 0 },
        gitDiffCheck: { ok: true, status: 0 }
      }
    });

    const updated = updateReleaseEvidenceContent(createEvidenceTemplate(), snapshot);

    expect(updated).toContain("- Date: 2026-06-22 12:34:56");
    expect(updated).toContain("- Tester: release owner");
    expect(updated).toContain("- Git commit: abc1234; working tree has uncommitted changes");
    expect(updated).toContain("- WeChat Developer Tools version: Stable v2.01.2510290 (from running WeChat Developer Tools window)");
    expect(updated).toContain("- Candidate output: `dist/` (56 files, 577099 bytes)");
    expect(updated).toContain("- Release channel: manual WeChat Developer Tools upload");
    expect(updated).toContain("- Recommended upload version: 0.1.0");
    expect(updated).toContain("- Recommended upload description: 0.1.0 release candidate - 微信小程序：家庭旅行弹性规划助手");
    expect(updated).toContain("- `pnpm release:verify`: pass at 2026-06-22 12:34:56");
    expect(updated).toContain("- [ ] Home page renders.");
  });

  it("leaves release channel untouched unless a channel is selected", () => {
    const snapshot = createLocalEvidenceSnapshot("unused", {
      now: new Date(2026, 5, 22, 12, 34, 56),
      tester: "release owner",
      gitCommit: "abc1234",
      candidateOutput: "`dist/` (1 files, 8 bytes)",
      commandResults: {
        releaseVerify: { ok: true, status: 0 },
        releasePreflight: { ok: true, status: 0 },
        releaseDoctor: { ok: true, status: 0 },
        gitDiffCheck: { ok: true, status: 0 }
      }
    });

    const updated = updateReleaseEvidenceContent(createEvidenceTemplate(), snapshot);

    expect(updated).toContain("- Release channel: manual WeChat Developer Tools upload / `pnpm release:upload`");
  });

  it("refuses to write values that look like credentials", () => {
    expect(() =>
      updateReleaseEvidenceContent(createEvidenceTemplate(), {
        date: "2026-06-22",
        tester: "release owner",
        gitCommit: "abcdef0",
        candidateOutput: "`dist/`",
        releaseVerify: "pass",
        releasePreflight: "pass",
        releaseDoctor: "pass",
        gitDiffCheck: "e2554694514d48b48505fe0dd7f959ef"
      })
    ).toThrow(/credential/);
  });

  it("records fallback command notes without hiding the limitation", () => {
    const snapshot = createLocalEvidenceSnapshot("unused", {
      now: new Date(2026, 5, 22, 12, 34, 56),
      tester: "release owner",
      gitCommit: "abc1234",
      candidateOutput: "`dist/`",
      commandResults: {
        releaseVerify: {
          ok: true,
          status: 0,
          note: "fallback direct local verification; pnpm unavailable; does not replace pnpm peers check or pnpm audit --prod"
        },
        releasePreflight: { ok: true, status: 0, note: "fallback direct command; pnpm unavailable" },
        releaseDoctor: { ok: true, status: 0, note: "fallback direct command; pnpm unavailable" },
        gitDiffCheck: { ok: true, status: 0 }
      }
    });

    const updated = updateReleaseEvidenceContent(createEvidenceTemplate(), snapshot);

    expect(updated).toContain("fallback direct local verification; pnpm unavailable");
    expect(updated).toContain("does not replace pnpm peers check or pnpm audit --prod");
  });

  it("can record fallback-covered preflight and doctor gates", () => {
    const snapshot = createLocalEvidenceSnapshot("unused", {
      now: new Date(2026, 5, 22, 12, 34, 56),
      tester: "release owner",
      gitCommit: "abc1234",
      candidateOutput: "`dist/`",
      commandResults: {
        releaseVerify: {
          ok: true,
          status: 0,
          note: "fallback direct local verification; pnpm unavailable; does not replace pnpm peers check or pnpm audit --prod"
        },
        releasePreflight: { ok: true, status: 0, note: "covered by release-local-verify fallback; pnpm unavailable" },
        releaseDoctor: { ok: true, status: 0, note: "covered by release-local-verify fallback; pnpm unavailable" },
        gitDiffCheck: { ok: true, status: 0 }
      }
    });

    const updated = updateReleaseEvidenceContent(createEvidenceTemplate(), snapshot);

    expect(updated).toContain("- `pnpm release:preflight`: pass at 2026-06-22 12:34:56 +08:00 (exit 0; covered by release-local-verify fallback; pnpm unavailable)");
    expect(updated).toContain("- `pnpm release:doctor`: pass at 2026-06-22 12:34:56 +08:00 (exit 0; covered by release-local-verify fallback; pnpm unavailable)");
  });
});

function createEvidenceTemplate() {
  return `# Release Manual Evidence Record

- Date:
- Tester:
- Git commit:
- WeChat Developer Tools version:
- WeChat Mini Program AppID: confirmed in console, value not pasted
- CloudBase EnvId: confirmed in console, value not pasted
- Candidate output: \`dist/\`
- Release channel: manual WeChat Developer Tools upload / \`pnpm release:upload\`

- \`pnpm release:verify\`:
- \`pnpm release:preflight\`:
- \`pnpm release:doctor\`:
- \`git diff --check\`:

- Recommended upload version:
- Recommended upload description:
- [ ] Home page renders.
`;
}
