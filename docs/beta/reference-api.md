# Agent API

The MCP server and `natero-ctl` both talk to this HTTP API. It is served on a Unix socket or a Windows named pipe, not on a network port. Paths are below `/api/rooms/<project id>`, and each request carries the token of the agent's session in the `Authorization` header.

"Needs tool" names the permission an agent must have. "Once only" marks actions that are recorded so that a resumed agent does not repeat them.

Generated from the source at tag `v3.0.0-beta.1`.

## mcp

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| POST | `/mcp/hello` | - | - |

## agents

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| GET | `/agents` | - | - |
| POST | `/agents` | `agents_create` | yes |
| POST | `/agents/launch` | `agents_delegate` | - |
| POST | `/agents/delegate` | `agents_delegate` | yes |
| POST | `/agents/send` | `agents_send` | yes |
| POST | `/agents/output` | `agents_output` | - |
| POST | `/agents/stop` | `agents_stop` | - |

## blueprint

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| POST | `/blueprint/preview` | `blueprint_preview` | - |
| POST | `/blueprint/propose` | `blueprint_propose` | - |

## context

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| GET | `/context` | - | - |

## memory

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| GET | `/memory` | - | - |
| POST | `/memory` | `memory_save` | yes |
| POST | `/memory/sync` | - | - |

## tasks

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| GET | `/tasks` | - | - |
| POST | `/tasks` | `tasks_add` | yes |
| POST | `/tasks/move` | `tasks_move` | yes |
| POST | `/tasks/update` | `tasks_update` | yes |
| POST | `/tasks/handoff` | `tasks_handoff` | yes |

## worktrees

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| GET | `/worktrees` | - | - |

## milestones

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| GET | `/milestones` | - | - |
| POST | `/milestones` | `milestones_create` | yes |
| POST | `/milestones/approve` | - | - |
| POST | `/milestones/transition` | `milestones_transition` | - |
| POST | `/milestones/decompose` | `milestone_decompose` | yes |

## reports

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| GET | `/reports` | - | - |
| POST | `/reports` | `report_publish` | yes |

## tools

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| GET | `/tools` | - | - |
| POST | `/tools/probe` | `tools_authorize` | - |
| POST | `/tools/authorize` | `tools_authorize` | - |

## render

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| POST | `/render` | `page_render` | - |

## gateway

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| GET | `/gateway/tools` | - | - |
| POST | `/gateway/call` | `connections_call` | - |

## preview

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| GET | `/preview` | - | - |

## firewall

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| POST | `/firewall/check` | - | - |

## failover

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| GET | `/failover/status` | - | - |

## insights

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| GET | `/insights` | - | - |
| POST | `/insights/record` | `metrics_record` | - |

## sdlc

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| GET | `/sdlc` | - | - |

## knowledge

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| POST | `/knowledge/search` | `knowledge_search` | - |
| GET | `/knowledge/read` | - | - |

## doctor

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| GET | `/doctor` | - | - |

## guide

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| GET | `/guide` | - | - |

## fix

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| POST | `/fix` | `natero_fix_tool` | - |

## qa

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| POST | `/qa/run` | `qa_run` | - |

## ci

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| POST | `/ci/status` | `ci_status` | - |
| POST | `/ci/logs` | `ci_logs` | - |

## security

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| POST | `/security/scan` | `security_scan` | - |

## integrations

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| GET | `/integrations/status` | - | - |

## mail

| Method | Path | Needs tool | Once only |
| --- | --- | --- | --- |
| GET | `/mail` | - | - |
| POST | `/mail` | `mail_send` | yes |
