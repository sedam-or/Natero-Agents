# Branching & Environments

Natero enforces strict **environment isolation** across three long-lived branches and matching GitHub Deployment Environments.

## Promotion Pipeline

```mermaid
flowchart LR
    Feat["feature/* · fix/* · chore/* · Dependabot"] -->|"PR + CI Green"| Dev["dev (Development Environment)"]
    Dev -->|"PR / promote-env.yml (dev-to-staging)"| Staging["staging (Staging Environment)"]
    Staging -->|"PR / promote-env.yml (staging-to-production)"| Main["main (Production Environment)"]
    Main -->|"Annotated Tag v*.*.*"| Release["3-OS Signed Release (Cosign + SLSA L3 + SBOM)"]
```

## Branch Matrix

| Branch | GitHub Environment | Purpose | Allowed Inputs |
| --- | --- | --- | --- |
| `dev` | `dev` | Active daily integration, feature PRs, and Dependabot updates | `feature/*`, `fix/*`, `security/*`, Dependabot |
| `staging` | `staging` | Pre-release stabilization, soak QA, visual/E2E verification | Fast-forward / PR from `dev` only |
| `main` | `production` | Immutable production baseline; source of signed `v*.*.*` releases | Fast-forward / PR from `staging` (hotfixes cherry-picked back) |

## Rulesets & Policies

- **Required Status Checks:** `pr-gate-summary`, `security-gate-summary`, `CodeQL (javascript-typescript)`, `CodeQL (python)`, `CodeQL (actions)`, `gitleaks`.
- **Linear History & Protection:** No deletion, no force-push, squash merges for feature PRs, Conventional Commits (`feat:`, `fix:`, `security:`, `refactor:`, `docs:`, `ci:`, `chore:`).
- **Environment Isolation:** GitHub Deployment Environments (`dev`, `staging`, `production`) restrict deployments strictly to their matching branch (`main` + `v*.*.*` tags for `production`).
- **Dependabot Routing:** `.github/dependabot.yml` routes all npm, GitHub Actions, and Docker updates straight to **`dev`**, never `main`.
