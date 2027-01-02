# Testing

## Automated tests

213 tests pass on the tagged commit. Coverage of the measured set: 87.73% lines, 75.10% branches, 90.59% functions. Among them:

- 50 times the process is killed while saving; every confirmed ticket and decision is still there.
- 500 messages to slow, busy and dead agents each arrive once or are reported.

The titles are in the [test list](reference-tests.md).

## Tests in the real window

Start-up, recovery (6 tests) and the five places (12 tests, including approving a plan). Every screen passes the automatic WCAG 2.2 AA check of axe, run locally.

## With real agents

15 complete flows were run with Antigravity and CommandCode: PDF, feature, report, complaint, bug, poster, revision, design, refusal, compliance, incident, campaign, fallback, launch and video. All passed, **but not all on the final build**: 13 ran on an earlier build of the rebuild, and video and launch on later ones. Approving a plan was not exercised by a real agent run.

## Installers

| Checked | Linux | Windows 11 |
| --- | --- | --- |
| Built by CI from commit 4917127: install and start | passed | passed, installer and portable, no crash events |
| Recovery flow | 6 of 6 | 1 run 3 times and passed; 5 are skipped on Windows |
| Real terminal | in the automated tests | 6 of 6 |
| Knowledge vault | passed | passed |
| Update from 2.3.0, uninstall | not run | passed, data kept |
| The published files | AppImage: checksum, recovery 6 of 6, vault | not run again |

## Not tested

- A signed-in AI command-line tool on Windows.
- A screen reader.
- Other tools than Antigravity and CommandCode with real work on this beta.
