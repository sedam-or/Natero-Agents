---
owner: "@sedam-or"
last_reviewed: "2026-12-20"
review_interval_days: 90
---

# Public vs Private Repository Security & IP Audit

> **Status:** M4 execution complete for `#94` (redaction), `#95` (private repos `sedam-or/natero-web` & `sedam-or/natero-internal` created and verified `private: true`), `#96` (private assets removed from public `HEAD`), and `#97` (`scripts/public-boundary-audit.mjs` CI gate). Issue **`#98` (`M4-PRIV-05` history rewrite) remains gated on explicit approval & tooling** (see Section 5.1).
> **Scope:** `sedam-or/Natero-Agents` audited at `v0.3.0` (`93d4828`), covering all **188** tracked files, **3** remote branches (`dev`, `staging`, `main`), **8** tags (`v0.1.0`–`v0.3.0`), **28** commits, and **277** text blobs (`<= 3 MB`).
> **Redaction Policy:** Zero raw secrets, passwords, private keys, full IPv4 addresses, custom SSH ports, personal emails, legal names, or local workstation usernames are reproduced in this report.

## 1. Executive Summary

No live API keys, cloud credentials, GitHub PATs, Slack/Atlassian tokens, `.env` files, or private cryptographic keys were found anywhere in the repository or its 28-commit history. However, the audit confirmed **four actionable exposure classes** requiring remediation in Milestone M4:

1. **High — Real VPS Infrastructure Metadata in Public Docs/History:** A non-RFC1918 VPS IPv4 (`185.137.x.x`, `sha256:c8dd69fa`), `root@<VPS_IP>`, and a custom non-22 SSH port (`<CUSTOM_SSH_PORT>`) appear in `infra/README.md`, `infra/harden-vps.sh`, and `docs/reference/android-companion-spec.md`.
2. **Medium — Personal Email, Legal Name & Local Username Exposure:** A personal Gmail address (`<personal-mailbox>`) appears in 4 tracked files and **28/28** commit headers; a legal/personal name appears in **20/28** commit headers; a local path (`/home/<user>/AGENTS-CRAFT/desktop`) is hardcoded in `desktop/build/render_natero.py:399`.
3. **High (IP / Commercial Priority) — Proprietary Assets in Public Repo:** Full `website/` source (`natero.web.id`, 16 files), internal business/pricing/competitive strategy (`docs/explanation/business-brand-research.md`), design-partner intake (`docs/how-to/design-partner-intake.md`), brand master SVGs/guidelines (`brand/`), and Blender generator source (`desktop/build/render_natero.py`) are publicly readable and archived in Git history.
4. **Low — Benign / Non-Issues Verified Clean:** All local scratch files, installers (`Natero-0.3.0-x86_64.AppImage`), `app/`, `craft.json`, `usage.json`, `build-activity.log`, `capture/`, `inbox/`, `investigation.cany/`, and prior runtime folders are properly `.gitignore`d and have **zero** commits in history.

## 2. Secrets, PII & Infrastructure Leak Findings (Redacted)

Every text blob across all 28 commits was scanned with automated regex detectors (API keys, private keys, IPv4, custom SSH ports, `*.ts.net`, emails, local paths, secret assignments, and internal hostnames).

### 2.1 Confirmed Exposures Requiring Remediation

