# Tools & Ecosystem Hub Guide (Friendly 3-Step Setup)

Natero `v2.0.0` turns external engineering, design, GitOps, and observability tools into a unified, least-privilege workspace—without manually editing brittle JSON files or exposing raw API keys to AI agents.

## How the 3-Step Setup Works

1. **Step 1 — Pick & Auto-Check Prerequisites:** Open the **Tools** tab (`Ctrl+6`) and pick any tool. Natero checks whether local helpers (`uvx`, `npx`, `gh`, `argocd`, `node`) exist in your `PATH`. If missing, it shows a single copyable install command and transitions cleanly to `setup_required`.
2. **Step 2 — Connect Safely via Zero-Read Secret Broker:** Paste your endpoint URL and a **Secret Broker reference** (`env://VAR`, `op://...`, `infisical://...`, `vault://...`)—never a raw token. Click **Test Live Connection** to execute a real HTTP/MCP/CLI handshake probe (`connected_healthy`, `auth_expired`, `rate_limited`, or `degraded_retry`).
3. **Step 3 — Bind Roles & Guardrails:** Check which agent roles receive this tool, choose **Read-Only Default** or **Write-Gated (Human Approval)**, and click **Save & Sync to Agents**.

## Supported Ecosystem Catalog & Daily Workflows

| Tool | Transport / Package | Human-Gated Destructive Actions | Daily Workflow |
| :--- | :--- | :--- | :--- |
| **Figma MCP** | Remote Streamable HTTP `https://mcp.figma.com/mcp` (OAuth) or Local Desktop MCP | `figma:write_canvas`, `figma:publish_library` | Frontend pulls design tokens/frames, implements UI, compares live output in **Preview Studio**, and optionally sends UI back (*Code-to-Canvas*). |
| **Penpot MCP (OSS)** | Official `penpot/penpot/tree/develop/mcp` + Penpot MCP Plugin (WebSocket) | `penpot:mutate_file` | Designers work in open-source Penpot; agents query components and export SVGs/PNGs straight into **Preview Studio**. |
| **Jira Cloud & DC** | `uvx mcp-atlassian` (`JIRA_URL` + `JIRA_API_TOKEN` / `JIRA_PERSONAL_TOKEN`) | `jira:close_issue`, `jira:delete_issue`, `jira:change_priority_p0` | Pull sprint tickets into Backlog, fix in isolated Git worktrees, and post verified diffs after human approval. |
| **Linear MCP** | Remote Streamable HTTP `https://mcp.linear.app/mcp/readonly` (default) or `/mcp` | `linear:close_issue`, `linear:update_cycle` | Agents read Linear specs via `/readonly` without accidental closures. |
| **GitHub & Actions** | `https://api.githubcopilot.com/mcp/` + `gh` CLI | `github:merge_main`, `github:release_tag` | Failed CI logs route to agents for draft PR fixes; merges to `main` stay human-gated. |
| **Argo CD / K3s** | Official `npx argocd-mcp@latest stdio` + `argocd` CLI | `argocd:sync`, `argocd:rollback`, `argocd:delete_app` | Ops agents inspect drift read-only; production Sync/Rollback waits in the Decision Queue. |
| **Grafana** | Official `uvx mcp-grafana` (Grafana >= 9.0) | `grafana:silence_prod_alert` | Agents inspect dashboards and error spikes read-only during incident triage. |
| **Slack / Discord / Telegram** | HTTPS HMAC Webhook / Bot Broker Ref | `chatops:broadcast_public` | Delivers concise Major Reports and approval alerts cleanly. |
| **Obsidian / Notion / Custom MCP** | Local REST / Streamable HTTP / Stdio | `notion:delete_page` | Connect any internal or open-source MCP server with strict per-role scoping. |
