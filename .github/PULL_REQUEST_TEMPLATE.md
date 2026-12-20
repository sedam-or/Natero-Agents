## Summary
<!-- What changed and why? Keep PRs focused ("Less Building, More Shipping"). -->

Closes #

## Change Type

- [ ] `feat` — new capability
- [ ] `fix` — bug fix (include regression test)
- [ ] `security` — security/hardening fix
- [ ] `chore` / `refactor` — maintenance or behavior-preserving refactor
- [ ] `docs` — documentation update
- [ ] `infra` — container, VPS, or CI/CD change

## Pre-Merge Checklist

- [ ] Follows Conventional Commits (`type(scope): summary`)
- [ ] Scope stays minimal; no unrelated reformatting or dead code
- [ ] Tests/validation pass locally (`tsc --noEmit`, `node -c`, `py_compile`, `rebrand-audit.mjs`, `verify-install-scripts.mjs`)
- [ ] Apache-2.0 license compatibility maintained (no GPL/AGPL/SSPL deps added)
- [ ] No secrets, tokens, raw credentials, or `.env` files committed
- [ ] No silent fallback to `$HOME`/`DATA_DIR` or cross-room state
- [ ] If Turbo-Mode/IPC/MCP/Tailscale/container boundaries changed, compensating controls & docs updated

## Evidence
<!-- Paste test output, CLI output, or screenshots (light & dark themes for UI changes). -->
