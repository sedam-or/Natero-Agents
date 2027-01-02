# Architecture

Natero is an Electron application (Electron 45.8.3, React 19, TypeScript in the window, CommonJS in the main process). It has no server of its own and no account.

```mermaid
flowchart LR
  W[Window<br/>React, sandboxed] -- named channels --> M[Main process]
  M --> DB[(state.db<br/>SQLite)]
  M --> T[Terminals<br/>one per agent]
  T --> C[AI command-line tool]
  C -- natero MCP server / natero-ctl --> S[Control server<br/>local socket or pipe]
  S --> M
  C --> WT[Worktree of the ticket]
  M --> G[Connection gateway] --> E[Services you connected]
  C --> P[The tool's own provider]
```

## Parts

| Part | Where | Job |
| --- | --- | --- |
| Window | `desktop/src` | Shows state and sends requests. No Node access. |
| Preload | `electron/preload.cjs` | The only bridge to the window. |
| Main process | `electron/main.cjs` | Channels, control server, launching, approvals. |
| State | `electron/state` | Database, three-way merge, backups and recovery. |
| Orchestration | `electron/orchestration` | Tickets, handoffs, worktrees, runs, messages, divisions and checks. |
| Terminals | `electron/pty` | Linux uses a Python helper, Windows uses ConPTY through node-pty. |
| Agent tools | `electron/natero-mcp.cjs`, `natero-ctl.cjs` | How agents talk to Natero. |
| Connections | `electron/integrations` | Gateway to outside MCP servers, sign-in, secrets. |
| Safety | `electron/security` | Guards, approvals, path rules, scanning of outside text. |
| Files and reports | `electron/files`, `reports`, `preview`, `knowledge` | Attachments, PDF, page and video rendering, vault. |

## One saved change

The window sends its copy of the project with the version it started from. The main process merges it field by field with what is stored, writes the result in one database transaction, and returns the merged state.

## One agent call

The agent's CLI starts the `natero` MCP server. Each call goes over a Unix socket (mode 0600, in a 0700 folder) or a Windows named pipe, with a token for that agent's session. The main process checks the token and the agent's role before it acts.

Every source file is listed in [Source files](reference-modules.md).
