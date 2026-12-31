'use strict';

const { contextBridge, ipcRenderer, webUtils } = require('electron');

const api = {
  loadState: () => ipcRenderer.invoke('state:load'),
  saveState: (payload) => ipcRenderer.invoke('state:save', payload),
  stateRecovery: () => ipcRenderer.invoke('state:recovery'),
  restoreState: (backupId) => ipcRenderer.invoke('state:restore', backupId),
  detectClis: () => ipcRenderer.invoke('cli:detect'),
  listModels: (provider) => ipcRenderer.invoke('cli:models', provider),
  getGitBranch: (dir) => ipcRenderer.invoke('git:branch', dir),
  pickFolder: (defaultPath) => ipcRenderer.invoke('dialog:pickFolder', defaultPath),
  pickWorkspaceLogo: () => ipcRenderer.invoke('dialog:pickWorkspaceLogo'),
  importTextFile: () => ipcRenderer.invoke('dialog:importTextFile'),
  exportTextFile: (name, content) => ipcRenderer.invoke('dialog:exportTextFile', name, content),
  ptyStart: (payload) => ipcRenderer.invoke('pty:start', payload),
  ptyWrite: (payload) => ipcRenderer.invoke('pty:write', payload),
  ptyResize: (payload) => ipcRenderer.invoke('pty:resize', payload),
  ptyStopAll: () => ipcRenderer.invoke('pty:stopAll'),
  ptyStop: (agentId) => ipcRenderer.invoke('pty:stop', agentId),
  ptyBuffer: (agentId) => ipcRenderer.invoke('pty:buffer', agentId),
  ptyStatuses: () => ipcRenderer.invoke('pty:statuses'),
  ptyActivity: () => ipcRenderer.invoke('pty:activity'),
  detectAlacritty: () => ipcRenderer.invoke('terminal:detectAlacritty'),
  openAlacritty: (payload) => ipcRenderer.invoke('terminal:openAlacritty', payload),
  detectIdes: () => ipcRenderer.invoke('ide:detect'),
  openIde: (payload) => ipcRenderer.invoke('ide:open', payload),
  osProfile: () => ipcRenderer.invoke('platform:osProfile'),
  syncNativeTheme: (mode) => ipcRenderer.invoke('theme:syncNative', mode),
  detectWsl: () => ipcRenderer.invoke('platform:detectWsl'),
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
    approve: (payload) => ipcRenderer.invoke('milestones:approve', payload),
    transition: (payload) => ipcRenderer.invoke('milestones:transition', payload),
  },
  reports: {
    publish: (payload) => ipcRenderer.invoke('reports:publish', payload),
    open: (payload) => ipcRenderer.invoke('reports:open', payload),
    savePdf: (payload) => ipcRenderer.invoke('reports:savePdf', payload),
  },
  mailDecide: (payload) => ipcRenderer.invoke('mail:decide', payload),
  tools: {
    list: (roomId) => ipcRenderer.invoke('tools:list', roomId),
    checkPrereqs: (toolId) => ipcRenderer.invoke('tools:checkPrereqs', toolId),
    configure: (payload) => ipcRenderer.invoke('tools:configure', payload),
    probe: (payload) => ipcRenderer.invoke('tools:probe', payload),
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
  setup: {
    setState: (payload) => ipcRenderer.invoke('setup:setState', payload),
  },
  failover: {
    probeProxy: (baseUrl) => ipcRenderer.invoke('failover:probeProxy', baseUrl),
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
    applyFix: (roomId, remediationId, dryRun) => ipcRenderer.invoke('doctor:applyFix', { roomId, remediationId, dryRun }),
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
  messages: {
    problems: (roomId) => ipcRenderer.invoke('messages:problems', roomId),
    recent: (roomId) => ipcRenderer.invoke('messages:recent', roomId),
    retry: (id) => ipcRenderer.invoke('messages:retry', id),
    dismiss: (id) => ipcRenderer.invoke('messages:dismiss', id),
    onChanged: (cb) => {
      const handler = () => cb();
      ipcRenderer.on('messages:changed', handler);
      return () => ipcRenderer.removeListener('messages:changed', handler);
    },
  },
  runsLimited: (roomId) => ipcRenderer.invoke('runs:limited', roomId),
  onNotice: (cb) => {
    const handler = (_e, text) => cb(text);
    ipcRenderer.on('app:notice', handler);
    return () => ipcRenderer.removeListener('app:notice', handler);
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
