# Windows Release Environment

The release scripts must run from a shell where both `node` and `pnpm` are available.

## 1. Check Current Shell

Open a new PowerShell window and run:

```powershell
node --version
pnpm --version
```

Both commands must print versions. If either command is not recognized, fix the PATH before running release commands.

## 2. Install Node.js

Install an active LTS or current Node.js version from the official installer.

During installation, keep the option that adds Node.js to PATH enabled.

After installation, close PowerShell and open a new PowerShell window. Check again:

```powershell
node --version
```

## 3. Enable pnpm

If `pnpm --version` is not recognized after Node.js works, run:

```powershell
corepack enable
corepack prepare pnpm@11.5.3 --activate
pnpm --version
```

If PowerShell reports that script execution is disabled, run PowerShell as the current user and execute:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

Then close PowerShell, open it again, and rerun the pnpm commands.

## 4. Temporary pnpm Without PATH

If this machine has a working Node executable but `pnpm` is not on PATH yet, the project can run the pinned `pnpm@11.5.3` from a temporary cache outside the repository:

```powershell
node scripts/portable-pnpm.mjs --version
node scripts/portable-pnpm.mjs release:evidence -- --manual-upload
```

This uses the exact `packageManager` version from `package.json`, downloads it to the system temp directory, and executes it through the current Node process. It is acceptable for formal release evidence because it runs real pnpm, including `pnpm peers check` and `pnpm audit --prod`; it is not the same as `release:local-verify` fallback.

If `node` is also not on PATH in this shell, use the known Node executable path directly:

```powershell
& "C:\Users\xiongjun\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" scripts/portable-pnpm.mjs --version
& "C:\Users\xiongjun\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" scripts/portable-pnpm.mjs release:evidence -- --manual-upload
```

## 5. Verify Project Release Commands

From the project directory:

```powershell
cd "D:\AI智能体\毒舌产品经理 5.0 codex 版\family-trip-planner"
pnpm install
pnpm release:verify
```

`pnpm release:verify` may warn about missing upload variables before real production upload, but typecheck, tests, cloud function verification, build, production audit, and artifact preflight must pass.

## 6. Known Failure

If you see:

```text
'node' is not recognized as an internal or external command
```

Node.js is not on PATH for that PowerShell session. Reopen PowerShell after installing Node.js, or repair the Node.js installation and keep PATH integration enabled.
