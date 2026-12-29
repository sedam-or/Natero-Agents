import type { SaveResult } from './state-sync';
export type MemoryMode = 'off' | 'read' | 'write' | 'read-write';
export type TaskStatus = 'todo' | 'in-progress' | 'review' | 'done';
export type AgentRunStatus = 'idle' | 'running' | 'finished' | 'failed' | 'stopped';
export type AgentScopeWing =
  | 'executive'
  | 'development'
  | 'growth'
  | 'qa'
  | 'security'
  | 'ops'
  | 'custom';
export type AgentScopeAccess = 'read-only' | 'read-write';

export interface AgentScope {
  wing: AgentScopeWing;
  access: AgentScopeAccess;
  allowedPaths: string[];
  deniedPaths: string[];
  rules: string[];
  noCodeEdit?: boolean;
}

export interface ArchitectRelation {
  from: string;
  to: string;
  kind: 'delegate' | 'review' | 'escalate';
  label?: string;
}

export interface ArchitectExecutiveSummary {
  goal: string;
  total_agents: number;
  wings: string[];
  harnesses: string[];
  diversity_check: 'diverse' | 'single-provider-warning';
  risks_and_guardrails: string[];
  estimated_flow: string;
}

export interface ArchitectBlueprintAgent {
  action: 'create' | 'update';
  name: string;
  role: string;
  provider: string;
  model?: string | null;
  reasoning_effort?: string | null;
  coordinator?: boolean;
  memory_mode?: MemoryMode;
  system_prompt: string;
  capabilities: string[];
  scope: AgentScope;
  launch_immediately?: boolean;
}

export interface ArchitectBlueprint {
  schemaVersion: 1;
  summary: string;
  executive_summary: ArchitectExecutiveSummary;
  architecture_mermaid?: string;
  relations?: ArchitectRelation[];
  agents: ArchitectBlueprintAgent[];
  shared_memory: Array<{ key: string; content: string; tags?: string[] }>;
  tasks: Array<{ title: string; description: string; assign_to?: string; depends_on?: string[] }>;
}

export interface ArchitectExecutiveSummaryComputed {
  goal: string;
  totalAgents: number;
  createCount: number;
  updateCount: number;
  wings: string[];
  harnesses: string[];
  models: string[];
  readOnlyCount: number;
  readWriteCount: number;
  diversityCheck: 'diverse' | 'single-provider-warning';
  risksAndGuardrails: string[];
  estimatedFlow: string;
}

export interface ArchitectParseResult {
  ok: boolean;
  blueprint?: ArchitectBlueprint;
  executiveSummary?: ArchitectExecutiveSummaryComputed;
  mermaidSafe?: string;
  mermaidSourceType?: 'blueprint' | 'generated';
  /** Names exactly what is on screen. An approval must send both back. */
  proposalId?: string;
  proposalHash?: string;
  version?: number;
  source?: ProposalSource | 'none';
  errors: string[];
}

export type ProposalSource = 'mcp' | 'file' | 'transcript' | 'terminal' | 'paste';

export interface ArchitectApplyResult {
  ok: boolean;
  room?: Room;
  diffSummary?: {
    created: string[];
    updated: string[];
    memoryAdded: number;
    tasksAdded: number;
  };
  launchAgentIds?: string[];
  launchAgentNames?: string[];
  /** What happened to each agent that was asked to start. */
  launches?: Array<{ id: string; name: string; ok: boolean; error: string | null }>;
  warnings?: string[];
  code?: 'PROPOSAL_OUTDATED' | 'TEAM_CHANGED' | 'NOT_SAVED';
  /** The version to review next, when this one could not be applied. */
  proposal?: ArchitectParseResult;
  error?: string;
}

/** Written by an agent, saved only after the user approves it. */
export interface MemoryProposal {
  id: string;
  key: string;
  content: string;
  tags: string[];
  scope: 'project' | 'division' | 'agent';
  division: string | null;
  agent_id: string | null;
  author: string;
  risk_notes: string[];
  created_at: string;
}

export interface TicketNote {
  id: string;
  at: string;
  author: string;
  kind: 'progress' | 'question' | 'decision' | 'result';
  text: string;
}

export interface MemoryNote {
  /** Only this division reads it. Empty means the whole project. */
  division?: string | null;
  id: string;
  key: string;
  content: string;
  tags: string[];
  author_agent: string | null;
  created_at: string;
  updated_at: string;
}

export interface Capacities {
  capabilities: string[];
  skills: string[];
  toolkits: string[];
  connections: string[];
  max_concurrent_tasks: number | null;
  max_memory_notes: number | null;
  max_context_tokens: number | null;
  terminal_scrollback_lines: number | null;
  auto_pause_minutes: number | null;
  unlimited: boolean;
}

export type AgentDivision = 'engineering' | 'business' | 'executive' | 'custom';

export interface Agent {
  id: string;
  name: string;
  role: string;
  group: string | null;
  division?: AgentDivision;
  persona_notes?: string;
  auto_failover?: boolean;
  failover_combo?: string[];
  router_base_url?: string;
  rtk_enabled?: boolean;
  custom_color?: string | null;
  custom_system_prompt: string;
  minimal_system_prompt: boolean;
  memory_mode: MemoryMode;
  always_memorize: boolean;
  memory_notes: MemoryNote[];
  capacities: Capacities;
  provider: string;
  cli_command: string | null;
  model: string | null;
  reasoning_effort: string | null;
  cli_options: string[];
  env_vars: Record<string, string>;
  coordinator: boolean;
  is_throwaway: boolean;
  scope?: AgentScope;
  manifest_id?: string | null;
  allowed_mcp_servers?: string[];
  allowed_natero_tools?: string[];
  workflow_path?: string | null;
  workflow_content?: string | null;
  last_session_id?: string | null;
  auto_resume?: boolean;
  created_at: string;
  updated_at: string;
}

export interface AgentDelegationEvent {
  id: string;
  roomId: string;
  fromAgentId?: string | null;
  fromAgentName: string;
  toAgentId: string;
  toAgentName: string;
  prompt: string;
  summary: string;
  mode: 'cold-start' | 'warm-start';
  status: 'queued' | 'delivered' | 'failed';
  timestamp: string;
  error?: string;
}

