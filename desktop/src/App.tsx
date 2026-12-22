import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Box,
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
  GitPullRequest,
  Globe,
  Kanban,
  Layers,
  MonitorPlay,
  Scale,
  Shield,
  Smartphone,
  Mail,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Plus,
  Search,
  Sliders,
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
import { MailInbox } from './components/MailInbox';
import { NateroMascot } from './components/NateroMascot';
import { InlineBrowserPane } from './components/InlineBrowserPane';
import { M2ControlPanel } from './components/M2ControlPanel';
import {
  IsolatedWorkspace,
  MultiWorkspaceRail,
  WingId,
  WingTemplateId,
  buildDefaultWorkspaces,
  buildTemplateWorkspaces,
} from './components/MultiWorkspaceRail';
import {
  HandoffContractItem,
  HandoffDrawer,
  INITIAL_HANDOFF_CONTRACTS,
} from './components/HandoffDrawer';
import { M3SetupWizards } from './components/M3SetupWizards';
import {
  DisagreementLedgerDrawer,
  DiversityReviewItem,
  INITIAL_LEDGER,
  INITIAL_REVIEWS,
  LedgerDecisionEntry,
} from './components/DisagreementLedgerDrawer';
import { getRoleAvatarUrl } from './utils/roleAvatar';
import { VirtualOfficePane } from './components/VirtualOfficePane';
import { SetupArchitectPane } from './components/SetupArchitectPane';
import { QaRunnersDrawer } from './components/QaRunnersDrawer';
import { M6RemoteDrawer } from './components/M6RemoteDrawer';

