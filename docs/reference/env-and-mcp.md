# 📖 Reference: Environment Variables, `natero-ctl` & MCP

Exact runtime contract injected into every agent terminal spawned by **Natero**.

**Navigation:** [Docs Home](../index.md) · [← Linux & Windows Guide](../guides/platform-linux-windows.md) · **Next:** [Troubleshooting →](../troubleshooting.md)

## 1. Protected Environment Variables

User-supplied `env_vars` can **never** override protected runtime keys. Natero strips unsafe loader keys and applies protected variables last.

### Runtime Keys Injected by Natero

| Variable | Description |
| --- | --- |
| `NATERO_CTL_SOCKET` | Private local IPC socket path (Unix Domain Socket on Linux, Named Pipe `\\.\pipe\natero-*` on Windows) |
| `NATERO_CTL_URL` | Optional loopback-only HTTP fallback (`127.0.0.1` / `localhost` / `::1`) |
| `NATERO_AGENT_TOKEN` | Ephemeral per-session Bearer token (**never** written into workspace `.agents/mcp_config.json`) |
| `NATERO_ROOM_ID` / `NATERO_ROOM_NAME` | Active project identifier and display name |
| `NATERO_AGENT_ID` / `NATERO_AGENT_NAME` / `NATERO_AGENT_ROLE` | Active agent identity metadata |
| `NATERO_MEMORY_MODE` | `read-write` or `read-only` |
| `NATERO_SYSTEM_PROMPT` / `NATERO_SYSTEM_PROMPT_FILE` | Composed role prompt and file path for long prompts |
| `NATERO_CAPABILITIES` | Comma-separated capability grants |
| `NATERO_NODE_BIN` | Node.js runtime path used by `natero-ctl.cmd` on Windows |

### Blocked Override Keys

- Dynamic loader & interpreter variables: `LD_*`, `DYLD_*`, `NODE_OPTIONS`, `PYTHON*`, `ELECTRON_*`
- Natero & legacy prefixes: `NATERO_*` (plus legacy compatibility prefixes stripped automatically)
- System identity paths: `PATH`, `HOME`

## 2. `natero-ctl` CLI Reference

Pre-wired in `PATH` inside every Natero terminal (`natero-ctl` on Linux, `natero-ctl.cmd` on Windows — zero Python required on Windows).

```bash
# Agents
natero-ctl agents list
natero-ctl agents launch <agent> [--prompt "..."] [--restart] [--fresh]
natero-ctl agents delegate <agent> "<composed prompt>"
natero-ctl agents send <agent> "<message>"
natero-ctl agents output <agent> [--lines 80]
natero-ctl agents stop <agent>

# Memory
natero-ctl memory list
natero-ctl memory save --key "<key>" --content "<value>"

# Tasks (Kanban Backlog)
natero-ctl tasks list
natero-ctl tasks add --title "<title>" --description "<details>"

# Agent Mail
natero-ctl mail list
natero-ctl mail send --to "<agent>" --subject "<subject>" --body "<body>"
```

Every mutating call (`POST`, `PATCH`, `PUT`, `DELETE`) attaches an `Idempotency-Key` header. On Windows Named Pipes, `natero-ctl.cmd` retries `ERROR_PIPE_BUSY` with exponential backoff and uses bounded `Content-Length` framing.

## 3. Native `natero` MCP Server Tools (Scoped via `NATERO_ALLOWED_TOOLS`)

Every compatible CLI receives the local `natero` MCP server automatically. When `.natero/agents.json` defines per-agent `allowedNateroTools`, Natero injects `NATERO_ALLOWED_TOOLS` to filter `tools/list` and fail-closed (`TOOL_DENIED_BY_SCOPE`) on unauthorized `tools/call` attempts:

| Tool | Purpose |
| --- | --- |
| `agents_list` | List sibling agents, roles, providers, and live statuses |
| `agents_delegate` | Wake an idle or running sibling agent and execute a composed prompt immediately |
| `agents_send` | Send a follow-up prompt to a running agent |
| `agents_output` | Read recent terminal output lines from a sibling agent |
| `agents_create` / `agents_update` / `agents_stop` | Manage project agents and least-privilege scopes dynamically |
| `memory_list` / `memory_save` | Read and persist shared or per-agent memory |
| `tasks_list` / `tasks_add` / `tasks_move` | Inspect and update specific project Kanban tickets |
| `tasks_handoff` | Execute a bounded structured handoff (`max_cycles`, anti-circular check, 64 KiB diff cap, residual risks, test instructions) |
| `worktree_status` | Inspect active per-task Git worktrees, branches, dirty counts, and 24h TTL leases |
| `milestone_decompose` | Propose concrete atomic Backlog tasks for a Macro Milestone (requires Boss approval before seeding) |
| `report_publish` | Publish a concise Major-Only CEO Executive Report mirrored to `.natero/reports/<id>.md` |
| `mail_send` / `mail_list` | Send and read structured Agent Mail messages with prompt-injection risk scoring |
| `blueprint_preview` / `blueprint_propose` | Validate and push read-only Setup Architect proposals straight to the Proposal Review Gate |
| `qa_run` | Run allowlisted local verification (`node-test`, `tsc`, `playwright`) and emit SHA-256 Evidence JSON |
| `ci_status` / `ci_logs` | Read-only GitHub Actions / Argo CD status checks and prompt-injection wrapped failed CI logs |
| `security_scan` | Run allowlisted read-only DevSecOps scanners (`gitleaks`, `semgrep`, `trivy`) |
| `integration_status` | Read the 6-state Enterprise App Integrations health map and active zero-read secret brokers |

## 4. Security Defaults

- `BrowserWindow` runs with `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, and `webSecurity: true`.
- Process spawning uses parameterized arguments (`shell: false`) across desktop and IPC helpers.
- `state.json` writes are atomic (`tmp` + `fsync` + rename + rolling `.bak` backups); corrupted JSON locks automatic writes instead of overwriting data.
- External URLs only open safe schemes (`https:` / `http:`); non-loopback `NATERO_CTL_URL` targets are rejected fail-closed.

---

**Navigation:** [Docs Home](../index.md) · [← Linux & Windows Guide](../guides/platform-linux-windows.md) · **Next:** [Troubleshooting →](../troubleshooting.md)
