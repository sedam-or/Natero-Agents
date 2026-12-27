import React, { useMemo, useState } from 'react';
import { Check, Copy, Code2, GitBranch } from 'lucide-react';
import type { ArchitectBlueprint, ArchitectBlueprintAgent } from '../types';
import { getRoleAvatarUrl } from '../utils/roleAvatar';

interface Props {
  blueprint: ArchitectBlueprint;
  existingAgentNames: string[];
  mermaidSafe: string;
  selectedAgentName: string | null;
  onSelectAgent: (agent: ArchitectBlueprintAgent) => void;
}

const WING_ORDER = ['executive', 'development', 'qa', 'security', 'growth', 'ops', 'custom'];

const WING_LABELS: Record<string, string> = {
  executive: 'Executive Wing',
  development: 'Development Wing',
  qa: 'QA & Verification Wing',
  security: 'Security Wing',
  growth: 'Growth & Marketing Wing',
  ops: 'Ops & Infra Wing',
  custom: 'Custom Wing',
};

const NODE_W = 228;
const NODE_H = 88;
const COL_GAP = 132;
const ROW_GAP = 18;
const LANE_PAD_X = 16;
const LANE_PAD_TOP = 34;
const LANE_PAD_BOTTOM = 16;
const OUTER_PAD = 18;

