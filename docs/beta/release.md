# Build and release

## Build from source

Node 22 or newer is needed.

```bash
git clone https://github.com/sedam-or/Natero-Agents.git
cd Natero-Agents && git checkout v3.0.0-beta.1
cd desktop
npm ci
npm run start            # after: npm run build:renderer
npm test                 # all tests
npm run test:coverage    # coverage limits: lines 85, branches 75, functions 85
npm run test:e2e         # tests in the real window
npm run lint
npm run build:appimage   # Linux
npm run build:win        # Windows
```

## Branches

Work goes to `dev`, then `staging`, then `main`. `main` is the stable line. The beta was tagged on `dev`.

## Release pipeline

A tag `v*.*.*` starts it:

1. Build on Linux and on Windows: checked install scripts and licences, install without scripts, Electron rebuild, renderer build, package.
2. Write SPDX and CycloneDX component lists.
3. Write `SHA256SUMS`, sign it with Sigstore (keyless), and record build provenance.
4. Publish the release with the notes from `CHANGELOG.md`. A tag with `-alpha`, `-beta` or `-rc` is a prerelease.

## Toward 3.0.0

Stable needs the remaining priority requirements, some weeks of beta use without a serious bug, and the maintainer's own use of it. No date is set.
