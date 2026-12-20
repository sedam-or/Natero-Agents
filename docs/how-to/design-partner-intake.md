---
owner: "@sedam-or"
last_reviewed: "2026-12-20"
review_interval_days: 90
---

# How-To: Run Natero Design-Partner Discovery & LOI Intake (10 Partners)

Use this checklist to recruit, interview, and qualify **10 design partners** (target mix: 4 ICP-1 Velocity Builders, 3 ICP-2 AI-Native Startup Teams, 3 ICP-3 Platform / Security Leads) before locking Team and Enterprise pricing.

## 1. Partner Recruitment Criteria

- Already actively pays for **2 or more AI CLIs** (Claude Code, Codex, Gemini CLI, OpenCode, Aider, or Antigravity).
- Ships real production repositories weekly (not toy demos).
- Willing to share a 30-minute discovery call and 1 structured follow-up after 14 days of real usage.
- Zero obligation to enable telemetry; feedback can be delivered verbally, via GitHub Discussions, or via redacted screenshots.

## 2. Discovery Interview Questions (30 Minutes)

1. **Current Workflow:** Which CLIs and terminals do you run in parallel today, and where does context get lost most often?
2. **Pain Severity:** Describe the last time an AI agent either silently broke a repo, approved a flawed assumption ("yes-man"), or leaked/complicated a token.
3. **Migration Trigger:** If you evaluated tools like Conductor, Cursor, OpenHands, or CrewAI, what blocked adoption or made you look for an Apache-2.0 local-first option?
4. **Workspace Isolation:** Which non-coding wings (QA, Design/Figma/Penpot, Marketing/Ads, Ops, Legal) would you isolate from direct repo write permissions first?
5. **Security Bar:** What single security requirement would block your team or CISO from approving Natero (for example, SSO/RBAC, OpenBao/Infisical broker, K3s + Argo CD, or audit logs)?
6. **3-Step Friction Test:** Watch the partner complete onboarding and one connector setup without coaching. Where did they pause past 15 seconds?
7. **Willingness to Pay:** Confirm whether **Core (`$0` Apache-2.0)** solves solo needs and test price sensitivity around **`~$19/user/mo` (Team)** and **`~$49/user/mo` (Enterprise self-hosted)**.

## 3. Qualification & Non-Binding LOI Checklist

- [ ] Partner ICP recorded (`ICP-1`, `ICP-2`, or `ICP-3`) with team size and OS mix.
- [ ] Top 2 blocker gaps filed as GitHub issues (no secrets or customer repo names included).
- [ ] Opt-in follow-up channel confirmed (GitHub handle, Discord, or email with explicit consent).
- [ ] Security/compliance requirements mapped to `RFC-0001` Team vs Enterprise boundary.
- [ ] Non-binding Letter of Intent (LOI) or pilot commitment signed (target: **3+ pilot LOIs** across 10 discovery calls).

## 4. Intake Tracking Template (Sanitized — Zero Secrets)

| Partner # | ICP | Team Size | OS Mix | CLIs Used | Top Blocker | Target Tier | Pilot LOI |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `DP-01` | `ICP-1` | `1` | `Linux` | `TBD` | `TBD` | `Core -> Team` | `Pending` |
| `DP-02` | `ICP-2` | `TBD` | `TBD` | `TBD` | `TBD` | `Team` | `Pending` |
| `DP-03` | `ICP-3` | `TBD` | `TBD` | `TBD` | `TBD` | `Enterprise` | `Pending` |
