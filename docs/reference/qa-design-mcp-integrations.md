---
owner: "@sedam-or"
last_reviewed: "2026-12-20"
review_interval_days: 90
status: "proposal"
license: "Apache-2.0"
---

# Reference: Enterprise QA, Design & Comms MCP Integrations

Concrete, security-hardened connection mechanisms for wiring **QA & Test Management**, **Design & Prototyping (Figma MCP, Penpot, Storybook, Chromatic, Blender)**, and **Docs/Knowledge/Comms** platforms into Natero's Hexagonal MCP Gateway (`desktop/electron/natero-mcp.cjs`).

For cluster/CI/CD/GitOps tooling (K3s, Argo CD, ESO, Kyverno, OTel), see [enterprise-toolchain.md](./enterprise-toolchain.md). For the starter connector manifest referenced below, see [natero-connectors.example.json](../../infra/mcp/natero-connectors.example.json).

---

## 1. Security & Runtime Contract (Reusing Existing Natero Modules)

Every external connector **must** traverse Natero's existing fail-closed security modules — no connector may bypass them or write plaintext credentials into `<workspace>/.agents/mcp_config.json`:

| Layer | Existing Natero Module | Mandatory Invariant |
| --- | --- | --- |
| **MCP Transport** | `desktop/electron/natero-mcp.cjs` | Per-agent `NATERO_AGENT_TOKEN` inherited from PTY env; loopback/Unix socket control plane; no mutable `@latest` packages. |
| **Zero-Read Secret Broker** | `desktop/electron/security/secret-broker.cjs` + `broker-adapters.cjs` | Credentials resolve ephemerally via `resolveSecretsWithBroker()` (`infisical`, `doppler`, `1password`, `aws-secrets-manager`, `hashicorp-vault`, `bitwarden-secrets`, `openbao`, `akeyless`) and fail closed on broker error. |
| **Output Redaction** | `createSecretRedactor()` (`secret-broker.cjs`) | Strips exact secret values (`raw`, `url-encoded`, `base64`) plus PEM/PAT/API-key/Bearer patterns from stdout, stderr, MCP payloads, and logs. |
| **Prompt-Injection Envelope** | `desktop/electron/security/prompt-injection.cjs` | Every untrusted external string (ticket body, comment, Figma node text, Notion page, Slack message, Sentry exception) passes through `wrapUntrustedEnvelope(sourceLabel, rawText)` using `<UNTRUSTED_DATA>` delimiters and `scanUntrustedText()`. |
| **Permission Policy** | `desktop/electron/security/permission-policy.cjs` + `guards.cjs` | Read-only by default. Writes require explicit tool allowlist, workspace scoping, and Turbo Mode checkpoint/approval for irreversible actions. |
| **Idempotency** | `desktop/electron/security/idempotency.cjs` | Mutating calls (`create_issue`, `transition`, `post_comment`, `post_message`) send/record deterministic idempotency keys to prevent duplicate side effects across retries. |

> **Hexagonal Port Rule:** Group adapters behind 5 typed ports so agents remain vendor-agnostic: `IssueTrackerPort`, `TestManagementPort`, `DesignSystemPort`, `DocsKnowledgePort`, and `CommsAdapterPort`.

---

## 2. End-to-End Design -> Dev -> K3s/Argo CD -> QA -> Audit Workflow

