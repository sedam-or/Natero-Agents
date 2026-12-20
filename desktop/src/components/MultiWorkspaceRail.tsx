import React, { useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Code2,
  Crown,
  FlaskConical,
  GitPullRequest,
  Layers,
  Megaphone,
  Palette,
  Scale,
  Server,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';

export type WingId = 'ceo' | 'dev' | 'qa' | 'design' | 'growth' | 'finance' | 'legal' | 'ops';

export interface IsolatedWorkspace {
  id: string;
  wing: WingId;
  name: string;
  path: string;
  agentCount: number;
  memoryScope: string;
  aclMode: 'ceo-hub' | 'isolated' | 'read-only';
  status: 'live' | 'idle' | 'blocked';
}

interface WingMeta {
  id: WingId;
  label: string;
  role: string;
  colorVar: string;
  Icon: React.FC<{ size?: number; 'aria-hidden'?: boolean }>;
}

export const WING_CATALOG: WingMeta[] = [
  { id: 'ceo', label: 'CEO Copilot', role: 'Single Coordinator & Digest', colorVar: 'var(--wing-exec)', Icon: Crown },
  { id: 'dev', label: 'Dev', role: 'Engineering & Code', colorVar: 'var(--wing-dev)', Icon: Code2 },
  { id: 'qa', label: 'QA', role: 'Tests, Browser E2E & Audit', colorVar: 'var(--wing-qa)', Icon: FlaskConical },
  { id: 'design', label: 'Design', role: 'Tokens, Figma & Penpot', colorVar: 'var(--brand-cyan)', Icon: Palette },
  { id: 'growth', label: 'Growth', role: 'Positioning & Campaigns', colorVar: 'var(--wing-growth)', Icon: Megaphone },
  { id: 'finance', label: 'Finance', role: 'Budgets & Unit Economics', colorVar: 'var(--warning)', Icon: Wallet },
  { id: 'legal', label: 'Legal', role: 'Licenses & Compliance', colorVar: 'var(--wing-legal)', Icon: Scale },
  { id: 'ops', label: 'Ops', role: 'Infra, GitOps & SRE', colorVar: 'var(--wing-ops)', Icon: Server },
];

export type WingTemplateId = 'board-of-directors' | 'general-purpose';

export function buildDefaultWorkspaces(projectName: string, basePath: string, agentCount: number): IsolatedWorkspace[] {
  const safeBase = basePath || '.';
  return [
    { id: 'ws-ceo', wing: 'ceo', name: `${projectName} Executive`, path: `${safeBase}`, agentCount: 1, memoryScope: 'exec-digest', aclMode: 'ceo-hub', status: 'live' },
    { id: 'ws-dev', wing: 'dev', name: 'Engineering', path: `${safeBase}/wings/dev`, agentCount: Math.max(1, agentCount), memoryScope: 'dev-code', aclMode: 'isolated', status: agentCount > 0 ? 'live' : 'idle' },
    { id: 'ws-qa', wing: 'qa', name: 'QA & Audit Lab', path: `${safeBase}/wings/qa`, agentCount: 1, memoryScope: 'qa-evidence', aclMode: 'isolated', status: 'idle' },
    { id: 'ws-design', wing: 'design', name: 'Design System', path: `${safeBase}/wings/design`, agentCount: 1, memoryScope: 'brand-tokens', aclMode: 'isolated', status: 'idle' },
  ];
}

export function buildTemplateWorkspaces(templateId: WingTemplateId, projectName: string, basePath: string): IsolatedWorkspace[] {
  const safeBase = basePath || '.';
  if (templateId === 'board-of-directors') {
    return [
      { id: 'ws-ceo', wing: 'ceo', name: `${projectName} CEO`, path: `${safeBase}/wings/ceo`, agentCount: 1, memoryScope: 'exec-digest', aclMode: 'ceo-hub', status: 'live' },
      { id: 'ws-finance', wing: 'finance', name: 'CFO / Finance', path: `${safeBase}/wings/finance`, agentCount: 1, memoryScope: 'finance', aclMode: 'isolated', status: 'idle' },
      { id: 'ws-ops', wing: 'ops', name: 'COO / Ops', path: `${safeBase}/wings/ops`, agentCount: 1, memoryScope: 'ops', aclMode: 'isolated', status: 'idle' },
      { id: 'ws-growth', wing: 'growth', name: 'CMO / Growth & Ads', path: `${safeBase}/wings/growth`, agentCount: 2, memoryScope: 'growth', aclMode: 'isolated', status: 'idle' },
      { id: 'ws-legal', wing: 'legal', name: 'CLO / Legal', path: `${safeBase}/wings/legal`, agentCount: 1, memoryScope: 'legal', aclMode: 'read-only', status: 'idle' },
      { id: 'ws-dev', wing: 'dev', name: 'Engineering', path: `${safeBase}/wings/dev`, agentCount: 2, memoryScope: 'dev-code', aclMode: 'isolated', status: 'idle' },
      { id: 'ws-qa', wing: 'qa', name: 'QA / Audit', path: `${safeBase}/wings/qa`, agentCount: 1, memoryScope: 'qa-evidence', aclMode: 'isolated', status: 'idle' },
    ];
  }
  return buildDefaultWorkspaces(projectName, safeBase, 2);
}

interface Props {
  open: boolean;
  projectName: string;
  workspaces: IsolatedWorkspace[];
  activeWing: WingId;
  pendingHandoffs: number;
  onSelectWing: (wing: WingId) => void;
  onApplyTemplate: (templateId: WingTemplateId) => void;
  onOpenHandoffs: () => void;
  onOpenSetupJourney: () => void;
  onClose: () => void;
}

export const MultiWorkspaceRail: React.FC<Props> = ({
  open,
  projectName,
  workspaces,
  activeWing,
  pendingHandoffs,
  onSelectWing,
  onApplyTemplate,
  onOpenHandoffs,
  onOpenSetupJourney,
  onClose,
}) => {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState<WingTemplateId>('general-purpose');
  const [wingList, setWingList] = useState<IsolatedWorkspace[]>(workspaces);

  useEffect(() => {
    setWingList(workspaces);
  }, [workspaces]);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open, onClose]);

  if (!open) return null;

  const byWing = new Map(wingList.map((w) => [w.wing, w]));

  const handleListKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const buttons = e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[data-wing-btn="true"]');
    if (!buttons || buttons.length === 0) return;
    let next = idx;
    if (e.key === 'ArrowDown') next = (idx + 1) % buttons.length;
    else if (e.key === 'ArrowUp') next = (idx - 1 + buttons.length) % buttons.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = buttons.length - 1;
    buttons[next]?.focus();
  };

  const applyPack = (tpl: WingTemplateId) => {
    setSelectedTemplate(tpl);
    onApplyTemplate(tpl);
  };

  return (
    <div className="m3-backdrop left" onClick={onClose}>
      <aside
        className="m3-drawer left"
        role="dialog"
        aria-modal="true"
        aria-label="Multi-Workspace Wings"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="m3-drawer-head">
          <div className="m3-head-title">
            <Layers size={16} color="var(--accent)" aria-hidden={true} />
            <div>
              <h2>{projectName} Wings</h2>
              <div className="m3-head-sub">
                <ShieldCheck size={11} aria-hidden={true} /> Isolated folders · CEO Copilot ACLs
              </div>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="m3-icon-btn"
            onClick={onClose}
            aria-label="Close workspace wings"
          >
            <X size={16} />
          </button>
        </div>

        <div className="m3-drawer-body">
          <div className="m3-section-label">
            <span>Adaptive Wing Switcher</span>
            <span className="tabular">{wingList.length} active</span>
          </div>

          <div className="mw-wing-list" role="navigation" aria-label="Workspace wings">
            {WING_CATALOG.map((meta, idx) => {
              const ws = byWing.get(meta.id);
              const isActive = activeWing === meta.id;
              const Icon = meta.Icon;
              return (
                <button
                  key={meta.id}
                  type="button"
                  data-wing-btn="true"
                  className={`mw-wing-btn ${isActive ? 'active' : ''} ${ws ? '' : 'unprovisioned'}`}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onSelectWing(meta.id)}
                  onKeyDown={(e) => handleListKeyDown(e, idx)}
                >
                  <span className="mw-wing-icon" style={{ color: meta.colorVar }}>
                    <Icon size={16} aria-hidden={true} />
                  </span>
                  <span className="mw-wing-copy">
                    <span className="mw-wing-top">
                      <strong>{meta.label}</strong>
                      <span className="mw-wing-badge">
                        {ws ? `${ws.agentCount} ag · ${ws.aclMode}` : 'Add'}
                      </span>
                    </span>
                    <span className="mw-wing-role">{meta.role}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="m3-section-label" style={{ marginTop: 14 }}>
            <span>Team Templates</span>
          </div>
          <div className="mw-template-grid">
            <button
              type="button"
              className={`mw-template-card ${selectedTemplate === 'board-of-directors' ? 'active' : ''}`}
              onClick={() => applyPack('board-of-directors')}
            >
              <Briefcase size={15} color="var(--signal-coral)" aria-hidden={true} />
              <div>
                <strong>Board of Directors</strong>
                <span>CEO · CFO · COO · CMO · CLO · Dev · QA</span>
              </div>
              {selectedTemplate === 'board-of-directors' && (
                <CheckCircle2 size={14} color="var(--success)" aria-hidden={true} />
              )}
            </button>
            <button
              type="button"
              className={`mw-template-card ${selectedTemplate === 'general-purpose' ? 'active' : ''}`}
              onClick={() => applyPack('general-purpose')}
            >
              <Sparkles size={15} color="var(--accent)" aria-hidden={true} />
              <div>
                <strong>General-Purpose</strong>
                <span>CEO · Dev · QA · Design</span>
              </div>
              {selectedTemplate === 'general-purpose' && (
                <CheckCircle2 size={14} color="var(--success)" aria-hidden={true} />
              )}
            </button>
          </div>
        </div>

        <div className="m3-drawer-foot">
          <button type="button" className="m3-btn-secondary" onClick={onOpenSetupJourney}>
            <Layers size={14} aria-hidden={true} /> 3-Step Setup
          </button>
          <button type="button" className="m3-btn-primary" onClick={onOpenHandoffs}>
            <GitPullRequest size={14} aria-hidden={true} /> Handoffs
            {pendingHandoffs > 0 && <span className="m3-coral-pill tabular">{pendingHandoffs}</span>}
          </button>
        </div>
      </aside>
    </div>
  );
};