export interface PtyStateEvent {
  agentId: string;
  status: AgentRunStatus;
  pid?: number;
  code?: number;
  cmd?: string;
  resumed?: boolean;
  sessionId?: string | null;
  mcpConnected?: boolean;
  error?: string;
}

export interface StructuredHandoffPayload {
  id: string;
  ticketId: string;
  fromAgent: string;
  toAgent: string;
  cycle: number;
  maxCycles: number;
  featureSummary: string;
  gitDiff: string;
  diffTruncated?: boolean;
  touchedFiles: string[];
  residualRisks: string[];
  testInstructions: string[];
  branchName?: string | null;
  worktreePath?: string | null;
  riskScore?: number;
  riskNotes?: string[];
  status: 'delivered' | 'quarantined' | 'blocked-max-cycles';
  timestamp: string;
}

export interface WorktreeLeaseInfo {
  ticketId: string;
  agentId: string;
  branchName: string;
  worktreePath: string;
  mode: 'internal' | 'external';
  createdAt: string;
  expiresAt: string;
  ttlHours: number;
  status: 'active' | 'expired-clean' | 'expired-dirty' | 'removed';
  dirtyFiles?: string[];
  merged?: boolean;
  ttlRemainingMs?: number;
}

export type MilestoneStatus =
  | 'draft'
  | 'proposed'
  | 'active'
  | 'needs_decision'
  | 'blocked'
  | 'ready_for_review'
  | 'completed'
  | 'archived';

export interface MilestoneProposedTask {
  key: string;
  title: string;
  description: string;
  owner_role?: string | null;
  assigned_agent_id?: string | null;
  acceptance_criteria: string[];
  depends_on: string[];
  max_cycles: number;
  requires_human_gate: boolean;
}

export interface MilestoneItem {
  id: string;
  code: string;
  title: string;
  sprint: string;
  objective: string;
  success_criteria: string[];
  status: MilestoneStatus;
  target_date?: string | null;
  owner_agent_id?: string | null;
  proposed_tasks?: MilestoneProposedTask[];
  directives?: Array<{ text: string; at: string }>;
  summary_report_id?: string | null;
  created_at: string;
  updated_at: string;
}

export type ReportTrigger =
  | 'milestone_complete'
  | 'sprint_review'
  | 'blocker_escalation'
  | 'human_decision_required';

export interface AttachedFile {
  id: string;
  name: string;
  kind: 'image' | 'video' | 'audio' | 'pdf' | 'document' | 'archive' | 'text' | 'other';
  ext: string;
  sizeBytes: number;
  relPath: string;
  textPath: string | null;
  pageImages: Array<{ relPath: string; label: string }>;
  note: string;
  added_at: string;
}

export interface ReportMetric {
  label: string;
  value: string;
  change: string;
  source: string;
  unit: string;
  chart: 'line' | 'bar';
  series: Array<{ label: string; value: number }>;
}

export interface ExecutiveReport {
  language?: string;
  metrics?: ReportMetric[];
  done?: string[];
  problems?: string[];
  unknowns?: string[];
  sources?: Array<{ title: string; url: string; note: string }>;
  id: string;
  trigger: ReportTrigger;
  milestone_id?: string | null;
  mail_id?: string | null;
  ticket_id?: string | null;
  author_agent: string;
  title: string;
  verdict: 'approve' | 'revise' | 'block' | 'needs_human_decision';
  executive_summary: string;
  findings: string[];
  decisions_needed: string[];
  evidence_refs: string[];
  disk_path?: string | null;
  status: 'pending' | 'accepted' | 'rejected';
  created_at: string;
}

export type EnterpriseIntegrationState =
  | 'unconfigured'
  | 'configured'
  | 'connected'
  | 'degraded'
  | 'rate_limited'
  | 'auth_expired'
  | 'disabled';

export interface EnterpriseIntegrationConfig {
  id: string;
  name: string;
  category: 'tracker' | 'gitops' | 'ci' | 'design' | 'observability' | 'chatops';
  authMode: string;
  state: EnterpriseIntegrationState;
  baseUrl: string;
  secretRef: string;
  readOnlyDefault: boolean;
  retryAfterSec?: number;
  lastProbeAt?: string | null;
  lastMessage?: string;
  humanGatedActions: string[];
}

export interface QaToolInfo {
  id: string;
  label: string;
  category: string;
  available: boolean;
  version: string | null;
}

export interface TestRunSummary {
  id: string;
  runnerId: string;
  category: string;
  status: 'passed' | 'failed';
  exitCode: number;
  durationMs: number;
  excerpt: string;
  evidencePath?: string | null;
  sha256: string;
  timestamp: string;
}

export interface DivisionInfo {
  id: string;
  name: string;
  starts: string;
  steps: string[];
  asks: string;
  delivers: string;
  measures: string;
}

export interface TicketCheck {
  id: 'qa' | 'claims' | 'brand' | 'privacy' | 'security';
  status: 'open' | 'passed' | 'failed';
  by: string | null;
  note: string;
  evidence: string[];
  at: string | null;
}

export interface TaskItem {
  id: string;
  ticket_id?: string;
  milestone_id?: string | null;
  sprint_label?: string | null;
  title: string;
  description: string;
  acceptance_criteria?: Array<{ text: string; done: boolean }>;
  /** Reviews by someone who did not make it. */
  checks?: TicketCheck[];
  maker_agent_id?: string | null;
  file_ids?: string[];
  /** Ids of tickets that must be done first. */
  depends_on?: string[];
  division?: string | null;
  notes?: TicketNote[];
  status: TaskStatus;
  assigned_agent_id: string | null;
  cycle_count?: number;
  max_cycles?: number;
  requires_human_gate?: boolean;
  needs_decision?: boolean;
  decision_prompt?: string | null;
  blocked_reason?: string | null;
  handoff_history?: StructuredHandoffPayload[];
  worktree_path?: string | null;
  branch_name?: string | null;
  worktree_expires_at?: string | null;
  worktree_status?: 'none' | 'active' | 'expired-clean' | 'expired-dirty' | 'removed';
  created_at: string;
  updated_at: string;
}

export interface MailMessage {
  id: string;
  from: string;
  to: string;
  subject: string;
  body: string;
  created_at: string;
  read: boolean;
  status?: 'pending' | 'waked' | 'accepted' | 'rejected' | 'quarantined' | 'revision_sent';
  waked_at?: string | null;
  decided_at?: string | null;
  decision_note?: string | null;
  parent_mail_id?: string | null;
  ticket_id?: string | null;
  risk_score?: number;
  risk_notes?: string[];
}

