import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  FileCode2,
  GitBranch,
  GitCommit,
  Mail,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Zap,
} from 'lucide-react';
import { Agent, AgentRunStatus, Room, TaskItem, formatRelativeTime } from '../types';
import { ActionButton } from './ActionButton';
import { WorktreePanel } from './WorktreePanel';

type EngSubTab = 'cli' | 'branches' | 'changelog' | 'handoffs';

interface SdlcSnapshot {
  isGitRepo: boolean;
  branch: string | null;
  ahead: number;
  behind: number;
  dirtyCount: number;
  branches: Array<{ name: string; current: boolean; sha?: string }>;
  commits: Array<{ sha: string; subject: string; date?: string; group?: string; ticketId?: string | null }>;
  draftChangelogMd: string;
}

interface Props {
  room: Room;
  selectedAgent: Agent | null;
  statusByAgent: Record<string, AgentRunStatus>;
  renderLiveCli: () => React.ReactNode;
  onNotify: (msg: string) => void;
  onOpenStudioFailover?: () => void;
}

function isEngineeringAgent(a: Agent): boolean {
  if (a.division === 'engineering') return true;
  if (a.division === 'business') return false;
  return !/growth|ads|marketing|sales|social|copy|content|gtm/i.test(`${a.role} ${a.name}`);
}

