# Command line and variables

## natero-ctl

Agents that cannot use MCP call `natero-ctl`. It needs the socket and token that Natero gives a running agent, so it is not a tool for your own shell.

```text
natero-ctl tool list
natero-ctl tool <name> '<json>'        any MCP tool by name
natero-ctl agents list | launch <agent> [--prompt ...] [--restart] [--fresh]
natero-ctl agents delegate <agent> <prompt> | send <agent> <message>
natero-ctl agents output <agent> [--lines N] | stop <agent>
natero-ctl context [--ticket ...]
natero-ctl memory list | save
natero-ctl tasks list | add | note | move
natero-ctl mail list | send
natero-ctl milestones list | create | transition
natero-ctl reports list | publish
natero-ctl tools list | probe <id>
natero-ctl preview list
natero-ctl knowledge read <name> | search <query> [--limit N]
natero-ctl insights [summary] [--days N]
natero-ctl sdlc status
natero-ctl failover status
natero-ctl doctor | guide [topic] | fix <id>
```

`milestones approve` exists, and is refused for agents: only you approve.

## Variables you may set

| Variable | Meaning |
| --- | --- |
| `NATERO_DATA_DIR` | Use this data folder. |

## Variables Natero gives to agents

These are set by Natero. Do not set them yourself.

`NATERO_AGENT_ID`, `NATERO_AGENT_NAME`, `NATERO_AGENT_ROLE`, `NATERO_AGENT_TOKEN`, `NATERO_ALLOWED_TOOLS`, `NATERO_ARCHITECT_MODE`, `NATERO_CAPABILITIES`, `NATERO_CLI_PROFILE`, `NATERO_CTL_SOCKET`, `NATERO_CTL_URL`, `NATERO_DATA_TIER`, `NATERO_DENIED_PATHS`, `NATERO_FIREWALL_MODE`, `NATERO_HEADLESS_CTL_TEST`, `NATERO_MEMORY_MODE`, `NATERO_NODE_BIN`, `NATERO_READ_ONLY`, `NATERO_ROOM_ID`, `NATERO_ROOM_NAME`, `NATERO_RULES`, `NATERO_SYSTEM_PROMPT`, `NATERO_SYSTEM_PROMPT_FILE`, `NATERO_TOOLS`, `NATERO_TOOLS_SET`, `NATERO_UNLIMITED`, `NATERO_UNTRUSTED_DATA`, `NATERO_WORKSPACE`