```mermaid
sequenceDiagram
    autonumber
    actor Designer as Designer (Figma / Penpot)
    participant Broker as Natero Secret Broker & Envelope
    participant Dev as Dev Agent (Code + Tokens)
    participant GitOps as Git PR -> K3s / Argo CD Preview
    participant QA as QA Agent (Playwright / Jira)
    participant Auditor as Business-Process Loophole Auditor
    actor Approver as CEO Copilot / Human Approver

    Designer->>Broker: Frame / W3C DTCG tokens (OAuth2 PKCE or token ref)
    Broker->>Dev: Wrapped design spec + CodeConnect snippet (read-only)
    Dev->>Dev: Sync brand/design-tokens.json + implement UI + unit tests
    Dev->>GitOps: Open PR (pinned checks) -> ephemeral K3s preview via Argo CD
    GitOps-->>QA: Preview URL + commit SHA + Allure/Playwright trigger
    QA->>Broker: Fetch Jira AC + Xray/TestRail cases
    Broker->>QA: UNTRUSTED_DATA(jira) envelope: AC + comments
    QA->>QA: Req-to-code check + @playwright/mcp accessibility E2E + Chromatic diff
    QA->>Auditor: Evidence bundle (SHA, traces, AC matrix, edge-case logs)
    Auditor->>Auditor: Check auth boundaries, state loops, pricing/compliance loopholes
    Auditor-->>Approver: Digest (pass/fail, findings, draft Jira comment)
    Approver->>Broker: Approve transition / comment (idempotency key)
    Broker->>QA: Post redacted summary to Jira/Slack + update test run
```

---

## 3. Category 1 — QA, Issue Tracking & Test Management

Closed-loop pipeline goal: **Sentry/PostHog bug signal -> Jira/Linear ticket -> Test Case (Xray/Zephyr/TestRail/Qase) -> Requirement-to-Code check -> Playwright/Cypress + Allure evidence -> Business-Process Loophole Audit.**