export const EngineeringPane: React.FC<Props> = ({
  room,
  selectedAgent,
  statusByAgent,
  renderLiveCli,
  onNotify,
  onOpenStudioFailover,
}) => {
  const [subTab, setSubTab] = useState<EngSubTab>('cli');
  const [sdlc, setSdlc] = useState<SdlcSnapshot | null>(null);
  const [worktrees, setWorktrees] = useState<Array<{ id?: string; ticketId?: string; agentId?: string; branchName: string; worktreePath: string; status: string }>>([]);
  const [showWorktreeModal, setShowWorktreeModal] = useState(false);
  const [failoverSummary, setFailoverSummary] = useState<{ proxyAlive: boolean; openCount: number; nodeVer?: string } | null>(null);
  const [loadingSdlc, setLoadingSdlc] = useState(false);
  const [showExplain, setShowExplain] = useState(true);

  const engAgents = useMemo(() => room.agents.filter(isEngineeringAgent), [room.agents]);
  const engAgentIds = useMemo(() => new Set(engAgents.map((a) => a.id)), [engAgents]);
  const engAgentNames = useMemo(() => new Set(engAgents.map((a) => a.name.toLowerCase())), [engAgents]);

  const engTasks = useMemo<TaskItem[]>(
    () => room.tasks.filter((t) => !t.assigned_agent_id || engAgentIds.has(t.assigned_agent_id)),
    [room.tasks, engAgentIds]
  );

  const engMail = useMemo(
    () =>
      (room.mail || [])
        .filter((m) => engAgentNames.has(String(m.from || '').toLowerCase()) || engAgentNames.has(String(m.to || '').toLowerCase()))
        .slice(-30)
        .reverse(),
    [room.mail, engAgentNames]
  );

  const loadSdlc = async () => {
    setLoadingSdlc(true);
    try {
      const api = (window.nateroAPI as any)?.engineering;
      if (api?.getSdlcSnapshot) {
        const res = await api.getSdlcSnapshot(room.id);
        if (res?.ok) setSdlc(res);
      }
      if (window.nateroAPI.orchestration?.worktreeList) {
        const wres = await window.nateroAPI.orchestration.worktreeList({ workspacePath: room.workspace_path });
        if (wres?.ok) {
          setWorktrees((wres.leases || []).filter((l: any) => l.status !== 'removed'));
        }
      }
      const fApi = (window.nateroAPI as any)?.failover;
      if (fApi?.getStatus) {
        const fres = await fApi.getStatus(room.id);
        if (fres?.ok) {
          const openCount = (fres.routes || []).filter((r: any) => r.state === 'OPEN_COOLDOWN' || r.state === 'EXHAUSTED_ALL').length;
          setFailoverSummary({
            proxyAlive: Boolean(fres.proxyAlive),
            openCount,
            nodeVer: fres.nodeRuntime?.version,
          });
        }
      }
    } finally {
      setLoadingSdlc(false);
    }
  };

  useEffect(() => {
    loadSdlc();
  }, [room.id, subTab]);

  return (
    <div className="eng-pane-root">
      {showExplain && (
        <div className="natero-orient-strip">
          <div className="natero-orient-left">
            <ShieldCheck size={14} />
            <span>
              <strong>Engineering SDLC Bulkhead:</strong> Strictly isolated from Business/Ads/GTM context so coding agents suffer zero context rot. Control Live CLIs, Git branches, 24h worktrees, draft changelogs, and technical handoffs here.
            </span>
          </div>
          <button type="button" className="natero-orient-close" onClick={() => setShowExplain(false)}>
            Got it
          </button>
        </div>
      )}

      <div className="eng-subbar">
        <div className="eng-subtabs" role="tablist">
          <button type="button" className={`eng-subtab ${subTab === 'cli' ? 'active' : ''}`} onClick={() => setSubTab('cli')}>
            <Terminal size={13} /> Live CLI ({engAgents.length})
          </button>
          <button type="button" className={`eng-subtab ${subTab === 'branches' ? 'active' : ''}`} onClick={() => setSubTab('branches')}>
            <GitBranch size={13} /> Branches &amp; Worktrees
            {sdlc?.branch && <span className="eng-pill mono">{sdlc.branch}</span>}
          </button>
          <button type="button" className={`eng-subtab ${subTab === 'changelog' ? 'active' : ''}`} onClick={() => setSubTab('changelog')}>
            <GitCommit size={13} /> Commits &amp; Changelog
          </button>
          <button type="button" className={`eng-subtab ${subTab === 'handoffs' ? 'active' : ''}`} onClick={() => setSubTab('handoffs')}>
            <Mail size={13} /> Tech Handoffs ({engMail.length})
          </button>
        </div>

        <div className="eng-status-right">
          <button
            type="button"
            className="eng-failover-pill"
            onClick={() => onOpenStudioFailover?.()}
            title="Inspect OmniRoute / 9Router Auto-Switch Failover policy in Studio"
          >
            <Zap size={12} />
            <span>
              {failoverSummary?.proxyAlive ? 'OmniRoute Active' : 'Direct CLI'}
              {failoverSummary && failoverSummary.openCount > 0 ? ` · ${failoverSummary.openCount} cooldown` : ' · Ready'}
            </span>
          </button>
          {selectedAgent && statusByAgent[selectedAgent.id] === 'running' && (
            <ActionButton
              variant="secondary"
              size="sm"
              loadingLabel="Handing off…"
              successLabel="Handed Off"
              icon={<Activity size={12} />}
              onAction={async () => {
                const fApi = (window.nateroAPI as any)?.failover;
                if (!fApi?.triggerWarmHandoff) {
                  onNotify('Warm handoff bridge initializing…');
                  return { ok: false, error: 'Warm handoff bridge unavailable' };
                }
                const res = await fApi.triggerWarmHandoff(room.id, selectedAgent.id);
                if (res?.ok) {
                  onNotify(`Warm handoff executed (${res.toProvider || 'next healthy CLI'})`);
                  return { ok: true, receiptTitle: 'Warm Handoff Executed', receiptDetail: String(res.toProvider || 'next healthy CLI') };
                }
                onNotify(res?.error || 'No alternate healthy CLI available for warm handoff');
                return { ok: false, error: res?.error || 'No alternate healthy CLI available' };
              }}
            >
              Warm Handoff
            </ActionButton>
          )}
          <button type="button" className="btn btn-sm" onClick={loadSdlc} disabled={loadingSdlc}>
            <RefreshCw size={12} />
          </button>
        </div>
      </div>

      {subTab === 'cli' && <div className="eng-cli-host">{renderLiveCli()}</div>}

      {subTab === 'branches' && (
        <div className="eng-section-stack">
          <div className="panel-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div>
                <h4 style={{ margin: 0 }}>Git Repository Topology</h4>
                <span className="opc-chart-sub">
                  {sdlc?.isGitRepo
                    ? `Branch: ${sdlc.branch || 'detached'} · Ahead ${sdlc.ahead} / Behind ${sdlc.behind} · ${sdlc.dirtyCount} uncommitted change(s)`
                    : 'This folder is not a Git repository yet.'}
                </span>
              </div>
              <span className="eng-pill mono">{(sdlc?.branches || []).length} local branches</span>
            </div>
            {(sdlc?.branches || []).length > 0 && (
              <div className="eng-branch-list">
                {sdlc!.branches.map((b) => (
                  <div key={b.name} className={`eng-branch-chip ${b.current ? 'current' : ''}`}>
                    <GitBranch size={12} />
                    <span className="mono">{b.name}</span>
                    {b.current && <span className="opc-badge-ok">HEAD</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="panel-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div>
                <h4 style={{ margin: 0 }}>Isolated Git Worktrees ({worktrees.length})</h4>
                <span className="opc-chart-sub">
                  Parallel IC branches isolated under <code>.worktrees/&lt;ticket-id&gt;</code> (registered in <code>.git/info/exclude</code>, 24h TTL).
                </span>
              </div>
              <button type="button" className="btn btn-sm" onClick={() => setShowWorktreeModal(true)}>
                Manage Worktrees
              </button>
            </div>
            {worktrees.length === 0 ? (
              <p className="opc-chart-sub">No active worktree leases. Dispatch a ticket with worktree isolation from Cockpit → Milestones &amp; Kanban.</p>
            ) : (
              <div className="eng-commit-list">
                {worktrees.map((wt) => (
                  <div key={wt.id || wt.branchName} className="eng-commit-row">
                    <span className="eng-pill mono">{wt.ticketId || 'WT'}</span>
                    <span className="mono eng-sha">{wt.branchName}</span>
                    <span className="eng-commit-subj mono" style={{ opacity: 0.78 }}>{wt.worktreePath}</span>
                    <span className="opc-badge-ok">{wt.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <WorktreePanel
            open={showWorktreeModal}
            workspacePath={room.workspace_path}
            onNotify={onNotify}
            onClose={() => {
              setShowWorktreeModal(false);
              void loadSdlc();
            }}
          />
        </div>
      )}

      {subTab === 'changelog' && (
        <div className="eng-two-col">
          <div className="panel-card">
            <h4 style={{ margin: '0 0 10px' }}>Recent Commits ({(sdlc?.commits || []).length})</h4>
            {(sdlc?.commits || []).length === 0 ? (
              <p className="opc-chart-sub">No commits detected in this workspace yet.</p>
            ) : (
              <div className="eng-commit-list">
                {sdlc!.commits.map((c) => (
                  <div key={c.sha} className="eng-commit-row">
                    <span className="mono eng-sha">{c.sha.slice(0, 7)}</span>
                    <span className="eng-commit-subj">{c.subject}</span>
                    {c.ticketId && <span className="eng-pill mono">{c.ticketId}</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="panel-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h4 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
                <FileCode2 size={14} /> Auto-Grouped Draft Changelog
              </h4>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  if (sdlc?.draftChangelogMd) {
                    navigator.clipboard?.writeText(sdlc.draftChangelogMd);
                    onNotify('Copied draft changelog Markdown');
                  }
                }}
              >
                Copy MD
              </button>
            </div>
            <pre className="eng-changelog-pre">{sdlc?.draftChangelogMd || '# No Conventional Commits found yet'}</pre>
          </div>
        </div>
      )}

      {subTab === 'handoffs' && (
        <div className="eng-two-col">
          <div className="panel-card">
            <h4 style={{ margin: '0 0 10px' }}>Engineering Ticket Lineage ({engTasks.length})</h4>
            {engTasks.length === 0 ? (
              <p className="opc-chart-sub">No engineering tickets assigned yet. Decompose a Milestone in Cockpit → Milestones &amp; Kanban.</p>
            ) : (
              <div className="eng-commit-list">
                {engTasks.map((t) => (
                  <div key={t.id} className="eng-commit-row">
                    <span className="eng-pill mono">{t.ticket_id || t.id.slice(0, 8)}</span>
                    <span className="eng-commit-subj">{t.title}</span>
                    <span className="eng-pill">{t.status}</span>
                    <span className="opc-chart-sub">
                      cyc {t.cycle_count || 0}/{t.max_cycles || 3}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="panel-card">
            <h4 style={{ margin: '0 0 10px' }}>Technical Mail &amp; Handoff Log ({engMail.length})</h4>
            {engMail.length === 0 ? (
              <p className="opc-chart-sub">Zero technical handoff messages yet. Non-technical business/GTM messages are automatically filtered out.</p>
            ) : (
              <div className="eng-commit-list">
                {engMail.map((m) => (
                  <div key={m.id} className="eng-mail-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                      <strong>
                        {m.from} → {m.to}
                      </strong>
                      <span className="opc-chart-sub">{formatRelativeTime(m.created_at)}</span>
                    </div>
                    <div style={{ fontSize: 12.5, fontWeight: 600, marginTop: 2 }}>{m.subject}</div>
                    <div className="opc-chart-sub" style={{ marginTop: 4, whiteSpace: 'pre-wrap' }}>
                      {String(m.body || '').slice(0, 260)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
