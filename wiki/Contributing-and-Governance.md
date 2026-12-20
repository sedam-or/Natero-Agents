# Contributing & Release Policy

## Branch & Release Flow

- **`dev`** — Daily integration branch for features, bug fixes, docs, and small changes.
- **`staging`** — Pre-release soak, cross-platform testing, and QA verification.
- **`main`** — Reserved strictly for **major, meaningful releases** with curated human-readable changelog entries. Small fixes and incremental changelog churn do **not** land directly on `main`.

## Public Repository Hygiene

Keep this public Apache-2.0 repository strictly focused on **users and open-source contributors**:

- Never commit personal names/emails, local home paths, server IPs, secrets, internal architecture diaries, or private operations configs.
- Every PR must pass automated checks (`PR Gate`, `Docs Gate`, `Security Gate`, and `public-boundary-audit.mjs`).

See [CONTRIBUTING.md](https://github.com/sedam-or/Natero-Agents/blob/dev/CONTRIBUTING.md) and [SECURITY.md](https://github.com/sedam-or/Natero-Agents/blob/dev/SECURITY.md) for full details.
