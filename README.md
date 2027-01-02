<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-natero-dark.svg">
  <img src="docs/assets/banner-natero-light.svg" alt="Natero: run a team of coding agents on your own computer" width="100%">
</picture>

[![Apache-2.0 License](https://img.shields.io/badge/license-Apache--2.0-157a4c.svg)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/sedam-or/Natero-Agents?color=d9411e)](https://github.com/sedam-or/Natero-Agents/releases/latest)
[![Website](https://img.shields.io/badge/website-natero.web.id-111318.svg)](https://natero.web.id/)
[![Docs](https://img.shields.io/badge/docs-natero.web.id%2Fdocs-111318.svg)](https://natero.web.id/docs/)

</div>

Natero is a free desktop app that runs the AI command-line tools you already use, such as Antigravity, CommandCode, Claude Code, Codex and OpenCode, as one team. You describe the work and approve a proposed team. Every ticket is worked on in its own copy of your project. You review the changes, then merge them.

It needs no account and sends no telemetry. The CLIs talk to their own providers, with your own subscription.

[![The board of a sample project while an agent works on the first ticket](docs/assets/natero-v230-board.webp)](docs/assets/natero-v230-workflow.mp4)

[Watch a recorded run](docs/assets/natero-v230-workflow.mp4) (32 seconds, waiting time shortened). It shows Antigravity with Gemini 4 Neon and CommandCode with DeepSeek V4.1 Flash building an events page: three tickets, eight files, and 18 passing tests written by the agents.

> **3.0 beta is out.** [Documentation](docs/beta/README.md) · [Download](https://github.com/sedam-or/Natero-Agents/releases/tag/v3.0.0-beta.1). The stable version is still 2.3.0.

## How it works

1. **Describe the project.** The Setup Architect proposes the agents, what each may touch, and the first tickets in order. Nothing is saved until you approve.
2. **Let them work.** The lead hands out tickets. A ticket starts when the ones it waits for are done, and receives their files.
3. **Answer when asked.** The status line tells you what is happening, who needs your permission, and what comes next.
4. **Review.** See the files a ticket changed, approve it, or send it back with a note.
5. **Merge.** One click puts finished tickets into the branch you have open. Nothing is pushed.

| Proposal | Review |
| :---: | :---: |
| ![A proposed team with its tickets](docs/assets/natero-v230-proposal.webp) | ![A ticket with its changed files and the approve button](docs/assets/natero-v230-review.webp) |

| Preview | 3D office |
| :---: | :---: |
| ![The finished page in Preview Studio](docs/assets/natero-v230-preview.webp) | ![The agents of a project in the 3D office](docs/assets/natero-v230-office.webp) |

## Install

Download the file for your system from the [latest release](https://github.com/sedam-or/Natero-Agents/releases/latest).

| System | File | Start |
| --- | --- | --- |
| Linux x64 | `Natero-<version>-x86_64.AppImage` | `chmod +x Natero-*-x86_64.AppImage && ./Natero-*-x86_64.AppImage` |
| Windows 10 and 11 x64 | `Natero.Setup.<version>.exe` | Installs for your user, no administrator rights needed |
| Windows x64, portable | `Natero.<version>.exe` | Runs without installing |

Check the download with the `SHA256SUMS` file of the release:

```bash
sha256sum -c SHA256SUMS --ignore-missing
```

You also need Git and at least one AI CLI that you are signed in to. See [Getting started](docs/getting-started.md).

## What else is inside

- **Quota:** when a CLI runs out, the agent can continue on another one with the same ticket and folder.
- **Crash recovery:** interrupted tickets are offered again, with what was already finished.
- **Shared knowledge:** memory, tickets and milestones are linked Obsidian notes inside the project. Agents open only the notes they need.
- **Cockpit:** milestones, a board, and business numbers that agents read from sources you connect. Without a source it says "No data yet".
- **Preview Studio:** look at pages, images and videos the agents made, and send your remarks back.
- **Doctor:** checks your setup and suggests fixes that you confirm.

## Good to know

- Natero uses the quota of your CLIs. A team of four uses more than one agent.
- Agents that may write files start with their CLI's permission prompts switched off, except on CommandCode. Set an agent to read-only, or switch this off in Studio, to be asked.
- The Windows files are not code-signed, so SmartScreen shows a warning. There is no macOS build.
- A project without Git works, but tickets then share one folder and there is nothing to merge.

## Documentation

- [Getting started](docs/getting-started.md) and [your first project](docs/tutorials/01-first-multi-agent-project.md)
- [Working with a team](docs/guides/multi-agent-workflows.md), [shared context](docs/guides/shared-context.md), [knowledge vault](docs/guides/knowledge-vault.md)
- [CLIs, models and quota](docs/guides/commandcode-and-failover.md), [business numbers](docs/guides/ads-and-business-mcp.md), [tools](docs/guides/tools-hub.md), [previews](docs/guides/preview-studio.md)
- [Commands, MCP tools and variables](docs/reference/env-and-mcp.md), [states](docs/guides/state-machines.md), [troubleshooting](docs/troubleshooting.md), [FAQ](docs/faq.md)
- [Changelog](CHANGELOG.md) and [llms.txt](llms.txt) for AI assistants

## Contributing and license

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md). Natero is licensed under [Apache-2.0](LICENSE).
