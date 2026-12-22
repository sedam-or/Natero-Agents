<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-natero-dark.svg">
  <img src="docs/assets/banner-natero-light.svg" alt="Natero v2.0.0 — Free Open-Source Multi-Agent AI CLI Desktop Studio" width="100%">
</picture>

<p><strong>Orchestrate every AI CLI. Connect your real tools. Own your workflow.</strong><br>
A <strong>100% free, open-source (Apache-2.0)</strong> local-first desktop studio that runs multiple AI CLIs in isolated Git worktrees—wired cleanly to Figma, Penpot, Jira, Linear, GitHub, Argo CD, Grafana &amp; any MCP server, with live Photo/Video/Web Preview Studio and a True 3D Telemetry Office. <strong>Zero accounts. Zero cloud lock-in.</strong></p>

[![Apache-2.0 License](https://img.shields.io/badge/license-Apache--2.0-157a4c.svg)](LICENSE)
[![Release v2.0.0](https://img.shields.io/badge/release-v2.0.0-d9411e.svg)](https://github.com/sedam-or/Natero-Agents/releases/latest)
[![Linux AppImage](https://img.shields.io/badge/Linux-.AppImage-111318.svg)](https://github.com/sedam-or/Natero-Agents/releases/latest)
[![Windows exe](https://img.shields.io/badge/Windows-.exe-111318.svg)](https://github.com/sedam-or/Natero-Agents/releases/latest)
[![Website](https://img.shields.io/badge/website-natero.web.id-111318.svg)](https://natero.web.id/)
[![Documentation](https://img.shields.io/badge/docs-docs.natero.web.id-d9411e.svg)](https://docs.natero.web.id/)

</div>

---

## Real v2.0.0 Desktop Walkthrough (Crisp 1080p · Zero Blurry GIFs)

<div align="center">
  <a href="docs/assets/natero-v2-workflow.mp4">
    <img src="docs/assets/natero-v2-command-dark.png" alt="Natero v2.0.0 Command Center — Precision Instrumentalist Dark Mode" width="100%">
  </a>
  <p><sub>Real 1080p CRF-18 workflow capture — <a href="docs/assets/natero-v2-workflow.mp4">Watch / Download full H.264 MP4</a> · <a href="https://natero.web.id/">Interactive Live Preview on natero.web.id</a></sub></p>
</div>

| Tools &amp; Ecosystem Hub (3-Step Setup) | Preview Studio (Photo · Video · Web) |
| :---: | :---: |
| ![Tools Hub](docs/assets/natero-v2-tools-hub.png) | ![Preview Studio](docs/assets/natero-v2-preview-studio.png) |

| True 3D Interactive Telemetry Office | Architectural Paper Light Mode |
| :---: | :---: |
| ![True 3D Office](docs/assets/natero-v2-office-3d.png) | ![Command Center Light](docs/assets/natero-v2-command-light.png) |

---

## Install Free (Linux &amp; Windows)

| Platform | Package | Run |
| --- | --- | --- |
| **Linux (x64)** | [`Natero-2.0.0-x86_64.AppImage`](https://github.com/sedam-or/Natero-Agents/releases/latest) | `chmod +x Natero-*-x86_64.AppImage && ./Natero-*-x86_64.AppImage` |
| **Windows 11 / 10 (x64, Recommended)** | [`Natero.Setup.2.0.0.exe`](https://github.com/sedam-or/Natero-Agents/releases/latest) | Per-user installer (fast launch, no admin rights required) |
| **Windows Portable (x64)** | [`Natero.2.0.0.exe`](https://github.com/sedam-or/Natero-Agents/releases/latest) | Zero-install portable executable |

Verify checksums before running:

```bash
sha256sum -c SHA256SUMS --ignore-missing
```

---

## Why Natero v2.0.0?

1. **Agnostic Multi-CLI Orchestration:** Run `agy` (Antigravity CLI, isolated `--no-server`), Claude Code, Codex CLI, OpenCode, Command Code (`cmd`), Kilo Code, Freebuff, Gemini CLI, and 20+ terminal CLIs together in isolated Git worktrees with persistent MCP runtime staging (`~/.local/share/natero/runtime/bin` — never breaks across AppImage restarts).
2. **Flexible Tool Ecosystem Hub (3-Step Guided Setup):** Connect **Figma MCP** (`https://mcp.figma.com/mcp`), **Penpot MCP (OSS)**, **Jira** (`uvx mcp-atlassian`), **Linear** (`https://mcp.linear.app/mcp/readonly`), **GitHub**, **Argo CD / K3s** (`npx argocd-mcp@latest`), **Grafana** (`uvx mcp-grafana`), **Slack/Discord/Telegram**, **Obsidian/Notion**, or **any Custom MCP server** with real live handshake probing, Zero-Read Secret Brokers, per-role binding, and mandatory Human Approval Gates on destructive actions.
3. **Adaptive Setup &amp; Honest Risk Disclosure:** Prompt any team topology (`1..N` roles) or import `.natero/agents.json`. Before writing a single file, Natero inspects local CLIs, RAM, `.env` presence, and firewall strictness (`strict` / `advisory` / `off`) to surface honest **Risks &amp; Consequences**. Once bootstrapped, One-Time Setup steps out of the top bar.
4. **Cross-Role Preview Studio (`Preview` Tab):** Inspect **Photos &amp; SVGs** (zoom/pan, checkerboard alpha, Before/After Git `HEAD` split-compare, XSS-sanitized SVG preview), **Videos** (frame-step `-1f/+1f`, playback speed, pinned timestamp notes), and **Live Websites** (multi-viewport `1440px` / `1280px` / `768px` / `390px` + auto-detected agent `localhost` servers) with 1-click **Approve** or **Request Revision -> Agent Mail**.
5. **True 3D Interactive Telemetry Office:** Lazy-loaded Three.js 2-floor architectural studio with 360° orbit/pan/zoom camera presets, 12-bone articulated agents seated at dual-monitor desks (mousepad, keyboard, staircase navigation), `AdaptiveQualityMonitor`, automatic 2D fallback, and **100% real-time workspace telemetry** (zero hardcoded dialogue).
6. **Built for Real-World Non-Strict Agents:** Resilient fuzzy JSON extractor, shared `StepBudget` &amp; ping-pong loop circuit breaker, pluggable boundary firewall + auto-generated `.agents/hooks.json`, and 4-state `ActionButton` feedback with Action Receipts (zero silent buttons).

---

## Documentation (`docs.natero.web.id`)

- [Product Overview &amp; End-to-End Business Flow](docs/index.md)
- [3-Minute Quickstart](docs/getting-started.md)
- [Tools &amp; Ecosystem Hub Guide (Figma, Penpot, Jira, Linear, Argo CD, Grafana, Custom MCP)](docs/guides/tools-hub.md)
- [Cross-Role Preview Studio Guide (Photo, Video &amp; Live Web)](docs/guides/preview-studio.md)
- [Multi-Agent Workflows, Firewall &amp; 3D Telemetry](docs/guides/multi-agent-workflows.md)
- [CLI (`natero-ctl`), Env &amp; MCP Reference](docs/reference/env-and-mcp.md)
- [FAQ &amp; Troubleshooting](docs/faq.md)

## License

**Apache-2.0** — 100% free and open source forever. Zero cloud subscriptions, zero forced accounts, zero telemetry.
