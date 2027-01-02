# Agents, terminals and worktrees

## Starting an agent

Natero starts the real command-line tool in its own terminal, with your account. It passes the role prompt, the project briefing, the `natero` MCP server and, where the tool supports it, the previous session. The [list of tools](reference-clis.md) shows what Natero knows about each.

## Asking before acting

New agents keep the permission prompts of their tool. **No limits** in Studio removes numeric caps and, except for read-only agents, lets Antigravity, Claude Code, Kilo and Aider run commands and edit files without asking. CommandCode keeps asking for commands outside its allow list. Treat that switch as giving the agent your own rights.

## Worktrees

A ticket is worked on in `.worktrees/<ticket>` on the branch `natero/<ticket>/<agent>`. `.worktrees/` is added to `.git/info/exclude`. A worktree expires after 24 hours: it is removed only when it is clean and merged. Uncommitted work is never deleted, and unmerged branches are never force-deleted. When a ticket is finished, its agent goes back to the project folder for new work.

## Quota

When a tool reports that its quota is used up, the agent is shown as out of quota. You can move the work to another tool; the ticket, the context and the files stay.

## Shared context

Each agent gets a short briefing: the ticket, what it depends on, notes and approved memory. Memory proposed by an agent is used only after you approve it. Project knowledge is a vault of linked notes in `.natero/vault/`.

## Connected services

All tools use one gateway with the same rules and log. A connection counts as ready only after its tool list was read. The full command of a local server is shown before it runs. When a server changes a tool's description, that tool is closed until you accept it again. Where a service accepts only certain clients, Codex or Claude Code can pass one call on; the route is shown, and a write with an unclear result is not repeated.
