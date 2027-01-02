# What is Natero

Natero is a free, open-source desktop application for Linux and Windows. It runs several AI command-line tools at the same time, on your own computer, and makes them work as one team that you direct.

![The CEO room of a sample project: what changed, what waits for you, and who is working](../assets/beta-ceo-room.webp)

## The idea in one minute

An AI command-line tool, such as Claude Code, Codex, Antigravity or CommandCode, is a program you talk to in a terminal. It can read your files, write code or text, and run commands. One such program is one worker in one window.

Work of any size needs more than one: someone to plan, someone to build, someone to test, someone to check a public claim. If you open four terminals, **you** become the messenger. You copy results from one to the next, remember who is doing what, notice when one stops, and make sure two of them do not overwrite each other's files.

Natero does that part:

| Without Natero | With Natero |
| --- | --- |
| You copy text between terminals | Agents hand work over with a recorded handoff |
| Two agents edit the same folder | Each ticket has its own copy of the project |
| You forget who was asked what | Every task is a ticket with a status |
| A tool stops and nobody notices | Natero reminds the agent, then tells you |
| "Done" means the agent said so | Checks by another agent, then your review |
| Changes land in your project at once | Nothing is merged until you approve |

## What it is not

- **Not an AI model.** Natero has no model of its own. It starts the tools you installed and are signed in to, with your own account, subscription and quota.
- **Not a cloud service.** There is no Natero account and no Natero server. Your project stays on your computer.
- **Not a sandbox.** Agents run as your user. Natero limits what they can do through Natero, not everything a program can do. See [Security](security.md).
- **Not unattended.** It is built around your decisions.

## A short example

You run a small bookshop and want a page that announces spring events.

1. You open the project folder and describe the team you need.
2. Natero's setup proposes agents: a lead, a frontend engineer, a content writer and a tester. You read what each may touch and approve.
3. You tell the lead: "Announce the spring events and take sign-ups."
4. The lead answers with a plan: a few tickets in order. You approve it.
5. The writer writes the event texts. The engineer builds the form, in a separate copy of the project. The tester checks it. A claim such as "free drinks" is stopped until someone shows a source.
6. You see the changes, approve, and merge them into your project. Nothing is published or pushed by this.

## Who it is for

A person or a very small company that does the work of several departments: building software, writing, marketing, legal checks, support. You need to be comfortable installing a command-line tool and working with a Git folder. You do not need to write code yourself to use it, but you are responsible for what you approve.

## What it costs

Natero is free under the Apache-2.0 license. The AI tools have their own prices and limits.

## What happens to your data

Everything Natero stores is in files on your computer. It sends no telemetry. The AI tools send your prompts and the files they read to their own providers, under their terms. See [Data and storage](data.md).

## Next

- [Words used in Natero](concepts.md)
- [Install](install.md)
- [Your first hour](tutorial.md)