type ScreenMode = 'projects' | 'workspace';
type TabId = 'console' | 'studio' | 'memory' | 'backlog' | 'mail' | 'browser';
type AgentStatusFilter = 'all' | 'live' | 'idle';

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
  const [m2PanelOpen, setM2PanelOpen] = useState(false);
  const [wingsOpen, setWingsOpen] = useState(false);
  const [architectOpen, setArchitectOpen] = useState(false);
  const [handoffOpen, setHandoffOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [setupJourneyId, setSetupJourneyId] = useState<string | null>(null);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [officeOpen, setOfficeOpen] = useState(false);
  const [qaOpen, setQaOpen] = useState(false);
  const [remoteOpen, setRemoteOpen] = useState(false);
  const [reviews, setReviews] = useState<DiversityReviewItem[]>(INITIAL_REVIEWS);
  const [ledger, setLedger] = useState<LedgerDecisionEntry[]>(INITIAL_LEDGER);
  const [activeWing, setActiveWing] = useState<WingId>('ceo');
  const [workspacesByRoom, setWorkspacesByRoom] = useState<Record<string, IsolatedWorkspace[]>>({});
  const [handoffs, setHandoffs] = useState<HandoffContractItem[]>(INITIAL_HANDOFF_CONTRACTS);
  const ideDropdownRef = useRef<HTMLDivElement | null>(null);
  const [statusByAgent, setStatusByAgent] = useState<Record<string, AgentRunStatus>>({});
  const [sessionMetaByAgent, setSessionMetaByAgent] = useState<Record<string, AgentSessionMeta>>({});
  const [delegationByAgent, setDelegationByAgent] = useState<Record<string, AgentDelegationEvent>>({});
  const [delegationToast, setDelegationToast] = useState<AgentDelegationEvent | null>(null);
  const [pendingInitialPrompt, setPendingInitialPrompt] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);

  const saveTimer = useRef<number | null>(null);
  const delegationToastTimer = useRef<number | null>(null);
  const agentSearchRef = useRef<HTMLInputElement | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3000);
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
    window.nateroAPI.loadState().then((loaded) => {
      setState(loaded);
    });
    window.nateroAPI.detectClis().then(setDetectedClis);
    window.nateroAPI.detectIdes?.().then((list) => {
      if (Array.isArray(list)) setDetectedIdes(list);
    }).catch(() => {});
    window.nateroAPI.ptyStatuses().then(setStatusByAgent);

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
      setState(nextState);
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
      offExternalState();
      offDelegation?.();
    };
  }, []);

  const persistState = (next: AppState) => {
    setState(next);
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      window.nateroAPI.saveState(next);
    }, 150);
  };

  const activeRoom: Room | null = useMemo(() => {
    if (!state || state.rooms.length === 0) return null;
    return state.rooms.find((r) => r.id === state.active_room_id) || state.rooms[0];
  }, [state]);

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

  const unreadMailCount = useMemo(() => {
    if (!activeRoom) return 0;
    return activeRoom.mail.filter((m) => !m.read).length;
  }, [activeRoom]);

  const filteredAgents = useMemo(() => {
    if (!activeRoom) return [];
    const q = agentSearch.trim().toLowerCase();
    const wingFilter = (activeRoom.active_wing || activeWing || 'ceo').toLowerCase();
    const wingMatches = (a: Agent) => {
      if (wingFilter === 'ceo') return true;
      const w = (a.scope?.wing || a.group || '').toLowerCase();
      if (wingFilter === 'dev') return w === 'dev' || w === 'development' || w === 'engineering' || !w;
      return w === wingFilter || a.role.toLowerCase().includes(wingFilter);
    };
    return activeRoom.agents.filter((a) => {
      if (!wingMatches(a)) return false;
      const st = statusByAgent[a.id] || 'idle';
      if (agentFilter === 'live' && st !== 'running') return false;
      if (agentFilter === 'idle' && st === 'running') return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.role.toLowerCase().includes(q) ||
        (a.group || '').toLowerCase().includes(q) ||
        a.provider.toLowerCase().includes(q)
      );
    });
  }, [activeRoom, agentSearch, agentFilter, statusByAgent, activeWing]);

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
      if (existing.agents.length === 0) {
        setWizardState({ open: true, initial: true });
      }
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
    await window.nateroAPI.saveState(next);
    setState(next);
    setSelectedAgentId(null);
    setScreen('workspace');
    setActiveTab('console');
    setWizardState({ open: true, initial: true });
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
        setActiveTab('console');
      } else if (key === '2') {
        e.preventDefault();
        setActiveTab('studio');
      } else if (key === '3') {
        e.preventDefault();
        setActiveTab('memory');
      } else if (key === '4') {
        e.preventDefault();
        setActiveTab('backlog');
      } else if (key === '5') {
        e.preventDefault();
        setActiveTab('mail');
      } else if (key === '6') {
        e.preventDefault();
        setActiveTab('browser');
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
    if (openWizard || target.agents.length === 0) {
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
    await window.nateroAPI.saveState(nextState);
    setState(nextState);
    setWizardState({ open: false, initial: false });
    setSelectedAgentId(primaryId);
    setActiveTab('console');

    if (initialTask) {
      setPendingInitialPrompt((prev) => ({ ...prev, [primaryId]: initialTask }));
    }

    for (const id of launchIds) {
      if (id === primaryId) continue;
      const ag = updatedRoom.agents.find((a) => a.id === id);
      if (ag) {
        window.nateroAPI.ptyStart({ room: updatedRoom, agent: ag });
      }
    }

    const primaryAgent = updatedRoom.agents.find((a) => a.id === primaryId);
    notify(
      `Launching ${primaryAgent?.name || 'Agent'} (${primaryAgent?.provider || 'CLI'})`
    );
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
    await window.nateroAPI.saveState(nextState);
    setState(nextState);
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
  ) => {
    if (!activeRoom) return;
    setSelectedAgentId(agent.id);
    setActiveTab('console');
    const st = statusByAgent[agent.id] || 'idle';
    if (opts?.cwdOverride || opts?.ticketId) {
      await window.nateroAPI.ptyStart({
        room: activeRoom,
        agent,
        initialPrompt: promptText,
        forceRestart: Boolean(opts.cwdOverride),
        ticketId: opts.ticketId || null,
        cwdOverride: opts.cwdOverride || null,
      });
      return;
    }
    if (st === 'running') {
      await window.nateroAPI.ptyWrite({ agentId: agent.id, data: `${promptText}\r` });
    } else {
      setPendingInitialPrompt((prev) => ({ ...prev, [agent.id]: promptText }));
    }
  };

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

  return (
    <div className={`app-shell ${railCollapsed ? 'rail-collapsed' : ''}`}>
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
                  <img src="./natero-logo.png" alt="Natero" className="brand-logo-img" />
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
                <div className="room-monogram" style={{ background: accent }}>
                  {room.name.slice(0, 2).toUpperCase()}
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
          {!railCollapsed && (
            <div className="stat-strip">
              <div className="stat-box">
                <div className="stat-box-label">Agents</div>
                <div className="stat-box-val tabular">
                  {totalAgentsAllRooms}
                  <span style={{ fontSize: 11, color: 'var(--accent)' }}>/ ∞</span>
                </div>
              </div>
              <div className="stat-box">
                <div className="stat-box-label">Live CLIs</div>
                <div
                  className="stat-box-val tabular"
                  style={{ color: runningCount > 0 ? 'var(--success)' : undefined }}
                >
                  {runningCount}
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>/ ∞</span>
                </div>
              </div>
            </div>
          )}

          <div className="rail-actions" style={{ flexDirection: railCollapsed ? 'column' : 'row' }}>
            <button
              type="button"
              className={railCollapsed ? 'icon-btn' : 'btn btn-sm'}
              style={railCollapsed ? undefined : { flex: 1 }}
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              title="Toggle Warm Obsidian / Warm Paper theme"
            >
              {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
              {!railCollapsed && (theme === 'dark' ? 'Light' : 'Dark')}
            </button>
            {!railCollapsed && (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => setWizardState({ open: true, initial: false })}
                title="Add agents (Ctrl+N)"
              >
                <Plus size={13} /> Agents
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
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setWizardState({ open: true, initial: true })}
                  >
                    <Plus size={12} /> Assemble Team
                  </button>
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
              const isDelegatedWorking =
                !!activeDel && (isRunning || activeDel.status === 'queued');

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
                        <span className="mini-chip live" style={{ flexShrink: 0 }}>
                          ● Live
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

            <div className="tabs">
              <button
                type="button"
                className={`tab-btn ${activeTab === 'console' ? 'active' : ''}`}
                onClick={() => setActiveTab('console')}
                title="Live CLI (Ctrl+1)"
              >
                <Terminal size={13} /> Live CLI
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'studio' ? 'active' : ''}`}
                onClick={() => setActiveTab('studio')}
                title="Agent Studio (Ctrl+2)"
              >
                <Sliders size={13} /> Studio
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'memory' ? 'active' : ''}`}
                onClick={() => setActiveTab('memory')}
                title="Memory Vault (Ctrl+3)"
              >
                <Brain size={13} /> Memory
                <span className="tab-count tabular">
                  {activeRoom.shared_memory.length + (selectedAgent?.memory_notes.length || 0)}
                </span>
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'backlog' ? 'active' : ''}`}
                onClick={() => setActiveTab('backlog')}
                title="Backlog Board (Ctrl+4)"
              >
                <Kanban size={13} /> Backlog
                <span className="tab-count tabular">{activeRoom.tasks.length}</span>
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'mail' ? 'active' : ''}`}
                onClick={() => setActiveTab('mail')}
                title="Agent Mail (Ctrl+5)"
              >
                <Mail size={13} /> Mail
                <span className={`tab-count tabular ${unreadMailCount > 0 ? 'unread' : ''}`}>
                  {unreadMailCount > 0 ? unreadMailCount : activeRoom.mail.length}
                </span>
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'browser' ? 'active' : ''}`}
                onClick={() => setActiveTab('browser')}
                title="Sandboxed Inline Browser (Ctrl+6)"
              >
                <Globe size={13} /> Browser
              </button>
            </div>
          </div>

          <div className="topbar-right">
            {quietFocus ? (
              <button
                type="button"
                className="quiet-focus-restore-btn"
                onClick={() => setQuietFocus(false)}
                title="Quiet Focus Mode active — click to show Natero Bot"
              >
                <Eye size={12} /> Quiet
              </button>
            ) : (
              <NateroMascot
                variant="mini"
                mood={
                  Object.values(delegationByAgent).some(
                    (d) => d.status === 'queued' || (d.status === 'delivered' && statusByAgent[d.toAgentId] === 'running')
                  )
                    ? 'thinking'
                    : runningCount > 0
                    ? 'working'
                    : 'greeting'
                }
                liveCount={runningCount}
                delegatedCount={
                  Object.values(delegationByAgent).filter(
                    (d) => d.status === 'queued' || (d.status === 'delivered' && statusByAgent[d.toAgentId] === 'running')
                  ).length
                }
                onToggleQuietFocus={() => setQuietFocus(true)}
              />
            )}
            <button
              type="button"
              className="m3-topbar-btn"
              onClick={() => setArchitectOpen(true)}
              title="AI Setup Architect Chat (System Prompt, Scope, Roles & Approval Gate)"
              aria-label="Open Setup Architect"
            >
              <Wand2 size={13} color="var(--accent)" aria-hidden={true} />
              <span className="m3-topbar-label">Architect</span>
            </button>
            <button
              type="button"
              className="m3-topbar-btn"
              onClick={() => setWingsOpen(true)}
              title="Multi-Workspace Wings & Templates"
              aria-label="Open Multi-Workspace Wings"
            >
              <Layers size={13} color="var(--accent)" aria-hidden={true} />
              <span className="m3-topbar-label">Wings</span>
            </button>
            <button
              type="button"
              className="m3-topbar-btn"
              onClick={() => setHandoffOpen(true)}
              title="CEO Copilot Handoff Approvals"
              aria-label="Open Handoff Approvals"
            >
              <GitPullRequest size={13} color="var(--signal-coral)" aria-hidden={true} />
              <span className="m3-topbar-label">Handoffs</span>
              {handoffs.filter((h) => h.status === 'pending').length > 0 && (
                <span className="m3-coral-pill tabular">
                  {handoffs.filter((h) => h.status === 'pending').length}
                </span>
              )}
            </button>
            <button
              type="button"
              className="m3-topbar-btn"
              onClick={() => setLedgerOpen(true)}
              title="Cross-Model Disagreement Diff & Decision Ledger"
              aria-label="Open Reviews and Decision Ledger"
            >
              <Scale size={13} color="var(--signal-coral)" aria-hidden={true} />
              <span className="m3-topbar-label">Ledger</span>
            </button>
            <button
              type="button"
              className="m3-topbar-btn"
              onClick={() => setOfficeOpen(true)}
              title="3D Virtual Office (Blender Themes & 2D Isometric Fallback)"
              aria-label="Open Virtual Office"
            >
              <Box size={13} color="var(--accent)" aria-hidden={true} />
              <span className="m3-topbar-label">Office</span>
            </button>
            <button
              type="button"
              className="m3-topbar-btn"
              onClick={() => setQaOpen(true)}
              title="QA Runners (Playwright, Opt-In Chrome CDP, Mobile, Desktop E2E, Publish Gate)"
              aria-label="Open QA Runners"
            >
              <MonitorPlay size={13} color="var(--brand-cyan)" aria-hidden={true} />
              <span className="m3-topbar-label">QA</span>
            </button>
            <button
              type="button"
              className="m3-topbar-btn"
              onClick={() => setRemoteOpen(true)}
              title="Tailscale Remote, Android Companion, Jira QA & Loophole Auditor"
              aria-label="Open Remote and QA Hub"
            >
              <Smartphone size={13} color="var(--accent)" aria-hidden={true} />
              <span className="m3-topbar-label">Remote</span>
            </button>
            <button
              type="button"
              className="m3-topbar-btn"
              onClick={() => {
                setSetupJourneyId(null);
                setSetupOpen(true);
              }}
              title="3-Step Setup Journeys (13 workflows)"
              aria-label="Open 3-Step Setup Catalog"
            >
              <Compass size={13} color="var(--brand-cyan)" aria-hidden={true} />
              <span className="m3-topbar-label">Setup</span>
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setM2PanelOpen(true)}
              title="Security & CLI Hub (26 CLIs, Turbo Policy, Secret Brokers, Safety Lab)"
              aria-label="Open Security & CLI Hub"
            >
              <Shield size={14} color="var(--accent)" />
            </button>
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

        <div className={`stage ${activeTab === 'console' || activeTab === 'browser' ? 'stage-flush' : ''}`}>
          {activeTab === 'console' && (
            <ConsoleWorkspace
              room={activeRoom}
              selectedAgent={selectedAgent}
              theme={theme}
              detectedClis={detectedClis}
              statusByAgent={statusByAgent}
              sessionMetaByAgent={sessionMetaByAgent}
              delegationByAgent={delegationByAgent}
              pendingInitialPrompt={pendingInitialPrompt}
              onConsumeInitialPrompt={(aid) =>
                setPendingInitialPrompt((prev) => {
                  const copy = { ...prev };
                  delete copy[aid];
                  return copy;
                })
              }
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
              onAddNote={(scope, key, content, tags) => {
                const now = new Date().toISOString();
                const note = {
                  id: crypto.randomUUID(),
                  key,
                  content,
                  tags,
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
              onSyncFiles={async () => {
                const dir = await window.nateroAPI.materializeMemory(activeRoom);
                notify(`Synced memory markdown to ${shortenPath(dir)}`);
              }}
              onNotify={notify}
            />
          )}

          {activeTab === 'backlog' && (
            <BacklogBoard
              room={activeRoom}
              onUpdateRoomSettings={(patch) => {
                updateActiveRoom((r) => ({ ...r, ...patch }));
              }}
              onAddTask={(title, description, assignedAgentId, maxCycles = 3) => {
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
              onUpdateTask={(taskId, title, description, assignedAgentId) => {
                updateActiveRoom((r) => ({
                  ...r,
                  tasks: r.tasks.map((t) =>
                    t.id === taskId
                      ? {
                          ...t,
                          title,
                          description,
                          assigned_agent_id: assignedAgentId,
                          updated_at: new Date().toISOString(),
                        }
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
                updateActiveRoom((r) => ({
                  ...r,
                  tasks: r.tasks.filter((t) => t.id !== taskId),
                }));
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
                  } else if (wt.error) {
                    notify(`Worktree unavailable (${wt.error}) — dispatching in workspace root`);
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

          {activeTab === 'mail' && (
            <MailInbox
              room={activeRoom}
              selectedAgent={selectedAgent}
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
                    },
                  ],
                }));
                notify(`Sent mail to ${to}`);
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
                  mail: r.mail.map((m) => ({ ...m, read: true })),
                }));
                notify('Marked all mail as read');
              }}
              onDeleteMail={(mailId) => {
                updateActiveRoom((r) => ({
                  ...r,
                  mail: r.mail.filter((m) => m.id !== mailId),
                }));
                notify('Deleted mail');
              }}
              onRunAgentWithMail={(agent, subject, body) => {
                handleWakeAgentWithPrompt(agent, `Agent Mail [${subject}]: ${body}`);
              }}
            />
          )}

          {activeTab === 'browser' && (
            <InlineBrowserPane
              visible={
                activeTab === 'browser' &&
                screen === 'workspace' &&
                !wizardState.open &&
                !ideMenuOpen &&
                !m2PanelOpen &&
                !wingsOpen &&
                !handoffOpen &&
                !setupOpen &&
                !ledgerOpen && !officeOpen && !architectOpen && !qaOpen && !remoteOpen
              }
              onNotify={notify}
            />
          )}
        </div>
      </main>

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
        open={architectOpen}
        room={activeRoom}
        detectedClis={detectedClis}
        statusByAgent={statusByAgent}
        theme={theme}
        onApplied={(nextRoom, launchIds) => {
          if (!state) return;
          const nextState: AppState = {
            ...state,
            rooms: state.rooms.map((r) => (r.id === nextRoom.id ? nextRoom : r)),
          };
          setState(nextState);
          const first = launchIds[0] || nextRoom.agents[0]?.id;
          if (first) {
            setSelectedAgentId(first);
            setActiveTab('console');
          }
          setArchitectOpen(false);
        }}
        onNotify={notify}
        onClose={() => setArchitectOpen(false)}
      />

      {m2PanelOpen && <M2ControlPanel onClose={() => setM2PanelOpen(false)} />}

      <MultiWorkspaceRail
        open={wingsOpen}
        projectName={activeRoom.name}
        workspaces={
          workspacesByRoom[activeRoom.id] ||
          buildDefaultWorkspaces(activeRoom.name, activeRoom.workspace_path, activeRoom.agents.length)
        }
        activeWing={activeWing}
        pendingHandoffs={handoffs.filter((h) => h.status === 'pending').length}
        onSelectWing={(wing) => {
          setActiveWing(wing);
          updateActiveRoom((r) => ({ ...r, active_wing: wing }));
          notify(`Filtered workspace to ${wing.toUpperCase()} wing`);
          setWingsOpen(false);
        }}
        onApplyTemplate={(tpl: WingTemplateId) => {
          const nextList = buildTemplateWorkspaces(tpl, activeRoom.name, activeRoom.workspace_path);
          setWorkspacesByRoom((prev) => ({ ...prev, [activeRoom.id]: nextList }));
          const m3 = (window.nateroAPI as unknown as { m3?: { listTemplates?: () => Promise<unknown> } }).m3;
          void m3?.listTemplates?.().catch((err: unknown) => {
            console.warn('[natero] m3.listTemplates unavailable:', err);
          });
          notify(`Applied ${tpl === 'board-of-directors' ? 'Board of Directors' : 'General-Purpose'} pack (${nextList.length} wings)`);
        }}
        onOpenHandoffs={() => {
          setWingsOpen(false);
          setHandoffOpen(true);
        }}
        onOpenSetupJourney={() => {
          setWingsOpen(false);
          setSetupJourneyId('multi-workspace-ceo');
          setSetupOpen(true);
        }}
        onClose={() => setWingsOpen(false)}
      />

      <HandoffDrawer
        open={handoffOpen}
        projectName={activeRoom.name}
        contracts={handoffs}
        activeWingsCount={
          (
            workspacesByRoom[activeRoom.id] ||
            buildDefaultWorkspaces(activeRoom.name, activeRoom.workspace_path, activeRoom.agents.length)
          ).length
        }
        onApprove={(id) => {
          setHandoffs((prev) => prev.map((c) => (c.id === id && c.riskLevel !== 'quarantined' ? { ...c, status: 'approved' } : c)));
          notify(`Approved HandoffContract ${id}`);
        }}
        onReject={(id) => {
          setHandoffs((prev) => prev.map((c) => (c.id === id ? { ...c, status: 'rejected' } : c)));
          notify(`Rejected HandoffContract ${id}`);
        }}
        onEditScope={(id, nextScope) => {
          setHandoffs((prev) => prev.map((c) => (c.id === id ? { ...c, scope: nextScope } : c)));
          notify(`Updated scope for ${id}`);
        }}
        onClose={() => setHandoffOpen(false)}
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

      <VirtualOfficePane
        open={officeOpen}
        roomName={activeRoom.name}
        workspacePath={activeRoom.workspace_path}
        agents={activeRoom.agents}
        statusByAgent={statusByAgent}
        onSelectAgent={(id) => {
          setSelectedAgentId(id);
          setActiveTab('console');
        }}
        onNotify={notify}
        onClose={() => setOfficeOpen(false)}
      />

      <QaRunnersDrawer
        open={qaOpen}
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
