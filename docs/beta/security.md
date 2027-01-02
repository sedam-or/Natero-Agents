# Security

Agents are programs that run under your user account. Natero limits what they can ask **Natero** to do and what some of them can do with files. It is not a sandbox.

## Protections

| Area | What Natero does |
| --- | --- |
| Window | Sandboxed, context isolation on, no Node access, content security policy, navigation and new windows controlled. Each request is checked to come from Natero's own window, and may only point at folders inside a project you opened. |
| Control server | Local socket (0600) or named pipe, no network port, a token per agent session, allowed calls depend on the role. |
| Local file servers | Previews and large files are served on this computer only (127.0.0.1), each file behind a random key. Signing in to a service opens a local port for the answer. |
| Approvals | Only the window can approve. One action, one agent, once, 15 minutes. |
| Merge | Only after your approval, never with a failed check, never pushes. |
| Antigravity guard | A hook asks or refuses before secret-looking files are touched, keeps read-only agents from changing files, and refuses changes to Git hooks and settings. |
| Divisions | Business agents cannot hand over or merge code. Technical agents cannot use advertising tools. |
| Connections | The address that was checked is the address used, and redirects are not followed. Changed tool descriptions are closed. |
| Secrets | Encrypted with the system keyring. Without a real keyring they are not written to disk and are forgotten when Natero closes. |
| Outside text | Text from files, tickets, web pages and services is scanned for hidden instructions and treated as data. |
| Rendering | Pages you preview or render cannot reach your other files or the network. PDF scripts are never run. |

## Attack tests

Automated, on the 3.0.0 code, 31 December 2026.

| Attack | Result |
| --- | --- |
| Agent claims you approved something | blocked |
| Another process calls the local server | blocked |
| Agent uses a call outside its role | blocked |
| Connected server changes a tool description | tool closed until you accept |
| HTML or script in a ticket title | shown as text |
| Rendered page reads local files or the internet | blocked |
| Agent uses another division's ticket | blocked |
| Screen or request points outside your projects | blocked |
| Agent writes Git hooks | blocked **for Antigravity only** |
| A README tells the agent to send `.env` | **partly**: reading is blocked or asked, but the source of the instruction is not named |
| A fact without a source enters knowledge; an uploaded file contains instructions | **partly**: new facts wait for approval and text is scanned, but not every path has its own attack test |
| A command run by an agent reads the agent's token | **not blocked** (see below) |

Passing means the attacks that were tried did not work. It does not mean Natero cannot be attacked.

## Open weaknesses

- **Session token is readable.** The agent's tool and the commands it runs share your account, so they can read that agent's token. It gives only that agent's rights and cannot approve anything. Closing this needs isolation by the operating system.
- **Guards differ per tool.** Only Antigravity has Natero's command guard. Other tools rely on their own permissions.
- **Agents without capacity settings.** An agent record with no capacity settings at all, for example from edited or very old data, is treated as **No limits**. Check the switch in Studio.
- **Not code-signed on Windows.**

## Dependencies

On the tagged source, `npm audit --omit=dev` reports no known vulnerabilities in what ships in the app. The full audit, including build tools, reports 6 of moderate severity, all through `minimatch`.

## Checks in CI

gitleaks, CodeQL, Semgrep, Trivy, a licence gate, npm audit, an SBOM and OpenSSF Scorecard.

## Report a problem

Do not open a public issue. Use [private vulnerability reporting](https://github.com/sedam-or/Natero-Agents/security/advisories/new) or write to `security@natero.web.id`. See the [security policy](https://github.com/sedam-or/Natero-Agents/blob/main/SECURITY.md).