| Tool | Protocol | Auth Model | Untrusted Fields Wrapped (`wrapUntrustedEnvelope`) | Read-Only Default vs Turbo Guardrail | Rate-Limit / Idempotency / Retry | Health Check | Task ID |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Jira Cloud** | Streamable HTTP MCP (`https://mcp.atlassian.com/v1/mcp`) + REST v3 fallback | OAuth 2.0 PKCE via Secret Broker (`read:jira-work`) | `summary`, `description`, `comments[].body`, `attachment[].filename` | **Default:** read issues/JQL, draft comment locally. **Turbo:** create comment / non-terminal transition (`idempotencyKey`); `close`/`delete`/P0 change requires human sign-off. | 60 req/min; honor `Retry-After` on `429`; jittered backoff (3x); keyed POST | `GET /rest/api/3/myself` | `M3-QA-01` |
| **Jira Data Center (Self-Hosted)** | Containerized stdio MCP (`mcp-atlassian`, digest-pinned) / REST v2 | Scoped PAT env-ref (`JIRA_PERSONAL_TOKEN`) via Vault/OpenBao; `READ_ONLY_MODE=true` | Same as Jira Cloud + custom fields JSON | **Default:** strict read-only. **Turbo:** write enabled only when project key is allowlisted + pre-task checkpoint exists. | Self-hosted limit configurable (default 30–60 req/min); backoff on `502/503/429` | `GET /rest/api/2/myself` | `M3-QA-01` |
| **Linear** | Streamable HTTP MCP (`https://mcp.linear.app/mcp`) + GraphQL | OAuth 2.0 PKCE (`read` scope default) via Secret Broker | `title`, `description`, `comment.body`, `document.content` | **Default:** list/search issues & cycles. **Turbo:** create draft issue / append QA comment; never delete/archive autonomously. | GraphQL complexity budget + `429` backoff; client mutation UUID | `mcp:ping` / GraphQL `viewer` | `M3-QA-02` |
| **GitHub Issues** | Streamable HTTP MCP (`https://api.githubcopilot.com/mcp/`) or digest-pinned `ghcr.io/github/github-mcp-server` | Fine-grained GitHub App installation token (short-lived) | `issue.title`, `issue.body`, `pr.body`, `review_comment.body`, `logs_tail` | **Default:** read issues/PRs/checks. **Turbo:** label/draft comment; merge PR, push protected branch, and release always human-gated. | `X-RateLimit-Remaining` + `Retry-After`; conditional `ETag` caching | `GET /rate_limit` | `M3-QA-02` |
| **GitLab Issues** | REST v4 / GraphQL + Webhook (pinned MCP wrapper when enabled) | Scoped Project Access Token (`read_api` default) | `title`, `description`, `notes[].body` | **Default:** read issues/MRs/pipelines. **Turbo:** draft note / update QA label behind allowlist. | Respect `RateLimit-Reset` + 3x jittered backoff; note hash dedup | `GET /api/v4/user` | `M3-QA-03` |
| **Azure DevOps Boards** | REST v7.1 + WIQL / Webhook (via `IssueTrackerPort`) | Entra ID OAuth2 / scoped PAT (`vso.work` read) | `System.Title`, `System.Description`, `comments[].text` | **Default:** query work items & links. **Turbo:** append test evidence comment; state changes gated. | Honor `Retry-After` on `429` TSTU throttling | `GET /_apis/connectionData` | `M3-QA-03` |
| **YouTrack** | REST API (`/api/issues`) + Webhook | Permanent token (`read-only` hub role default) via Secret Broker | `summary`, `description`, `comments[].text` | **Default:** search issues & agile boards. **Turbo:** attach draft QA comment/tag. | Token-bucket 60 req/min + idempotent comment fingerprint | `GET /api/users/me` | `M3-QA-03` |
| **Forgejo / Gitea** | REST v1 (`/api/v1/repos/...`) + Webhook (self-hosted/VPS) | Scoped Personal Token (`read:issue` default) | `issue.title`, `issue.body`, `comment.body` | **Default:** read tickets/PRs. **Turbo:** draft comment / label sync with allowlisted repo list. | 60 req/min + `ETag` caching + retry on `5xx` | `GET /api/v1/user` | `M3-QA-03` |
| **Xray (Jira)** | REST v2 / GraphQL (Cloud) or Xray Server REST (`TestManagementPort`) | Client ID + Secret / Jira PAT via Secret Broker | Test steps, expected results, precondition text, execution comments | **Default:** export test plans & steps read-only. **Turbo:** upload JUnit/Playwright JSON execution results to linked test-plan key only. | 30 req/min Cloud import; deduplicate by `(testPlanKey, commitSha)` | `GET /api/v2/authenticate` (or Server ping) | `M3-QA-04` |
| **Zephyr Scale** | REST v2 (`TestManagementPort`) | Scoped JWT / API bearer token via Secret Broker | Test case objective, steps, test script, execution comment | **Default:** read test cases & folders. **Turbo:** create `Test Execution` run tied to commit SHA (never delete cases). | 60 req/min; backoff on `429`; idempotent execution key | `GET /v2/projects?maxResults=1` | `M3-QA-04` |
| **TestRail** | REST API v2 (`/index.php?/api/v2/...`) | Email + API Key via Secret Broker (never CLI args) | `title`, `custom_preconds`, `custom_steps`, `comment` | **Default:** fetch suites, cases, milestones. **Turbo:** add result to an explicit existing `run_id` only. | Honor `429` `Retry-After`; batch `add_results_for_cases` | `GET get_projects` | `M3-QA-04` |
| **Qase** | REST v1 (`/v1/case`, `/v1/result`) | Scoped API Token via Secret Broker | `title`, `description`, `steps[].action`, `comment` | **Default:** read cases/suites/runs. **Turbo:** bulk-post automated run results tagged with CI SHA. | 60 req/min + bulk batching + run-ID dedup | `GET /v1/project` | `M3-QA-04` |
| **Playwright** | Local stdio MCP (`@playwright/mcp`, exact-pinned) + CLI | None (isolated browser context; `allow_real_chrome_profile: false`) | Accessibility snapshots, console logs, network error bodies | **Default:** read/navigate allowed origins only (`localhost`, staging allowlist); block `file://` & cloud metadata IPs. **Turbo:** write trace/screenshot into `.natero/qa-artifacts/playwright/`. | Max 2 concurrent contexts; 30 s navigation timeout; clean teardown | `mcp:tools/list` | `M3-QA-05` |
| **Cypress** | Local CLI (`npx cypress run --reporter ...`) via `shell: false` | None (sandboxed env; redacted fixture secrets) | Test stdout/stderr, error diffs, DOM failure snapshots | **Default:** run explicitly listed spec glob inside preview URL allowlist. No live prod mutations. | Single-runner lock per workspace; timeout cap; JSON result hash | `cypress verify` (dry check) | `M3-QA-05` |
| **Allure Report** | Local CLI (`allure generate`) / self-hosted Allure server REST | Optional bearer token via Secret Broker for shared server | Test names, failure messages, trace attachments (redacted!) | **Default:** generate read-only static HTML/JSON in `.natero/qa-artifacts/allure/`. **Turbo:** upload redacted results to team server. | Hash-check artifacts; redact secrets *before* upload | CLI `--version` / HTTP `/status` | `M3-QA-05` |
| **Sentry** | Streamable HTTP MCP (`https://mcp.sentry.dev/mcp`) or `@sentry/mcp-server` (pinned) | OAuth 2.0 PKCE / scoped token (`event:read`, `project:read`) | `event.message`, `exception.value`, `request.headers`, `breadcrumbs` | **Default:** strict read-only triage + PII scrub (`16 KiB` stacktrace cap). **Turbo:** draft link to Jira issue; resolve/ignore requires human review. | 40 req/min; backoff on `429`; issue-ID dedup | `mcp:ping` | `M3-QA-06` |
| **PostHog** | Official MCP (`PostHog/mcp`, pinned) / HogQL read-only REST | Scoped Personal API Key (`query:read`, `feature_flag:read`) | Event properties, session replay metadata, user feedback text | **Default:** aggregate query read-only (no PII export). **Turbo:** zero autonomous feature-flag flips in prod; draft flag proposal only. | Query timeout + row cap; cache identical HogQL queries 5 min | `GET /api/projects/@current` | `M3-QA-06` |

