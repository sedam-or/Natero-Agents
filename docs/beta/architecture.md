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

## Processes while you work

```text
Natero (main process)
 |-- window (renderer, sandboxed)
 |-- control server on a socket or named pipe
 |-- file servers on 127.0.0.1 for previews
 |-- terminal 1 -> AI tool -> natero MCP server (node)
 |-- terminal 2 -> AI tool -> natero MCP server (node)
 `-- connection gateway -> local MCP servers (processes) and remote ones (HTTPS)
```

**Stop all** ends each terminal together with every program it started.

## Start-up

1. Resolve the data folder and open the database; move 2.3.0 data over once.
2. Start the control server.
3. Open the window and load the project state.
4. List runs that were interrupted. Nothing is repeated on its own.

## One saved change

```text
window: my copy + the version it started from
   -> main: compare base, stored and new, field by field
   -> one database transaction
   -> window: merged state, and a message if a field was already changed
```

## One agent call

```text
AI tool -> natero MCP server -> socket + session token -> main
main: token valid?  role has the tool?  division allows it?  approval needed?
main -> change state -> answer
```

The socket has mode 0600 in a folder of mode 0700. Every source file is listed in [Source files](reference-modules.md).
