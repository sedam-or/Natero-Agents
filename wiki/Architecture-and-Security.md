# Architecture & Security

## Hexagonal DDD Core (`desktop/electron/`)

- `core/result.cjs` — Typed `Result<T, E>` discriminated unions (no silent empty-state catches).
- `core/validation.cjs` — Strict runtime schema validators (`roomId`, `Idempotency-Key`, `ideId`, JSON control body, `state.json` shape).
- `security/guards.cjs` — `env_vars` denylist (`LD_*`, `DYLD_*`, `NODE_OPTIONS`, `PYTHON*`, `ELECTRON_*`, `NATERO_*`, `PATH`, `HOME`), constant-time `timingSafeStringEqual`, strict `Host` validation, `http:`/`https:` URL normalization, fail-closed `workspace_path`.
- `security/idempotency.cjs` — Bounded TTL `Idempotency-Key` store (`409` in-flight, `X-Idempotent-Replay: true`).
- `state/store.cjs` — Durable `StateStore` with async FIFO write mutex, atomic temp + `fsync` + `renameSync` + directory `fsync`, rolling `.bak.1..3`, and `.corrupt.<ts>` read-only lockout.
- `transport/endpoint.cjs` — `0600` Unix Domain Socket (inside `0700` dir, symlink-rejected) on Linux/macOS and `\\.\pipe\natero-...` Named Pipe on Windows.

## Hardening Controls

- **BrowserWindow & Inline Browser (`WebContentsView`):** `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true`, strict CSP, navigation/window-open denial, IPC sender frame verification.
- **Process Spawning:** Parameterized `spawn`/`execFile` with `shell: false`.
- **TOCTOU Elimination:** `fd = openSync(path, O_RDONLY | O_NOFOLLOW)` followed by `fstatSync(fd)` before reading logs or imported files.
- **Turbo Mode Containment:** Automatic pre-task git checkpoint refs (`refs/natero/checkpoints/...`), non-git size warning (`1 GiB`), and daily delegation cap (`500/day`, alert at `80%`).
- **Global Compliance Matrix:** Mapped to NIST SSDF v1.1, OWASP ASVS v4/v5 L2, SAMM v2, Top 10, MASVS v2, CWE Top 25, SLSA v1.0 L3, OpenSSF Scorecard, ISO/IEC 27001:2022, SOC 2 Type II, CIS v8/Docker, GDPR, and UU PDP No. 27/2022 (`docs/security/compliance-matrix.md`).
