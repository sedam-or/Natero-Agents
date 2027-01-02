# Window channels

The window has no direct access to your computer. It asks the main process over these 96 channels, which accept calls from Natero's own window only.

Generated from the source at tag `v3.0.0-beta.1`.

| Area | Channels |
| --- | --- |
| agents | `agents:message` |
| approvals | `approvals:decide` |
| architect | `architect:applyBlueprint`, `architect:buildContext`, `architect:clearProposal`, `architect:parseBlueprint`, `architect:scanProposal`, `architect:startSession` |
| cli | `cli:detect`, `cli:models` |
| dialog | `dialog:exportTextFile`, `dialog:importTextFile`, `dialog:pickFolder`, `dialog:pickWorkspaceLogo` |
| divisions | `divisions:list` |
| doctor | `doctor:applyFix`, `doctor:run` |
| engineering | `engineering:getSdlcSnapshot` |
| failover | `failover:probeProxy`, `failover:switchCli` |
| files | `files:add`, `files:list`, `files:open`, `files:remove`, `files:saveDerived` |
| git | `git:branch` |
| ide | `ide:detect`, `ide:open` |
| insights | `insights:getDashboard` |
| knowledge | `knowledge:exportCanvas`, `knowledge:getVaultStatus`, `knowledge:openVault`, `knowledge:search` |
| mail | `mail:decide` |
| memory | `memory:decide` |
| messages | `messages:dismiss`, `messages:problems`, `messages:recent`, `messages:retry` |
| milestones | `milestones:approve`, `milestones:create`, `milestones:transition` |
| orchestration | `orchestration:handoff`, `orchestration:manifestImport`, `orchestration:manifestSync`, `orchestration:mergeTickets`, `orchestration:ticketChanges`, `orchestration:unmergedTickets`, `orchestration:worktreeEnsure`, `orchestration:worktreeList`, `orchestration:worktreeReap`, `orchestration:worktreeRemove` |
| platform | `platform:detectWsl`, `platform:osProfile` |
| preview | `preview:discover`, `preview:getGitHead`, `preview:openPage`, `preview:readFile`, `preview:sendRevision` |
| pty | `pty:activity`, `pty:buffer`, `pty:resize`, `pty:start`, `pty:statuses`, `pty:stop`, `pty:stopAll`, `pty:write` |
| reports | `reports:open`, `reports:publish`, `reports:savePdf` |
| roles | `roles:apply`, `roles:scan` |
| runs | `runs:dismiss`, `runs:interrupted`, `runs:limited`, `runs:resume` |
| setup | `setup:setState` |
| state | `state:load`, `state:recovery`, `state:restore`, `state:save` |
| tasks | `tasks:check`, `tasks:files`, `tasks:update` |
| terminal | `terminal:detectAlacritty`, `terminal:openAlacritty` |
| theme | `theme:syncNative` |
| tools | `tools:accept`, `tools:bridgeServers`, `tools:checkPrereqs`, `tools:configure`, `tools:list`, `tools:probe`, `tools:saveToken`, `tools:signIn`, `tools:signOut` |
