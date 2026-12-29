'use strict';

const { contextBridge, ipcRenderer, webUtils } = require('electron');

const api = {
  loadState: () => ipcRenderer.invoke('state:load'),
  saveState: (payload) => ipcRenderer.invoke('state:save', payload),
  stateRecovery: () => ipcRenderer.invoke('state:recovery'),
  restoreState: (backupId) => ipcRenderer.invoke('state:restore', backupId),
  statePath: () => ipcRenderer.invoke('state:path'),
  detectClis: () => ipcRenderer.invoke('cli:detect'),
  listModels: (provider) => ipcRenderer.invoke('cli:models', provider),
  getGitBranch: (dir) => ipcRenderer.invoke('git:branch', dir),
  materializeMemory: (room) => ipcRenderer.invoke('memory:materialize', room),
  pickFolder: (defaultPath) => ipcRenderer.invoke('dialog:pickFolder', defaultPath),
  pickWorkspaceLogo: () => ipcRenderer.invoke('dialog:pickWorkspaceLogo'),
  importTextFile: () => ipcRenderer.invoke('dialog:importTextFile'),
  exportTextFile: (name, content) => ipcRenderer.invoke('dialog:exportTextFile', name, content),
  ptyStart: (payload) => ipcRenderer.invoke('pty:start', payload),
  ptyWrite: (payload) => ipcRenderer.invoke('pty:write', payload),
  ptyResize: (payload) => ipcRenderer.invoke('pty:resize', payload),
  ptyStop: (agentId) => ipcRenderer.invoke('pty:stop', agentId),
  ptyBuffer: (agentId) => ipcRenderer.invoke('pty:buffer', agentId),
  ptyStatuses: () => ipcRenderer.invoke('pty:statuses'),
  ptyActivity: () => ipcRenderer.invoke('pty:activity'),
  detectAlacritty: () => ipcRenderer.invoke('terminal:detectAlacritty'),
  openAlacritty: (payload) => ipcRenderer.invoke('terminal:openAlacritty', payload),
  browserSetVisible: (visible) => ipcRenderer.invoke('browser:setVisible', visible),
  browserSetBounds: (bounds) => ipcRenderer.invoke('browser:setBounds', bounds),
  browserNavigate: (url) => ipcRenderer.invoke('browser:navigate', url),
  browserAction: (action) => ipcRenderer.invoke('browser:action', action),
  browserClose: () => ipcRenderer.invoke('browser:close'),
  onBrowserState: (cb) => {
    const handler = (_e, state) => cb(state);
    ipcRenderer.on('browser:state', handler);
    return () => ipcRenderer.removeListener('browser:state', handler);
  },
  detectIdes: () => ipcRenderer.invoke('ide:detect'),
  openIde: (payload) => ipcRenderer.invoke('ide:open', payload),
  osProfile: () => ipcRenderer.invoke('platform:osProfile'),
  syncNativeTheme: (mode) => ipcRenderer.invoke('theme:syncNative', mode),
  detectWsl: () => ipcRenderer.invoke('platform:detectWsl'),
  openExternalTerminal: (payload) => ipcRenderer.invoke('platform:openExternalTerminal', payload),
  m5: {
    officeCatalog: () => ipcRenderer.invoke('m5:officeCatalog'),
    validateGlb: (bytes) => ipcRenderer.invoke('m5:validateGlb', bytes),
    qaRunners: () => ipcRenderer.invoke('m5:qaRunners'),
    authorizeCdp: (payload) => ipcRenderer.invoke('m5:authorizeCdp', payload),
    authorizePublish: (payload) => ipcRenderer.invoke('m5:authorizePublish', payload),
    windowsQuickstarts: () => ipcRenderer.invoke('m5:windowsQuickstarts'),
  },
  m6: {
    createQrPairing: (payload) => ipcRenderer.invoke('m6:createQrPairing', payload),
    auditLoopholes: (payload) => ipcRenderer.invoke('m6:auditLoopholes', payload),
    verifyJiraReq: (payload) => ipcRenderer.invoke('m6:verifyJiraReq', payload),
    trackers: () => ipcRenderer.invoke('m6:trackers'),
    lockScreenDigest: (payload) => ipcRenderer.invoke('m6:lockScreenDigest', payload),
    selectOptimalHost: (payload) => ipcRenderer.invoke('m6:selectOptimalHost', payload),
  },
  m2CliCatalog: () => ipcRenderer.invoke('m2:cliCatalog'),
  m2DiagnoseCli: (providerId) => ipcRenderer.invoke('m2:diagnoseCli', providerId),
  m2SecretBrokers: () => ipcRenderer.invoke('m2:secretBrokers'),
  m2PolicySummary: () => ipcRenderer.invoke('m2:policySummary'),
  m2EvaluateCommand: (payload) => ipcRenderer.invoke('m2:evaluateCommand', payload),
  m2ScanUntrusted: (text) => ipcRenderer.invoke('m2:scanUntrusted', text),
  m2ValidateSql: (payload) => ipcRenderer.invoke('m2:validateSql', payload),
  m3: {
    listTemplates: () => ipcRenderer.invoke('m3:listTemplates'),
    instantiateTemplate: (payload) => ipcRenderer.invoke('m3:instantiateTemplate', payload),
    migrateLegacyState: (payload) => ipcRenderer.invoke('m3:migrateLegacyState', payload),
    evaluateAcl: (payload) => ipcRenderer.invoke('m3:evaluateAcl', payload),
    createHandoff: (payload) => ipcRenderer.invoke('m3:createHandoff', payload),
    transitionHandoff: (payload) => ipcRenderer.invoke('m3:transitionHandoff', payload),
    executiveDigest: (payload) => ipcRenderer.invoke('m3:executiveDigest', payload),
    buildTeamPlan: (payload) => ipcRenderer.invoke('m3:buildTeamPlan', payload),
    buildWorktreeCmd: (payload) => ipcRenderer.invoke('m3:buildWorktreeCmd', payload),
    selectModelTier: (payload) => ipcRenderer.invoke('m3:selectModelTier', payload),
    ingestFeedback: (payload) => ipcRenderer.invoke('m3:ingestFeedback', payload),
    validatePromptChain: (payload) => ipcRenderer.invoke('m3:validatePromptChain', payload),
    validateObsidianPath: (payload) => ipcRenderer.invoke('m3:validateObsidianPath', payload),
    validateMcpCatalog: (payload) => ipcRenderer.invoke('m3:validateMcpCatalog', payload),
    validateMediaUpload: (payload) => ipcRenderer.invoke('m3:validateMediaUpload', payload),
  },
  m4: {
    evaluateReviewGate: (payload) => ipcRenderer.invoke('m4:evaluateReviewGate', payload),
    evaluateContextBudget: (payload) => ipcRenderer.invoke('m4:evaluateContextBudget', payload),
    buildFreshReviewerSpec: (payload) => ipcRenderer.invoke('m4:buildFreshReviewerSpec', payload),
    detectCompactionRot: (payload) => ipcRenderer.invoke('m4:detectCompactionRot', payload),
    detectCircularDelegation: (payload) => ipcRenderer.invoke('m4:detectCircularDelegation', payload),
    appendDecision: (payload) => ipcRenderer.invoke('m4:appendDecision', payload),
    verifyLedger: (ledger) => ipcRenderer.invoke('m4:verifyLedger', ledger),
    queryLedger: (payload) => ipcRenderer.invoke('m4:queryLedger', payload),
    formatCommitTrailer: (payload) => ipcRenderer.invoke('m4:formatCommitTrailer', payload),
    validateCommitHeader: (payload) => ipcRenderer.invoke('m4:validateCommitHeader', payload),
    sanitizeMermaid: (source) => ipcRenderer.invoke('m4:sanitizeMermaid', source),
    trackTokenBurn: (payload) => ipcRenderer.invoke('m4:trackTokenBurn', payload),
    evaluateRunaway: (payload) => ipcRenderer.invoke('m4:evaluateRunaway', payload),
    checkEvidenceGaps: (payload) => ipcRenderer.invoke('m4:checkEvidenceGaps', payload),
    searchProject: (payload) => ipcRenderer.invoke('m4:searchProject', payload),
    diagnoseWindowsOnboarding: (payload) => ipcRenderer.invoke('m4:diagnoseWindowsOnboarding', payload),
  },
  sendAgentMessage: (payload) => ipcRenderer.invoke('agents:message', payload),
  architect: {
    buildContext: (payload) => ipcRenderer.invoke('architect:buildContext', payload),
    parseBlueprint: (payload) => ipcRenderer.invoke('architect:parseBlueprint', payload),
    scanProposal: (payload) => ipcRenderer.invoke('architect:scanProposal', payload),
    clearProposal: (roomId) => ipcRenderer.invoke('architect:clearProposal', roomId),
    applyBlueprint: (payload) => ipcRenderer.invoke('architect:applyBlueprint', payload),
    startSession: (payload) => ipcRenderer.invoke('architect:startSession', payload),
    onProposal: (cb) => {
      const handler = (_e, data) => cb(data);
      ipcRenderer.on('architect:proposal', handler);
      return () => ipcRenderer.removeListener('architect:proposal', handler);
    },
  },
  memory: {
    decide: (payload) => ipcRenderer.invoke('memory:decide', payload),
  },
  tasks: {
    update: (payload) => ipcRenderer.invoke('tasks:update', payload),
  },
  approvals: {
    decide: (payload) => ipcRenderer.invoke('approvals:decide', payload),
  },
  runs: {
    interrupted: (roomId) => ipcRenderer.invoke('runs:interrupted', roomId),
    resume: (payload) => ipcRenderer.invoke('runs:resume', payload),
    dismiss: (payload) => ipcRenderer.invoke('runs:dismiss', payload),
  },
  roles: {
    scan: (roomId) => ipcRenderer.invoke('roles:scan', roomId),
    apply: (payload) => ipcRenderer.invoke('roles:apply', payload),
  },
  orchestration: {
    handoff: (payload) => ipcRenderer.invoke('orchestration:handoff', payload),
    manifestSync: (payload) => ipcRenderer.invoke('orchestration:manifestSync', payload),
    manifestImport: (payload) => ipcRenderer.invoke('orchestration:manifestImport', payload),
    worktreeEnsure: (payload) => ipcRenderer.invoke('orchestration:worktreeEnsure', payload),
    worktreeList: (payload) => ipcRenderer.invoke('orchestration:worktreeList', payload),
    worktreeReap: (payload) => ipcRenderer.invoke('orchestration:worktreeReap', payload),
    unmergedTickets: (roomId) => ipcRenderer.invoke('orchestration:unmergedTickets', roomId),
    ticketChanges: (payload) => ipcRenderer.invoke('orchestration:ticketChanges', payload),
    mergeTickets: (payload) => ipcRenderer.invoke('orchestration:mergeTickets', payload),
    worktreeRemove: (payload) => ipcRenderer.invoke('orchestration:worktreeRemove', payload),
  },
  milestones: {
    create: (payload) => ipcRenderer.invoke('milestones:create', payload),
    propose: (payload) => ipcRenderer.invoke('milestones:propose', payload),
    approve: (payload) => ipcRenderer.invoke('milestones:approve', payload),
    transition: (payload) => ipcRenderer.invoke('milestones:transition', payload),
  },
  reports: {
    publish: (payload) => ipcRenderer.invoke('reports:publish', payload),
    open: (payload) => ipcRenderer.invoke('reports:open', payload),
    savePdf: (payload) => ipcRenderer.invoke('reports:savePdf', payload),
  },
  mailDecide: (payload) => ipcRenderer.invoke('mail:decide', payload),
  qa: {
    discover: (workspacePath) => ipcRenderer.invoke('qa:discover', workspacePath),
    run: (payload) => ipcRenderer.invoke('qa:run', payload),
  },
  integrations: {
    list: (roomId) => ipcRenderer.invoke('integrations:list', roomId),
    configure: (payload) => ipcRenderer.invoke('integrations:configure', payload),
    probe: (payload) => ipcRenderer.invoke('integrations:probe', payload),
    authorize: (payload) => ipcRenderer.invoke('integrations:authorize', payload),
  },
  tools: {
    list: (roomId) => ipcRenderer.invoke('tools:list', roomId),
    checkPrereqs: (toolId) => ipcRenderer.invoke('tools:checkPrereqs', toolId),
    configure: (payload) => ipcRenderer.invoke('tools:configure', payload),
    probe: (payload) => ipcRenderer.invoke('tools:probe', payload),
    authorize: (payload) => ipcRenderer.invoke('tools:authorize', payload),
    bridgeServers: (payload) => ipcRenderer.invoke('tools:bridgeServers', payload),
    accept: (payload) => ipcRenderer.invoke('tools:accept', payload),
    signIn: (payload) => ipcRenderer.invoke('tools:signIn', payload),
    signOut: (payload) => ipcRenderer.invoke('tools:signOut', payload),
    saveToken: (payload) => ipcRenderer.invoke('tools:saveToken', payload),
  },
  divisions: { list: () => ipcRenderer.invoke('divisions:list') },
  setTicketFiles: (payload) => ipcRenderer.invoke('tasks:files', payload),
  checkTicket: (payload) => ipcRenderer.invoke('tasks:check', payload),
  files: {
    // A file from the disk is copied by its path; a pasted picture has none, so its bytes are sent.
    add: async (roomId, file) => {
      const sourcePath = webUtils.getPathForFile(file);
      return ipcRenderer.invoke('files:add', { roomId, name: file.name || 'pasted.png', sourcePath, bytes: sourcePath ? undefined : new Uint8Array(await file.arrayBuffer()) });
    },
    saveDerived: (payload) => ipcRenderer.invoke('files:saveDerived', payload),
    list: (payload) => ipcRenderer.invoke('files:list', payload),
    remove: (payload) => ipcRenderer.invoke('files:remove', payload),
    open: (payload) => ipcRenderer.invoke('files:open', payload),
  },
  preview: {
    discover: (payload) => ipcRenderer.invoke('preview:discover', payload),
    openPage: (payload) => ipcRenderer.invoke('preview:openPage', payload),
    readFile: (payload) => ipcRenderer.invoke('preview:readFile', payload),
    getGitHead: (payload) => ipcRenderer.invoke('preview:getGitHead', payload),
    sendRevision: (payload) => ipcRenderer.invoke('preview:sendRevision', payload),
  },
  firewall: {
    evaluate: (payload) => ipcRenderer.invoke('firewall:evaluate', payload),
  },
  risks: {
    analyze: (payload) => ipcRenderer.invoke('risks:analyze', payload),
  },
  setup: {
    setState: (payload) => ipcRenderer.invoke('setup:setState', payload),
  },
  failover: {
    getStatus: (roomId) => ipcRenderer.invoke('failover:status', roomId),
    probeProxy: (baseUrl) => ipcRenderer.invoke('failover:probeProxy', baseUrl),
    resetCooldown: (routeKey) => ipcRenderer.invoke('failover:resetCooldown', routeKey),
    switchCli: (roomId, agentId) => ipcRenderer.invoke('failover:switchCli', { roomId, agentId }),
    onNotice: (callback) => {
      const handler = (_event, payload) => callback(payload);
      ipcRenderer.on('failover:notice', handler);
      return () => ipcRenderer.removeListener('failover:notice', handler);
    },
  },
  insights: {
    getDashboard: (roomId, rangeDays) => ipcRenderer.invoke('insights:getDashboard', { roomId, rangeDays }),
    onChanged: (callback) => {
      const handler = (_event, payload) => callback(payload);
      ipcRenderer.on('insights:changed', handler);
      return () => ipcRenderer.removeListener('insights:changed', handler);
    },
    proposeMutation: (payload) => ipcRenderer.invoke('insights:proposeMutation', payload),
    confirmMutation: (payload) => ipcRenderer.invoke('insights:confirmMutation', payload),
  },
  engineering: {
    getSdlcSnapshot: (roomId) => ipcRenderer.invoke('engineering:getSdlcSnapshot', roomId),
  },
  knowledge: {
    getVaultStatus: (roomId) => ipcRenderer.invoke('knowledge:getVaultStatus', roomId),
    openVault: (roomId) => ipcRenderer.invoke('knowledge:openVault', roomId),
    exportCanvas: (roomId) => ipcRenderer.invoke('knowledge:exportCanvas', roomId),
    search: (payload) => ipcRenderer.invoke('knowledge:search', payload),
  },
  doctor: {
    run: (roomId, scope) => ipcRenderer.invoke('doctor:run', { roomId, scope }),
    getGuide: (harness, topic) => ipcRenderer.invoke('doctor:getGuide', { harness, topic }),
    applyFix: (roomId, remediationId, dryRun) => ipcRenderer.invoke('doctor:applyFix', { roomId, remediationId, dryRun }),
  },
  onOfficeTelemetry: (cb) => {
    const handler = (_e, event) => cb(event);
    ipcRenderer.on('office:telemetry', handler);
    return () => ipcRenderer.removeListener('office:telemetry', handler);
  },
  onPtyData: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('pty:data', handler);
    return () => ipcRenderer.removeListener('pty:data', handler);
  },
  onPtyState: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('pty:state', handler);
    return () => ipcRenderer.removeListener('pty:state', handler);
  },
  onStateChanged: (cb) => {
    const handler = (_e, state) => cb(state);
    ipcRenderer.on('state:changed', handler);
    return () => ipcRenderer.removeListener('state:changed', handler);
  },
  onAgentDelegation: (cb) => {
    const handler = (_e, event) => cb(event);
    ipcRenderer.on('agent:delegation', handler);
    return () => ipcRenderer.removeListener('agent:delegation', handler);
  },
};

contextBridge.exposeInMainWorld('nateroAPI', api);