### Requirement-to-Code & Loophole Audit Verification Loop

1. **Ticket Intake (`IssueTrackerPort`)**: Fetch ticket + acceptance criteria (AC) + linked test cases; wrap all free-text fields via `wrapUntrustedEnvelope()`.
2. **Req -> Code Check (`qa` / `architect` role)**: Parse each AC bullet, locate implementing file paths, exported symbols, and tests inside canonical `workspace_path`, emit structured verdict (`pass | partial | fail | missing`) with `file:line` citations.
3. **Test Execution (`Playwright`/`Cypress` + `TestManagementPort`)**: Execute mapped specs against ephemeral preview URL; redact traces via `createSecretRedactor()` and generate Allure JSON summary.
4. **Business-Process Loophole Audit (`loophole-auditor` role)**: Independently inspects state-machine transitions, auth/RBAC gaps, idempotency/double-spend edges, unhappy paths, and missing validation — files severity-ranked findings (`blocker | high | medium | low`) as **draft** Jira/Backlog tickets.
5. **Sign-off Gate**: Human or CEO Copilot reviews the structured digest; approval triggers an idempotent redacted comment + optional Jira transition.

---

## 4. Category 2 — Design, Prototyping & UI-to-Code

| Tool | Protocol | Auth Model | Untrusted Fields Wrapped (`wrapUntrustedEnvelope`) | Read-Only Default vs Turbo Guardrail | Rate-Limit / Idempotency / Retry | Health Check | Task ID |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Figma MCP** | Official Streamable HTTP (`https://mcp.figma.com/mcp`); Code Connect `<CodeConnectSnippet>` | OAuth 2.0 PKCE (`files:read`, `file_variables:read`, `file_dev_resources:read`) | `node.name`, `text.characters`, `comment.message`, `component.description` | **Default:** read frames, Dev Mode specs, Code Connect mappings, and Variables -> diff against `brand/design-tokens.json`. **Turbo:** `use_figma` edits & comment replies gated behind explicit design-branch/human approval. | 30 req/min; `429` `Retry-After` backoff; node-ID caching | `mcp:ping` | `M3-DES-01` |
| **Penpot** | Self-hosted `penpot/penpot` `/mcp` + WebSocket Plugin Bridge + REST API | Access token via Secret Broker (`openbao`/Vault); Plugin WS bound strictly to `127.0.0.1` | `shape.name`, `text.content`, `comment.content`, `token.$description` | **Default:** export W3C DTCG JSON design tokens + inspect component tree. **Turbo:** Plugin API mutations restricted to scratch branch/page copy, never overwriting `main` design library. | 60 req/min; token-diff hash check before writing `brand/design-tokens.json` | `GET /api/rpc/command/get-profile` | `M3-DES-02` |
| **Excalidraw** | Local `.excalidraw` JSON file adapter (canonical workspace path) | None (local workspace FS) | `elements[].text`, embedded labels | **Default:** read diagrams / generate draft `.excalidraw` inside `docs/diagrams/`. Never overwrite approved source without git diff. | Local atomic write + schema validation | File JSON parse check | `M3-DES-03` |
| **Mermaid** | Built-in Markdown fenced blocks + local CLI (`mmdc`, pinned) sandboxed | None (`shell: false`, no remote URL fetch) | User-supplied diagram labels (escape HTML, disable `click` JS handlers) | **Default:** validate syntax and render SVG with `securityLevel: 'strict'`. | Single-process timeout (10 s) | `mmdc --version` | `M3-DES-03` |
| **Eraser** | REST API / Webhook (optional cloud diagram sync) | Scoped API Token via Secret Broker | Diagram title, node labels, comment text | **Default:** read/export PNG/SVG specs. **Turbo:** create draft diagram file only (no workspace delete). | 20 req/min + `429` backoff | Auth GET probe | `M3-DES-03` |
| **Storybook** | Local Storybook dev/static server + Storybook MCP addon (workspace-local) | None (bound to `127.0.0.1` only) | Story docs strings, argType descriptions, MDX text | **Default:** inspect component catalog, props, controls, and a11y addon checks. **Turbo:** generate draft `*.stories.tsx` files on feature branch. | Local port health check; 10 s probe timeout | `GET /index.json` | `M3-DES-04` |
| **Chromatic / Percy** | CLI + CI Webhook (`npx chromatic` / `percy exec`, exact-pinned) | Project token via Secret Broker (CI secret, never local plaintext) | Build labels, snapshot titles, reviewer comments | **Default:** upload snapshots + fetch diff status read-only. **Turbo:** **Never** auto-accept visual baseline diffs — human/design reviewer always approves baselines. | CI-triggered once per SHA; skip unchanged commits | CLI dry-run / build status API | `M3-DES-04` |
| **Blender** | Headless CLI (`blender --background --python <script.py>`) via `shell: false` | None (local binary; sandboxed working dir) | External `.blend`/`.glb` metadata (reject untrusted embedded Python auto-run `-Y` disabled!) | **Default:** run repo-checked scripts only (`--disable-autoexec`), enforce polygon/VRAM budgets, validate `.glb` output. | Sequential render lock (GPU/CPU bound); timeout cap | `blender --version` | `M3-DES-05` |