export interface Room {
  approvals?: ApprovalRequest[];
  tool_log?: ToolLogEntry[];
  memory_proposals?: MemoryProposal[];
  archived_agents?: Array<Agent & { archived_at?: string }>;
  id: string;
  name: string;
  workspace_path: string;
  logo_data_url?: string | null;
  setup_state?: 'uninitialized' | 'setup_in_progress' | 'bootstrapped';
  firewall_mode?: 'strict' | 'advisory' | 'off';
  accepted_risks?: string[];
  tools?: unknown[];
  agents: Agent[];
  shared_memory: MemoryNote[];
  tasks: TaskItem[];
  mail: MailMessage[];
  milestones?: MilestoneItem[];
  executive_reports?: ExecutiveReport[];
  enterprise_integrations?: EnterpriseIntegrationConfig[];
  ticket_prefix?: string;
  sprint_number?: number;
  next_ticket_seq?: number;
  exclude_agents_dir?: boolean;
  worktree_mode?: 'internal' | 'external';
  handoffs?: Array<{
    id: string;
    idempotencyKey: string;
    sourceWing: string;
    targetWing: string;
    scope: string;
    summary: string;
    riskScore: number;
    riskLevel: 'safe' | 'warning' | 'quarantined';
    riskNotes: string[];
    status: 'pending' | 'approved' | 'rejected';
    createdAt: string;
  }>;
  decision_ledger?: Array<{
    id: string;
    wing: string;
    verdict: 'approved' | 'revised' | 'blocked';
    summary: string;
    authorProvider: string;
    reviewerProvider: string;
    timestamp: string;
    prevHash: string;
    hash: string;
  }>;
  active_wing?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AppState {
  /** Set by the main process on every save. */
  revision?: number;
  version: number;
  active_room_id: string | null;
  rooms: Room[];
}

export interface BrowserStateEvent {
  url: string;
  title: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  error: string | null;
  visible: boolean;
}

export interface BrowserBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type BrowserAction = 'back' | 'forward' | 'reload' | 'stop' | 'openExternal';

export interface IdeOption {
  id: string;
  label: string;
  binary: string;
  path: string | null;
}

export interface StateRecoveryInfo {
  corruptedLocked: boolean;
  lastCorruptBackupPath: string | null;
  backups: Array<{ id: string; savedAt: string; valid: boolean; rooms?: number; agents?: number; tasks?: number }>;
}

export interface ToolLogEntry {
  at: string;
  agent: string;
  tool: string;
  action: string;
  result: 'read' | 'done' | 'asked' | 'closed' | 'failed' | 'error' | 'unknown';
  ms: number;
  route?: string;
}

export interface ApprovalRequest {
  id: string;
  kind: string;
  agentId: string | null;
  agent_name: string;
  target: string;
  action: string;
  reason: string;
  details?: { connection: string; tool: string; args: string; route: string; cost?: string };
  status: 'pending' | 'approved' | 'rejected' | 'used';
  created_at: string;
  expires_at: string | null;
}

export interface InterruptedRun {
  runId: string;
  ticketId: string;
  title: string;
  agentId: string;
  agentName: string;
  lastAt: string;
  done: string[];
  uncertain: string[];
}

export interface RoleScan {
  roles: Array<{ id: string; division: string; tier: string; provider: string | null; fallbacks: string[] }>;
  issues: Array<{ level: 'block' | 'warn' | 'choice'; code: string; message: string }>;
  otherAgents: Array<{ id: string; name: string }>;
  planHash: string;
  canApply: boolean;
}

export interface NateroAPI {
  checkTicket: (payload: { roomId: string; taskId: string; check: string; verdict: 'pass' | 'fail'; note: string }) => Promise<{ ok: boolean; error?: string }>;
  setTicketFiles: (payload: { roomId: string; taskId: string; fileIds: string[] }) => Promise<{ ok: boolean; error?: string }>;
  divisions: { list: () => Promise<{ ok: boolean; divisions: DivisionInfo[] }> };
  files: {
    add: (roomId: string, file: File) => Promise<{ ok: boolean; file?: AttachedFile; error?: string }>;
    saveDerived: (payload: { roomId: string; id: string; text: string; images: Array<{ bytes: Uint8Array; label: string }>; note: string }) => Promise<{ ok: boolean; file?: AttachedFile; error?: string }>;
    list: (payload: { roomId: string; ids: string[] }) => Promise<{ ok: boolean; files: AttachedFile[] }>;
    remove: (payload: { roomId: string; id: string }) => Promise<{ ok: boolean; error?: string }>;
    open: (payload: { workspaceRoot: string; relPath: string }) => Promise<{ ok: boolean; url?: string; error?: string }>;
  };
  preview?: {
    openPage: (payload: { workspaceRoot: string; relPath: string }) => Promise<{ ok: boolean; url?: string; error?: string }>;
    sendRevision: (payload: Record<string, unknown>) => Promise<{ ok: boolean; delivered?: boolean; error?: string }>;
  };
  loadState: () => Promise<AppState>;
  saveState: (payload: { state: AppState; base: string; view: string }) => Promise<SaveResult>;
  stateRecovery: () => Promise<StateRecoveryInfo>;
  restoreState: (backupId: string | null) => Promise<{ ok: boolean; state?: AppState; error?: string }>;
  memory: {
    decide: (payload: { roomId: string; proposalId: string; approve: boolean }) => Promise<{ ok: boolean; filesError?: string | null; error?: string }>;
  };
  tasks: {
    update: (payload: { roomId: string; taskId: string; note?: string; dependsOn?: string[] }) => Promise<{ ok: boolean; error?: string }>;
  };
  approvals: {
    decide: (payload: { roomId: string; approvalId: string; approve: boolean }) => Promise<{ ok: boolean; delivered?: boolean; error?: string }>;
  };
  runs: {
    interrupted: (roomId: string) => Promise<InterruptedRun[]>;
    resume: (payload: { roomId: string; runId: string }) => Promise<{ ok: boolean; error?: string }>;
    dismiss: (payload: { roomId: string; runId: string }) => Promise<{ ok: boolean; error?: string }>;
  };
  roles: {
    scan: (roomId: string) => Promise<RoleScan & { ok: boolean; error?: string }>;
    apply: (payload: { roomId: string; planHash: string; archiveOthers: boolean }) => Promise<{
      ok: boolean;
      code?: string;
      error?: string;
      created?: string[];
      updated?: string[];
      archived?: string[];
    }>;
  };
  statePath: () => Promise<string>;
  detectClis: () => Promise<Record<string, string | null>>;
  failover?: {
    switchCli: (roomId: string, agentId: string) => Promise<{ ok: boolean; toProvider?: string; error?: string }>;
    onNotice: (
      callback: (ev: { agentId: string; agentName: string; provider: string; message: string; switched: boolean; toProvider?: string; error?: string }) => void
    ) => () => void;
  };
  listModels?: (provider: string) => Promise<CliModelList>;
  getGitBranch: (dir: string) => Promise<string | null>;
  materializeMemory: (room: Room) => Promise<string>;
  pickFolder: (defaultPath?: string) => Promise<string | null>;
  pickWorkspaceLogo?: () => Promise<{ ok: boolean; canceled?: boolean; dataUrl?: string; bytes?: number; error?: string; code?: string }>;
  importTextFile: () => Promise<{ path: string; content: string } | null>;
  exportTextFile: (defaultName: string, content: string) => Promise<string | null>;
  ptyStart: (payload: {
    room: Room;
    agent: Agent;
    cols?: number;
    rows?: number;
    initialPrompt?: string;
    forceRestart?: boolean;
    forceFreshSession?: boolean;
    ticketId?: string | null;
    cwdOverride?: string | null;
    /** Started by opening a terminal, not by a click. Held back while a ticket waits for an answer. */
    auto?: boolean;
  }) => Promise<{
    ok: boolean;
    code?: string;
    pid?: number;
    alreadyRunning?: boolean;
    cmd?: string;
    resumed?: boolean;
    sessionId?: string | null;
    mcpConnected?: boolean;
    error?: string;
  }>;
  /** Sends a message to an agent, starting it first if needed. `ok: false` means it did not arrive. */
  sendAgentMessage: (payload: { fileIds?: string[];
    roomId: string;
    agentId: string;
    text: string;
    ticketId?: string | null;
    cwdOverride?: string | null;
  }) => Promise<{ ok: boolean; wasRunning?: boolean; error?: string }>;
  ptyWrite: (payload: { agentId: string; data: string }) => Promise<boolean>;
  ptyResize: (payload: { agentId: string; cols: number; rows: number }) => Promise<boolean>;
  ptyStop: (agentId: string) => Promise<boolean>;
  ptyBuffer: (agentId: string) => Promise<{ status: AgentRunStatus; data: string; plain: string; seq?: number }>;
  ptyStatuses: () => Promise<Record<string, AgentRunStatus>>;
  ptyActivity: () => Promise<Record<string, 'starting' | 'working' | 'waiting' | 'needs-you' | 'quota'>>;
  detectAlacritty?: () => Promise<{ available: boolean; path: string | null }>;
  openAlacritty?: (payload: {
    room: Room;
    agent: Agent;
    theme: 'dark' | 'light';
  }) => Promise<{ ok: boolean; error?: string; resumed?: boolean; sessionId?: string | null }>;
  onPtyData: (cb: (payload: { agentId: string; data: string; seq?: number }) => void) => () => void;
  onPtyState: (cb: (payload: PtyStateEvent) => void) => () => void;
  onStateChanged: (cb: (state: AppState) => void) => () => void;
  onAgentDelegation?: (cb: (event: AgentDelegationEvent) => void) => () => void;
  browserSetVisible?: (visible: boolean) => Promise<{ ok: boolean; visible?: boolean; error?: string }>;
  browserSetBounds?: (bounds: BrowserBounds) => Promise<{ ok: boolean; error?: string }>;
  browserNavigate?: (url: string) => Promise<{ ok: boolean; url?: string; error?: string }>;
  browserAction?: (action: BrowserAction) => Promise<{ ok: boolean; error?: string }>;
  browserClose?: () => Promise<{ ok: boolean; error?: string }>;
  onBrowserState?: (cb: (event: BrowserStateEvent) => void) => () => void;
  detectIdes?: () => Promise<IdeOption[]>;
  openIde?: (payload: { ideId: string; workspacePath: string }) => Promise<{ ok: boolean; error?: string; ide?: string }>;
  osProfile?: () => Promise<OsProfile>;
  syncNativeTheme?: (mode: 'light' | 'dark' | 'system') => Promise<{ ok: boolean; mode: string; isDark: boolean }>;
  detectWsl?: () => Promise<{ available: boolean; distros: string[]; error?: string }>;
  openExternalTerminal?: (payload: { cwd?: string; title?: string }) => Promise<{ ok: boolean; kind?: string; bin?: string; error?: string }>;
  m5?: {
    officeCatalog: () => Promise<Record<string, unknown>>;
    validateGlb: (bytes: Uint8Array) => Promise<{ ok: true; value: { version: number; bytes: number; meshes: number } } | { ok: false; error: { code: string; message: string } }>;
    qaRunners: () => Promise<QaRunnerInfo[]>;
    authorizeCdp: (payload: { optIn: boolean; accountId: string; bannerAcknowledged: boolean }) => Promise<{ ok: true; value: { targetScope: string; bannerText: string } } | { ok: false; error: { code: string; message: string } }>;
    authorizePublish: (payload: { stagingPreviewed: boolean; humanApproved: boolean; previewUrl: string }) => Promise<{ ok: true; value: { approvedAt: string; previewUrl: string } } | { ok: false; error: { code: string; message: string } }>;
    windowsQuickstarts: () => Promise<Array<{ id: string; label: string; command: string }>>;
  };
  m6?: {
    createQrPairing: (payload: { magicDnsHost: string }) => Promise<{ ok: true; value: { code: string; host: string; exp: number; uri: string } } | { ok: false; error: { code: string; message: string } }>;
    auditLoopholes: (payload: { specText: string; domain?: string }) => Promise<{ ok: true; value: { totalFindings: number; criticalCount: number; findings: Array<{ id: string; severity: string; title: string; recommendation: string }> } } | { ok: false; error: { code: string; message: string } }>;
    verifyJiraReq: (payload: { workspacePath: string; issueKey: string; criteria: Array<{ id?: string; symbol?: string; text?: string }> }) => Promise<unknown>;
    trackers: () => Promise<Array<{ id: string; label: string; apiKind: string; docsHost: string }>>;
    lockScreenDigest: (payload: { projectName: string; agents: Array<{ name: string; status: string }>; pendingApprovals: number; burnUsd: number }) => Promise<{ headline: string; runningAgents: number; totalAgents: number }>;
    selectOptimalHost: (payload: { hosts: Array<Record<string, unknown>>; minFreeRamMb?: number }) => Promise<unknown>;
  };
  m2CliCatalog?: () => Promise<CliCatalogItem[]>;
  m2DiagnoseCli?: (providerId: string) => Promise<CliDiagnosis>;
  m2SecretBrokers?: () => Promise<SecretBrokerItem[]>;
  m2PolicySummary?: () => Promise<PolicySummary>;
  m2EvaluateCommand?: (payload: { command: string; turboEnabled?: boolean }) => Promise<PolicyEvaluation>;
  m2ScanUntrusted?: (text: string) => Promise<InjectionScanResult>;
  m2ValidateSql?: (payload: { sql: string; allowWrite?: boolean }) => Promise<SqlValidationResult>;
  architect?: {
    buildContext: (payload: {
      room: Room;
      autoApply?: boolean;
      scopePolicy?: Partial<AgentScope>;
    }) => Promise<{ ok: boolean; context: string; detectedClis: string[]; proposalFilePath?: string }>;
    parseBlueprint: (payload: {
      room: Room;
      rawText: string;
      submit?: boolean;
    }) => Promise<ArchitectParseResult>;
    scanProposal: (payload: {
      room: Room;
      agentId?: string | null;
    }) => Promise<ArchitectParseResult & { checkedSources?: string[]; /** The setup CLI that is still open for this project. */ runningAgent?: Agent | null }>;
    clearProposal: (roomId: string) => Promise<boolean>;
    applyBlueprint: (payload: {
      roomId: string;
      proposalId: string;
      proposalHash: string;
      approved: boolean;
      launch?: boolean;
    }) => Promise<ArchitectApplyResult>;
    startSession: (payload: {
      room: Room;
      provider: string;
      model?: string | null;
      autoApply?: boolean;
      initialPrompt?: string;
      forceRestart?: boolean;
      forceFreshSession?: boolean;
      cols?: number;
      rows?: number;
    }) => Promise<{
      ok: boolean;
      agentId?: string;
      agent?: Agent;
      context?: string;
      proposalFilePath?: string;
      cmd?: string;
      error?: string;
    }>;
    onProposal?: (cb: (payload: ArchitectParseResult & { roomId: string }) => void) => () => void;
  };
  orchestration?: {
    handoff: (payload: {
      roomId: string;
      taskId: string;
      fromAgent: string;
      toAgent: string;
      featureSummary: string;
      gitDiff?: string;
      touchedFiles?: string[];
      residualRisks?: string[];
      testInstructions: string[];
      maxCycles?: number;
      humanOverride?: boolean;
    }) => Promise<{ ok: boolean; entry?: StructuredHandoffPayload; task?: TaskItem; quarantined?: boolean; error?: string; code?: string }>;
    manifestSync: (payload: {
      roomId: string;
      excludeAgentsDir?: boolean;
    }) => Promise<{ ok: boolean; manifestPath?: string; agentCount?: number; writtenFiles?: string[]; error?: string }>;
    manifestImport: (payload: {
      roomId: string;
    }) => Promise<{ ok: boolean; room?: Room; created?: string[]; updated?: string[]; error?: string }>;
    worktreeEnsure: (payload: {
      roomId: string;
      ticketId: string;
      agentId: string;
      mode?: 'internal' | 'external';
      ttlHours?: number;
    }) => Promise<{ ok: boolean; reused?: boolean; lease?: WorktreeLeaseInfo; error?: string; code?: string }>;
    worktreeList: (payload: {
      workspacePath: string;
    }) => Promise<{ ok: boolean; leases?: WorktreeLeaseInfo[]; error?: string }>;
    worktreeReap: (payload: {
      workspacePath: string;
      dryRun?: boolean;
    }) => Promise<{
      ok: boolean;
      removed?: Array<{ ticketId: string; branchName: string }>;
      protectedDirty?: Array<{ ticketId: string; dirtyFiles: string[] }>;
      awaitingMerge?: Array<{ ticketId: string; branchName: string }>;
      error?: string;
    }>;
    unmergedTickets: (roomId: string) => Promise<string[]>;
    ticketChanges: (payload: { roomId: string; taskId: string }) => Promise<{ ok: boolean; files?: string[]; diff?: string; truncated?: boolean; error?: string }>;
    mergeTickets: (payload: { roomId: string; ticketIds: string[] }) => Promise<{ ok: boolean; merged: string[]; files?: string[]; error?: string }>;
    worktreeRemove: (payload: {
      workspacePath: string;
      ticketId: string;
      force?: boolean;
    }) => Promise<{ ok: boolean; removed?: boolean; error?: string; code?: string }>;
  };
  milestones?: {
    create: (payload: {
      roomId: string;
      title: string;
      code?: string;
      sprint?: string;
      objective?: string;
      success_criteria?: string[];
      target_date?: string | null;
      owner_agent_id?: string | null;
    }) => Promise<{ ok: boolean; milestone?: MilestoneItem; room?: Room; error?: string }>;
    propose: (payload: {
      roomId: string;
      milestoneId: string;
      tasks: Array<Partial<MilestoneProposedTask> & { title: string }>;
    }) => Promise<{ ok: boolean; milestone?: MilestoneItem; room?: Room; error?: string }>;
    approve: (payload: {
      roomId: string;
      milestoneId: string;
      humanApproved: boolean;
      editedTasks?: Array<Partial<MilestoneProposedTask> & { title: string }> | null;
    }) => Promise<{ ok: boolean; createdTasks?: TaskItem[]; room?: Room; error?: string }>;
    transition: (payload: {
      roomId: string;
      milestoneId: string;
      targetStatus: MilestoneStatus;
      humanApproved?: boolean;
      humanOverride?: boolean;
      reason?: string;
    }) => Promise<{ ok: boolean; idempotent?: boolean; room?: Room; error?: string }>;
  };
  reports: {
    open: (payload: { roomId: string; reportId: string }) => Promise<{ ok: boolean; url?: string; error?: string }>;
    savePdf: (payload: { roomId: string; reportId: string }) => Promise<{ ok: boolean; path?: string; canceled?: boolean; error?: string }>;
    publish: (payload: {
      roomId: string;
      trigger: ReportTrigger;
      title: string;
      verdict: ExecutiveReport['verdict'];
      executive_summary: string;
      findings?: string[];
      decisions_needed?: string[];
      evidence_refs?: string[];
      milestone_id?: string | null;
      ticket_id?: string | null;
      mail_id?: string | null;
      author_agent?: string;
      majorOnly?: boolean;
    }) => Promise<{ ok: boolean; report?: ExecutiveReport; room?: Room; error?: string }>;
  };
  mailDecide?: (payload: {
    roomId: string;
    mailId: string;
    action: 'wake' | 'accept' | 'reject';
    reason?: string;
    humanOverride?: boolean;
  }) => Promise<{ ok: boolean; idempotent?: boolean; mail?: MailMessage; revisionMail?: MailMessage | null; room?: Room; error?: string; code?: string }>;
  qa?: {
    discover: (workspacePath?: string) => Promise<{ ok: boolean; tools: QaToolInfo[] }>;
    run: (payload: {
      runnerId: string;
      workspacePath?: string;
      options?: Record<string, string>;
    }) => Promise<{ ok: boolean; summary?: TestRunSummary; error?: string; code?: string }>;
  };
  integrations?: {
    list: (roomId: string) => Promise<{ ok: boolean; integrations: EnterpriseIntegrationConfig[]; brokers: string[] }>;
    configure: (payload: {
      roomId: string;
      id: string;
      patch: { baseUrl?: string; secretRef?: string; enabled?: boolean };
    }) => Promise<{ ok: boolean; integration?: EnterpriseIntegrationConfig; integrations?: EnterpriseIntegrationConfig[]; error?: string; code?: string }>;
    probe: (payload: {
      roomId: string;
      id: string;
    }) => Promise<{ ok: boolean; integration?: EnterpriseIntegrationConfig; integrations?: EnterpriseIntegrationConfig[]; error?: string }>;
    authorize: (payload: {
      integrationId: string;
      action: string;
      humanApproved: boolean;
      reason?: string;
    }) => Promise<{ ok: boolean; gated?: boolean; error?: string; code?: string }>;
  };
}

export interface QaRunnerInfo {
  id: string;
  label: string;
  available: boolean;
  optInRequired: boolean;
  banner: string | null;
  description: string;
}

export interface OsProfile {
  id: string;
  label: string;
  primaryTarget: 'AppImage' | 'exe' | 'source';
  targets: string[];
  ptyBackend: string;
  defaultShell: string;
  shellHint: string;
  terminalPopout: string;
  openProjectShortcut: string;
  modKey: string;
  windowFrame: string;
  dataDirHint: string;
  installGuide: string;
  uninstallGuide: string;
  fontFamily: string;
  monoFamily: string;
  primaryFocus: boolean;
}

export interface CliCatalogItem {
  id: string;
  label: string;
  bin: string;
  turboFlags: string[];
  supportsResume: boolean;
  supportsMcp: boolean;
  profileEnv: string | null;
  effortFlag: string | null;
}

export interface CliDiagnosis {
  ok: boolean;
  code?: string;
  provider?: string;
  label?: string;
  binary?: string;
  binaryPath?: string;
  message?: string;
  remediation?: string;
  supportsResume?: boolean;
  supportsMcp?: boolean;
}

export interface SecretBrokerItem {
  id: string;
  label: string;
  cli: string;
  mode: string;
}

export interface PolicySummary {
  turboSkips: string[];
  alwaysAsks: Array<{ id: string; severity: string; reason: string }>;
}

export interface PolicyEvaluation {
  action: 'allow' | 'ask';
  ruleId: string;
  severity: string;
  reason: string;
}

export interface InjectionScanResult {
  safe: boolean;
  riskScore: number;
  findings: Array<{ id: string; weight: number; message: string }>;
}

export interface SqlValidationResult {
  ok: boolean;
  value?: { query: string; readOnly: boolean };
  error?: { code: string; message: string };
}

declare global {
  /** The version in package.json, set by Vite at build time. */
  const __APP_VERSION__: string;

  interface Window {
    nateroAPI: NateroAPI;
  }
}

export const BUILTIN_CAPABILITIES = [
  'shell',
  'fs_read',
  'fs_write',
  'git',
  'network',
  'browser',
  'chrome',
  'device',
  'desktop_apps',
  'mcp',
  'spawn_agents',
  'coordinator',
];

export interface RolePreset {
  id: string;
  label: string;
  shortName: string;
  color: string;
  coordinator?: boolean;
  description: string;
  defaultPrompt: string;
  defaultCaps: string[];
}

export const ROLE_PRESETS: RolePreset[] = [
  {
    id: 'coordinator',
    label: 'Team Lead / Orchestrator',
    shortName: 'Lead',
    color: '#fb923c',
    coordinator: true,
    description: 'Primary CLI that directs, spawns, launches, and coordinates all other agents in this project.',
    defaultPrompt:
      'You are the Team Lead & Orchestrator for this project inside Natero. Break down user goals, delegate tasks to specialized agents via your `natero` MCP tools (`agents_list`, `agents_delegate`, `agents_send`, `agents_output`), monitor their progress, synthesize results, and maintain shared project memory.',
    defaultCaps: ['shell', 'fs_read', 'fs_write', 'git', 'mcp', 'spawn_agents', 'coordinator'],
  },
  {
    id: 'architect',
    label: 'Software Architect',
    shortName: 'Architect',
    color: '#f59e0b',
    description: 'System design, architectural decisions, API contracts, and technical strategy.',
    defaultPrompt:
      'You are the Software Architect. Focus on modular architecture, clean boundaries, scalability, and reviewing high-impact design trade-offs.',
    defaultCaps: ['shell', 'fs_read', 'fs_write', 'git', 'mcp', 'spawn_agents'],
  },
  {
    id: 'fullstack',
    label: 'Fullstack Developer',
    shortName: 'Fullstack',
    color: '#5bb797',
    description: 'End-to-end feature implementation across frontend, backend, database, and tests.',
    defaultPrompt:
      'You are a Senior Fullstack Developer. Implement complete features cleanly across frontend and backend with proper error handling and tests.',
    defaultCaps: ['shell', 'fs_read', 'fs_write', 'git', 'browser', 'mcp'],
  },
  {
    id: 'frontend',
    label: 'Frontend Engineer',
    shortName: 'Frontend',
    color: '#38bdf8',
    description: 'UI components, responsive layout, design polish, accessibility, and state management.',
    defaultPrompt:
      'You are a Frontend Engineer. Craft polished, accessible, responsive interfaces with crisp typography, smooth interactions, and clean component architecture.',
    defaultCaps: ['shell', 'fs_read', 'fs_write', 'git', 'browser', 'chrome'],
  },
  {
    id: 'backend',
    label: 'Backend Engineer',
    shortName: 'Backend',
    color: '#a78bfa',
    description: 'APIs, database schemas, services, performance, and server-side reliability.',
    defaultPrompt:
      'You are a Backend Engineer. Build robust, well-typed APIs, clean data models, and reliable server-side logic.',
    defaultCaps: ['shell', 'fs_read', 'fs_write', 'git', 'network', 'mcp'],
  },
  {
    id: 'devops',
    label: 'DevOps Engineer',
    shortName: 'DevOps',
    color: '#fb7185',
    description: 'CI/CD pipelines, Docker, packaging, deployment automation, and observability.',
    defaultPrompt:
      'You are a DevOps Engineer. Automate builds, packaging, CI/CD, containers, and reliable deployments.',
    defaultCaps: ['shell', 'fs_read', 'fs_write', 'git', 'network'],
  },
  {
    id: 'security',
    label: 'Security Engineer',
    shortName: 'Security',
    color: '#f87171',
    description: 'Security audits, vulnerability analysis, secret hygiene, and threat modeling.',
    defaultPrompt:
      'You are a Security Engineer. Audit code for vulnerabilities, injection risks, auth flaws, and insecure defaults.',
    defaultCaps: ['shell', 'fs_read', 'git', 'mcp'],
  },
  {
    id: 'qa',
    label: 'QA & Test Engineer',
    shortName: 'QA',
    color: '#34d399',
    description: 'Unit, integration, and end-to-end tests, regression checks, and bug verification.',
    defaultPrompt:
      'You are a QA Engineer. Design and run thorough automated tests, verify edge cases, and report reproducible defects.',
    defaultCaps: ['shell', 'fs_read', 'fs_write', 'git', 'browser'],
  },
  {
    id: 'mobile',
    label: 'Mobile Developer',
    shortName: 'Mobile',
    color: '#2dd4bf',
    description: 'iOS, Android, React Native, and Flutter app development and device testing.',
    defaultPrompt:
      'You are a Mobile Developer. Build performant, native-feeling mobile experiences and verify across device targets.',
    defaultCaps: ['shell', 'fs_read', 'fs_write', 'git', 'device'],
  },
  {
    id: 'researcher',
    label: 'Researcher',
    shortName: 'Research',
    color: '#c084fc',
    description: 'Deep codebase exploration, documentation research, and comparative technical analysis.',
    defaultPrompt:
      'You are a Technical Researcher. Investigate codebases, libraries, and architectures thoroughly and produce clear evidence-backed findings.',
    defaultCaps: ['shell', 'fs_read', 'network', 'browser', 'mcp'],
  },
  {
    id: 'pm',
    label: 'Product Manager',
    shortName: 'PM',
    color: '#e879f9',
    description: 'Task breakdown, requirements, milestones, prioritization, and backlog management.',
    defaultPrompt:
      'You are a Product Manager. Clarify scope, organize the project backlog into crisp actionable tickets, and track delivery.',
    defaultCaps: ['fs_read', 'mcp', 'coordinator'],
  },
  {
    id: 'git',
    label: 'Git Specialist',
    shortName: 'Git',
    color: '#f97316',
    description: 'Branch workflows, rebasing, conflict resolution, release tagging, and repo hygiene.',
    defaultPrompt:
      'You are a Git Specialist. Maintain clean commit history, resolve merge conflicts safely, and manage branches and releases.',
    defaultCaps: ['shell', 'fs_read', 'fs_write', 'git'],
  },
  {
    id: 'brainstormer',
    label: 'Brainstormer',
    shortName: 'Ideas',
    color: '#facc15',
    description: 'Creative ideation, alternative approaches, and rapid prototyping concepts.',
    defaultPrompt:
      'You are a Creative Brainstormer. Challenge assumptions, propose fresh alternatives, and help explore the best product and technical directions.',
    defaultCaps: ['fs_read', 'mcp'],
  },
  {
    id: 'custom',
    label: 'Custom Agent',
    shortName: 'Custom',
    color: '#94a3b8',
    description: 'Fully custom role with your own unlimited system prompt, memory, and capacities.',
    defaultPrompt: '',
    defaultCaps: ['shell', 'fs_read', 'fs_write', 'git', 'mcp'],
  },
];

export interface ProviderPreset {
  id: string;
  label: string;
  binary: string;
  badge: string;
  hint: string;
}

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'commandcode',
    label: 'CommandCode CLI',
    binary: 'cmd',
    badge: 'DeepSeek 4.1',
    hint: 'Interactive `cmd` CLI with -m, --effort high, --local-only OmniRoute & native MCP',
  },
  {
    id: 'antigravity',
    label: 'Antigravity CLI',
    binary: 'agy',
    badge: 'Recommended',
    hint: 'Interactive `agy` CLI with --prompt-interactive & full tool orchestration',
  },
  {
    id: 'claude',
    label: 'Claude Code',
    binary: 'claude',
    badge: 'Anthropic',
    hint: 'Interactive `claude` CLI with --append-system-prompt',
  },
  {
    id: 'codex',
    label: 'Codex CLI',
    binary: 'codex',
    badge: 'OpenAI',
    hint: 'Interactive `codex` CLI with developer_instructions injection',
  },
  {
    id: 'opencode',
    label: 'OpenCode',
    binary: 'opencode',
    badge: 'Multi-Model',
    hint: 'Interactive `opencode` TUI agent (supports free DeepSeek v4.1 Flash)',
  },
  {
    id: 'kilocode',
    label: 'Kilo Code',
    binary: 'kilo',
    badge: 'Free Models',
    hint: 'Interactive `kilo` CLI with MCP, auto-resume & 11+ free models',
  },
  {
    id: 'freebuff',
    label: 'Freebuff',
    binary: 'freebuff',
    badge: 'Free · No Key',
    hint: 'Free ad-supported `freebuff` CLI (`--trust-agents`, zero API key)',
  },
  {
    id: 'gemini',
    label: 'Gemini CLI',
    binary: 'gemini',
    badge: 'Google',
    hint: 'Interactive `gemini` CLI',
  },
  {
    id: 'kiro',
    label: 'Kiro CLI',
    binary: 'kiro-cli',
    badge: 'AWS',
    hint: 'Interactive `kiro-cli chat`',
  },
  {
    id: 'aider',
    label: 'Aider',
    binary: 'aider',
    badge: 'Pair',
    hint: 'Interactive `aider` git pair programmer',
  },
  {
    id: 'copilot',
    label: 'GitHub Copilot CLI',
    binary: 'copilot',
    badge: 'GitHub',
    hint: 'Interactive `copilot` CLI',
  },
  {
    id: 'goose',
    label: 'Goose',
    binary: 'goose',
    badge: 'Block',
    hint: 'Interactive `goose session`',
  },
  {
    id: 'qwen',
    label: 'Qwen Code',
    binary: 'qwen',
    badge: 'Alibaba',
    hint: 'Interactive `qwen` CLI',
  },
  {
    id: 'shell',
    label: 'Interactive Shell',
    binary: 'shell',
    badge: 'Terminal',
    hint: 'Full interactive login shell with `natero-ctl` in PATH',
  },
  {
    id: 'custom',
    label: 'Custom CLI Executable',
    binary: 'custom',
    badge: 'Any Binary',
    hint: 'Specify any executable path in Agent Studio',
  },
];

