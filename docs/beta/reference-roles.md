# Roles and permissions

What an agent may ask Natero to do depends on its role. The lead coordinates. A worker does tickets. A read-only reviewer cannot change code. A project can also give one agent its own list.

Generated from the source at tag `v3.0.0-beta.1`.

| Tool | Coordinator | Worker (may edit) | Read-only reviewer |
| --- | --- | --- | --- |
| `agents_create` | yes | - | - |
| `agents_delegate` | yes | - | - |
| `agents_list` | yes | yes | yes |
| `agents_output` | yes | - | - |
| `agents_send` | yes | - | - |
| `agents_stop` | yes | - | - |
| `agents_update` | yes | - | - |
| `blueprint_preview` | yes | - | yes |
| `blueprint_propose` | yes | - | - |
| `ci_logs` | yes | - | yes |
| `ci_status` | yes | yes | yes |
| `connections_call` | yes | yes | yes |
| `connections_find` | yes | yes | yes |
| `context_get` | yes | yes | yes |
| `failover_status` | yes | yes | yes |
| `integration_status` | yes | yes | yes |
| `knowledge_read` | yes | yes | yes |
| `knowledge_search` | yes | yes | yes |
| `mail_list` | yes | yes | yes |
| `mail_send` | yes | yes | yes |
| `memory_list` | yes | yes | yes |
| `memory_save` | yes | yes | - |
| `metrics_query` | yes | yes | yes |
| `metrics_record` | yes | yes | yes |
| `milestone_decompose` | yes | - | - |
| `milestones_create` | yes | - | - |
| `milestones_list` | yes | yes | yes |
| `milestones_transition` | yes | - | - |
| `natero_doctor` | yes | - | - |
| `natero_fix_tool` | yes | - | - |
| `natero_setup_guide` | yes | - | - |
| `page_render` | yes | yes | yes |
| `preview_list` | yes | yes | yes |
| `qa_run` | yes | yes | - |
| `report_publish` | yes | - | - |
| `reports_list` | yes | yes | yes |
| `security_scan` | yes | - | yes |
| `tasks_add` | yes | - | - |
| `tasks_check` | yes | yes | yes |
| `tasks_handoff` | yes | yes | yes |
| `tasks_list` | yes | yes | yes |
| `tasks_move` | yes | yes | - |
| `tasks_return` | yes | yes | yes |
| `tasks_update` | yes | yes | yes |
| `tools_authorize` | yes | yes | - |
| `tools_list` | yes | yes | yes |
| `worktree_status` | yes | yes | yes |

On top of this, [division limits](reference-divisions.md) apply: a business agent cannot hand over or merge code, and a technical agent cannot use advertising tools.
