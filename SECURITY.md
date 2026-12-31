# Security Policy

Natero takes security seriously—especially because the desktop studio launches
real local CLIs on your machine and bridges multi-agent actions over a local
loopback control server and optional Tailscale self-hosted deployments. New
agents ask before they act unless you turn that off.

## Supported Versions

| Version | Supported |
| --- | --- |
| Latest `2.x` release and `main` | Yes |
| `1.x` and older | No |

## Reporting a Vulnerability (Coordinated Vulnerability Disclosure)

Please **do not** report security vulnerabilities through public GitHub issues,
discussions, or pull requests.

Preferred reporting channels:

1. **GitHub Private Vulnerability Reporting** (preferred):
   <https://github.com/sedam-or/Natero-Agents/security/advisories/new>
2. **Email fallback:** `security@natero.web.id` with subject line
   `[SECURITY] Natero: <short summary>`.

Include as much of the following as you can:

- Affected version / commit SHA and OS
- Clear reproduction steps or minimal proof of concept
- Impact assessment (e.g. privilege escalation, token disclosure, arbitrary
  command execution, workspace escape)
- Any suggested remediation (optional)

## Response & Disclosure SLAs

| Stage | Target SLA |
| --- | --- |
| Acknowledgement & initial triage | **48 hours** |
| Status update & severity assessment | **7 days** |
| Coordinated public disclosure (or patch release) | **90 days** from receipt |

If a vulnerability is actively exploited or critical, we will prioritize an
out-of-band patch release and coordinate early advisory publication.

## Security Scope

In-scope issues include:

- Electron renderer escape, CSP bypass, navigation/IPC origin validation flaws
- Local orchestration HTTP server (`ctlServer`) auth bypass, cross-room access,
  DNS rebinding, or request-size DoS
- `env_vars` injection or bypass of the child-process environment denylist
- Plaintext secret leakage into `state.json`, workspace `.agents/mcp_config.json`,
  logs, or release artifacts
- Workspace containment escapes (missing-path fallback to `$HOME`, git worktree
  exclude failures, pre-task checkpoint bypasses)
- Supply-chain issues in `.github/workflows/`, install scripts, or shipped assets
- Self-host or remote-access exposure allowing unauthenticated public access

Out of scope:

- Expected behavior of a user deliberately executing arbitrary commands in their
  own local terminal or enabling Turbo Mode on a trusted repository
- Vulnerabilities solely inside upstream third-party AI CLIs (please report those
  to the respective vendor; we will coordinate mitigations if Natero amplifies risk)
- Automated spam reports without reproducible impact

## Safe Harbor

We welcome good-faith security research. We will not pursue legal action against
researchers who test only their own installations or authorized environments,
avoid accessing or destroying other users' data, and follow this CVD policy.