function truncate(text: string, max: number): string {
  const s = String(text || '');
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

export const ArchitectureDiagram: React.FC<Props> = ({
  blueprint,
  existingAgentNames,
  mermaidSafe,
  selectedAgentName,
  onSelectAgent,
}) => {
  const [viewMode, setViewMode] = useState<'svg' | 'mermaid'>('svg');
  const [copied, setCopied] = useState(false);

  const existingSet = useMemo(
    () => new Set(existingAgentNames.map((n) => n.trim().toLowerCase())),
    [existingAgentNames]
  );

  const layout = useMemo(() => {
    const groups = new Map<string, ArchitectBlueprintAgent[]>();
    for (const ag of blueprint.agents) {
      const wing = ag.scope?.wing || 'development';
      if (!groups.has(wing)) groups.set(wing, []);
      groups.get(wing)!.push(ag);
    }

    const orderedWings = Array.from(groups.keys()).sort((a, b) => {
      const ia = WING_ORDER.indexOf(a);
      const ib = WING_ORDER.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

    const lanes: Array<{
      wing: string;
      x: number;
      y: number;
      w: number;
      h: number;
      nodes: Array<{ agent: ArchitectBlueprintAgent; x: number; y: number }>;
    }> = [];
    const nodePos = new Map<string, { x: number; y: number; w: number; h: number }>();

    let maxH = 0;
    let cursorX = OUTER_PAD;
    for (const wing of orderedWings) {
      const list = groups.get(wing) || [];
      const laneW = NODE_W + LANE_PAD_X * 2;
      const laneH = LANE_PAD_TOP + list.length * NODE_H + Math.max(0, list.length - 1) * ROW_GAP + LANE_PAD_BOTTOM;
      const nodes = list.map((agent, idx) => {
        const nx = cursorX + LANE_PAD_X;
        const ny = OUTER_PAD + LANE_PAD_TOP + idx * (NODE_H + ROW_GAP);
        nodePos.set(agent.name.toLowerCase(), { x: nx, y: ny, w: NODE_W, h: NODE_H });
        return { agent, x: nx, y: ny };
      });
      lanes.push({ wing, x: cursorX, y: OUTER_PAD, w: laneW, h: laneH, nodes });
      if (laneH > maxH) maxH = laneH;
      cursorX += laneW + COL_GAP;
    }

    const width = Math.max(460, cursorX - COL_GAP + OUTER_PAD);
    const height = Math.max(180, OUTER_PAD * 2 + maxH + 14);

    const edges = (blueprint.relations || [])
      .map((rel, idx) => {
        const from = nodePos.get(rel.from.toLowerCase());
        const to = nodePos.get(rel.to.toLowerCase());
        if (!from || !to) return null;
        const sameLane = Math.abs(from.x - to.x) < 10;
        let x1: number;
        let y1: number;
        let x2: number;
        let y2: number;
        let pathD: string;
        let lx: number;
        let ly: number;

        if (sameLane) {
          x1 = from.x + from.w;
          y1 = from.y + from.h / 2;
          x2 = to.x + to.w;
          y2 = to.y + to.h / 2;
          const bulge = 32;
          pathD = `M ${x1} ${y1} C ${x1 + bulge} ${y1}, ${x2 + bulge} ${y2}, ${x2} ${y2}`;
          // Beside the lane, so the text never covers a card.
          lx = x1 + bulge;
          ly = (y1 + y2) / 2;
        } else if (from.x < to.x) {
          x1 = from.x + from.w;
          y1 = from.y + from.h / 2;
          x2 = to.x;
          y2 = to.y + to.h / 2;
          const mx = (x1 + x2) / 2;
          pathD = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
          lx = mx;
          ly = (y1 + y2) / 2 - 6;
        } else {
          x1 = from.x;
          y1 = from.y + from.h / 2;
          x2 = to.x + to.w;
          y2 = to.y + to.h / 2;
          const mx = (x1 + x2) / 2;
          pathD = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
          lx = mx;
          ly = (y1 + y2) / 2 - 6;
        }

        return {
          beside: sameLane,
          key: `${rel.from}-${rel.to}-${rel.kind}-${idx}`,
          kind: rel.kind,
          label: rel.label || rel.kind,
          pathD,
          lx,
          ly,
        };
      })
      .filter(Boolean) as Array<{
      beside: boolean;
      key: string;
      kind: 'delegate' | 'review' | 'escalate';
      label: string;
      pathD: string;
      lx: number;
      ly: number;
    }>;

    // Labels of nearby lines would land on each other, so each one takes the next free row.
    const placed: Array<{ x: number; y: number }> = [];
    for (const edge of edges) {
      const middle = edge.beside ? edge.lx + 55 : edge.lx;
      while (placed.some((p) => Math.abs(p.x - middle) < 110 && Math.abs(p.y - edge.ly) < 13)) edge.ly += 13;
      placed.push({ x: middle, y: edge.ly });
    }

    const labelRoom = Math.max(0, ...edges.filter((e) => e.beside).map((e) => e.lx + 124 - width));
    return { lanes, edges, width: width + labelRoom, height };
  }, [blueprint]);

  const handleCopyMermaid = async () => {
    try {
      await navigator.clipboard.writeText(mermaidSafe);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="arch-diagram-card">
      <div className="arch-diagram-toolbar">
        <div className="arch-diagram-legend">
          <span className="arch-legend-item">
            <i className="arch-line delegate" /> Delegate
          </span>
          <span className="arch-legend-item">
            <i className="arch-line review" /> Cross-Model Review
          </span>
          <span className="arch-legend-item">
            <i className="arch-line escalate" /> Escalate
          </span>
        </div>
        <div className="arch-diagram-toggle">
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'svg' ? 'btn-primary' : ''}`}
            onClick={() => setViewMode('svg')}
          >
            <GitBranch size={12} /> Visual
          </button>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'mermaid' ? 'btn-primary' : ''}`}
            onClick={() => setViewMode('mermaid')}
          >
            <Code2 size={12} /> Mermaid
          </button>
          {viewMode === 'mermaid' && (
            <button type="button" className="btn btn-sm" onClick={handleCopyMermaid}>
              {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Copied' : 'Copy'}
            </button>
          )}
        </div>
      </div>

      {viewMode === 'svg' ? (
        <div className="arch-svg-scroll">
          <svg
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            width={layout.width}
            height={layout.height}
            role="group"
            aria-label="Proposed Natero agent architecture diagram"
            className="arch-svg"
          >
            <defs>
              <marker id="natero-arr-delegate" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,1 L7,4 L0,7 z" fill="var(--accent)" />
              </marker>
              <marker id="natero-arr-review" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,1 L7,4 L0,7 z" fill="var(--signal-coral)" />
              </marker>
              <marker id="natero-arr-escalate" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,1 L7,4 L0,7 z" fill="#d97706" />
              </marker>
            </defs>

            {layout.lanes.map((lane) => (
              <g key={lane.wing}>
                <rect
                  x={lane.x}
                  y={lane.y}
                  width={lane.w}
                  height={lane.h}
                  rx={14}
                  fill="var(--bg-base)"
                  stroke="var(--border)"
                  strokeWidth={1}
                />
                <text
                  x={lane.x + LANE_PAD_X}
                  y={lane.y + 21}
                  fill="var(--text-muted)"
                  fontSize={10.5}
                  fontWeight={700}
                  letterSpacing="0.06em"
                >
                  {(WING_LABELS[lane.wing] || `${lane.wing} Wing`).toUpperCase()}
                </text>
              </g>
            ))}

            {layout.edges.map((edge) => {
              const stroke =
                edge.kind === 'review'
                  ? 'var(--signal-coral)'
                  : edge.kind === 'escalate'
                    ? '#d97706'
                    : 'var(--accent)';
              return (
                <g key={edge.key}>
                  <path
                    d={edge.pathD}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={1.75}
                    strokeDasharray={edge.kind === 'review' ? '5 4' : undefined}
                    markerEnd={`url(#natero-arr-${edge.kind})`}
                    opacity={0.92}
                  />
                  <text
                    x={edge.lx}
                    y={edge.ly}
                    textAnchor={edge.beside ? 'start' : 'middle'}
                    fontSize={10}
                    fontWeight={600}
                    fill={stroke}
                    stroke="var(--bg-surface-solid)"
                    strokeWidth={4}
                    paintOrder="stroke"
                  >
                    <title>{edge.label}</title>
                    {truncate(edge.label, 20)}
                  </text>
                </g>
              );
            })}

            {layout.lanes.flatMap((lane) =>
              lane.nodes.map(({ agent, x, y }) => {
                const isSelected = selectedAgentName === agent.name;
                const isUpdate = agent.action === 'update' || existingSet.has(agent.name.toLowerCase());
                const isRo = agent.scope?.access === 'read-only';
                const avatarUrl = getRoleAvatarUrl({
                  name: agent.name,
                  role: agent.role,
                  coordinator: Boolean(agent.coordinator),
                });
                const clipId = `clip-${x}-${y}`.replace(/[^a-zA-Z0-9_-]/g, '');
                const pathHint = agent.scope?.allowedPaths?.[0] || 'workspace';

                return (
                  <g
                    key={agent.name}
                    className="arch-node"
                    transform={`translate(${x}, ${y})`}
                    role="button"
                    tabIndex={0}
                    aria-label={`${agent.name}, ${agent.role}`}
                    onClick={() => onSelectAgent(agent)}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter' && e.key !== ' ') return;
                      e.preventDefault();
                      onSelectAgent(agent);
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <defs>
                      <clipPath id={clipId}>
                        <rect x={10} y={11} width={34} height={34} rx={9} />
                      </clipPath>
                    </defs>
                    <rect
                      x={0}
                      y={0}
                      width={NODE_W}
                      height={NODE_H}
                      rx={11}
                      fill="var(--bg-surface-solid)"
                      stroke={isSelected ? 'var(--accent)' : 'var(--border-strong, var(--border))'}
                      strokeWidth={isSelected ? 2 : 1}
                    />
                    <image
                      href={avatarUrl}
                      x={10}
                      y={11}
                      width={34}
                      height={34}
                      preserveAspectRatio="xMidYMid slice"
                      clipPath={`url(#${clipId})`}
                    />
                    <text x={52} y={24} fontSize={12.5} fontWeight={700} fill="var(--text-primary)">
                      {truncate(agent.name, 16)}
                    </text>
                    <text x={52} y={39} fontSize={10} fill="var(--text-muted)">
                      {truncate(agent.role, 20)}
                    </text>
                    <rect
                      x={NODE_W - 58}
                      y={9}
                      width={49}
                      height={16}
                      rx={8}
                      fill={isUpdate ? 'rgba(217,119,6,0.14)' : 'rgba(16,185,129,0.14)'}
                    />
                    <text
                      x={NODE_W - 33.5}
                      y={20}
                      textAnchor="middle"
                      fontSize={8.5}
                      fontWeight={700}
                      fill={isUpdate ? '#b45309' : '#047857'}
                    >
                      {isUpdate ? '~UPDATE' : '+CREATE'}
                    </text>

                    <rect
                      x={10}
                      y={53}
                      width={86}
                      height={18}
                      rx={6}
                      fill="rgba(79,70,229,0.10)"
                    />
                    <text x={53} y={65} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="var(--accent)">
                      {truncate(agent.provider, 12)}
                    </text>

                    <rect
                      x={102}
                      y={53}
                      width={58}
                      height={18}
                      rx={6}
                      fill={isRo ? 'rgba(14,116,144,0.12)' : 'rgba(225,29,72,0.12)'}
                    />
                    <text
                      x={131}
                      y={65}
                      textAnchor="middle"
                      fontSize={8.8}
                      fontWeight={700}
                      fill={isRo ? '#0e7490' : '#be123c'}
                    >
                      {isRo ? 'READ-ONLY' : 'WRITE'}
                    </text>

                    <text x={10} y={81} fontSize={9} fill="var(--text-muted)">
                      {truncate(`${agent.model || 'default'} · ${pathHint}`, 34)}
                    </text>
                  </g>
                );
              })
            )}
          </svg>
        </div>
      ) : (
        <pre className="arch-mermaid-pre mono">{mermaidSafe}</pre>
      )}
    </div>
  );
};
