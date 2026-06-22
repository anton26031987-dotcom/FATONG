# Manual Upload Handoff

This file is the shortest remaining path to a WeChat Developer Tools production upload. It deliberately excludes local build work that already passes.

Do not paste API keys, private keys, tokens, template secrets, or full credential values into Git-tracked files or screenshots.

## Current Candidate

- AppID: configured in `project.config.json`.
- Mini program root: `dist/`.
- Recommended upload version: `0.1.0`.
- Recommended upload description: `0.1.0 release candidate - 微信小程序：家庭旅行弹性规划助手`.
- Local release gates: recorded in `docs/release-manual-evidence.md`.
- Artifact manifest: `docs/release-artifact-manifest.json`.
- Remaining manual actions: run `pnpm release:next`.

## Stop Conditions

Do not upload if any of these are true:

- Phone preview still reports `Env Not Exists`.
- Login status can only reach `本地体验登录`, not `微信云登录`.
- Any required cloud-function runtime variable name is missing.
- `pnpm release:doctor` reports `FAIL`.
- `docs/release-manual-evidence.md` still has unchecked required production items.

## 1. Confirm CloudBase

To print the current remaining actions before starting, run:

```bash
pnpm release:next
```

If `pnpm` is not available in the current shell, run the same command through a shell with Node/pnpm on PATH, or use the direct PowerShell fallback commands printed by `release:next`. Those fallback commands include the actual Node executable path used by the current run.

If `release:next` prints `Formal pnpm release evidence` as step 1, do not use `release:local-verify` fallback for that step. If pnpm is on PATH, run:

```powershell
pnpm release:evidence -- --manual-upload
```

If `pnpm` is not on PATH but `node` works, run the pinned portable pnpm instead:

```powershell
node scripts/portable-pnpm.mjs release:evidence -- --manual-upload
```

That step is required because fallback verification does not run `pnpm peers check` or `pnpm audit --prod`, and `release:ready` will block upload candidates that still contain fallback pnpm evidence. The portable helper is acceptable because it runs real `pnpm@11.5.3` from `package.json`.

Path:

1. Open WeChat Developer Tools.
2. Open project `family-trip-prod`.
3. Open Cloud Development / CloudBase console.
4. Confirm the selected environment is the production environment.
5. Open each cloud function: `secureRepository`, `sendSubscribeMessage`, `aiProxy`, `weatherProxy`.
6. Open configuration / environment variables.
7. Confirm variable names only; do not copy values into docs.

Required variable names are listed in `docs/release-manual-evidence.md`.

After confirmation, update `docs/release-manual-evidence.md`:

- Check `Required runtime variable names are present; values are not pasted into this file.`
- Add a short note such as: `Runtime variable names confirmed in CloudBase console on YYYY-MM-DD. Values not recorded.`

The evidence helper refuses checklist marks without a note, unless the command records both upload decision and reason.

Or run:

```bash
pnpm release:evidence:manual -- --mark cloudbase-console --note "CloudBase AppID and runtime variable names confirmed. Values not recorded."
```

## 2. Run Phone Smoke Test

Path:

1. In WeChat Developer Tools, click `普通编译`.
2. Click `预览`.
3. Scan the QR code with phone WeChat.
4. Follow `docs/real-device-smoke-test.md`.

Required production result:

- Home page renders.
- Login result is visible.
- Login status reaches `微信云登录`.
- No extra WeChat profile authorization page is required; judge login by the result dialog and final status.
- `Env Not Exists` does not appear.
- Member, create-trip, itinerary, map/navigation, reroute, restaurant fallback, weather reminder, privacy/account/feedback flows are usable.

After passing, check the matching Real-device Smoke Test items in `docs/release-manual-evidence.md`.

Or run:

```bash
pnpm release:evidence:manual -- --mark smoke-pass --note "Real-device smoke test passed. Login status reached 微信云登录 and Env Not Exists did not appear."
```

## 3. Prepare Manual Upload Evidence

Path:

1. Confirm `project.config.json` has `miniprogramRoot` set to `dist/`.
2. Confirm `docs/release-artifact-manifest.json` was generated after the latest build and before phone smoke testing.
3. In WeChat Developer Tools top bar, click `上传`.
4. Version: `0.1.0`.
5. Project note / description: `0.1.0 release candidate - 微信小程序：家庭旅行弹性规划助手`.
6. Do not submit yet. First complete the evidence record and run the final local gate.

Before upload, update `docs/release-manual-evidence.md`:

- Check `WeChat Developer Tools upload account is the publisher/developer account for the AppID.`
- Check `Upload version and description are recorded.`
- Check the item that says `` `dist/` is the selected mini program root. ``
- Set `Upload decision` to `approved` or `rejected`.
- Fill `Reason`.

Or run:

```bash
pnpm release:evidence:manual -- --mark manual-upload --decision approved --reason "Manual upload approved through WeChat Developer Tools with version 0.1.0."
```

## 4. Final Local Command

Run:

```bash
pnpm release:ready
```

Expected result before upload approval:

- No `FAIL`.
- No `WARN`.
- No incomplete required checklist items for the selected manual upload path.
- `Release ready: yes`.

`pnpm release:doctor` remains useful as a diagnostic command, but it will still print CloudBase and real-device `MANUAL` reminders because local code cannot prove screenshots or phone behavior. `pnpm release:ready` is the final hard gate for the selected manual upload path: it passes only after local checks are clean and the required manual evidence record is complete.

## 5. Submit Upload

After `pnpm release:ready` prints `Release ready: yes`, return to the WeChat Developer Tools upload dialog and submit the upload.

If the upload is rejected or fails, change the upload decision to `rejected`, fill the reason, and do not submit another build until the reason is fixed and `pnpm release:ready` passes again.
