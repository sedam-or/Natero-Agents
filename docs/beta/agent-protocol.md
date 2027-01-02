# How an agent is started

This page is for people who want to know exactly what Natero does to their tools and folders.

## Steps

1. Natero picks the folder: the worktree of the agent's ticket, or the project folder.
2. It writes the MCP setup for that tool (table below).
3. It builds the start instructions: who the agent is, its role and limits, the team, and a briefing on the ticket.
4. It starts the tool in a pseudo-terminal with the variables for the control socket and a fresh session token. The token is not written into project files or command arguments.
5. The tool starts the `natero` MCP server, which forwards each call to the [agent API](reference-api.md).
6. Natero watches the terminal and remembers the tool's session so that it can be resumed.

## MCP setup per tool

| Tool | What Natero writes or runs | Where |
| --- | --- | --- |
| Antigravity | `mcp_config.json` and the guard hook `hooks.json` | `.agents/` in the working folder, excluded from Git |
| Claude Code | a config file passed with `--mcp-config` | Natero's runtime folder |
| Codex | `-c` settings on the command line that forward the variables | nowhere |
| CommandCode | registers the server with CommandCode for the folder | `~/.commandcode/` |
| OpenCode, Kilo | a config file named by `OPENCODE_CONFIG` or `KILO_CONFIG` | Natero's runtime folder |
| Others | no MCP setup; the agent can use `natero-ctl` | - |

## Start options per tool

"Asks first" is the default for new agents. "No limits" is the switch in Studio. Read-only agents always ask.

| Tool | Asks first | No limits | Resume |
| --- | --- | --- | --- |
| Antigravity | `--settings` allowing only calls to Natero | `--dangerously-skip-permissions` | `--conversation <id>` |
| Claude Code | `--allowedTools=mcp__natero` | `--dangerously-skip-permissions` | `--resume <id>` |
| Codex | the tool's own settings | the tool's own settings | `resume <id>` |
| CommandCode | `--permission-mode accept-edits` (file edits pass, commands ask); read-only: `plan` | same | `--session <id>` |
| Kilo | the tool's own settings | `--auto` | `--session <id>` |
| Freebuff | the tool's own settings | `--trust-agents` | `--continue` |
| OpenCode | the tool's own settings | same | `--session <id>` |

A model and a reasoning effort chosen in Studio are passed with the flag of that tool. A custom command in Studio replaces all of the above except your extra flags.

## The guard for Antigravity

Before each tool use, Antigravity runs Natero's hook. It can refuse or ask when a file looks like a secret (`.env`, keys, certificates, credentials), refuse changes by a read-only agent, and refuse changes to `.git/hooks` and `.git/config`.

## What lands in your project

| Path | What | In Git? |
| --- | --- | --- |
| `.natero/vault/` | project knowledge | excluded |
| `.natero/memory/`, `prompts/`, `files/`, `reports/` | memory, start instructions, attachments, reports | excluded |
| `.worktrees/` | one folder per ticket | excluded |
| `.agents/` | MCP setup and hook for Antigravity | those two files excluded |

Natero adds the exclusions to `.git/info/exclude`, which stays on your computer.
