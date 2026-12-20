# 🧩 Natero Community Templates

Welcome to the community starter template library (**Apache-2.0**)! Every template defines a ready-to-use multi-agent workspace roster and matching Virtual Office desk props.

## 🚀 Available Templates (12)

| # | ID | Category | Focus |
| --- | --- | --- | --- |
| 1 | `01-fullstack-pod.json` | `engineering` | End-to-end feature shipping squad |
| 2 | `02-security-red-team.json` | `security` | Threat modeling, AppSec & pentest review |
| 3 | `03-qa-automation-lab.json` | `qa` | Playwright, regression & coverage verification |
| 4 | `04-startup-ceo-board.json` | `product` | Single CEO Copilot with Dev & Growth wings |
| 5 | `05-incident-sre-warroom.json` | `operations` | On-call triage, rollback & postmortem team |
| 6 | `06-mobile-capacitor-crew.json` | `engineering` | Responsive web + Android APK/AAB squad |
| 7 | `07-growth-seo-studio.json` | `growth` | SEO, GEO, copywriting & conversion experiments |
| 8 | `08-docs-diataxis-team.json` | `product` | Tutorials, guides, reference & link QA |
| 9 | `09-api-contract-guild.json` | `engineering` | OpenAPI design, backend & contract tests |
| 10 | `10-data-pipeline-ops.json` | `operations` | ETL, SQL read-only audit & observability |
| 11 | `11-oss-maintainer-desk.json` | `product` | Issue triage, PR review & release curation |
| 12 | `12-design-system-studio.json` | `engineering` | Accessibility, tokens & UI polish crew |

## 🛠️ Contributing a Template (`good first issue`)

1. Copy any existing JSON file in `templates/` to a new kebab-case filename.
2. Validate against [schema.json](./schema.json) — include at least 2 agents (1 with `"coordinator": true`).
3. Run the automated check:

   ```bash
   cd desktop && node --test tests/m7-ga-acceptance.test.cjs
   ```

4. Open a Pull Request targeting **`dev`** with a Conventional Commit title (e.g., `docs(templates): add rust-cli-squad template`).

See also: [Documentation Index](../docs/index.md) · [Contributing](../CONTRIBUTING.md)
