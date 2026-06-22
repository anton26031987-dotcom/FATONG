import { describe, expect, it } from "vitest";
import { summarizeManualEvidenceContent, updateManualEvidenceContent } from "../scripts/release-evidence-manual.mjs";

describe("manual release evidence helper", () => {
  it("summarizes unchecked manual evidence marks", () => {
    const summary = summarizeManualEvidenceContent(createEvidenceRecord());

    expect(summary.find((item) => item.key === "runtime-vars")?.checked).toBe(false);
    expect(summary.find((item) => item.key === "upload-account")?.checked).toBe(false);
  });

  it("marks individual checks and appends a safe note", () => {
    const updated = updateManualEvidenceContent(createEvidenceRecord(), {
      marks: ["runtime-vars"],
      note: "Confirmed variable names in CloudBase console. Values not recorded.",
      now: new Date(2026, 5, 22)
    });

    expect(updated).toContain("- [x] Required runtime variable names are present; values are not pasted into this file.");
    expect(updated).toContain("## Manual Evidence Notes");
    expect(updated).toContain("2026-06-22 runtime-vars: Confirmed variable names in CloudBase console. Values not recorded.");
  });

  it("marks grouped smoke checks", () => {
    const updated = updateManualEvidenceContent(createEvidenceRecord(), {
      marks: ["smoke-pass"],
      note: "Real-device smoke test passed. Values not recorded.",
      now: new Date(2026, 5, 22)
    });

    expect(updated).toContain("- [x] Real-device preview no longer reports `Env Not Exists`.");
    expect(updated).toContain("- [x] Production candidate uses `微信云登录`, not only `本地体验登录`.");
    expect(updated).toContain("- [x] Privacy/account/feedback pages open.");
  });

  it("records upload decision and reason", () => {
    const updated = updateManualEvidenceContent(createEvidenceRecord(), {
      decision: "approved",
      reason: "Real-device smoke test passed."
    });

    expect(updated).toContain("- Upload decision: approved");
    expect(updated).toContain("- Reason: Real-device smoke test passed.");
  });

  it("refuses to mark manual evidence without note or upload decision reason", () => {
    expect(() =>
      updateManualEvidenceContent(createEvidenceRecord(), {
        marks: ["smoke-pass"]
      })
    ).toThrow(/require a note/);
  });

  it("allows upload marks when decision and reason are provided", () => {
    const updated = updateManualEvidenceContent(createEvidenceRecord(), {
      marks: ["manual-upload"],
      decision: "approved",
      reason: "Upload dialog checked before submission."
    });

    expect(updated).toContain("- [x] WeChat Developer Tools upload account is the publisher/developer account for the AppID.");
    expect(updated).toContain("- Upload decision: approved");
    expect(updated).toContain("- Reason: Upload dialog checked before submission.");
  });

  it("refuses notes that look like credentials", () => {
    expect(() =>
      updateManualEvidenceContent(createEvidenceRecord(), {
        note: "QWeather key e2554694514d48b48505fe0dd7f959ef"
      })
    ).toThrow(/credential/);
  });
});

function createEvidenceRecord() {
  return `# Release Manual Evidence Record

- [ ] WeChat Mini Program AppID is confirmed in the WeChat public platform and matches this release candidate.
- [x] CloudBase environment belongs to the current mini program AppID.
- [x] WeChat Developer Tools selected environment matches the release environment.
- [ ] Real-device preview no longer reports \`Env Not Exists\`.
- [x] \`secureRepository\` is deployed.
- [x] \`sendSubscribeMessage\` is deployed.
- [x] \`aiProxy\` is deployed, or mock/fallback AI behavior is explicitly accepted for this candidate.
- [x] \`weatherProxy\` is deployed.
- [ ] Required runtime variable names are present; values are not pasted into this file.
- [ ] Home page renders.
- [ ] Login result is visible.
- [ ] Production candidate uses \`微信云登录\`, not only \`本地体验登录\`.
- [ ] Family members flow works.
- [ ] Create-trip draft flow works.
- [ ] Itinerary preview opens.
- [ ] Map/navigation entry opens or shows a visible missing-coordinate message.
- [ ] Fatigue reroute asks which member is tired.
- [ ] Restaurant queue replacement fallback is visible when needed.
- [ ] Weather reminder flow and subscribe-message denial fallback work.
- [ ] Privacy/account/feedback pages open.
- [ ] WeChat Developer Tools upload account is the publisher/developer account for the AppID.
- [ ] Upload version and description are recorded.
- [ ] \`dist/\` is the selected mini program root.

- Upload decision: approved / rejected
- Reason:
`;
}
