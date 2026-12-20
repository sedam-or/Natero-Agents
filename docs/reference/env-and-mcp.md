---
owner: "@sedam-or"
last_reviewed: "2026-12-20"
review_interval_days: 90
---

# Reference: Environment Variables & MCP Tools

Exact runtime contracts for Natero's local control layer and MCP integration.

## Runtime Environment Variables

Natero injects protected variables into each agent PTY **after** applying user `env_vars`. User overrides matching the denylist are rejected.

| Variable | Scope | Description |
| --- | --- | --- |
| `NATERO_AGENT_TOKEN` | Per-agent PTY | Ephemeral scoped token verified via `crypto.timingSafeEqual`. Never written into `<cwd>/.agents/mcp_config.json`. |
| `NATERO_PROJECT_ID` | Per-agent PTY | Active project identifier. |
| `NATERO_ROOM_ID` / `NATERO_WORKSPACE_ID` | Per-agent PTY | Active workspace/room identifier for ACL scoping. |
| `NATERO_AGENT_ID` | Per-agent PTY | Calling agent UUID. |
| `NATERO_CTL_URL` | Per-agent PTY | Local loopback/socket control endpoint. |
| `NATERO_HEADLESS_CTL_TEST` | CI / test only | Set to `1` to enable headless control-server smoke testing. |
| `XDG_DATA_HOME` | Linux host | Overrides base path for `$XDG_DATA_HOME/natero/state.json`. |

### Blocked `env_vars` Denylist

The following keys and prefixes are stripped from custom user `env_vars`:

- `LD_*`, `DYLD_*`
- `NODE_OPTIONS`, `PYTHON*`, `ELECTRON_*`
- `NATERO_*`, `MELVIRO_*`, `AGENTSROOM_*`
- `PATH`, `HOME`

## Local Control & MCP Guardrails

| Setting | Default | Notes |
| --- | --- | --- |
| HTTP `Host` allowlist | `127.0.0.1:<port>`, `localhost:<port>` | Rejects DNS-rebinding hosts. |
| Request body cap | `1 MiB` | Returns `413 Payload Too Large` above cap. |
| Invalid `roomId` | `404 Not Found` | Never falls back to `rooms[0]`. |
| Daily delegation cap | `500 / day` | Warning at `80%`; blocks excess dispatches. |
| File import cap | `5 MiB` | Enforced on text imports. |
| `state.json` durability | Atomic + 3 `.bak` copies | Temp file → `fsync` → rename → dir `fsync`. |

## Core MCP Tool Surface

| Tool | Purpose |
| --- | --- |
| `agents_list` | List agents registered in the caller's scoped workspace. |
| `agents_delegate` | Dispatch a prompt/task to a target agent (subject to daily cap & checkpoint). |
| `agents_send` | Send follow-up input to a running agent session. |
| `agents_output` | Read bounded recent terminal output from a peer agent. |
| `memory_read` / `memory_save` | Read or persist scoped agent/shared workspace memory notes. |
| `tasks_list` / `tasks_update` | Inspect or update workspace backlog cards. |
| `mail_send` / `mail_list` | Exchange structured inter-agent messages. |