| Severity | Finding Class | Exact File(s) & Line(s) | Commits (Short SHA) | Redacted Detail | Required Action |
| --- | --- | --- | --- | --- | --- |
| **High** | Real VPS IPv4 (`185.137.x.x`) | `infra/README.md:3,24,41`; `docs/reference/android-companion-spec.md:125` | `cd0a6e4`, `6af47f8`, `d2a7ae5` | Same non-doc IP (`sha256:c8dd69fa`), 3× in runbook + 1× in adversarial QR example; `infra/README.md:24` also contains `root@<VPS_IP>` and `L21,29,41` names a private SSH keyfile path (`~/.ssh/<redacted-keyfile>`). | Replace with RFC 5737 doc IP (`203.0.113.10`) and `<VPS_HOST>`; confirm public SSH/ports are closed at firewall (`tailscale0` only) and consider rotating IP if threat model warrants. |
| **High** | Custom SSH Port Default | `infra/README.md:3,24,41,49,50,57,59,96,99`; `infra/harden-vps.sh:11,12,19` | `cd0a6e4`, `d2a7ae5` | Non-22 port (`<CUSTOM_SSH_PORT>`) hardcoded as default in script and runbook. | Require `SSH_PORT` via env var (or generic placeholder `2222` in docs) with zero real-port defaults; verify WAN SSH port closed after `--lock-public-ssh`. |
| **Medium** | Personal Email in Files | `CODE_OF_CONDUCT.md:63`; `SECURITY.md:23`; `TRADEMARK.md:54`; `desktop/package.json:13` | `cd0a6e4`, `d2a7ae5`, `30015a2`–`93d4828` | `<personal-mailbox>` exposed in governance docs and Linux `.deb` maintainer metadata (`package.json`). | Replace with role aliases (`security@natero.web.id`, `conduct@natero.web.id`, `trademarks@natero.web.id`, `maintainers@natero.web.id`) or GitHub noreply address. |
| **Medium** | Personal Metadata in Git Log | Commit author/committer headers (not file paths) | All **28/28** commits (`d50a820`–`93d4828`) | Personal email (`<personal-mailbox>`) in **28/28** commits; personal legal name in **20/28** commits (`sedam-or` in 8/28). | Switch local `git config user.name` to `sedam-or` and `user.email` to GitHub `<id>+sedam-or@users.noreply.github.com`; rewrite prior history **only** if user approves SHA change. |
| **Medium** | Local Workstation Path | `desktop/build/render_natero.py:399` | `cd0a6e4`, `bd672e5`, `3df438a`, `5d7031c`, `93d4828` | Hardcoded `/home/<user>/AGENTS-CRAFT/desktop`. | Move generator script to private repo; if kept public, compute path via `os.path.dirname(os.path.abspath(__file__))`. |

### 2.2 Verified Clean & False-Positive Checks

| Scanner Check | Result | Verification Note |
| --- | --- | --- |
| Private keys (`PEM` / `OPENSSH`) | **CLEAN** | 0 matches across all 277 blobs. |
| AWS (`AKIA*`), Slack (`xox*`), Atlassian (`ATATT*`), OpenAI/Anthropic (`sk-*`), Google (`AIza*`) | **CLEAN** | 0 matches across all 277 blobs. |
| GitHub token (`ghp_*`) & `API_KEY` assignment | **FALSE POSITIVE** | Only in `desktop/tests/m2-foundation.test.cjs:200,206,209` — synthetic strings testing `createSecretRedactor()` and broker validation. |
| `169.254.x.x` (`sha256:34146c`) | **BENIGN** | Cloud link-local metadata IP (`IMDS`) intentionally blocked by egress guards/tests across 9 files. |
| `*.ts.net` hostnames | **BENIGN** | Placeholder examples only (`natero-k3s.tailnet-example.ts.net`, `bao.tailnet.ts.net`, `penpot.tailnet.ts.net`) in `install-config.yaml`, `three-step-user-journeys.md`, and `m2-runtime.test.cjs`. |
| `@openssh.com` / `@libssh.org` in `infra/harden-vps.sh:116–118` | **FALSE POSITIVE** | SSH cipher/KEX algorithm identifiers, not email addresses. |
| `checkpoint@natero.local` in `desktop/electron/main.cjs:667,669` | **BENIGN** | Synthetic git checkpoint committer identity for Turbo rollback refs. |
| `infra/gitops/secrets/*.yaml` | **CLEAN** | Zero-secret ESO templates (`externalsecret-natero.yaml`, `secretstore-infisical.yaml`); `.gitignore:39–43` keeps all other paths under `secrets/` ignored. |
| `website/` external URLs & trackers | **CLEAN** | Zero analytics IDs, zero third-party CDNs, zero personal emails (`security@natero.web.id` role alias only), zero IPs. Issue is **IP ownership**, not credential leakage. |
| Workspace root scratch files & installers | **CLEAN (NOT TRACKED)** | `Natero-0.3.0-x86_64.AppImage`, `app/`, `craft.json`, `usage.json`, `build-activity.log`, `capture/`, `inbox/`, `investigation.cany/`, and prior runtime folders are excluded by `.gitignore` and absent from history. |

