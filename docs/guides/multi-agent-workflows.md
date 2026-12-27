# Working with a team

This guide follows a piece of work from your description to merged code.

**Navigation:** [Docs Home](../index.md) · [Your first project](../tutorials/01-first-multi-agent-project.md) · [Shared context](./shared-context.md)

![The board while the first ticket is being worked on](../assets/natero-v230-board.webp)

## The status line

The line under the tabs always shows where you are, what the agents are doing, and the one thing to do next. Its button takes you there. It asks for you in this order:

1. An agent is waiting for a permission.
2. An agent ran out of quota.
3. A decision is waiting.
4. A ticket is ready for your review.
5. Finished tickets are not in your project folder yet.

## Proposal

Choose **Set up team**, pick a CLI and describe the project. The Setup Architect proposes agents, what each may read and write, which CLI and model it uses, and the first tickets with their order.

- **Approve & Setup** saves the team and starts nobody.
- **Approve & Launch** also starts the agents marked for launch, which uses your CLI quota.
- To change the proposal, write what should be different and choose **Revise in Chat**. The old version can no longer be approved.

![A proposed team with its tickets](../assets/natero-v230-proposal.webp)

## Tickets and folders

Each ticket has its own copy of the project, a Git worktree in `.worktrees/<ticket>` on its own branch. Agents work side by side without changing each other's files or your open branch.

- A ticket that waits for others starts when they are done. Their files are brought into its folder first.
- When a running agent gets a ticket in another folder, it first finishes what it is doing and is then restarted there.
- Read-only agents, such as the lead, stay in the project folder.
- `.env` files, keys and Natero's own files are never committed.

## Permission questions

CommandCode agents may read, run tests and commit without asking. Other commands show a question in the terminal, the agent's card says **Needs you**, and the status line offers **Answer**. Messages from other agents wait until you have answered, so nothing answers in your place.

## Review and merge

**Review** opens the ticket with the files it changed and the difference.

- **Approve** marks it as done. Tickets that waited for it can start.
- **Send back** needs a note. The ticket returns to its agent, which gets your note.

![A ticket ready for review](../assets/natero-v230-review.webp)

When finished tickets are not in your project folder yet, the status line offers **Merge**. Natero merges their branches into the branch you have open and does not push. If both sides changed the same file, the merge is undone, your project stays as it was, and you see the name of the file.

## Inbox and reports

**Hub → Inbox** holds messages between agents, decisions, and the lead's short reports about finished milestones, blockers and decisions that need you.

## Checks and connections

**Hub → Tools & Ads MCP** connects external services. Local checks such as `node --test`, `tsc`, `gitleaks` or `semgrep` can be run from the app, with a record in `.natero/evidence/`.