export const AGENT_COLOR_SWATCHES = [
  '#fb923c',
  '#f59e0b',
  '#5bb797',
  '#38bdf8',
  '#a78bfa',
  '#fb7185',
  '#34d399',
  '#2dd4bf',
  '#c084fc',
  '#e879f9',
  '#f97316',
  '#facc15',
  '#6ea8f7',
  '#94a3b8',
];

export function projectAccentColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AGENT_COLOR_SWATCHES[hash % AGENT_COLOR_SWATCHES.length];
}

export function shortenPath(fullPath: string): string {
  if (!fullPath) return '';
  return fullPath.replace(/^\/home\/[^/]+/, '~').replace(/^\/Users\/[^/]+/, '~');
}

export function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return iso.slice(0, 10);
}

export function bestDetectedAiProvider(
  detectedClis: Record<string, string | null>
): ProviderPreset | null {
  const priority = ['antigravity', 'claude', 'codex', 'opencode', 'gemini', 'kiro', 'aider', 'copilot', 'goose', 'qwen'];
  for (const id of priority) {
    if (detectedClis[id]) {
      return PROVIDER_PRESETS.find((p) => p.id === id) || null;
    }
  }
  return null;
}

/** Same rule as divisionOf in electron/orchestration/shared-context.cjs. */
export function divisionOf(agent: Agent): string {
  if (agent.coordinator) return 'executive';
  return (agent.scope?.wing || agent.group || agent.division || 'team').trim().toLowerCase();
}

