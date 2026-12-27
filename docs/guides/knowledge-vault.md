# Knowledge Vault

The project's memory and knowledge graph live as an Obsidian vault in the project folder. Agents follow its links instead of searching the project at random.

**Navigation:** [Docs Home](../index.md) · [Shared Context](./shared-context.md) · [CLI and MCP Reference](../reference/env-and-mcp.md)

## What is in the vault

```text
<project>/.natero/vault/
  Index.md                      map of memory, milestones, tickets and agents
  memory/project/*.md           memory for every agent
  memory/division/<name>/*.md   memory for one division
  memory/private/<agent>/*.md   memory of one agent (not listed in Index.md)
  milestones/  tickets/  agents/    written by Natero from the project data
  Map.canvas                    created by "Export .canvas map"
```

Notes link each other with `[[wikilinks]]`: a ticket links its owner, milestone and the tickets it builds on, and a memory links whatever its text names. Open the folder in Obsidian to see the graph. The vault is excluded from git.

## How agents use it

| Tool | Returns |
| --- | --- |
| `knowledge_read(name)` | One note with its links and backlinks |
| `knowledge_search(query)` | Matching names with one-line summaries and links, at most 20 |

From a shell: `natero-ctl knowledge read <name>` and `natero-ctl knowledge search "<query>"`. A ticket brief names the memory notes linked to the ticket. A start prompt holds at most about 6,000 characters per memory section; the rest is listed by name. When a search finds nothing, the answer says so and tells the agent not to guess.

## Changing memory

- An agent proposes a note with `memory_save`, including a new version of a note another agent wrote. You approve it.
- You, or an agent with file access, can edit or add files under `memory/`, in Obsidian or any editor. Natero reads the change when an agent next asks for context or you open the Knowledge tab, and asks for your approval. Until then agents read the approved version.
- A declined edit is undone. A declined new file is moved to `rejected/`.
- Delete a note in Natero. A file deleted by hand is written again.
- `tickets/`, `milestones/`, `agents/` and `Index.md` are overwritten by Natero.

## Limits

- The visibility rules apply to the Natero tools. An agent with file access can open any file in the vault, private notes included. Do not store secrets in memory.
- Symlinks in the vault are not read, and Natero does not write through a folder that leads outside it.