## 3. Complete Public Repository Inventory & Split Classification

All **188** tracked files at `HEAD` (`93d4828`) classified by whether they belong in the **Public Apache-2.0 Core** or a **Private Repository**.

| Path | Tracked Files / Size | Classification | Rationale & Coupling Notes |
| --- | --- | --- | --- |
| `website/` | 16 files (`140K`) | **MOVE → `natero-web` (Private)** | **High priority.** Full static site source for `natero.web.id` (`index.html`, `security.html`, `privacy.html`, `migrate-conductor.html`, `styles.css`, `app.js`, SVG assets, headers). Moving breaks `.github/workflows/docs-gate.yml` (`L8, L15, L69`) unless updated in lockstep. |
| `docs/explanation/business-brand-research.md` | 1 file (151 lines) | **MOVE → `natero-internal` (Private)** | **Critical commercial IP.** Contains pricing estimates (`$19`/`$49`), gross-margin/zero-COGS rationale, competitive teardown, brand psychology, ICPs, funnel KPIs (`WASP`/`TTFH`), and internal GTM roadmap. |
| `docs/how-to/design-partner-intake.md` | 1 file (42 lines) | **MOVE → `natero-internal` (Private)** | **High commercial IP.** Contains discovery interview script, willingness-to-pay tests, non-binding LOI checklist, and partner tracking table (`DP-01`–`DP-03`). |
| `desktop/build/render_natero.py` | 1 file (`405` lines) | **MOVE → `natero-internal` (Private)** | Blender 5.2.2 procedural source generator for trademarked logo and Natero Bot mascot; also leaks `/home/<user>/AGENTS-CRAFT/desktop` (`L399`). `.github/workflows/pr-gate.yml:93` already wraps `py_compile` in `if [ -f ... ]`. |
| `brand/BRAND_GUIDELINES.md` & `brand/logo/*` | 13 files (`~430K`) | **MOVE → `natero-internal` (Private)** | Master editable logo SVGs, PNG press-kit exports, and internal brand psychology/positioning playbook. |
| `brand/design-tokens.json` & `brand/tokens.css` | 2 files (`~22K`) | **KEEP (or strip → `desktop/src/tokens/`)** | Single source of truth for WCAG 2.1 AA contrast validation in `scripts/m3-static-checks.mjs`, mirrored by `desktop/src/styles.css`, and referenced by `HandoffDrawer.tsx` & `M3SetupWizards.tsx`. Moving requires relocating or dropping the token-check step from public CI. |
| `desktop/build/icon.png` & `desktop/public/natero-{logo,mascot}.png` | 3 files (`~560K`) | **KEEP MINIMAL COMPILED (Decision Gate)** | Required by `electron-builder` and Vite runtime UI so anyone can build from source. See **Section 3.1** for Apache-2.0 vs `TRADEMARK.md` trade-offs. |
| `docs/rfcs/RFC-0001-open-core-boundary.md` | 1 file (53 lines) | **SANITIZE & KEEP (or Move)** | Non-relicensing pledge builds OSS contributor trust; remove indicative `$19`/`$49` price figures if pricing strategy should stay private, keeping only the technical core-vs-add-on boundary. |
| `docs/reference/telemetry-wasp-spec.md` | 1 file (67 lines) | **KEEP PUBLIC (Recommended)** | Proves default-`OFF`, zero-PII JSON Schema (`additionalProperties: false`) for GDPR / UU PDP No. 27/2022 transparency. |
| `infra/README.md` & `infra/harden-vps.sh` | 2 files | **SPLIT / SANITIZE** | Remove live VPS IP (`185.137.x.x`), `root@<VPS_IP>`, custom SSH port, and specific key filename into `natero-internal/ops-live/`; keep generic, sanitized templates with `203.0.113.10` and required `SSH_PORT` env var. |
| `infra/` (remaining 23 files) | 23 files (`~130K`) | **KEEP PUBLIC (Sanitized IaC)** | Generic reference `Caddyfile`, Dockerfiles, `docker-compose.prod.yml`, `serve.json`, `seccomp-sandbox.json`, `infra/gitops/*` (Argo CD, K3s, Kyverno, ESO templates, Grafana), and `infra/mcp/natero-connectors.example.json` (zero real hosts/secrets verified). |
| `docs/` (remaining 15 files) | 15 files | **SANITIZE & KEEP** | Redact `185.137.x.x` in `docs/reference/android-companion-spec.md:125`. Remaining ADRs, tutorials, security matrices, and specs are clean technical documentation. |
| `wiki/` | 10 files (`40K`) | **KEEP PUBLIC** | Audited clean: zero VPS IP, zero custom SSH port, zero personal email, zero private business strategy. |
| `desktop/` (other 66 files) | 66 files | **KEEP PUBLIC** | Apache-2.0 Electron + React 19 studio core, tests, and lockfile. Update `desktop/package.json:13` email away from personal Gmail. |
| `.github/`, `scripts/`, `renovate.json` | 22 files (`~116K`) | **KEEP PUBLIC (Update Refs)** | CI/CD gates, SHA-pinned workflows, ruleset, and audits. Update `docs-gate.yml` after moving `website/` and `m3-static-checks.mjs` after relocating/splitting `brand/`. |
| Root governance (`LICENSE`, `NOTICE`, `TRADEMARK.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, `AGENTS.md`, `README.md`, `.gitignore`, `.release-please-manifest.json`) | 11 files | **KEEP PUBLIC (Update Refs & Emails)** | Apache-2.0 legal foundation. Replace personal Gmail in `SECURITY.md`, `CODE_OF_CONDUCT.md`, `TRADEMARK.md`; update `README.md`, `AGENTS.md`, and `CHANGELOG.md` references to moved paths so `lychee` Link Check stays green. |

### 3.1 Honest Legal Note: Apache-2.0 vs `TRADEMARK.md` for Icons & Brand Assets

- **Apache License 2.0 Section 6** explicitly grants **zero rights** to project trade names, trademarks, logos, or mascot artwork. Keeping `desktop/build/icon.png` and `desktop/public/natero-*.png` in the public repository does **not** let forks legally impersonate official Natero releases — `TRADEMARK.md` already forbids modified binaries from keeping Natero's name, logo, or mascot.
- **Two viable choices for runtime icons:**
  - **Option 1 (Recommended — Keep compiled PNGs only, move source masters):** Keep minimal compiled `desktop/build/icon.png` and `desktop/public/natero-{logo,mascot}.png` in `Natero-Agents` so community contributors can run `npm run build:renderer` / `electron-builder` reproducibly and SLSA L3 source-to-binary attestations match 100%, while moving `brand/logo/*` masters, `BRAND_GUIDELINES.md`, and `render_natero.py` private.
  - **Option 2 (Strict Zero-Brand Public Repo):** Replace public icons with neutral Apache-2.0 placeholder geometric icons and inject official icons from `natero-internal` only inside protected GitHub Release builds. **Trade-off:** breaks byte-for-byte community build reproducibility and requires a fine-grained read token in Release CI.

## 4. Target Multi-Repo Separation Architecture

### Option A — 3-Repo Split (Recommended for Clean Least-Privilege Access)

```mermaid
flowchart LR
    Core["sedam-or/Natero-Agents (Public · Apache-2.0)"]
    Web["sedam-or/natero-web (Private · natero.web.id)"]
    Internal["sedam-or/natero-internal (Private · IP & Ops)"]

    Core -- "Public release tags & SHA256SUMS" --> Web
    Internal -- "Optional CI asset/docs sync (read-only deploy key)" --> Web
    Internal -- "Zero secrets into public repo; generic templates only" --> Core
```

| Repository | Visibility | License | Contents | Who Has Access |
| --- | --- | --- | --- | --- |
| `sedam-or/Natero-Agents` | Public | Apache-2.0 (code) + `TRADEMARK.md` | `desktop/` (excl. `render_natero.py`), sanitized `infra/` & `docs/`, `wiki/`, `.github/`, `scripts/`, public theme CSS tokens, `LICENSE`/`NOTICE`/`SECURITY.md`/`TRADEMARK.md`, minimal compiled runtime icons (Option 1). | Public read; PRs via Ruleset |
| `sedam-or/natero-web` | Private | All Rights Reserved | Complete `website/` source (`natero.web.id`), copy experiments, landing assets, Cloudflare Pages / static host config, `_headers`, `security.txt`. | Maintainer + web contractors only |
| `sedam-or/natero-internal` | Private | All Rights Reserved | `strategy/` (`business-brand-research.md`, `design-partner-intake.md`, pricing models), `brand-masters/` (`BRAND_GUIDELINES.md`, master SVGs, `render_natero.py`), `ops-live/` (real VPS inventory, SSH notes, Tailscale ACL exports, backup logs). | Owner only (`2FA` required) |

### Option B — 2-Repo Compact Alternative

If managing three repos feels heavy while solo: combine `natero-web` and `natero-internal` into a single private monorepo **`sedam-or/natero-private`** (`web/`, `strategy/`, `brand-masters/`, `ops-live/`) while keeping **`sedam-or/Natero-Agents`** strictly Apache-2.0 public. You can split `web/` out later with `git subtree split`.

## 5. Honest History-Purge Caveat (`git rm` vs `git filter-repo`)

> **Critical warning:** Deleting files in a normal pull request **does not remove them from the public internet**. Every deleted file remains downloadable via historical commits, tags (`v0.1.0`–`v0.3.0`), GitHub commit URLs, and PR diffs.

| Method | Removes from `HEAD`? | Removes from History & Tags? | Impact on Existing Repo & Releases |
| --- | --- | --- | --- |
| Normal `git rm` PR | Yes | **No** | Zero SHA break; old versions stay browsable forever. |
| `git filter-repo` + force-push (`--all`, `--tags`) + GitHub Support GC ticket | Yes | Yes (on origin after GC) | **Rewrites every commit SHA**, invalidates local clones, breaks immutable tag ruleset temporarily, and invalidates existing tag-to-SHA references in Cosign/SLSA attestations for `v0.1.0`–`v0.3.0`. |

### Real-World Limitations After History Rewrite

1. **Already-public window:** GitHub Events API, mirror bots, third-party forks/clones, Wayback Machine, and search-engine caches may already have copied prior commits. GitHub also retains dangling objects in PR/commit caches until **GitHub Support manually runs garbage collection** on the repository.
2. **Infrastructure rotation beats deletion:** Treat `185.137.x.x` and `<CUSTOM_SSH_PORT>` as **known public values** today. Close public WAN SSH via `infra/harden-vps.sh --lock-public-ssh` (Tailscale SSH only), confirm `80/443` and `<CUSTOM_SSH_PORT>` are firewalled externally, rotate any credential ever used on that host if not key-only, and treat personal email/name exposure as permanent unless rewritten and rotated to role aliases.
3. **Rule before running `git filter-repo`:** Never run history rewriting while multiple agents or developers have open PRs; take an encrypted offline mirror bundle (`git clone --mirror`) first, temporarily disable branch/tag ruleset protections, run once, re-enable protections, re-push `dev`/`staging`/`main` + tags, and file a GitHub Support cache-purge request.

### 5.1 `#98` Feasibility Check (Live Environment)

- **Tooling status:** `git-filter-repo` is **not installed** in the current environment (`which git-filter-repo` and `python3 -m pip show git-filter-repo` both returned missing).
- **Object-format blocker:** `sedam-or/Natero-Agents` uses Git **`--object-format=sha256`**. Historical `git-filter-repo` releases have limited or broken SHA-256 object-format support depending on version; **never** run a history rewrite directly on the live repo without first verifying the exact installed `git-filter-repo` version inside a disposable `--mirror` clone!
- **Recommended path:** Keep live history untouched until (a) the maintainer explicitly approves rewriting all SHAs & re-signing `v0.1.0`–`v0.3.0` tags, (b) `git-filter-repo` SHA-256 compatibility is verified on a temporary clone, and (c) live VPS SSH/ports are verified firewalled to Tailscale only.

## 6. Milestone M4 Remediation Issue Specifications (`M4-PRIV-01`–`M4-PRIV-05`)

> **User-Approval Gate:** Zero files in `website/`, `brand/`, or `docs/explanation/` have been deleted and **no history rewrite has been run**. Confirm Repo Topology (Option A 3-repo vs Option B 2-repo) and Icon Strategy (Option 1 vs Option 2) before executing `M4-PRIV-02` through `M4-PRIV-05`.

### `M4-PRIV-01` — Sanitize Live VPS Metadata, Local Paths & Personal Emails in Public Files

- **Title:** `security(privacy): redact VPS IP, custom SSH port, local user path & personal Gmail from tracked files`
- **Labels:** `security`, `area:security`, `area:docs`, `stride-high`, `tier:oss`
- **Effort:** `S` (`<= 1d`) | **Dependencies:** None (safe to run immediately, non-destructive)
- **Scope:**
  - Replace `185.137.x.x`, `root@<VPS_IP>`, `~/.ssh/<redacted-keyfile>`, and `<CUSTOM_SSH_PORT>` in `infra/README.md`, `infra/harden-vps.sh`, and `docs/reference/android-companion-spec.md:125` with RFC 5737 placeholders (`203.0.113.10`, `<VPS_HOST>`, required `SSH_PORT` env var).
  - Replace `/home/<user>/AGENTS-CRAFT/desktop` in `desktop/build/render_natero.py:399` (until moved in `M4-PRIV-03`).
  - Replace `<personal-mailbox>` in `CODE_OF_CONDUCT.md:63`, `SECURITY.md:23`, `TRADEMARK.md:54`, and `desktop/package.json:13` with role aliases (`@natero.web.id`) / GitHub noreply email, and update local `git config` to `sedam-or` + noreply email.
  - Extend `security-gate.yml` Gitleaks custom rules to block real IPv4 ranges outside RFC 5737/1918/Tailscale CGNAT, `/home/<user>/` paths, and personal Gmail addresses.
- **Acceptance Criteria:**
  - [ ] Redacted repo scan returns **0** hits for `185.137.*.*`, `<CUSTOM_SSH_PORT>`, `/home/<user>`, and personal Gmail at `HEAD`.
  - [ ] Live VPS confirmed unreachable on public `<CUSTOM_SSH_PORT>/tcp`, `80/tcp`, `443/tcp` externally (Tailscale-only).
  - [ ] `pr-gate`, `security-gate`, and `docs-gate` pass green; role email aliases tested to deliver mail.

### `M4-PRIV-02` — Provision Private Repositories (`natero-web` & `natero-internal`) and Mirror Assets

- **Title:** `chore(repos): create private natero-web and natero-internal repos and migrate website, strategy & brand masters`
- **Labels:** `chore`, `security`, `area:website`, `tier:oss`
- **Effort:** `M` (`1–2d`) | **Dependencies:** User approval of Option A (3-repo) vs Option B (2-repo)
- **Scope:**
  - Create private GitHub repository `sedam-or/natero-web` (or `natero-private`) and import `website/` with full history (`git subtree split --prefix=website`).
  - Create private GitHub repository `sedam-or/natero-internal` and import `docs/explanation/business-brand-research.md`, `docs/how-to/design-partner-intake.md`, `brand/BRAND_GUIDELINES.md`, `brand/logo/*`, `desktop/build/render_natero.py`, and real VPS ops notes (`ops-live/`).
  - Point `natero.web.id` deployment pipeline (Cloudflare Pages / static host) to `sedam-or/natero-web` and verify live HTTP headers, CSP, `security.txt`, and `privacy.html` stay healthy.
- **Acceptance Criteria:**
  - [ ] Both private repos verified `visibility: PRIVATE` via `gh repo view`.
  - [ ] `natero.web.id` deploys from private repo with zero broken links or CSP regressions.
  - [ ] Backup mirror of current `Natero-Agents` archived offline (encrypted) prior to `M4-PRIV-03`.

### `M4-PRIV-03` — Remove Private Assets from `sedam-or/Natero-Agents` `HEAD` & Update CI/Links

- **Title:** `refactor(oss-split): remove website/, business research, and brand masters from public core HEAD`
- **Labels:** `refactor`, `security`, `area:ci-cd`, `area:docs`, `tier:oss`
- **Effort:** `M` (`1–2d`) | **Dependencies:** `M4-PRIV-01`, `M4-PRIV-02`, User approval of Icon Strategy (Option 1 vs Option 2)
- **Scope:**
  - `git rm -r website/ brand/BRAND_GUIDELINES.md brand/logo/ desktop/build/render_natero.py docs/explanation/business-brand-research.md docs/how-to/design-partner-intake.md` (relocate `brand/design-tokens.json` & `tokens.css` only if approved; sanitize `RFC-0001` pricing if requested).
  - Update `.github/workflows/docs-gate.yml` (remove `website/**` paths and lychee HTML glob), `scripts/m3-static-checks.mjs` (skip missing `brand/logo/` or point to relocated tokens), `README.md`, `AGENTS.md`, and `desktop/` references cleanly.
  - Apply Option 1 (keep minimal compiled runtime icons w/ `TRADEMARK.md`) or Option 2 (replace with neutral placeholder icons + CI release injection).
- **Acceptance Criteria:**
  - [ ] Clean build succeeds (`tsc --noEmit`, `npm run build:renderer`, `npm run test:coverage`, `npm run test:e2e`, `electron-builder` Linux smoke).
  - [ ] `docs-gate` (`markdownlint` + `lychee`), `pr-gate` (`m3-static-checks.mjs`, `rebrand-audit.mjs`), and `security-gate` pass green.
  - [ ] `git ls-files` confirms zero `website/`, business research, or Blender source files remain at `HEAD`.

### `M4-PRIV-04` — Add Automated Public-Repo Boundary Gate (Prevent Future Leaks)

- **Title:** `ci(security): add public-repo boundary guard blocking website/, strategy docs, VPS IPs & personal metadata`
- **Labels:** `ci`, `security`, `area:ci-cd`, `area:security`, `tier:oss`
- **Effort:** `S` (`<= 1d`) | **Dependencies:** `M4-PRIV-03`
- **Scope:**
  - Add `scripts/public-boundary-audit.mjs` (zero deps) wired into `pr-gate.yml` and `security-gate.yml` rejecting: forbidden paths (`website/**`, `brand/logo/**`, `docs/explanation/business-*.md`, `docs/how-to/design-partner-*.md`, `**/render_natero.py`), non-doc public IPv4 literals, `/home/<user>/` paths, and personal Gmail addresses.
  - Add custom `.gitleaks.toml` rules + pre-commit hook example in `CONTRIBUTING.md`.
- **Acceptance Criteria:**
  - [ ] Unit tests prove adding a mock `website/index.html`, non-doc IPv4, or personal Gmail fails PR gate deterministically.
  - [ ] Commit author-identity warning check documented for maintainers (`noreply.github.com`).

### `M4-PRIV-05` — Optional Destructive History Rewrite (`git filter-repo`) & Cache Purge **[USER-APPROVAL GATE]**

- **Title:** `security(history): purge removed private assets & PII from git history via git filter-repo (requires explicit approval)`
- **Labels:** `security`, `area:security`, `stride-high`, `tier:oss`
- **Effort:** `M` (`0.5–1d` incl. Support ticket) | **Dependencies:** `M4-PRIV-01`, `M4-PRIV-02`, `M4-PRIV-03`, `M4-PRIV-04`, **EXPLICIT WRITTEN USER SIGN-OFF**
- **Scope:**
  - **STOP — DO NOT EXECUTE WITHOUT WRITTEN APPROVAL** acknowledging SHA rewrite and tag-attestation impact on `v0.1.0`–`v0.3.0`.
  - Freeze all PRs; take offline encrypted `git clone --mirror` backup; temporarily lift `natero-env-protection` force-push/tag rules; run `git filter-repo` to strip purged paths and replace legacy IP/port/email/author strings (`--mailmap` + `--replace-text` kept outside repo); force-push `--all` + `--tags`; immediately restore ruleset protections; submit GitHub Support ticket requesting dangling-object/PR-cache garbage collection; re-verify release assets & `v0.3.0+` SLSA provenance plan.
- **Acceptance Criteria:**
  - [ ] Written user approval recorded in the issue before execution.
  - [ ] Full-history scan on a fresh clone reports **0** hits for purged paths, `185.137.x.x`, `<CUSTOM_SSH_PORT>`, `/home/<user>`, and personal Gmail/name.
  - [ ] Branch & tag rulesets verified `active` post-push and GitHub Support GC ticket logged until closed.
