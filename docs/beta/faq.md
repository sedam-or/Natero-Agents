# Questions and problems

## General

**Do I need an API key?** No key for Natero. Each AI tool signs in the way it always does.

**Does it work offline?** Your data and screens do. The AI tools need their providers.

**Which tool should I start with?** Antigravity or CommandCode: these two were used in the real-agent tests of this beta.

**Can several agents use the same account?** Yes. They share its quota.

**Does Natero push to GitHub or publish anything by itself?** Merge never pushes. Publishing, spending or contacting people is an agent action that goes through a connected service and your approval. An agent with **No limits** can run any command your user can, including a push.

**Is my code sent to Natero's makers?** No. There is no server.

## Problems

| What you see | What to do |
| --- | --- |
| A tool is not listed on the start page | Check that it starts in a normal terminal. Natero looks in the usual program folders. Set a custom executable in Studio. |
| "Repository has no commits yet" | Make a first commit. |
| An agent stays on "Starting" | Open its terminal. It may be waiting for you to sign in or trust the folder. |
| An agent is "Waiting" and the ticket does not move | Read the terminal, then write to the agent. |
| "Out of quota" | Wait for the reset or **Switch CLI**. |
| Merge is refused | A check is open or failed, or the ticket is not approved. |
| Merge conflict | Both sides changed the listed files. Resolve it with Git, or ask an agent to redo the ticket on the new base. |
| "That folder is not part of a project you opened" | Open the project first. |
| "Someone else changed the same thing first" | An agent saved that field before you. Check it and change it again if you want. |
| Natero reports damaged data | It blocks writing and offers a backup. The damaged file is kept. |
| A connected service does not become ready | Sign in again under Settings → Connections. A changed tool description must be accepted. |

## Reporting a problem

[Open an issue](https://github.com/sedam-or/Natero-Agents/issues) with your system, the Natero version, the AI tool and its version, and what you did. Remove tokens, email addresses and private paths from logs. Security problems go [privately](security.md#report-a-problem).
