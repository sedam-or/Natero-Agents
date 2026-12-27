import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Brain,
  ChevronDown,
  Code2,
  Compass,
  Copy,
  Crown,
  Eye,
  FolderOpen,
  FolderPlus,
  GitBranch,
  Globe,
  Kanban,
  Mail,
  MonitorPlay,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Plug,
  Plus,
  Scale,
  Search,
  Shield,
  Sliders,
  Smartphone,
  Square,
  Sun,
  Terminal,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  Agent,
  AgentDelegationEvent,
  AgentRunStatus,
  AppState,
  IdeOption,
  MailMessage,
  MilestoneItem,
  PROVIDER_PRESETS,
  Room,
  TaskItem,
  TaskStatus,
  projectAccentColor,
  shortenPath,
} from './types';
import { ProjectMenu } from './components/ProjectMenu';
import { TeamSetupWizard } from './components/TeamSetupWizard';
import { AgentStudio } from './components/AgentStudio';
import { AgentSessionMeta, ConsoleWorkspace } from './components/ConsoleWorkspace';
import { MemoryVault } from './components/MemoryVault';
import { BacklogBoard } from './components/BacklogBoard';
import { InboxTab, MailInbox } from './components/MailInbox';
import { NateroMascot } from './components/NateroMascot';
import { InlineBrowserPane } from './components/InlineBrowserPane';
import { M2ControlPanel } from './components/M2ControlPanel';
import { M3SetupWizards } from './components/M3SetupWizards';
import {
  DisagreementLedgerDrawer,
  DiversityReviewItem,
  INITIAL_LEDGER,
  INITIAL_REVIEWS,
  LedgerDecisionEntry,
} from './components/DisagreementLedgerDrawer';
import { getRoleAvatarUrl } from './utils/roleAvatar';
import { SetupArchitectPane } from './components/SetupArchitectPane';
import { QaRunnersDrawer } from './components/QaRunnersDrawer';
import { M6RemoteDrawer } from './components/M6RemoteDrawer';
import { CommandCenterPane } from './components/CommandCenterPane';
import { TooltipProvider } from './components/TooltipProvider';
import { RecoveryScreen, RoleImportDialog, SafetyBanners } from './components/SafetyPanels';
import { createStateSync } from './state-sync';
import { NateroLogoMark } from './components/NateroLogoMark';
import { ToolsHubPane } from './components/ToolsHubPane';
import { PreviewStudioPane } from './components/PreviewStudioPane';
import { EngineeringPane } from './components/EngineeringPane';
import { OrientationBar } from './components/OrientationBar';
import { nextStep, type AgentActivity, type NextAction } from './utils/next-step';

type ScreenMode = 'projects' | 'workspace';
type TabId = 'command' | 'console' | 'studio' | 'memory' | 'backlog' | 'mail' | 'preview' | 'tools' | 'browser';
type AgentStatusFilter = 'all' | 'live' | 'idle';

const TAB_LABELS: Record<TabId, string> = {
  command: 'Cockpit',
  backlog: 'Cockpit',
  console: 'Engineering',
  studio: 'Studio',
  memory: 'Knowledge',
  mail: 'Hub',
  preview: 'Hub',
  tools: 'Hub',
  browser: 'Hub',
};
const ACTIVITY_LABELS: Record<AgentActivity, string> = {
  starting: 'Starting',
  working: 'Working',
  waiting: 'Waiting',
  'needs-you': 'Needs you',
  quota: 'Out of quota',
};

