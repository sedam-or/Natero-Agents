# Words used in Natero

## People and programs

| Word | Meaning |
| --- | --- |
| You | The only one who can approve. |
| AI command-line tool (CLI) | A program such as Claude Code or Antigravity that you talk to in a terminal. |
| Agent | One CLI started by Natero with a name, a role, instructions and permissions. |
| Lead (CEO Lead) | The agent that talks with you, plans and hands out work. |
| Role | What an agent is for, such as Frontend Engineer or QA Tester. |
| Division | A kind of work in a one-person company, with its own steps and checks. There are eight. |

## Work

| Word | Meaning |
| --- | --- |
| Project | A folder with a Git repository that you opened in Natero. |
| Ticket | One piece of work with an identifier such as `HB-03`, an owner and a status. |
| Plan (milestone) | A goal split into tickets in order. It starts only when you approve it. |
| Handoff | Passing a ticket to another agent, with what was done and how to test it. |
| Check | A test of a result by an agent that did not make it, with proof. |
| Review | You look at the changes, then approve or send back. |
| Merge | Copying the approved changes into the branch you have open. It never pushes. |
| Run | One stretch of work by one agent. Runs are counted and limited. |
| Report | A page an agent publishes for you, which can be saved as PDF. |

## Technical

| Word | Meaning |
| --- | --- |
| Worktree | A second folder of the same Git repository, on its own branch. Each ticket gets one. |
| MCP | Model Context Protocol, a standard way for an AI tool to call other programs. Agents use it to talk to Natero and to services you connect. |
| `natero-ctl` | A command that does the same as the MCP tools, for a CLI without MCP. |
| Memory | Short facts about the project. An agent proposes, you approve, then all agents read them. |
| Vault | A folder of linked notes in `.natero/vault/` that holds what the project knows. |
| Connection | An outside service, such as GitHub or Figma, reached through Natero's gateway. |
| Approval | Your yes to one action of one agent, valid once, for 15 minutes. |