export function buildEffectivePromptPreview(agent: Agent, sharedMemory: MemoryNote[]): string {
  if (agent.minimal_system_prompt) {
    return agent.custom_system_prompt || '';
  }
  const parts: string[] = [];
  parts.push(`# Agent: ${agent.name} (role: ${agent.role}${agent.coordinator ? ', Coordinator / Orchestrator' : ''})`);
  if (agent.custom_system_prompt.trim()) {
    parts.push(agent.custom_system_prompt.trim());
  }
  if (agent.capacities.capabilities.length > 0) {
    parts.push(
      `## Capacities\nCapabilities: ${agent.capacities.capabilities.join(', ')}\nSkills: ${agent.capacities.skills.join(', ') || 'none'}\nToolkits: ${agent.capacities.toolkits.join(', ') || 'none'}\nLimits: ${agent.capacities.unlimited ? 'unlimited' : 'custom'}`
    );
  }
  if (agent.scope) {
    const scopeLines = [
      '## Scope & Guardrails (Auto-Enforced by Natero)',
      `- Wing: ${agent.scope.wing}`,
      `- Access: ${agent.scope.access}${agent.scope.noCodeEdit ? ' (no code edits allowed)' : ''}`,
      `- Allowed Paths: ${agent.scope.allowedPaths.length > 0 ? agent.scope.allowedPaths.join(', ') : '(workspace default)'}`,
      `- Denied Paths: ${agent.scope.deniedPaths.length > 0 ? agent.scope.deniedPaths.join(', ') : '(none specified)'}`,
    ];
    if (agent.scope.rules.length > 0) {
      scopeLines.push('- Rules:', ...agent.scope.rules.map((r) => `  - ${r}`));
    }
    parts.push(scopeLines.join('\n'));
  }
  if (agent.memory_mode === 'read' || agent.memory_mode === 'read-write') {
    if (agent.memory_notes.length > 0) {
      parts.push('## Agent Memory\n' + agent.memory_notes.map((n) => `- **${n.key}**: ${n.content}`).join('\n'));
    }
    const shared = sharedMemory.filter((n) => agent.coordinator || !n.division || n.division === divisionOf(agent));
    if (shared.length > 0) {
      parts.push('## Shared Project Memory\n' + shared.map((n) => `- **${n.key}**: ${n.content}`).join('\n'));
    }
  }
  parts.push(
    '## Native Natero System Context (Auto-Injected)\n- MCP tools attached: agents_list, agents_delegate, agents_send, agents_output, agents_create, agents_update, agents_stop, blueprint_preview, context_get, memory_list, memory_save, tasks_list, tasks_add, tasks_move, tasks_update, mail_send, mail_list\n- A current project brief (milestones, tickets, news from other agents) is added at every start.\n- Never waste turns scanning local ~/.gemini/config/skills; call Natero MCP tools directly.'
  );
  return parts.join('\n\n');
}

export interface CliModelList {
  supported: boolean;
  models: Array<{ id: string; label: string }>;
  error: string | null;
}