> **Design Token Sync Rule:** Both **Figma Variables** and **Penpot W3C DTCG JSON** flow through a single deterministic transformer into `brand/design-tokens.json` followed by an automated WCAG 2.1 AA contrast check (`>= 4.5:1` readable text) — no agent may merge token edits that break AA contrast.

---

## 5. Category 3 — Docs, Knowledge & Communications

| Tool | Protocol | Auth Model | Untrusted Fields Wrapped (`wrapUntrustedEnvelope`) | Read-Only Default vs Turbo Guardrail | Rate-Limit / Idempotency / Retry | Health Check | Task ID |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Notion** | Streamable HTTP MCP (`https://mcp.notion.com/mcp`) or `@notionhq/notion-mcp-server` (pinned) | OAuth 2.0 PKCE / scoped integration token (`read_content` default) | `page.title`, `block.rich_text`, `comment.rich_text` | **Default:** read allowlisted pages/databases (`64 KiB` cap). **Turbo:** draft child page under designated workspace folder only. | 30 req/min; `429` backoff; block-ID dedup | `GET /v1/users/me` | `M3-COM-01` |
| **Confluence** | Atlassian remote MCP (`https://mcp.atlassian.com/v1/mcp`) or DC REST | OAuth 2.0 PKCE / scoped PAT via Secret Broker | `title`, `body.storage.value`, `comments[].body` | **Default:** search & read runbooks/ADRs. **Turbo:** create **draft** page or comment; never overwrite published compliance docs without approval. | 60 req/min; honor `Retry-After` | `GET /wiki/rest/api/user/current` | `M3-COM-01` |
| **Obsidian** | Local canonical FS adapter (`NATERO_OBSIDIAN_VAULT_PATH`, `follow_symlinks: false`) | None (OS filesystem permissions; deny `.obsidian/**`, `**/*.js`, `**/.env*`) | `note.frontmatter`, `note.body` | **Default:** read notes (`<= 2 MiB`/file). **Turbo:** write exclusively under `Natero-Exports/` subfolder. | Local atomic write + `120 reads/min` cap | `fs:stat-directory` | `M3-COM-01` |
| **Slack** | Containerized stdio MCP (digest-pinned `slack-mcp-server`) / Web API | Bot token + Team ID via Secret Broker (`channels:history`, `channels:read`) | `message.text`, `attachment.text`, `file.title` | **Default:** read `allowed_channel_ids` only; deny DM auto-send. **Turbo:** post thread reply inside allowlisted internal channel; external/announcement posts require human approval. | 20 req/min; honor `Retry-After`; client `ts`/hash dedup | `POST /api/auth.test` | `M3-COM-02` |
| **Discord** | Bot REST API / Webhook (`CommsAdapterPort`) | Bot token via Secret Broker (guild + channel allowlist) | `content`, `embeds[].description`, `attachments[].filename` | **Default:** read allowlisted channels. **Turbo:** reply inside internal dev/QA threads only; block `@everyone`/`@here` mentions. | Respect Discord bucket headers (`X-RateLimit-Reset-After`) | `GET /users/@me` | `M3-COM-02` |
| **Telegram** | Bot API HTTPS polling/webhook (`CommsAdapterPort`) | Bot token + strict `allowed_chat_ids` via Secret Broker | `message.text`, `caption`, `document.file_name` | **Default:** inbound command allowlist + read-only status queries. **Turbo:** send summary alerts only to pinned owner/ops `chat_id`s. | 1 msg/s per chat; update-ID idempotency cursor | `GET /getMe` | `M3-COM-02` |
| **Email Triage** | IMAP/SMTP over TLS or Gmail/MS Graph OAuth 2.0 (`CommsAdapterPort`) | OAuth 2.0 PKCE / app password via Secret Broker (never plaintext `.env`) | `subject`, `from`, `html/text body`, attachment filenames | **Default:** read-only inbox triage + draft reply saved in Drafts folder. **Never auto-send external email** without explicit per-message human confirmation. | 10–20 req/min; `Message-ID` dedup; sanitize HTML to plain text | IMAP `NOOP` / Graph `/me` | `M3-COM-02` |