export default function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [screen, setScreen] = useState<ScreenMode>('projects');
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('console');
  const [agentSearch, setAgentSearch] = useState('');
  const [agentFilter, setAgentFilter] = useState<AgentStatusFilter>('all');
  const [railCollapsed, setRailCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1180 : false
  );
  const userToggledRail = useRef(false);

  useEffect(() => {
    const onResize = () => {
      if (userToggledRail.current) return;
      setRailCollapsed(window.innerWidth < 1180);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const [activeBranch, setActiveBranch] = useState<string | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const current = localStorage.getItem('natero-theme');
      if (current === 'dark' || current === 'light') return current;
      const legacy = localStorage.getItem('melviro-theme');
      if (legacy === 'dark' || legacy === 'light') {
        localStorage.setItem('natero-theme', legacy);
        return legacy;
      }
      return 'light';
    } catch {
      return 'light';
    }
  });
  const [quietFocus, setQuietFocus] = useState<boolean>(() => {
    try {
      return localStorage.getItem('natero-quiet-focus') === 'true';
    } catch {
      return false;
    }
  });
  const [wizardState, setWizardState] = useState<{ open: boolean; initial: boolean }>({
    open: false,
    initial: false,
  });
  const [detectedClis, setDetectedClis] = useState<Record<string, string | null>>({});
  const [detectedIdes, setDetectedIdes] = useState<IdeOption[]>([]);
  const [defaultIdeId, setDefaultIdeId] = useState<string>(() => {
    try {
      return localStorage.getItem('natero-default-ide') || '';
    } catch {
      return '';
    }
  });
  const [ideMenuOpen, setIdeMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [m2PanelOpen, setM2PanelOpen] = useState(false);
  const [architectOpen, setArchitectOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [setupJourneyId, setSetupJourneyId] = useState<string | null>(null);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [qaOpen, setQaOpen] = useState(false);
  const [remoteOpen, setRemoteOpen] = useState(false);
  const [reviews, setReviews] = useState<DiversityReviewItem[]>(INITIAL_REVIEWS);
  const [ledger, setLedger] = useState<LedgerDecisionEntry[]>(INITIAL_LEDGER);
  const [backlogMilestoneFilter, setBacklogMilestoneFilter] = useState<string | null>(null);
  const [inboxFocusTab, setInboxFocusTab] = useState<InboxTab>('all');
  const [doctorOpen, setDoctorOpen] = useState(false);
  const [doctorReport, setDoctorReport] = useState<any>(null);
  const [doctorLoading, setDoctorLoading] = useState(false);
  const ideDropdownRef = useRef<HTMLDivElement | null>(null);
  const moreDropdownRef = useRef<HTMLDivElement | null>(null);
  const [statusByAgent, setStatusByAgent] = useState<Record<string, AgentRunStatus>>({});
  const [sessionMetaByAgent, setSessionMetaByAgent] = useState<Record<string, AgentSessionMeta>>({});
  const [delegationByAgent, setDelegationByAgent] = useState<Record<string, AgentDelegationEvent>>({});
  const [delegationToast, setDelegationToast] = useState<AgentDelegationEvent | null>(null);
  /** Messages that did not reach their agent, kept so nothing the user wrote is lost. */
  const [undelivered, setUndelivered] = useState<Record<string, { text: string; error: string }>>({});
  const [toast, setToast] = useState<string | null>(null);

  const [loadFailed, setLoadFailed] = useState(false);
  const [roleImportOpen, setRoleImportOpen] = useState(false);
  const [sync] = useState(() =>
    createStateSync({
      save: (payload) => window.nateroAPI.saveState(payload),
      reload: () => window.nateroAPI.loadState(),
      onState: (next) => setState(next),
      onError: (message) => notify(`Not saved: ${message}`),
    })
  );
  const [activity, setActivity] = useState<Record<string, AgentActivity>>({});
  const [startingNext, setStartingNext] = useState(false);
  const anyRunning = Object.values(statusByAgent).includes('running');
  useEffect(() => {
    if (!anyRunning) {
      setActivity({});
      return;
    }
    let alive = true;
    const read = () => {
      window.nateroAPI.ptyActivity?.().then((next) => {
        if (alive) setActivity((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
      }).catch(() => {});
    };
    read();
    const timer = window.setInterval(read, 2000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [anyRunning]);
  const [unmerged, setUnmerged] = useState<string[]>([]);
  const refreshUnmerged = (roomId: string) =>
    window.nateroAPI.orchestration?.unmergedTickets(roomId).then(setUnmerged, () => setUnmerged([]));
  const delegationToastTimer = useRef<number | null>(null);
  const agentSearchRef = useRef<HTMLInputElement | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, Math.max(3000, msg.length * 70));
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('natero-theme', theme);
    } catch {}
    window.nateroAPI?.syncNativeTheme?.(theme).catch((err) => {
      console.warn('[natero] syncNativeTheme unavailable:', err);
    });
  }, [theme]);

  useEffect(() => {
    const api = window.nateroAPI;
    if (api && typeof api.osProfile === 'function') {
      api
        .osProfile()
        .then((p) => {
          if (p && typeof p.id === 'string') {
            document.documentElement.setAttribute('data-os', p.id);
          }
        })
        .catch((err) => {
          console.warn('[natero] osProfile failed:', err);
        });
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('natero-quiet-focus', quietFocus ? 'true' : 'false');
    } catch {}
  }, [quietFocus]);

  useEffect(() => {
    window.nateroAPI.loadState().then(sync.receive, () => setLoadFailed(true));
    window.nateroAPI.detectClis().then(setDetectedClis);
    window.nateroAPI.detectIdes?.().then((list) => {
      if (Array.isArray(list)) setDetectedIdes(list);
    }).catch(() => {});
    window.nateroAPI.ptyStatuses().then(setStatusByAgent);

    const offQuota = window.nateroAPI.failover?.onNotice((ev) =>
      notify(
        ev.switched
          ? `${ev.agentName} ran out of quota on ${ev.provider} and continues on ${ev.toProvider}`
          : `${ev.agentName} ran out of quota on ${ev.provider}.${ev.error ? ` ${ev.error}` : ''}`
      )
    );
    const offState = window.nateroAPI.onPtyState((ev) => {
      setStatusByAgent((prev) => ({ ...prev, [ev.agentId]: ev.status }));
      setSessionMetaByAgent((prev) => {
        const cur = prev[ev.agentId] || {};
        if (ev.status === 'stopped' || ev.status === 'finished' || ev.status === 'idle') {
          return {
            ...prev,
            [ev.agentId]: {
              resumed: false,
              sessionId: ev.sessionId ?? cur.sessionId,
              mcpConnected: false,
              error: undefined,
            },
          };
        }
        return {
          ...prev,
          [ev.agentId]: {
            resumed: ev.resumed !== undefined ? ev.resumed : cur.resumed,
            sessionId: ev.sessionId !== undefined ? ev.sessionId : cur.sessionId,
            mcpConnected: ev.mcpConnected !== undefined ? ev.mcpConnected : cur.mcpConnected,
            error: ev.status === 'failed' ? ev.error || cur.error : undefined,
          },
        };
      });
      if (ev.sessionId) {
        setState((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            rooms: prev.rooms.map((r) => ({
              ...r,
              agents: r.agents.map((a) =>
                a.id === ev.agentId && a.last_session_id !== ev.sessionId
                  ? { ...a, last_session_id: ev.sessionId }
                  : a
              ),
            })),
          };
        });
      }
      if (ev.status === 'stopped' || ev.status === 'finished' || ev.status === 'failed') {
        setDelegationByAgent((prev) => {
          if (!prev[ev.agentId]) return prev;
          const copy = { ...prev };
          delete copy[ev.agentId];
          return copy;
        });
      }
    });

    const offExternalState = window.nateroAPI.onStateChanged((nextState) => {
      sync.receive(nextState);
    });

    const offDelegation = window.nateroAPI.onAgentDelegation?.((ev) => {
      if (ev.status === 'failed') {
        setDelegationByAgent((prev) => {
          const copy = { ...prev };
          delete copy[ev.toAgentId];
          return copy;
        });
        notify(`Delegation to ${ev.toAgentName} failed: ${ev.error || 'unknown error'}`);
        return;
      }

      setDelegationByAgent((prev) => ({ ...prev, [ev.toAgentId]: ev }));
      setDelegationToast(ev);
      if (delegationToastTimer.current) window.clearTimeout(delegationToastTimer.current);
      delegationToastTimer.current = window.setTimeout(() => {
        setDelegationToast((cur) => (cur?.id === ev.id ? null : cur));
      }, 9000);
    });

    return () => {
      offState();
      offQuota?.();
      offExternalState();
      offDelegation?.();
    };
  }, []);

  const persistState = (next: AppState) => {
    sync.persist(next);
  };

  /** Save right away, for steps that need the data on disk before they continue. */
  const persistNow = (next: AppState): Promise<boolean> => {
    sync.persist(next);
    return sync.flush();
  };

  const activeRoom: Room | null = useMemo(() => {
    if (!state || state.rooms.length === 0) return null;
    return state.rooms.find((r) => r.id === state.active_room_id) || state.rooms[0];
  }, [state]);
  const doneTickets = activeRoom?.tasks.filter((t) => t.status === 'done').map((t) => t.id).join() || '';
  useEffect(() => {
    setUnmerged([]);
    if (activeRoom?.id && doneTickets) void refreshUnmerged(activeRoom.id);
  }, [activeRoom?.id, doneTickets]);

  useEffect(() => {
    if (!activeRoom?.workspace_path) {
      setActiveBranch(null);
      return;
    }
    let mounted = true;
    window.nateroAPI.getGitBranch(activeRoom.workspace_path).then((b) => {
      if (mounted) setActiveBranch(b);
    });
    return () => {
      mounted = false;
    };
  }, [activeRoom?.id, activeRoom?.workspace_path]);

  const updateActiveRoom = (updater: (room: Room) => Room) => {
    if (!state || !activeRoom) return;
    const next: AppState = {
      ...state,
      rooms: state.rooms.map((r) =>
        r.id === activeRoom.id ? { ...updater(r), updated_at: new Date().toISOString() } : r
      ),
    };
    persistState(next);
  };

  const selectedAgent: Agent | null = useMemo(() => {
    if (!activeRoom) return null;
    return (
      activeRoom.agents.find((a) => a.id === selectedAgentId) ||
      activeRoom.agents[0] ||
      null
    );
  }, [activeRoom, selectedAgentId]);

  const roomLiveCount = useMemo(() => {
    if (!activeRoom) return 0;
    return activeRoom.agents.filter((a) => statusByAgent[a.id] === 'running').length;
  }, [activeRoom, statusByAgent]);

  useEffect(() => {
    if (!ideMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!ideDropdownRef.current?.contains(e.target as Node)) {
        setIdeMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIdeMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onEsc);
    };
  }, [ideMenuOpen]);

  const installedIdes = useMemo(
    () => detectedIdes.filter((i) => !!i.path),
    [detectedIdes]
  );

  const selectedIde = useMemo(
    () => installedIdes.find((i) => i.id === defaultIdeId) || installedIdes[0] || null,
    [installedIdes, defaultIdeId]
  );

  const handleOpenIde = async (ideId?: string) => {
    if (!activeRoom?.workspace_path) {
      notify('No workspace path configured for this project.');
      return;
    }
    const targetIde = (ideId ? installedIdes.find((i) => i.id === ideId) : selectedIde) || null;
    if (!targetIde) {
      notify('No supported IDE found in PATH (VS Code, Cursor, VSCodium, Windsurf, Zed, Antigravity).');
      return;
    }
    if (!window.nateroAPI.openIde) {
      notify('Open IDE is unavailable in this runtime.');
      return;
    }
    setDefaultIdeId(targetIde.id);
    try {
      localStorage.setItem('natero-default-ide', targetIde.id);
    } catch {}
    setIdeMenuOpen(false);
    const res = await window.nateroAPI.openIde({
      ideId: targetIde.id,
      workspacePath: activeRoom.workspace_path,
    });
    if (res && typeof res === 'object' && 'ok' in res && !res.ok) {
      notify(`Failed to open ${targetIde.label}: ${res.error || 'unknown error'}`);
      return;
    }
    notify(`Opening ${activeRoom.name} in ${targetIde.label}`);
  };

  useEffect(() => {
    if (!moreMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!moreDropdownRef.current?.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onEsc);
    };
  }, [moreMenuOpen]);

  const unreadMailCount = useMemo(() => {
    if (!activeRoom) return 0;
    return activeRoom.mail.filter(
      (m) =>
        !m.read &&
        m.status !== 'waked' &&
        m.status !== 'accepted' &&
        m.status !== 'rejected' &&
        m.status !== 'revision_sent'
    ).length;
  }, [activeRoom]);

  const filteredAgents = useMemo(() => {
    if (!activeRoom) return [];
    const q = agentSearch.trim().toLowerCase();
    return activeRoom.agents.filter((a) => {
      const st = statusByAgent[a.id] || 'idle';
      if (agentFilter === 'live' && st !== 'running') return false;
      if (agentFilter === 'idle' && st === 'running') return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.role.toLowerCase().includes(q) ||
        (a.group || '').toLowerCase().includes(q) ||
        (a.scope?.wing || '').toLowerCase().includes(q) ||
        a.provider.toLowerCase().includes(q)
      );
    });
  }, [activeRoom, agentSearch, agentFilter, statusByAgent]);

  const totalAgentsAllRooms = useMemo(
    () => (state ? state.rooms.reduce((acc, r) => acc + r.agents.length, 0) : 0),
    [state]
  );

  const runningCount = useMemo(
    () => Object.values(statusByAgent).filter((s) => s === 'running').length,
    [statusByAgent]
  );

  const handleOpenNewProject = async () => {
    if (!state) return;
    const picked = await window.nateroAPI.pickFolder(activeRoom?.workspace_path);
    if (!picked) return;

    const existing = state.rooms.find((r) => r.workspace_path === picked);
    if (existing) {
      persistState({ ...state, active_room_id: existing.id });
      setSelectedAgentId(existing.agents[0]?.id || null);
      setScreen('workspace');
      setActiveTab('console');
      return;
    }

    const folderName = picked.split(/[\\/]/).filter(Boolean).pop() || 'New Project';
    const now = new Date().toISOString();
    const newRoom: Room = {
      id: crypto.randomUUID(),
      name: folderName,
      workspace_path: picked,
      agents: [],
      shared_memory: [],
      tasks: [],
      mail: [],
      created_at: now,
      updated_at: now,
    };
    const next: AppState = {
      ...state,
      active_room_id: newRoom.id,
      rooms: [...state.rooms, newRoom],
    };
    if (!(await persistNow(next))) return;
    setSelectedAgentId(null);
    setScreen('workspace');
    setActiveTab('console');
  };

  // Global desktop keyboard shortcuts (never hijack interactive xterm PTY keys!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inTerminal = !!target?.closest('.xterm, .xterm-host');
      if (inTerminal) return;

      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;

      const key = e.key.toLowerCase();
      if (key === 'o') {
        e.preventDefault();
        handleOpenNewProject();
        return;
      }

      if (screen !== 'workspace') return;

      if (key === 'b') {
        e.preventDefault();
        userToggledRail.current = true;
        setRailCollapsed((c) => !c);
      } else if (key === 'k') {
        e.preventDefault();
        agentSearchRef.current?.focus();
      } else if (key === 'n') {
        e.preventDefault();
        setWizardState({ open: true, initial: false });
      } else if (key === '1') {
        e.preventDefault();
        setActiveTab('command');
      } else if (key === '2') {
        e.preventDefault();
        setActiveTab('console');
      } else if (key === '3') {
        e.preventDefault();
        setActiveTab('studio');
      } else if (key === '4') {
        e.preventDefault();
        setActiveTab('memory');
      } else if (key === '5') {
        e.preventDefault();
        setActiveTab('mail');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleSelectProject = (roomId: string, openWizard = false) => {
    if (!state) return;
    const target = state.rooms.find((r) => r.id === roomId);
    if (!target) return;
    persistState({ ...state, active_room_id: target.id });
    const lead = target.agents.find((a) => a.coordinator) || target.agents[0] || null;
    setSelectedAgentId(lead?.id || null);
    setScreen('workspace');
    setActiveTab('console');
    if (openWizard) {
      setWizardState({ open: true, initial: target.agents.length === 0 });
    }
  };

  const handleDeleteProject = (roomId: string) => {
    if (!state) return;
    const room = state.rooms.find((r) => r.id === roomId);
    if (room) {
      for (const a of room.agents) {
        window.nateroAPI.ptyStop(a.id);
      }
    }
    const remaining = state.rooms.filter((r) => r.id !== roomId);
    const next: AppState = {
      ...state,
      active_room_id:
        state.active_room_id === roomId ? remaining[0]?.id || null : state.active_room_id,
      rooms: remaining,
    };
    persistState(next);
    if (remaining.length === 0) setScreen('projects');
    notify('Project removed');
  };

  const handleChangeWorkspaceFolder = async () => {
    if (!activeRoom) return;
    const picked = await window.nateroAPI.pickFolder(activeRoom.workspace_path);
    if (!picked) return;
    updateActiveRoom((r) => ({ ...r, workspace_path: picked }));
    notify(`Workspace folder set to ${shortenPath(picked)}`);
  };

  const handleCloneAgent = (agent: Agent, e: React.MouseEvent) => {
    e.stopPropagation();
    const now = new Date().toISOString();
    const clone: Agent = {
      ...structuredClone(agent),
      id: crypto.randomUUID(),
      name: `${agent.name} Copy`,
      coordinator: false,
      created_at: now,
      updated_at: now,
    };
    updateActiveRoom((r) => ({ ...r, agents: [...r.agents, clone] }));
    setSelectedAgentId(clone.id);
    notify(`Cloned '${agent.name}'`);
  };

  const handleDeleteAgent = (agent: Agent, e: React.MouseEvent) => {
    e.stopPropagation();
    window.nateroAPI.ptyStop(agent.id);
    updateActiveRoom((r) => ({
      ...r,
      agents: r.agents.filter((a) => a.id !== agent.id),
    }));
    if (selectedAgentId === agent.id) setSelectedAgentId(null);
    notify(`Deleted agent '${agent.name}'`);
  };

  const handleCommitWizard = async (
    newAgents: Agent[],
    primaryId: string,
    launchIds: string[],
    initialTask: string
  ) => {
    if (!state || !activeRoom) return;
    const updatedRoom: Room = {
      ...activeRoom,
      agents: [...activeRoom.agents, ...newAgents],
      updated_at: new Date().toISOString(),
    };
    const nextState: AppState = {
      ...state,
      rooms: state.rooms.map((r) => (r.id === updatedRoom.id ? updatedRoom : r)),
    };
    if (!(await persistNow(nextState))) return;
    setWizardState({ open: false, initial: false });
    setSelectedAgentId(primaryId);
    setActiveTab('console');

    const primaryAgent = updatedRoom.agents.find((a) => a.id === primaryId);
    const others = launchIds
      .filter((id) => id !== primaryId)
      .map((id) => updatedRoom.agents.find((a) => a.id === id))
      .filter((a): a is Agent => Boolean(a));
    notify(`Starting ${primaryAgent?.name || 'Agent'} (${primaryAgent?.provider || 'CLI'})`);

    const failed: string[] = [];
    if (initialTask && primaryAgent && !(await handleWakeAgentWithPrompt(primaryAgent, initialTask))) {
      failed.push(primaryAgent.name);
    }
    for (const ag of others) {
      const res = await window.nateroAPI.ptyStart({ room: updatedRoom, agent: ag });
      if (!res.ok) failed.push(ag.name);
    }
    if (failed.length) notify(`Did not start: ${failed.join(', ')}. Open the console to see why.`);
  };

  const handleSwitchAgentProvider = async (agent: Agent, providerId: string) => {
    if (!state || !activeRoom) return;
    const now = new Date().toISOString();
    const updatedAgent: Agent = {
      ...agent,
      provider: providerId,
      last_session_id: null,
      auto_resume: agent.auto_resume !== false,
      updated_at: now,
    };
    const updatedRoom: Room = {
      ...activeRoom,
      agents: activeRoom.agents.map((a) => (a.id === agent.id ? updatedAgent : a)),
      updated_at: now,
    };
    const nextState: AppState = {
      ...state,
      rooms: state.rooms.map((r) => (r.id === updatedRoom.id ? updatedRoom : r)),
    };
    if (!(await persistNow(nextState))) return;
    await window.nateroAPI.ptyStart({
      room: updatedRoom,
      agent: updatedAgent,
      forceRestart: true,
      forceFreshSession: true,
    });
    const meta = PROVIDER_PRESETS.find((p) => p.id === providerId);
    notify(`Switched ${agent.name} to ${meta?.label || providerId} & launched live CLI`);
  };

  const handleWakeAgentWithPrompt = async (
    agent: Agent,
    promptText: string,
    opts?: { ticketId?: string | null; cwdOverride?: string | null }
  ): Promise<boolean> => {
    if (!activeRoom) return false;
    // Sent before the terminal opens, so opening it cannot start the agent without the message.
    const sending = window.nateroAPI
      .sendAgentMessage({
        roomId: activeRoom.id,
        agentId: agent.id,
        text: promptText,
        ticketId: opts?.ticketId || null,
        cwdOverride: opts?.cwdOverride || null,
      })
      .catch((err: Error) => ({ ok: false, error: err.message }));
    setSelectedAgentId(agent.id);
    setActiveTab('console');
    notify(`Sending to ${agent.name}…`);
    const res = await sending;
    setUndelivered((prev) => {
      const { [agent.id]: _done, ...rest } = prev;
      return res.ok ? rest : { ...rest, [agent.id]: { text: promptText, error: res.error || 'The agent did not answer.' } };
    });
    if (!res.ok) notify(`${agent.name} did not get your message. It is kept in the console.`);
    return res.ok;
  };

  const handleChangeWorkspaceLogo = async (roomId: string) => {
    if (!state || !window.nateroAPI.pickWorkspaceLogo) return;
    const res = await window.nateroAPI.pickWorkspaceLogo();
    if (!res || res.canceled) return;
    if (!res.ok || !res.dataUrl) {
      notify(res.error || 'Logo upload rejected');
      return;
    }
    const next: AppState = {
      ...state,
      rooms: state.rooms.map((r) =>
        r.id === roomId
          ? { ...r, logo_data_url: res.dataUrl, updated_at: new Date().toISOString() }
          : r
      ),
    };
    persistState(next);
    notify('Updated workspace logo (sanitized 128x128 PNG)');
  };

  const handleResetWorkspaceLogo = (roomId: string) => {
    if (!state) return;
    const next: AppState = {
      ...state,
      rooms: state.rooms.map((r) =>
        r.id === roomId
          ? { ...r, logo_data_url: null, updated_at: new Date().toISOString() }
          : r
      ),
    };
    persistState(next);
    notify('Reset workspace logo to monogram');
  };

  const handleWakeAgentWithMail = async (mail: MailMessage, agent: Agent) => {
    if (!activeRoom) return;
    // Automatically mark mail read + waked so it immediately leaves Unread and stays in All
    if (window.nateroAPI.mailDecide) {
      await window.nateroAPI.mailDecide({
        roomId: activeRoom.id,
        mailId: mail.id,
        action: 'wake',
      });
    } else {
      updateActiveRoom((r) => ({
        ...r,
        mail: r.mail.map((m) =>
          m.id === mail.id ? { ...m, read: true, status: 'waked', waked_at: new Date().toISOString() } : m
        ),
      }));
    }
    if (await handleWakeAgentWithPrompt(agent, `Agent Mail [${mail.subject}]: ${mail.body}`)) {
      notify(`${agent.name} got the mail (moved out of Unread)`);
    }
  };

  const handleDecideMail = async (
    mail: MailMessage,
    action: 'accept' | 'reject',
    reason = '',
    humanOverride = false
  ) => {
    if (!activeRoom || !window.nateroAPI.mailDecide) return;
    const res = await window.nateroAPI.mailDecide({
      roomId: activeRoom.id,
      mailId: mail.id,
      action,
      reason,
      humanOverride,
    });
    if (!res.ok) {
      notify(res.error || `Could not ${action} mail`);
      return;
    }
    if (action === 'reject' && res.revisionMail) {
      const senderAgent = activeRoom.agents.find(
        (a) => a.name.toLowerCase() === mail.from.toLowerCase()
      );
      const sent =
        senderAgent &&
        (await handleWakeAgentWithPrompt(
          senderAgent,
          `[Revision Requested] ${mail.subject}\nBoss directive: ${reason || 'Please revise and resubmit.'}`
        ));
      if (sent) notify(`Rejected mail & sent revision reply to ${mail.from}`);
      else if (!senderAgent) notify(`Rejected mail. ${mail.from} is not in this team, so nobody was told.`);
    } else {
      notify(`Accepted '${mail.subject}'`);
    }
  };

  const handleCaptureCeoReport = async () => {
    if (!activeRoom || !window.nateroAPI.reports?.publish) return;
    const ceo = activeRoom.agents.find((a) => a.coordinator) || activeRoom.agents[0];
    if (!ceo) {
      notify('No coordinator / CEO agent found in this workspace.');
      return;
    }
    const buf = await window.nateroAPI.ptyBuffer(ceo.id).catch(() => null);
    const plain = (buf?.plain || '').trim();
    const lines = plain
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 3);
    const summaryText =
      lines.slice(-4).join(' ').slice(0, 420) ||
      `Executive snapshot captured from ${ceo.name} (${activeRoom.name}).`;
    const res = await window.nateroAPI.reports.publish({
      roomId: activeRoom.id,
      trigger: 'sprint_review',
      title: `${ceo.name} Executive Update`,
      verdict: 'needs_human_decision',
      executive_summary: summaryText,
      findings: lines.slice(-3).map((l) => l.slice(0, 140)),
      decisions_needed: [],
      evidence_refs: [`pty:${ceo.name}`],
      author_agent: ceo.name,
      majorOnly: true,
    });
    if (!res.ok) {
      notify(res.error || 'Could not publish CEO report');
      return;
    }
    notify(`Captured Executive Report (${res.report?.id})`);
  };

  const handleAskCeoDecompose = async (ms: MilestoneItem) => {
    if (!activeRoom) return;
    const ceo = activeRoom.agents.find((a) => a.coordinator) || activeRoom.agents[0];
    if (!ceo) {
      notify('Add a CEO Lead / coordinator agent first.');
      return;
    }
    const prompt = [
      `Decompose Milestone ${ms.code} (${ms.sprint}): "${ms.title}"`,
      ms.objective ? `Objective: ${ms.objective}` : '',
      ms.success_criteria.length > 0 ? `Success criteria:\n- ${ms.success_criteria.join('\n- ')}` : '',
      `Call MCP tool milestone_decompose with milestone_id="${ms.id}" and concrete atomic Backlog tasks (title, description, owner_role, acceptance_criteria, depends_on, max_cycles). Do NOT modify source files until Boss approves.`,
    ]
      .filter(Boolean)
      .join('\n');
    if (await handleWakeAgentWithPrompt(ceo, prompt)) {
      notify(`${ceo.name} got the request to break down ${ms.code}`);
    }
  };

  const handleSteerDecision = async (payload: {
    kind: 'milestone' | 'task' | 'report';
    id: string;
    verdict: 'approve' | 'revise' | 'block';
    note: string;
  }) => {
    if (!activeRoom) return;
    const now = new Date().toISOString();
    const ceo = activeRoom.agents.find((a) => a.coordinator) || activeRoom.agents[0] || null;

    if (payload.kind === 'task') {
      const task = activeRoom.tasks.find((t) => t.id === payload.id);
      // Approving finished work closes the ticket. Approving a question only lets the work go on.
      const closes = payload.verdict === 'approve' && task?.status === 'review';
      updateActiveRoom((r) => ({
        ...r,
        tasks: r.tasks.map((t) =>
          t.id === payload.id
            ? {
                ...t,
                status: closes ? 'done' : 'in-progress',
                needs_decision: false,
                decision_prompt: null,
                blocked_reason: null,
                updated_at: now,
              }
            : t
        ),
      }));
      const targetAg =
        (task?.assigned_agent_id && activeRoom.agents.find((a) => a.id === task.assigned_agent_id)) || ceo;
      if (
        targetAg &&
        !closes &&
        !(await handleWakeAgentWithPrompt(
          targetAg,
          `[Boss Decision on ${task?.ticket_id || payload.id}: ${payload.verdict}] ${task?.decision_prompt ? `Question: ${task.decision_prompt} Answer: ` : ''}${payload.note}`
        ))
      ) {
        return;
      }
      notify(`Recorded Boss decision (${payload.verdict}) on ${task?.ticket_id || 'task'}`);
      return;
    }

    if (payload.kind === 'report') {
      updateActiveRoom((r) => ({
        ...r,
        executive_reports: (r.executive_reports || []).map((rep) =>
          rep.id === payload.id
            ? { ...rep, status: payload.verdict === 'approve' ? 'accepted' : 'rejected' }
            : rep
        ),
      }));
      if (
        ceo &&
        payload.verdict === 'revise' &&
        !(await handleWakeAgentWithPrompt(ceo, `[Boss Revision on Report ${payload.id}] ${payload.note}`))
      ) {
        return;
      }
      notify(`Marked CEO report ${payload.verdict === 'approve' ? 'accepted' : 'revision requested'}`);
      return;
    }

    // Milestone steering
    updateActiveRoom((r) => ({
      ...r,
      milestones: (r.milestones || []).map((m) =>
        m.id === payload.id
          ? {
              ...m,
              directives: [...(m.directives || []), { text: payload.note, at: now }],
              updated_at: now,
            }
          : m
      ),
    }));
    if (!ceo) {
      notify('Saved on the milestone. This team has no lead yet, so nobody was told.');
      return;
    }
    if (await handleWakeAgentWithPrompt(ceo, `[Boss Steering Directive on Milestone ${payload.id}] ${payload.note}`)) {
      notify(`${ceo.name} got your milestone directive`);
    }
  };

  if (loadFailed && !state) {
    return (
      <RecoveryScreen
        onRestored={(restored) => {
          setLoadFailed(false);
          sync.receive(restored);
        }}
      />
    );
  }
  if (!state) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', height: '100vh', color: 'var(--text-muted)' }}>
        Loading Natero…
      </div>
    );
  }

  // STARTUP / HOME SCREEN: PROJECT MENU
  if (screen === 'projects' || !activeRoom) {
    return (
      <>
        <TooltipProvider />
        <ProjectMenu
          rooms={state.rooms}
          detectedClis={detectedClis}
          statusByAgent={statusByAgent}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          onOpenNewProject={handleOpenNewProject}
          onOpenSetup={(journeyId) => {
            setSetupJourneyId(journeyId || null);
            setSetupOpen(true);
          }}
          onSelectProject={handleSelectProject}
          onDeleteProject={handleDeleteProject}
          onChangeProjectLogo={handleChangeWorkspaceLogo}
          onResetProjectLogo={handleResetWorkspaceLogo}
        />
        <M3SetupWizards
          open={setupOpen}
          initialJourneyId={setupJourneyId}
          onNotify={notify}
          onClose={() => {
            setSetupOpen(false);
            setSetupJourneyId(null);
          }}
        />
        {toast && <div className="toast">{toast}</div>}
      </>
    );
  }

  const runNextAction = async (action: NextAction) => {
    if (action.kind === 'setup') return setArchitectOpen(true);
    if (action.kind === 'open-board') return setActiveTab('command');
    if (action.kind === 'merge') {
      setStartingNext(true);
      const res = await window.nateroAPI.orchestration!.mergeTickets({ roomId: activeRoom!.id, ticketIds: action.ticketIds }).finally(() => setStartingNext(false));
      notify(res.ok ? `Merged ${res.merged.join(', ')}: ${res.files?.length || 0} files are now in your project folder` : `Not merged. ${res.error}`);
      void refreshUnmerged(activeRoom!.id);
      return;
    }
    setSelectedAgentId(action.agentId);
    setActiveTab('console');
    if (action.kind === 'switch-cli') {
      setStartingNext(true);
      const res = await window.nateroAPI.failover!.switchCli(activeRoom!.id, action.agentId).finally(() => setStartingNext(false));
      notify(res.ok ? `Continued on ${res.toProvider}` : res.error || 'Could not switch the CLI');
      return;
    }
    if (action.kind !== 'start-ticket' || !activeRoom) return;
    setStartingNext(true);
    const task = activeRoom.tasks.find((t) => t.ticket_id === action.ticketId || t.id.startsWith(action.ticketId));
    try {
      const res = await window.nateroAPI.sendAgentMessage({
        roomId: activeRoom.id,
        agentId: action.agentId,
        ticketId: action.ticketId,
        text: [
          `Start on ticket ${action.ticketId}${task ? `: ${task.title}` : ''}.`,
          task?.description,
          'When you are done, move it to review and report briefly in the language of the user.',
        ].filter(Boolean).join('\n'),
      });
      if (!res.ok) notify(res.error || 'Could not start the agent');
    } finally {
      setStartingNext(false);
    }
  };

  return (
    <div className={`app-shell ${railCollapsed ? 'rail-collapsed' : ''}`}>
      <TooltipProvider />
      {/* Column 1: Collapsible Projects Rail */}
      <aside className="rail">
        <div className="brand-header">
          {!railCollapsed ? (
            <>
              <div className="brand-left">
                <button
                  type="button"
                  style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', display: 'flex' }}
                  onClick={() => setScreen('projects')}
                  title="Back to Project Launcher"
                >
                  <NateroLogoMark size={26} variant="app-icon" />
                </button>
                <div className="brand-title">Natero</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setScreen('projects')}
                  title="All Projects Launcher"
                >
                  <ArrowLeft size={14} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => {
                    userToggledRail.current = true;
                    setRailCollapsed(true);
                  }}
                  title="Collapse projects rail (Ctrl+B)"
                >
                  <PanelLeftClose size={14} />
                </button>
              </div>
            </>
          ) : (
            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                userToggledRail.current = true;
                setRailCollapsed(false);
              }}
              title="Expand projects rail (Ctrl+B)"
            >
              <PanelLeftOpen size={15} />
            </button>
          )}
        </div>

        {!railCollapsed && (
          <div className="rail-section-head">
            <span>Projects ({state.rooms.length})</span>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 24, height: 24 }}
              onClick={handleOpenNewProject}
              title="Open / Add Project Folder (Ctrl+O)"
            >
              <FolderPlus size={13} />
            </button>
          </div>
        )}

        <div className="rail-list">
          {state.rooms.map((room) => {
            const active = room.id === activeRoom.id;
            const roomRunning = room.agents.filter((a) => statusByAgent[a.id] === 'running').length;
            const accent = projectAccentColor(room.id + room.name);
            return (
              <button
                key={room.id}
                type="button"
                className={`room-item ${active ? 'active' : ''}`}
                onClick={() => handleSelectProject(room.id, false)}
                title={`${room.name} — ${room.workspace_path}`}
              >
                <div
                  className="room-monogram"
                  style={{ background: room.logo_data_url ? 'transparent' : accent, overflow: 'hidden' }}
                >
                  {room.logo_data_url ? (
                    <img src={room.logo_data_url} alt={`${room.name} logo`} className="ws-logo-img" />
                  ) : (
                    room.name.slice(0, 2).toUpperCase()
                  )}
                  {roomRunning > 0 && <span className="status-dot running" />}
                </div>
                {!railCollapsed && (
                  <div className="room-item-body">
                    <div className="room-item-top">
                      <span className="room-item-name">{room.name}</span>
                      <span className={`mini-chip tabular ${roomRunning > 0 ? 'live' : ''}`}>
                        {roomRunning > 0 ? `${roomRunning} live` : room.agents.length}
                      </span>
                    </div>
                    <span className="room-item-path">{shortenPath(room.workspace_path)}</span>
                  </div>
                )}
              </button>
            );
          })}

          {railCollapsed && (
            <button
              type="button"
              className="room-item"
              onClick={handleOpenNewProject}
              title="Open Project Folder (Ctrl+O)"
            >
              <FolderPlus size={16} color="var(--accent)" />
            </button>
          )}
        </div>

        <div className="rail-footer">
          <div className="rail-actions" style={{ flexDirection: railCollapsed ? 'column' : 'row' }}>
            <button
              type="button"
              className={railCollapsed ? 'icon-btn' : 'btn btn-sm btn-secondary'}
              style={railCollapsed ? undefined : { flex: 1 }}
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              title="Toggle Obsidian Instrument / Architectural Paper theme"
            >
              {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
              {!railCollapsed && (theme === 'dark' ? 'Light' : 'Dark')}
            </button>
            {!railCollapsed && (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={handleOpenNewProject}
                title="Open Project Folder (Ctrl+O)"
              >
                <Plus size={13} /> Project
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Column 2: Agents Sidebar */}
      <section className="agents-col">
        <div className="agents-header">
          <div className="agents-header-top">
            <div className="agents-title">
              <span>Agents</span>
              <span className="count-badge tabular">{activeRoom.agents.length} / ∞</span>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setWizardState({ open: true, initial: false })}
              title="Add custom agents (Ctrl+N)"
            >
              <Plus size={12} /> Add
            </button>
          </div>

          <div className="search-wrap">
            <Search size={12} className="search-icon" />
            <input
              ref={agentSearchRef}
              className="search-input"
              placeholder="Filter agents... (Ctrl+K)"
              value={agentSearch}
              onChange={(e) => setAgentSearch(e.target.value)}
            />
            {agentSearch && (
              <button
                type="button"
                className="search-clear"
                onClick={() => setAgentSearch('')}
                aria-label="Clear filter"
              >
                <X size={11} />
              </button>
            )}
          </div>

          {activeRoom.agents.length > 0 && (
            <div className="filter-pills">
              <button
                type="button"
                className={`filter-pill ${agentFilter === 'all' ? 'active' : ''}`}
                onClick={() => setAgentFilter('all')}
              >
                All ({activeRoom.agents.length})
              </button>
              <button
                type="button"
                className={`filter-pill ${agentFilter === 'live' ? 'active' : ''}`}
                onClick={() => setAgentFilter('live')}
              >
                Live ({roomLiveCount})
              </button>
              <button
                type="button"
                className={`filter-pill ${agentFilter === 'idle' ? 'active' : ''}`}
                onClick={() => setAgentFilter('idle')}
              >
                Idle ({activeRoom.agents.length - roomLiveCount})
              </button>
            </div>
          )}
        </div>

        <div className="agents-list">
          {filteredAgents.length === 0 ? (
            <div className="empty-state">
              {activeRoom.agents.length === 0 ? (
                <>
                  <div>No agents yet.</div>
                </>
              ) : (
                <div>No agents match this filter.</div>
              )}
            </div>
          ) : (
            filteredAgents.map((agent) => {
              const isSelected = selectedAgent?.id === agent.id;
              const st = statusByAgent[agent.id] || 'idle';
              const isRunning = st === 'running';
              const activeDel = delegationByAgent[agent.id];
              const doing = activity[agent.id];
              const isDelegatedWorking =
                !!activeDel && (activeDel.status === 'queued' || (isRunning && (doing === 'working' || doing === 'starting')));

              return (
                <div
                  key={agent.id}
                  className={`agent-card ${isSelected ? 'selected' : ''} ${
                    isDelegatedWorking ? 'delegated' : ''
                  }`}
                  onClick={() => {
                    setSelectedAgentId(agent.id);
                    if (activeTab !== 'console' && activeTab !== 'studio') {
                      setActiveTab('console');
                    }
                  }}
                >
                  <div className="agent-card-top">
                    <div
                      className="agent-avatar agent-avatar-photo"
                      style={{ background: agent.custom_color || '#fb923c' }}
                    >
                      <img
                        src={getRoleAvatarUrl(agent)}
                        alt={`${agent.name} (${agent.role})`}
                        className="agent-avatar-img"
                      />
                      <span className={`status-dot ${st}`} />
                    </div>
                    <div className="agent-meta">
                      <div className="agent-name-row">
                        <span className="agent-name">{agent.name}</span>
                        {agent.coordinator && (
                          <Crown size={11} color="var(--accent)" style={{ flexShrink: 0 }} />
                        )}
                      </div>
                      <div className="agent-sub" title={`${agent.role} · ${agent.provider}`}>
                        <span className="agent-sub-item">{agent.role}</span>
                        <span style={{ flexShrink: 0 }}>·</span>
                        <span
                          className="agent-sub-item mono"
                          style={{ color: 'var(--accent-hi)' }}
                        >
                          {agent.provider}
                        </span>
                      </div>
                    </div>
                    {isDelegatedWorking ? (
                      <span
                        className="mini-chip delegated"
                        style={{ flexShrink: 0 }}
                        title={`Delegated by ${activeDel.fromAgentName}: ${activeDel.summary || activeDel.prompt}`}
                      >
                        <span className="delegation-dot" />
                        {activeDel.status === 'queued' ? 'Waking…' : 'Delegated'}
                      </span>
                    ) : (
                      isRunning && (
                        <span className={`mini-chip activity ${doing ?? 'starting'}`} style={{ flexShrink: 0 }}>
                          {ACTIVITY_LABELS[doing ?? 'starting']}
                        </span>
                      )
                    )}
                  </div>

                  <div className="agent-card-foot">
                    <div className="agent-card-chips">
                      {isDelegatedWorking ? (
                        <span className="mini-chip" title={activeDel.summary || activeDel.prompt}>
                          ← {activeDel.fromAgentName}
                        </span>
                      ) : (
                        !isRunning && <span className="mini-chip">{st}</span>
                      )}
                      {agent.memory_notes.length > 0 && (
                        <span className="mini-chip tabular">{agent.memory_notes.length}m</span>
                      )}
                      <span className="mini-chip tabular">
                        {agent.capacities.capabilities.length} caps
                      </span>
                    </div>

                    <div className="agent-card-actions">
                      {isRunning ? (
                        <button
                          type="button"
                          className="icon-btn danger"
                          style={{ width: 24, height: 24 }}
                          title="Stop CLI"
                          onClick={(e) => {
                            e.stopPropagation();
                            window.nateroAPI.ptyStop(agent.id);
                            notify(`Stopped ${agent.name}`);
                          }}
                        >
                          <Square size={11} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 24, height: 24 }}
                          title="Launch interactive CLI"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedAgentId(agent.id);
                            setActiveTab('console');
                            window.nateroAPI.ptyStart({ room: activeRoom, agent });
                          }}
                        >
                          <Play size={11} color="var(--success)" />
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 24, height: 24 }}
                        title="Open in Agent Studio"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedAgentId(agent.id);
                          setActiveTab('studio');
                        }}
                      >
                        <Sliders size={11} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 24, height: 24 }}
                        title="Clone agent"
                        onClick={(e) => handleCloneAgent(agent, e)}
                      >
                        <Copy size={11} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn danger"
                        style={{ width: 24, height: 24 }}
                        title="Delete agent"
                        onClick={(e) => handleDeleteAgent(agent, e)}
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Column 3: Main Workspace */}
      <main className="workspace">
        <header className="topbar">
          <div className="topbar-left">
            <div className="topbar-project-crumb">
              <span className="topbar-project-name">{activeRoom.name}</span>
              {activeBranch && (
                <span className="mini-chip">
                  <GitBranch size={10} /> {activeBranch}
                </span>
              )}
            </div>

            <div className="tabs tabs-5pillar">
              <button
                type="button"
                className={`tab-btn ${activeTab === 'command' || activeTab === 'backlog' ? 'active' : ''}`}
                onClick={() => setActiveTab('command')}
                data-tip="OPC Cockpit|Business & Ads MCP Charts, Decision Queue, Unified Milestones ↔ Kanban & 3D Studio|Ctrl+1"
              >
                <Compass size={14} /> Cockpit
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'console' ? 'active' : ''}`}
                onClick={() => setActiveTab('console')}
                data-tip="Engineering SDLC|Isolated Live CLI, Git Branches & 24h Worktrees, Draft Changelog & Tech Handoffs|Ctrl+2"
              >
                <Terminal size={14} /> Engineering
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'studio' ? 'active' : ''}`}
                onClick={() => setActiveTab('studio')}
                data-tip="Agent Studio|Full Setup: Persona, System Prompt, Capabilities, CommandCode CLI & OmniRoute Failover|Ctrl+3"
              >
                <Sliders size={14} /> Studio
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'memory' ? 'active' : ''}`}
                onClick={() => setActiveTab('memory')}
                data-tip="Knowledge Vault|Project memory and knowledge graph in an Obsidian vault|Ctrl+4"
              >
                <Brain size={14} /> Knowledge
                <span className="tab-count tabular">
                  {activeRoom.shared_memory.length + (selectedAgent?.memory_notes.length || 0)}
                </span>
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'mail' || activeTab === 'preview' || activeTab === 'tools' || activeTab === 'browser' ? 'active' : ''}`}
                onClick={() => setActiveTab('mail')}
                data-tip="Review & Ecosystem Hub|Unified Inbox, Preview Studio (Photo/Video/Web), Tools & Ads MCP Hub & Inline Browser|Ctrl+5"
              >
                <Plug size={14} /> Hub
                {unreadMailCount > 0 && (
                  <span className="tab-count tabular unread">{unreadMailCount}</span>
                )}
              </button>
            </div>
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className="m3-topbar-btn"
              onClick={async () => {
                setDoctorOpen(true);
                setDoctorLoading(true);
                try {
                  const res = await (window.nateroAPI as any)?.doctor?.run?.(activeRoom.id, 'all');
                  if (res) setDoctorReport(res);
                } finally {
                  setDoctorLoading(false);
                }
              }}
              data-tip="Natero Doctor|Inspect CLI health, OmniRoute Node >=22.22.2 runtime, MCP staging & apply confirm-gated fixes"
              aria-label="Open Natero Doctor Diagnostics"
            >
              <Shield size={13} aria-hidden={true} />
              <span className="m3-topbar-label">Doctor</span>
            </button>
            <div className="topbar-more-wrap" ref={moreDropdownRef}>
              <button
                type="button"
                className="m3-topbar-btn"
                onClick={() => setMoreMenuOpen((v) => !v)}
                aria-expanded={moreMenuOpen}
                aria-label="More workspace tools"
                data-tip="More Tools|Re-Architect Team, Decision Ledger, Security & CLI Hub, Remote Companion"
              >
                <MoreHorizontal size={13} aria-hidden={true} />
                <span className="m3-topbar-label">More</span>
                <ChevronDown size={11} aria-hidden={true} />
              </button>
              {moreMenuOpen && (
                <div className="topbar-more-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    className="topbar-more-item"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      if (
                        activeRoom.agents.length === 0 ||
                        window.confirm(
                          'Unlock One-Time Setup Architect to re-architect this team? Existing sessions will remain intact unless modified.'
                        )
                      ) {
                        setArchitectOpen(true);
                      }
                    }}
                  >
                    <Wand2 size={13} /> Re-Architect Team
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="topbar-more-item"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setLedgerOpen(true);
                    }}
                  >
                    <Scale size={13} /> Decision Ledger
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="topbar-more-item"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setM2PanelOpen(true);
                    }}
                  >
                    <Shield size={13} color="var(--accent)" /> Security &amp; CLI Hub
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="topbar-more-item"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setRemoteOpen(true);
                    }}
                  >
                    <Smartphone size={13} color="var(--accent)" /> Remote &amp; Mobile
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="topbar-more-item"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setSetupJourneyId(null);
                      setSetupOpen(true);
                    }}
                  >
                    <Compass size={13} color="var(--brand-cyan)" /> 3-Step Setup Journeys
                  </button>
                </div>
              )}
            </div>
            <div className="ide-split-wrap" ref={ideDropdownRef}>
              <button
                type="button"
                className={`ide-open-btn ${installedIdes.length > 1 ? 'has-caret' : ''}`}
                onClick={() => void handleOpenIde()}
                title={
                  selectedIde
                    ? `Open workspace in ${selectedIde.label}`
                    : 'No supported IDE detected (VS Code, Cursor, VSCodium, Windsurf, Zed, Antigravity)'
                }
              >
                <Code2 size={12} color="var(--accent)" />
                <span className="ide-open-text">
                  {selectedIde ? selectedIde.label : 'Open IDE'}
                </span>
              </button>
              {installedIdes.length > 1 && (
                <>
                  <button
                    type="button"
                    className="ide-caret-btn"
                    onClick={() => setIdeMenuOpen((o) => !o)}
                    title="Choose default IDE"
                    aria-label="Choose default IDE"
                    aria-expanded={ideMenuOpen}
                  >
                    <ChevronDown size={12} />
                  </button>
                  {ideMenuOpen && (
                    <div className="ide-dropdown-menu" role="menu">
                      <div className="micro-label" style={{ padding: '4px 8px 6px' }}>
                        Installed IDEs
                      </div>
                      {installedIdes.map((ide) => (
                        <button
                          key={ide.id}
                          type="button"
                          role="menuitem"
                          className={`ide-dropdown-item ${selectedIde?.id === ide.id ? 'active' : ''}`}
                          onClick={() => void handleOpenIde(ide.id)}
                        >
                          <Code2 size={12} />
                          <span>{ide.label}</span>
                          <span className="mono" style={{ marginLeft: 'auto', opacity: 0.65, fontSize: 10 }}>
                            {ide.binary}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
            <button
              type="button"
              className="ws-pill"
              onClick={handleChangeWorkspaceFolder}
              title={`Workspace: ${activeRoom.workspace_path} (click to change)`}
            >
              <FolderOpen size={12} color="var(--accent)" />
              <span className="ws-pill-text">
                {shortenPath(activeRoom.workspace_path)}
              </span>
            </button>
          </div>
        </header>

        <OrientationBar
          place={`${activeRoom.name} › ${TAB_LABELS[activeTab]}${activeTab === 'console' && selectedAgent ? ` › ${selectedAgent.name}` : ''}`}
          step={nextStep(activeRoom, activity, unmerged)}
          busy={startingNext}
          onAction={(action) => void runNextAction(action)}
        />
        <SafetyBanners
          room={activeRoom}
          onNotify={notify}
          onOpenAgent={(id) => {
            setSelectedAgentId(id);
            setActiveTab('console');
          }}
          onOpenMemory={() => setActiveTab('memory')}
        />
        <div className={`stage ${activeTab === 'console' || activeTab === 'browser' ? 'stage-flush' : ''}`}>
          {(activeTab === 'command' || activeTab === 'backlog') && (
            <CommandCenterPane
              room={activeRoom}
              theme={theme}
              activeBranch={activeBranch}
              statusByAgent={statusByAgent}
              delegationByAgent={delegationByAgent}
              selectedMilestoneFilter={backlogMilestoneFilter}
              onSelectMilestoneFilter={setBacklogMilestoneFilter}
              onOpenToolsHub={() => setActiveTab('tools')}
              onCreateRefreshTicket={(entity, cfi) => {
                const now = new Date().toISOString();
                const item: TaskItem = {
                  id: crypto.randomUUID(),
                  ticket_id: `GTM-CFI-${String(activeRoom.tasks.length + 1).padStart(2, '0')}`,
                  milestone_id: activeRoom.milestones?.[0]?.id || null,
                  sprint_label: `S${activeRoom.sprint_number || 1}`,
                  title: `Refresh fatigued creative: ${entity}`,
                  description: `Creative Fatigue Index reached ${(cfi * 100).toFixed(0)}%. Produce 2 fresh hook variations and deliver assets to Preview Studio.`,
                  status: 'todo',
                  assigned_agent_id: activeRoom.agents.find((a) => a.division === 'business' || /growth|design/i.test(a.role))?.id || null,
                  cycle_count: 0,
                  max_cycles: 3,
                  handoff_history: [],
                  worktree_status: 'none',
                  created_at: now,
                  updated_at: now,
                };
                updateActiveRoom((r) => ({ ...r, tasks: [...r.tasks, item] }));
                notify(`Created Creative Refresh ticket for ${entity}`);
              }}
              renderKanban={() => (
                <BacklogBoard
                  room={activeRoom}
                  milestoneFilterId={backlogMilestoneFilter}
                  onSelectMilestoneFilter={setBacklogMilestoneFilter}
                  onJumpToCommandCenter={() => setActiveTab('command')}
                  onUpdateRoomSettings={(patch) => {
                    updateActiveRoom((r) => ({ ...r, ...patch }));
                  }}
                  onAddTask={(title, description, assignedAgentId, maxCycles = 3, milestoneId = null) => {
                    const now = new Date().toISOString();
                    const rawPfx = (activeRoom.ticket_prefix || activeRoom.name || 'NTR')
                      .toUpperCase()
                      .replace(/[^A-Z0-9]/g, '');
                    const pfx = rawPfx.length >= 3 ? rawPfx.slice(0, 3) : rawPfx.padEnd(2, 'X') || 'NTR';
                    const sprint = activeRoom.sprint_number || 1;
                    const stem = `${pfx}-S${sprint}-`;
                    let maxSeq = activeRoom.next_ticket_seq || 0;
                    for (const t of activeRoom.tasks) {
                      if (t.ticket_id?.startsWith(stem)) {
                        const n = Number.parseInt(t.ticket_id.slice(stem.length), 10);
                        if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
                      }
                    }
                    const nextSeq = maxSeq + 1;
                    const ticketId = `${stem}${String(nextSeq).padStart(2, '0')}`;
                    const item: TaskItem = {
                      id: crypto.randomUUID(),
                      ticket_id: ticketId,
                      milestone_id: milestoneId,
                      sprint_label: `S${sprint}`,
                      title,
                      description,
                      status: 'todo',
                      assigned_agent_id: assignedAgentId,
                      cycle_count: 0,
                      max_cycles: maxCycles,
                      handoff_history: [],
                      worktree_status: 'none',
                      created_at: now,
                      updated_at: now,
                    };
                    updateActiveRoom((r) => ({
                      ...r,
                      ticket_prefix: r.ticket_prefix || pfx,
                      next_ticket_seq: nextSeq,
                      tasks: [...r.tasks, item],
                    }));
                    notify(`Added ticket ${ticketId}: '${title}'`);
                  }}
                  onEscalateTaskDecision={(taskId, prompt) => {
                    updateActiveRoom((r) => ({
                      ...r,
                      tasks: r.tasks.map((t) =>
                        t.id === taskId
                          ? { ...t, needs_decision: true, decision_prompt: prompt, updated_at: new Date().toISOString() }
                          : t
                      ),
                    }));
                    notify('Escalated task to Cockpit Decision Input Queue');
                  }}
                  onUpdateTask={(taskId, title, description, assignedAgentId) => {
                    updateActiveRoom((r) => ({
                      ...r,
                      tasks: r.tasks.map((t) =>
                        t.id === taskId
                          ? { ...t, title, description, assigned_agent_id: assignedAgentId, updated_at: new Date().toISOString() }
                          : t
                      ),
                    }));
                    notify(`Updated ticket '${title}'`);
                  }}
                  onMoveTask={(taskId, status: TaskStatus) => {
                    updateActiveRoom((r) => ({
                      ...r,
                      tasks: r.tasks.map((t) =>
                        t.id === taskId ? { ...t, status, updated_at: new Date().toISOString() } : t
                      ),
                    }));
                  }}
                  onDeleteTask={(taskId) => {
                    updateActiveRoom((r) => ({ ...r, tasks: r.tasks.filter((t) => t.id !== taskId) }));
                    notify('Deleted ticket');
                  }}
                  onDispatchTask={async (task, agent, useWorktree) => {
                    const tid = task.ticket_id || task.id.slice(0, 8);
                    let wtPath: string | null = null;
                    if (useWorktree && window.nateroAPI.orchestration?.worktreeEnsure) {
                      const wt = await window.nateroAPI.orchestration.worktreeEnsure({
                        roomId: activeRoom.id,
                        ticketId: tid,
                        agentId: agent.manifest_id || agent.name || agent.id,
                        mode: activeRoom.worktree_mode || 'internal',
                        ttlHours: 24,
                      });
                      if (wt.ok && wt.lease?.worktreePath) {
                        wtPath = wt.lease.worktreePath;
                        notify(`Worktree ready (${wt.lease.branchName}) — launching ${agent.name}`);
                      }
                    }
                    await handleWakeAgentWithPrompt(
                      agent,
                      `Ticket ${tid}: ${task.title}${task.description ? `\nAcceptance criteria: ${task.description}` : ''}\nWhen complete, call MCP tool tasks_handoff with featureSummary, residualRisks, and testInstructions.`,
                      { ticketId: tid, cwdOverride: wtPath }
                    );
                  }}
                  onNotify={notify}
                />
              )}
              onSelectAgentConsole={(agentId) => {
                setSelectedAgentId(agentId);
                setActiveTab('console');
              }}
              onOpenBacklogForMilestone={(msId) => {
                setBacklogMilestoneFilter(msId);
                setActiveTab('command');
              }}
              onOpenInbox={(focus) => {
                setInboxFocusTab(focus || 'all');
                setActiveTab('mail');
              }}
              onOpenQaHub={() => setQaOpen(true)}
              onChangeWorkspaceLogo={() => handleChangeWorkspaceLogo(activeRoom.id)}
              onResetWorkspaceLogo={() => handleResetWorkspaceLogo(activeRoom.id)}
              onAskCeoDecompose={handleAskCeoDecompose}
              onSteerDecision={handleSteerDecision}
              onNotify={notify}
            />
          )}

          {activeTab === 'console' && (
            <EngineeringPane
              room={activeRoom}
              selectedAgent={selectedAgent}
              statusByAgent={statusByAgent}
              onNotify={notify}
              renderLiveCli={() => (
                <ConsoleWorkspace
                  room={activeRoom}
                  selectedAgent={selectedAgent}
                  theme={theme}
                  detectedClis={detectedClis}
                  statusByAgent={statusByAgent}
                  sessionMetaByAgent={sessionMetaByAgent}
                  delegationByAgent={delegationByAgent}
                  undelivered={undelivered}
                  onSendMessage={handleWakeAgentWithPrompt}
                  onSelectAgent={(id) => setSelectedAgentId(id)}
                  onOpenWizard={() =>
                    setWizardState({ open: true, initial: activeRoom.agents.length === 0 })
                  }
                  onOpenStudio={() => setActiveTab('studio')}
                  onSwitchAgentProvider={handleSwitchAgentProvider}
                  onSessionResult={(agentId, res) => {
                    if (!res.ok) {
                      setStatusByAgent((prev) => ({ ...prev, [agentId]: 'failed' }));
                      setSessionMetaByAgent((prev) => ({
                        ...prev,
                        [agentId]: {
                          ...(prev[agentId] || {}),
                          resumed: false,
                          mcpConnected: false,
                          error: res.error || 'Failed to start CLI process',
                        },
                      }));
                    } else {
                      setSessionMetaByAgent((prev) => ({
                        ...prev,
                        [agentId]: {
                          ...(prev[agentId] || {}),
                          resumed: res.resumed ?? prev[agentId]?.resumed,
                          sessionId: res.sessionId !== undefined ? res.sessionId : prev[agentId]?.sessionId,
                          mcpConnected: res.mcpConnected ?? prev[agentId]?.mcpConnected,
                          error: undefined,
                        },
                      }));
                    }
                  }}
                  onSaveOutputToMemory={(agent, output) => {
                    const now = new Date().toISOString();
                    updateActiveRoom((r) => ({
                      ...r,
                      agents: r.agents.map((a) =>
                        a.id === agent.id
                          ? {
                              ...a,
                              memory_notes: [
                                ...a.memory_notes,
                                {
                                  id: crypto.randomUUID(),
                                  key: `cli-${now.slice(11, 19)}`,
                                  content: output,
                                  tags: ['cli'],
                                  author_agent: agent.name,
                                  created_at: now,
                                  updated_at: now,
                                },
                              ],
                              updated_at: now,
                            }
                          : a
                      ),
                    }));
                    notify(`Saved terminal output to ${agent.name}'s memory`);
                  }}
                  onNotify={notify}
                />
              )}
            />
          )}

          {activeTab === 'studio' &&
            (selectedAgent ? (
              <AgentStudio
                agent={selectedAgent}
                sharedMemory={activeRoom.shared_memory}
                detectedClis={detectedClis}
                excludeAgentsDir={activeRoom.exclude_agents_dir !== false}
                onToggleExcludeAgentsDir={(next) =>
                  updateActiveRoom((r) => ({ ...r, exclude_agents_dir: next }))
                }
                onSyncManifest={async () => {
                  const res = await window.nateroAPI.orchestration?.manifestSync({
                    roomId: activeRoom.id,
                    excludeAgentsDir: activeRoom.exclude_agents_dir !== false,
                  });
                  if (!res?.ok) {
                    notify(res?.error || 'Manifest sync failed');
                  } else {
                    notify(`Synced ${res.agentCount} role(s) 1:1 to .natero/agents.json & .agents/`);
                  }
                }}
                onImportRoles={() => setRoleImportOpen(true)}
                onImportManifest={async () => {
                  const res = await window.nateroAPI.orchestration?.manifestImport({
                    roomId: activeRoom.id,
                  });
                  if (!res?.ok) {
                    notify(res?.error || 'Could not import .natero/agents.json');
                  } else {
                    notify(`Imported manifest (+${res.created?.length || 0} created, ~${res.updated?.length || 0} updated; sessions preserved)`);
                  }
                }}
                onUpdate={(updater) =>
                  updateActiveRoom((r) => ({
                    ...r,
                    agents: r.agents.map((a) => (a.id === selectedAgent.id ? updater(a) : a)),
                  }))
                }
                onOpenConsole={() => setActiveTab('console')}
                onOpenMemoryVault={() => setActiveTab('memory')}
                onNotify={notify}
              />
            ) : (
              <div className="empty-state">
                Select or create an agent to customize its CLI, prompt, memory, and capacities.
              </div>
            ))}

          {activeTab === 'memory' && (
            <MemoryVault
              room={activeRoom}
              selectedAgent={selectedAgent}
              onAddNote={(scope, key, content, tags, division = null) => {
                const now = new Date().toISOString();
                const note = {
                  id: crypto.randomUUID(),
                  key,
                  content,
                  tags,
                  division: scope === 'shared' ? division : null,
                  author_agent: scope === 'agent' ? selectedAgent?.name || null : null,
                  created_at: now,
                  updated_at: now,
                };
                updateActiveRoom((r) => {
                  if (scope === 'shared') {
                    return { ...r, shared_memory: [...r.shared_memory, note] };
                  }
                  return {
                    ...r,
                    agents: r.agents.map((a) =>
                      a.id === selectedAgent?.id
                        ? { ...a, memory_notes: [...a.memory_notes, note], updated_at: now }
                        : a
                    ),
                  };
                });
                notify(`Saved memory note '${key}'`);
              }}
              onUpdateNote={(scope, noteId, key, content, tags) => {
                const now = new Date().toISOString();
                updateActiveRoom((r) => {
                  if (scope === 'shared') {
                    return {
                      ...r,
                      shared_memory: r.shared_memory.map((n) =>
                        n.id === noteId ? { ...n, key, content, tags, updated_at: now } : n
                      ),
                    };
                  }
                  return {
                    ...r,
                    agents: r.agents.map((a) =>
                      a.id === selectedAgent?.id
                        ? {
                            ...a,
                            memory_notes: a.memory_notes.map((n) =>
                              n.id === noteId ? { ...n, key, content, tags, updated_at: now } : n
                            ),
                            updated_at: now,
                          }
                        : a
                    ),
                  };
                });
                notify(`Updated memory note '${key}'`);
              }}
              onDeleteNote={(scope, noteId) => {
                updateActiveRoom((r) => {
                  if (scope === 'shared') {
                    return { ...r, shared_memory: r.shared_memory.filter((n) => n.id !== noteId) };
                  }
                  return {
                    ...r,
                    agents: r.agents.map((a) =>
                      a.id === selectedAgent?.id
                        ? { ...a, memory_notes: a.memory_notes.filter((n) => n.id !== noteId) }
                        : a
                    ),
                  };
                });
                notify('Deleted memory note');
              }}
              onNotify={notify}
            />
          )}

          {(activeTab === 'mail' || activeTab === 'preview' || activeTab === 'tools' || activeTab === 'browser') && (
            <div className="hub-subbar" role="tablist" aria-label="Review & Ecosystem Hub">
              <button
                type="button"
                className={`hub-subtab ${activeTab === 'mail' ? 'active' : ''}`}
                onClick={() => setActiveTab('mail')}
              >
                <Mail size={13} /> Inbox
                {unreadMailCount > 0 && <span className="tab-count tabular unread">{unreadMailCount}</span>}
              </button>
              <button
                type="button"
                className={`hub-subtab ${activeTab === 'preview' ? 'active' : ''}`}
                onClick={() => setActiveTab('preview')}
              >
                <Eye size={13} /> Preview Studio
              </button>
              <button
                type="button"
                className={`hub-subtab ${activeTab === 'tools' ? 'active' : ''}`}
                onClick={() => setActiveTab('tools')}
              >
                <Plug size={13} /> Tools &amp; Ads MCP
              </button>
              <button
                type="button"
                className={`hub-subtab ${activeTab === 'browser' ? 'active' : ''}`}
                onClick={() => setActiveTab('browser')}
              >
                <Globe size={13} /> Inline Web
              </button>
            </div>
          )}

          {activeTab === 'mail' && (
            <MailInbox
              room={activeRoom}
              selectedAgent={selectedAgent}
              initialFilter={inboxFocusTab}
              onSendMail={(from, to, subject, body) => {
                const now = new Date().toISOString();
                updateActiveRoom((r) => ({
                  ...r,
                  mail: [
                    ...r.mail,
                    {
                      id: crypto.randomUUID(),
                      from,
                      to,
                      subject,
                      body,
                      created_at: now,
                      read: false,
                      status: 'pending',
                    },
                  ],
                }));
                const receiver = activeRoom.agents.find((a) => a.name === to);
                if (!receiver) {
                  notify('Saved in the inbox. No agent was started.');
                  return;
                }
                void handleWakeAgentWithPrompt(receiver, `Agent Mail from ${from} [${subject}]: ${body}`).then((ok) => {
                  if (ok) notify(`${to} got your mail`);
                });
              }}
              onToggleRead={(mailId) => {
                updateActiveRoom((r) => ({
                  ...r,
                  mail: r.mail.map((m) => (m.id === mailId ? { ...m, read: !m.read } : m)),
                }));
              }}
              onMarkAllRead={() => {
                updateActiveRoom((r) => ({
                  ...r,
                  mail: r.mail.map((m) =>
                    (m.risk_score || 0) >= 50 ? m : { ...m, read: true }
                  ),
                }));
                notify('Marked non-quarantined mail as read');
              }}
              onDeleteMail={(mailId) => {
                updateActiveRoom((r) => ({
                  ...r,
                  mail: r.mail.filter((m) => m.id !== mailId),
                }));
                notify('Deleted mail');
              }}
              onWakeAgentWithMail={handleWakeAgentWithMail}
              onDecideMail={handleDecideMail}
              onCaptureCeoReport={handleCaptureCeoReport}
              onOpenConsoleForAgent={(aid) => {
                setSelectedAgentId(aid);
                setActiveTab('console');
              }}
            />
          )}

          {activeTab === 'preview' && (
            <PreviewStudioPane
              roomId={activeRoom.id}
              workspacePath={activeRoom.workspace_path}
              agents={activeRoom.agents.map((a) => ({ id: a.id, name: a.name, role: a.role }))}
              onSendRevision={async (payload) => {
                const api = (window as unknown as {
                  nateroAPI?: { preview?: { sendRevision: (p: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }> } };
                }).nateroAPI;
                if (!api?.preview?.sendRevision) return { ok: false, error: 'Preview mail bridge unavailable' };
                return await api.preview.sendRevision({ roomId: activeRoom.id, ...payload });
              }}
              onApproveDeliverable={async (deliv) => {
                notify(`Approved deliverable: ${deliv.name}`);
                return { ok: true };
              }}
            />
          )}

          {activeTab === 'tools' && (
            <ToolsHubPane
              roomId={activeRoom.id}
              agents={activeRoom.agents.map((a) => ({ id: a.id, name: a.name, role: a.role }))}
              onToolEvent={(msg) => notify(msg)}
            />
          )}

          {activeTab === 'browser' && (
            <InlineBrowserPane
              visible={
                activeTab === 'browser' &&
                screen === 'workspace' &&
                !wizardState.open &&
                !ideMenuOpen &&
                !moreMenuOpen &&
                !m2PanelOpen &&
                !setupOpen &&
                !ledgerOpen &&
                !architectOpen &&
                !qaOpen &&
                !remoteOpen
              }
              onNotify={notify}
            />
          )}
        </div>
      </main>

      {doctorOpen && (
        <div className="modal-backdrop" onClick={() => setDoctorOpen(false)}>
          <div className="modal-card doctor-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Shield size={16} color="var(--accent)" /> Natero Doctor &amp; Self-Healing Diagnostics
                </h3>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                  Read-only probes for CLIs, OmniRoute Node (&gt;=22.22.2), MCP staging, Git excludes &amp; memory RAM. Fixes require confirmation.
                </p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setDoctorOpen(false)}>
                <X size={15} />
              </button>
            </div>
            {doctorLoading ? (
              <div className="empty-state">Running live diagnostics…</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(doctorReport?.checks || []).map((chk: any) => (
                  <div key={chk.id} className="doctor-check-row">
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <span className={`opc-badge-${chk.status === 'pass' ? 'ok' : 'warn'}`}>
                          {String(chk.status).toUpperCase()}
                        </span>
                        <strong style={{ fontSize: 12.5 }}>{chk.id}</strong>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                        Observed: <span className="mono">{chk.observed}</span> · Expected: {chk.expected}
                      </div>
                    </div>
                    {chk.remediation_id && (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={async () => {
                          const res = await (window.nateroAPI as any)?.doctor?.applyFix?.(activeRoom.id, chk.remediation_id, false);
                          notify(res?.ok ? `Applied ${chk.remediation_id}` : res?.error || 'Fix failed');
                          const refreshed = await (window.nateroAPI as any)?.doctor?.run?.(activeRoom.id, 'all');
                          if (refreshed) setDoctorReport(refreshed);
                        }}
                      >
                        Approve &amp; Fix
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {wizardState.open && (
        <TeamSetupWizard
          room={activeRoom}
          detectedClis={detectedClis}
          isInitialSetup={wizardState.initial}
          onCancel={() => setWizardState({ open: false, initial: false })}
          onOpenArchitect={() => setArchitectOpen(true)}
          onCommitAndLaunch={handleCommitWizard}
        />
      )}

      <SetupArchitectPane
        key={activeRoom.id}
        open={architectOpen}
        room={activeRoom}
        detectedClis={detectedClis}
        statusByAgent={statusByAgent}
        theme={theme}
        onApplied={(nextRoom, launchIds) => {
          if (!state) return;
          const bootstrappedRoom: Room = { ...nextRoom, setup_state: 'bootstrapped' };
          const nextState: AppState = {
            ...state,
            rooms: state.rooms.map((r) => (r.id === bootstrappedRoom.id ? bootstrappedRoom : r)),
          };
          setState(nextState);
          const api = (window as unknown as {
            nateroAPI?: { setup?: { setState: (p: { roomId: string; setupState: string }) => Promise<unknown> } };
          }).nateroAPI;
          api?.setup?.setState?.({ roomId: bootstrappedRoom.id, setupState: 'bootstrapped' }).catch(() => {});
          const first = launchIds[0] || bootstrappedRoom.agents[0]?.id;
          if (first) {
            setSelectedAgentId(first);
            setActiveTab('console');
          }
          setArchitectOpen(false);
        }}
        onNotify={notify}
        onClose={() => setArchitectOpen(false)}
      />

      {roleImportOpen && (
        <RoleImportDialog room={activeRoom} onClose={() => setRoleImportOpen(false)} onNotify={notify} />
      )}

      {m2PanelOpen && <M2ControlPanel onClose={() => setM2PanelOpen(false)} />}

      <M3SetupWizards
        open={setupOpen}
        initialJourneyId={setupJourneyId}
        onNotify={notify}
        onClose={() => {
          setSetupOpen(false);
          setSetupJourneyId(null);
        }}
      />

      <DisagreementLedgerDrawer
        open={ledgerOpen}
        reviews={reviews}
        ledger={(activeRoom.decision_ledger as LedgerDecisionEntry[] | undefined) || ledger}
        chainValid={((activeRoom.decision_ledger as LedgerDecisionEntry[] | undefined) || ledger).every((e, i, arr) =>
          i === 0 ? e.prevHash === 'GENESIS' : e.prevHash === arr[i - 1].hash
        )}
        onRequestReReview={(id) => {
          const m4 = (window.nateroAPI as unknown as { m4?: { evaluateReviewGate?: (p: unknown) => Promise<unknown> } }).m4;
          const rev = reviews.find((r) => r.id === id);
          if (rev) {
            void m4?.evaluateReviewGate?.({
              authorProvider: rev.authorProvider,
              reviewerProvider: rev.reviewerProvider,
              dissentScore: rev.dissentScore,
            }).catch(() => {});
          }
          notify(`Evaluated cross-model review gate for ${id}`);
        }}
        onRecordDecision={async (review, verdict) => {
          const currentLedger = (activeRoom.decision_ledger as LedgerDecisionEntry[] | undefined) || ledger;
          const m4 = (window.nateroAPI as unknown as {
            m4?: {
              appendDecision?: (p: unknown) => Promise<{ ok?: boolean; value?: { hash?: string; prevHash?: string } }>;
            };
          }).m4;
          const prevHash = currentLedger[currentLedger.length - 1]?.hash || 'GENESIS';
          const res = await m4?.appendDecision?.({
            ledger: currentLedger,
            wing: review.wing,
            verdict,
            summary: `${review.title}: ${review.reviewerCritique}`,
            authorProvider: review.authorProvider,
            reviewerProvider: review.reviewerProvider,
          }).catch(() => null);
          const hash = res?.value?.hash || crypto.randomUUID().replace(/-/g, '').slice(0, 12);
          const entry: LedgerDecisionEntry = {
            id: `dec-${String(currentLedger.length + 1).padStart(2, '0')}`,
            wing: review.wing,
            verdict,
            summary: `${review.title}: ${review.reviewerCritique}`,
            authorProvider: review.authorProvider,
            reviewerProvider: review.reviewerProvider,
            timestamp: new Date().toISOString().slice(0, 16).replace('T', ' ') + 'Z',
            prevHash: res?.value?.prevHash || prevHash,
            hash,
          };
          updateActiveRoom((r) => ({
            ...r,
            decision_ledger: [...((r.decision_ledger as LedgerDecisionEntry[] | undefined) || currentLedger), entry],
          }));
          setLedger((prev) => [...prev, entry]);
          setReviews((prev) => prev.filter((r) => r.id !== review.id));
          notify(`Recorded SHA-256 ${verdict} decision in ledger (${hash.slice(0, 10)})`);
        }}
        onClose={() => setLedgerOpen(false)}
      />

      <QaRunnersDrawer
        open={qaOpen}
        roomId={activeRoom.id}
        workspacePath={activeRoom.workspace_path}
        onNotify={notify}
        onClose={() => setQaOpen(false)}
      />

      <M6RemoteDrawer
        open={remoteOpen}
        workspacePath={activeRoom.workspace_path}
        projectName={activeRoom.name}
        agents={activeRoom.agents}
        statusByAgent={statusByAgent}
        onNotify={notify}
        onClose={() => setRemoteOpen(false)}
      />

      {delegationToast && (
        <div className="delegation-toast">
          <div className="delegation-toast-top">
            <div className="delegation-toast-route">
              <span className="delegation-dot" />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {delegationToast.fromAgentName} → {delegationToast.toAgentName}
              </span>
            </div>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 22, height: 22 }}
              onClick={() => setDelegationToast(null)}
              title="Dismiss"
            >
              <X size={12} />
            </button>
          </div>
          <div className="delegation-toast-summary">
            {delegationToast.summary || delegationToast.prompt}
          </div>
          <div className="delegation-toast-foot">
            <span className="mini-chip delegated">
              {delegationToast.mode === 'cold-start' ? 'Auto-Booted CLI' : 'Live Warm-Start'}
            </span>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                if (state && delegationToast.roomId !== activeRoom.id) {
                  persistState({ ...state, active_room_id: delegationToast.roomId });
                }
                setSelectedAgentId(delegationToast.toAgentId);
                setActiveTab('console');
                setDelegationToast(null);
              }}
            >
              <Terminal size={12} /> Open Terminal
            </button>
          </div>
        </div>
      )}

      {toast && !delegationToast && <div className="toast">{toast}</div>}
    </div>
  );
}
