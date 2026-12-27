# Shared Context and Persistence

How agents and divisions share memory, tickets, backlog and milestones, and what remains after a restart or a crash.

**Navigation:** [Docs Home](../index.md) · [Multi-Agent Workflows](./multi-agent-workflows.md) · [CLI and MCP Reference](../reference/env-and-mcp.md)

## One source of truth

Every project lives in one local file, `state.json`. The window and the agents write to it through the same store. Agents never edit it directly. They use the `natero` MCP tools or `natero-ctl`.

```mermaid
flowchart LR
  A["Agent in engineering"] -- "tasks_update, tasks_move" --> S[("Project data")]
  U["You, in the window"] -- "approve, edit, answer" --> S
  S -- "activity entry for those concerned" --> B["Agent in growth"]
  S -- "brief at start, context_get" --> B
  A -- "memory_save" --> P["Proposed memory"]
  P -- "you approve" --> S
```

## What is stored, and who reads it

| Information | Lives until | Who reads it | Who changes it |
| --- | --- | --- | --- |
| Project memory | You delete it | Every agent that may read memory | An agent proposes, you approve |
| Division memory | You delete it | That division and the coordinator | An agent of the division proposes, you approve |
| Private memory | You delete it | That agent and the coordinator | The agent proposes, you approve |
| Milestones | You delete them | Everyone, as a short summary | The coordinator proposes tasks, you approve |
| Tickets and backlog | You delete them | Everyone, through `tasks_list` | Owner, division head, coordinator and you |
| Ticket notes | The latest 40 per ticket | Whoever works on the ticket or waits for it | Every agent |
| Activity | The latest 200 entries per project | The agents each entry concerns | Natero |
| Run log | The ticket is finished or dismissed | Natero, to continue interrupted work | Natero |

A memory with the same key and the same readers replaces the earlier one after your approval, so outdated and current versions do not stand side by side.

## How news reaches the right agent

Natero compares every saved version with the one before it and writes a short activity entry for each relevant change.

| Change | Who hears about it |
| --- | --- |
| A ticket is assigned, blocked or answered | Its owner, the division head and the coordinator |
| A ticket moves or gets a note | The same, plus the owners of tickets that wait for it |
| The last dependency of a ticket is done | Its owner and division. A running owner is told in its terminal at once. If the owner is not running, a running coordinator is told instead |
| A milestone is added or changes status | Everyone |
| A memory is approved or edited | Its readers |
| Mail arrives | The recipient and the coordinator |

Agents do not hear about their own actions, and each entry is reported once per agent. Natero remembers per agent how far it has read, also after a restart.

## The brief

At every start, and whenever an agent calls `context_get`, Natero builds a brief from current data:

1. The ticket: goal, criteria, results of the tickets it builds on, tickets that wait for it, last handoff and notes.
2. Open milestones with progress.
3. The agent's other tickets, and open work in its division. The coordinator gets a summary of every division instead.
4. News since the agent last looked.

The brief is limited to about 7,000 characters, and each memory section in the start prompt to 24,000. What does not fit is named, so the agent can look it up. Delegated work, handoffs and continued tickets carry the ticket part in the prompt itself.

## Rules that Natero enforces

- A ticket cannot start while a ticket it depends on is open. Loops and unknown tickets are refused.
- A ticket cannot be finished while acceptance criteria are open.
- Another division can leave a note on a ticket, but cannot move, block or reassign it.
- An agent can ask you a question on a ticket. Only you can answer it, and the answer goes to the agent.
- Notes that try to give other agents hidden instructions are refused.
- The tool list of an agent also holds for `natero-ctl`, so an agent cannot promote itself or delegate without that right.
- These rules apply to agents. You can move any ticket on the board.

## After a crash

Each save is written to a temporary file, flushed and then renamed, and the last three versions are kept as backups. If a run is cut off, Natero shows the ticket as interrupted. When you continue it, the agent gets the list of finished actions and the current ticket. Repeating a finished Natero action returns the earlier result instead of doing it again.

## Limits

- The [Knowledge Vault](./knowledge-vault.md) is a folder of plain files in your project. An agent with file access can open them, private notes included. The rules above cover the Natero tools, not the file system. Do not store secrets in memory.
- Agents with a minimal system prompt start without a brief. They can still call `context_get`.
- An agent with a custom tool list only gets the tools on that list. Add `context_get` and `tasks_update` in Studio if it should take part.
- Natero does not start an idle agent just because its ticket became ready.