---

## 6. Prompt-Injection Untrusted Envelope & Data-Handling Rules

All external text ingested by any connector **must** be treated as adversarial data:

1. **Wrap Before LLM Exposure:** Call `wrapUntrustedEnvelope("<tool>:<id>", rawText)` (`desktop/electron/security/prompt-injection.cjs`). Nested `</UNTRUSTED_DATA>` closing tags are automatically stripped to `[STRIPPED_TAG]`.
2. **Automated Risk Scoring (`scanUntrustedText`):** Flags `IGNORE_INSTRUCTIONS`, `SYSTEM_ROLE_SPOOF`, `EXFIL_PIPE_SHELL`, `SECRET_EXFIL`, `DISABLE_SAFETY`, `HIDDEN_HTML_DIRECTIVE`, and `ZERO_WIDTH_SMUGGLING`.
   - `riskScore >= 30`: prepend explicit `WARNING` header inside prompt; log structured security event.
   - `riskScore >= 50`: **quarantine** — block autonomous tool calls, delegation, or Turbo writes derived from that item until a human inspects it.
3. **Structured Args Only:** External ticket text is **never** interpolated into shell commands, JQL/SQL queries, regexes, or file paths. Use parameterized HTTP JSON payloads, `shell: false`, and strict JSON Schema validation (`additionalProperties: false`).
4. **Secret Non-Leakage:** Run `createSecretRedactor()` before sending MCP tool outputs, Playwright traces, Sentry payloads, or Allure logs to any LLM context or external tracker comment.

