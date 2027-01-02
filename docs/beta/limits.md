# Known limits

## Safety

- A command that an agent runs can read that agent's session token. See [Security](security.md#open-weaknesses).
- Only Antigravity agents are kept from changing Git hooks.
- An agent record without capacity settings is treated as **No limits**.

## Missing

- Search with Ctrl+K.
- Indonesian interface.
- Three independent advisers for big decisions.
- macOS build, and a phone app (the Android companion of 2.3 was removed).
- Code signing on Windows.

## Behaviour

- The window sends its whole copy of the project with the version it started from, not single commands. Only what changed is applied.
- Work done in the beta is not visible after going back to 2.3.0.
- Natero does not isolate agents from your computer.

## Not yet proven

- The targets for start time, idle CPU and terminal memory have not been measured for this beta.
- One-click access to terminal and knowledge from the sidebar, and tests for the contract of all command-line tools, have not been verified.
- See [what was not tested](testing.md#not-tested).

Found something else? [Open an issue](https://github.com/sedam-or/Natero-Agents/issues).
