# Configuring agents

Open **Agents → Setup** (Studio) and choose an agent.

| Setting | Meaning |
| --- | --- |
| Agent name, role, group, colour | How the agent appears. The role also decides its division. |
| Coordinator | This agent is the lead. |
| Working style | How strictly it follows its steps. |
| AI tool, model, reasoning effort | Which CLI and model it runs on. |
| Custom CLI executable, extra flags | Replace the program, or add options. |
| Environment variables | `KEY=VALUE` per line, given to this agent only. |
| Local router address | An OmniRoute or 9Router address for tools that can use one. |
| Backup CLIs, in order | What **Switch CLI** offers when quota runs out. |
| Wing, access mode | Which part of the company it belongs to, and whether it may change files. |
| Allowed and denied paths, guardrail rules | What the agent is told it may touch. See the note below. |
| Allowed MCP servers | Which servers are written into its setup. |
| Workflow file | A written procedure for the role. |
| Memory: mode, always memorize, notes | What it reads and may propose. |
| Skills, toolkits, connections | Labels given to the agent in its instructions. |
| No limits | Removes the caps and, for some tools, the permission questions. |
| Concurrent tasks, context, memory notes, scrollback, auto-pause | Numeric caps, used when **No limits** is off. |

**Note on paths and rules.** These are part of the instructions. They are enforced by a program only where this documentation says so: the Antigravity guard, the division limits and the role permissions.

Environment variables are stored with the project data. Do not put secrets there if you can avoid it.