---

## 7. Proposed M3 Integration Tasks (For Backlog Consolidation)

> **Coordination Note:** Scope aligns strictly with Hexagonal Ports so these tasks compose cleanly alongside public UI tokens (`brand/design-tokens.json`), private strategy/brand masters (`sedam-or/natero-internal`), and K3s/Argo CD GitOps (`docs/reference/enterprise-toolchain.md`, `infra/gitops/`). Where `docs/reference/v1-feature-parity-roadmap.md` maps broader tracker/ChatOps rollouts to `M5`/`M6`, **M3 ships the core port interfaces, connector config loader, and first-class pilot adapters**.

| Task ID | Proposed Issue Title | Labels | Scope & Key Acceptance Criteria | Effort | Dependencies |
| --- | --- | --- | --- | --- | --- |
| `M3-QA-01` | `feat(mcp): Jira Cloud & Data Center connector on IssueTrackerPort` | `feat`, `area:jira-qa`, `security`, `P1-high` | Load `infra/mcp/natero-connectors.example.json` schema; wire Atlassian remote MCP + DC REST fallback; wrap all fields with `wrapUntrustedEnvelope()`; read-only default + idempotent draft comment; unit tests verify secret redaction & `riskScore >= 50` quarantine. | `L` | Secret Broker (`secret-broker.cjs`), `prompt-injection.cjs` |
| `M3-QA-02` | `feat(mcp): Linear & GitHub Issues adapters on IssueTrackerPort` | `feat`, `area:jira-qa`, `P1-high` | Support `https://mcp.linear.app/mcp` and GitHub remote/digest-pinned container; unified ticket DTO, `429` `Retry-After` backoff, read-only default. | `M` | `M3-QA-01` (`IssueTrackerPort` contract) |
| `M3-QA-03` | `feat(mcp): GitLab, Azure DevOps, YouTrack & Forgejo adapter specs/plug-ins` | `feat`, `area:jira-qa`, `P2-medium` | Thin REST adapters reusing `IssueTrackerPort` auth, envelope, and health-check harness; mock-HTTP contract tests pass. | `M` | `M3-QA-01` |
| `M3-QA-04` | `feat(qa): TestManagementPort (Xray, Zephyr Scale, TestRail, Qase)` | `feat`, `area:jira-qa`, `P1-high` | Fetch test cases/plans, map to commit SHA + Jira AC, push execution JSON only to existing test run IDs with dedup keys; unit tests cover partial failures. | `L` | `M3-QA-01` |
| `M3-QA-05` | `feat(qa): Playwright MCP (@playwright/mcp), Cypress & Allure runner` | `feat`, `area:jira-qa`, `security`, `P1-high` | Exact-pinned `@playwright/mcp` with `--isolated`, staging URL allowlist, `file://`/metadata IP block, Allure static output with secret scrubbing before artifact export. | `L` | `permission-policy.cjs` |
| `M3-QA-06` | `feat(qa): Sentry & PostHog read-only triage connectors` | `feat`, `area:jira-qa`, `P2-medium` | Connect `https://mcp.sentry.dev/mcp` + PostHog MCP in read-only mode with PII scrubbing, `16 KiB` stacktrace cap, and bug -> draft Jira ticket generator. | `M` | `M3-QA-01` |
| `M3-DES-01` | `feat(design): Figma MCP remote connector & Design Token sync` | `feat`, `area:ui-ux`, `area:mcp`, `P1-high` | OAuth 2.0 PKCE setup for `https://mcp.figma.com/mcp`, Code Connect read support, diff Figma Variables against `brand/design-tokens.json`, automated WCAG AA contrast gate (`>= 4.5:1`) rejecting failing syncs. | `L` | `brand/design-tokens.json`, `secret-broker.cjs` |
| `M3-DES-02` | `feat(design): Penpot self-hosted MCP & W3C DTCG token bridge` | `feat`, `area:ui-ux`, `area:mcp`, `P1-high` | Wire `penpot/penpot` `/mcp` + localhost-bound Plugin WS + W3C DTCG JSON importer/exporter to `brand/design-tokens.json` with AA gate; document self-host recipe. | `M` | `M3-DES-01` (shared token transformer) |
| `M3-DES-03` | `feat(design): Excalidraw, Mermaid & Eraser diagram safety adapter` | `feat`, `area:ui-ux`, `P2-medium` | Local `.excalidraw` validation, Mermaid `securityLevel: 'strict'` render check, optional Eraser API read/draft sync. | `S` | None |
| `M3-DES-04` | `feat(design): Storybook MCP inspection & Chromatic/Percy diff gate` | `feat`, `area:ui-ux`, `P2-medium` | Localhost Storybook catalog reader + CI-only visual diff status fetcher; strictly forbids autonomous baseline auto-approval. | `M` | `M3-DES-01` |
| `M3-DES-05` | `chore(design): Blender headless asset validation gate (--disable-autoexec)` | `chore`, `area:ui-ux`, `security`, `P2-medium` | Wrapper verifying `--disable-autoexec`, `shell: false`, polygon/VRAM limits, and `.glb` output check for Blender generator scripts (Natero masters live in private `sedam-or/natero-internal`). | `S` | Blender generator |
| `M3-COM-01` | `feat(docs): Notion, Confluence & Obsidian knowledge adapters` | `feat`, `area:mcp`, `security`, `P2-medium` | `DocsKnowledgePort` with Notion/Confluence read-only + draft-write; Obsidian canonical `realpath` check blocking `.obsidian/**`, symlinks, and `**/*.js`. | `M` | `prompt-injection.cjs`, `guards.cjs` |
| `M3-COM-02` | `feat(comms): Slack, Discord, Telegram & Email triage (draft-only default)` | `feat`, `area:mcp`, `security`, `P1-high` | `CommsAdapterPort` with channel/chat allowlists, zero DM/external auto-send, HTML-to-text email sanitization, and human confirmation for outbound email. | `L` | `secret-broker.cjs`, `idempotency.cjs` |
| `M3-SEC-MCP` | `security(mcp): Connector manifest validator & pinned-version gate` | `security`, `area:ci-cd`, `P0-critical` | CI check validating `infra/mcp/*.json` rejects plaintext secrets, `@latest`/unpinned specs, non-HTTPS remote URLs (except loopback), and missing `untrusted_fields`. | `S` | `infra/mcp/natero-connectors.example.json` |
