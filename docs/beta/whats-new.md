# What changed since 2.3.0

A beta for trying out. Keep a copy of your projects, and report what breaks.

This is the first stage of the v3 rebuild. For what is missing, see [Known limits](limits.md).

## Added

- A room for each of the eight divisions, under Work, with its open tickets, its agents and how it works.
- A ticket shows the goal it serves, and opens its terminal, the CEO or the project knowledge in one click.
- "Ask the CEO" takes the ticket or division along with your message. You can remove it before sending.
- A plan waiting for approval lists its tickets in order and about how many runs it takes.
- Business agents cannot hand over or merge code, and technical agents cannot use advertising tools. A refusal is recorded.
- A ticket gets the matching check when an agent publishes, sends, deploys or takes a payment through a connected tool.

- **Five places:** CEO room, Work, Agents, Results and Settings, in one sidebar. Natero opens in the CEO room.
- **CEO room:** what changed since your last visit, one list of everything waiting for you, work in progress, the eight divisions, and the message box.
- A new look in mint and deep green, light and dark. Every screen passes the automatic WCAG 2.2 AA check.
- A ticket is merged only after you approve it, and never while one of its checks has failed.
- **Stop all:** one button ends every agent and the programs they started, and says how many processes stopped.
- Runs have a status, a reason and a limit per ticket and per day. A warning comes at 80 percent.
- A message that does not reach its agent stays listed until you send it again or discard it.

## Changed

- Project data is kept in a SQLite database. Data from 2.3.0 is moved over once; its `state.json` stays as it was, so you can go back.
- Electron 45.8.3.

## Removed

- The Android companion (`mobile/`) and its web screen. v3 is a desktop app.
- The 3D office, the setup guides, the Security and CLI panel, the QA drawer, the inline browser and the integrations strip. Status stays on the status line and the agent list.

## Fixed

- When you and an agent change the same thing at the same moment, the change saved first stays and you are told, instead of yours replacing it without a word.
- The CEO Lead is told when the last active ticket is finished, so a promised report no longer goes missing.

- An agent whose ticket is finished goes back to the project folder for new work, so the result no longer ends up in the old ticket's folder.

- Antigravity agents can no longer change the Git hooks or Git settings of a project.

- An agent stopped by Antigravity's quota dialog is now reported as out of quota instead of looking busy.

- The window can only point at folders inside a project you opened.
- A connected server is reached at the address that was checked, even if its name changes address right after. Redirects from such a server are no longer followed.

- CommandCode sessions no longer all look resumable, and no `.commandcode` folders are left behind.
- A report that waits for your decision always names the decision.
- Help links open pages that exist.
