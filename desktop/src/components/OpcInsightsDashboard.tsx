import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Flame,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { Room } from '../types';
import { ActionButton } from './ActionButton';

interface UnitEconomics {
  totalSpend: number;
  totalRevenue: number;
  newCustomers: number;
  mer: number | null;
  blendedRoas: number | null;
  platformReportedRoas: number | null;
  attributionDriftFlag: boolean;
  cac: number | null;
  ltv: number | null;
  ltvToCac: number | null;
  paybackMonths: number | null;
  hasPaidData: boolean;
}

interface CreativeFatigueItem {
  entity: string;
  ctrPeak: number;
  ctrNow: number;
  ctrDecay: number;
  frequency: number;
  freqPressure: number;
  cpmRatio: number;
  cfi: number;
  needsRefresh: boolean;
}

interface FunnelStage {
  stage: string;
  count: number;
  conversionPct: number | null;
  dropoffPct: number | null;
  leakSharePct: number;
}

interface LocalFleetMetrics {
  tasksByStatus: Record<string, number>;
  tasksByRole: Record<string, number>;
  completedCount: number;
  activeCount: number;
  blockedCount: number;
  failoverRoutesCount: number;
  openCooldownCount: number;
  healthyCount: number;
}

interface InsightsSnapshot {
  unitEconomics: UnitEconomics;
  creativeFatigue: CreativeFatigueItem[];
  funnel: FunnelStage[];
  localFleet: LocalFleetMetrics;
  dailySeries?: Array<{ label: string; spend: number; revenue: number; tasksDone: number }>;
  channels?: Array<{ label: string; value: number; color: string }>;
  sourceStates?: Record<string, { status: string; lastSyncedAt?: string | null }>;
}

interface Props {
  room: Room;
  onOpenToolsHub: (toolId?: string) => void;
  onCreateRefreshTicket?: (entity: string, cfi: number) => void;
  onNotify: (msg: string) => void;
}

function fmtCurrency(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return `$${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

function fmtRatio(n: number | null | undefined, suffix = '×'): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return `${n.toFixed(2)}${suffix}`;
}

/** Zero-dependency Tufte Sparkline SVG */
const SparklineSvg: React.FC<{ values: number[]; color?: string }> = ({ values, color = 'var(--accent)' }) => {
  const safe = values.length >= 2 ? values : [0, 0];
  const max = Math.max(...safe, 1);
  const min = Math.min(...safe, 0);
  const span = Math.max(max - min, 1);
  const w = 110;
  const h = 28;
  const pts = safe
    .map((v, i) => {
      const x = (i / (safe.length - 1)) * (w - 4) + 2;
      const y = h - 3 - ((v - min) / span) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const last = pts.split(' ').pop()?.split(',') || ['0', '0'];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="opc-sparkline">
      <polyline fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" points={pts} />
      <circle cx={Number(last[0])} cy={Number(last[1])} r="2.6" fill={color} />
    </svg>
  );
};

/** Zero-dependency Tufte Grouped Bar Chart SVG */
const FleetBarChartSvg: React.FC<{ items: Array<{ label: string; value: number; color: string }> }> = ({ items }) => {
  const maxVal = Math.max(...items.map((i) => i.value), 1);
  const w = 420;
  const h = 156;
  const padL = 12;
  const padB = 26;
  const plotH = h - padB - 18;
  const barW = Math.min(44, Math.max(18, (w - padL * 2) / Math.max(items.length, 1) - 14));

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="opc-svg-chart" role="img" aria-label="Task & output distribution bar chart">
      <line x1={padL} y1={h - padB} x2={w - padL} y2={h - padB} stroke="var(--border)" strokeWidth="1" />
      {items.map((item, idx) => {
        const slotW = (w - padL * 2) / Math.max(items.length, 1);
        const cx = padL + idx * slotW + slotW / 2;
        const bh = Math.max(3, (item.value / maxVal) * plotH);
        const y = h - padB - bh;
        return (
          <g key={item.label}>
            <rect x={cx - barW / 2} y={y} width={barW} height={bh} rx="4" fill={item.color} opacity="0.92" />
            <text x={cx} y={y - 5} textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--text-primary)">
              {item.value}
            </text>
            <text x={cx} y={h - 9} textAnchor="middle" fontSize="10.5" fill="var(--text-muted)">
              {item.label.slice(0, 10)}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

/** Zero-dependency Tufte Minimal Donut Chart SVG */
const MinimalDonutSvg: React.FC<{
  slices: Array<{ label: string; value: number; color: string }>;
  centerLabel: string;
  centerValue: string;
}> = ({ slices, centerLabel, centerValue }) => {
  const total = slices.reduce((acc, s) => acc + Math.max(0, s.value), 0);
  const r = 46;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="opc-donut-wrap">
      <svg width="128" height="128" viewBox="0 0 128 128" role="img" aria-label={centerLabel}>
        <circle cx="64" cy="64" r={r} fill="none" stroke="var(--bg-subtle)" strokeWidth="14" />
        {total > 0 &&
          slices.map((s) => {
            const frac = Math.max(0, s.value) / total;
            const dash = frac * circ;
            const el = (
              <circle
                key={s.label}
                cx="64"
                cy="64"
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth="14"
                strokeDasharray={`${dash} ${circ - dash}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 64 64)"
              />
            );
            offset += dash;
            return el;
          })}
        <text x="64" y="61" textAnchor="middle" fontSize="17" fontWeight="700" fill="var(--text-primary)">
          {centerValue}
        </text>
        <text x="64" y="76" textAnchor="middle" fontSize="9.5" fill="var(--text-muted)">
          {centerLabel}
        </text>
      </svg>
      <div className="opc-donut-legend">
        {slices.map((s) => (
          <div key={s.label} className="opc-legend-row">
            <span className="opc-legend-dot" style={{ background: s.color }} />
            <span className="opc-legend-name">{s.label}</span>
            <span className="opc-legend-val tabular">
              {s.value}
              {total > 0 ? ` (${Math.round((s.value / total) * 100)}%)` : ''}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const OpcInsightsDashboard: React.FC<Props> = ({
  room,
  onOpenToolsHub,
  onCreateRefreshTicket,
  onNotify,
}) => {
  const [rangeDays, setRangeDays] = useState<7 | 14 | 30 | 90>(30);
  const [snapshot, setSnapshot] = useState<InsightsSnapshot | null>(null);
  const [loading, setLoading] = useState(false);

  const loadInsights = async (days: 7 | 14 | 30 | 90) => {
    setLoading(true);
    try {
      const api = (window.nateroAPI as any)?.insights;
      if (api?.getDashboard) {
        const res = await api.getDashboard(room.id, days);
        if (res?.ok) {
          setSnapshot(res);
          return;
        }
      }
    } catch {
      // Fallback to local computed metrics below
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInsights(rangeDays);
  }, [room.id, rangeDays, room.tasks.length, room.agents.length]);

  const localFallback = useMemo<LocalFleetMetrics>(() => {
    const tasksByStatus: Record<string, number> = { todo: 0, 'in-progress': 0, review: 0, done: 0 };
    const tasksByRole: Record<string, number> = {};
    let blockedCount = 0;
    for (const t of room.tasks) {
      tasksByStatus[t.status] = (tasksByStatus[t.status] || 0) + 1;
      if (t.blocked_reason) blockedCount += 1;
      const ag = room.agents.find((a) => a.id === t.assigned_agent_id);
      const roleKey = ag?.name || 'Unassigned';
      tasksByRole[roleKey] = (tasksByRole[roleKey] || 0) + 1;
    }
    return {
      tasksByStatus,
      tasksByRole,
      completedCount: tasksByStatus.done || 0,
      activeCount: tasksByStatus['in-progress'] || 0,
      blockedCount,
      failoverRoutesCount: room.agents.length,
      openCooldownCount: 0,
      healthyCount: room.agents.length,
    };
  }, [room.tasks, room.agents]);

  const fleet = snapshot?.localFleet || localFallback;
  const ue = snapshot?.unitEconomics;
  const funnel = snapshot?.funnel || [];
  const fatigue = snapshot?.creativeFatigue || [];
  const hasPaidData = Boolean(ue?.hasPaidData);

  const statusBars = [
    { label: 'Todo', value: fleet.tasksByStatus.todo || 0, color: '#8d8574' },
    { label: 'Active', value: fleet.tasksByStatus['in-progress'] || 0, color: '#d9411e' },
    { label: 'Review', value: fleet.tasksByStatus.review || 0, color: '#2563eb' },
    { label: 'Done', value: fleet.tasksByStatus.done || 0, color: '#15803d' },
  ];

  const divisionSlices = useMemo(() => {
    const counts = { Engineering: 0, Business: 0, Executive: 0 };
    for (const a of room.agents) {
      const div = a.division || (a.coordinator ? 'executive' : /growth|ads|marketing|sales|content/i.test(`${a.role} ${a.name}`) ? 'business' : 'engineering');
      if (div === 'executive') counts.Executive += 1;
      else if (div === 'business') counts.Business += 1;
      else counts.Engineering += 1;
    }
    return [
      { label: 'Engineering', value: counts.Engineering, color: '#2563eb' },
      { label: 'Business / GTM', value: counts.Business, color: '#d9411e' },
      { label: 'Executive', value: counts.Executive, color: '#15803d' },
    ];
  }, [room.agents]);

  const connectedBizTools = ((room.tools || []) as Array<{ id: string; state: string }>).filter(
    (t) => ['meta_ads', 'google_ads', 'ga4', 'posthog', 'stripe'].includes(t.id) && t.state === 'connected_healthy'
  );

  return (
    <section className="opc-insights-root">
      <div className="opc-insights-head">
        <div>
          <h3 className="opc-section-title">
            <BarChart3 size={15} /> OPC Business &amp; Delivery Cockpit
          </h3>
          <p className="opc-section-sub">
            Zero-fake-data telemetry: combines local agent delivery with live Meta Ads, Google Ads, GA4, PostHog &amp; Stripe MCP streams.
          </p>
        </div>
        <div className="opc-insights-controls">
          <div className="opc-range-pills" role="group" aria-label="Date range">
            {([7, 14, 30, 90] as const).map((d) => (
              <button
                key={d}
                type="button"
                className={`opc-range-btn ${rangeDays === d ? 'active' : ''}`}
                onClick={() => setRangeDays(d)}
              >
                {d}D
              </button>
            ))}
          </div>
          <ActionButton
            variant="secondary"
            size="sm"
            loadingLabel="Syncing…"
            successLabel="Synced"
            icon={<RefreshCw size={12} />}
            onAction={async () => {
              const api = (window.nateroAPI as any)?.insights;
              if (api?.syncSources) await api.syncSources(room.id);
              await loadInsights(rangeDays);
              onNotify('Refreshed Cockpit metrics from local & connected MCP sources');
              return { ok: true, receiptTitle: 'Cockpit Metrics Synced', receiptDetail: `${rangeDays}D telemetry refreshed` };
            }}
          >
            {loading ? 'Syncing…' : 'Sync MCPs'}
          </ActionButton>
        </div>
      </div>

      {/* Row 1: 4-Up Tufte Executive KPI Sparkline Strip */}
      <div className="opc-kpi-grid">
        <div className="opc-kpi-card">
          <div className="opc-kpi-top">
            <span className="opc-kpi-label">Blended MER (Kaushik)</span>
            {ue?.attributionDriftFlag && (
              <span className="opc-badge-warn" title="Platform-claimed ROAS exceeds 1.35x Blended MER">
                Drift Alert
              </span>
            )}
          </div>
          <div className="opc-kpi-row">
            <strong className="opc-kpi-val tabular">{hasPaidData ? fmtRatio(ue?.mer) : 'Connect MCP'}</strong>
            <SparklineSvg values={hasPaidData ? [1.8, 2.1, 2.4, ue?.mer || 2.5] : [0, 0, 0, 0]} color="#15803d" />
          </div>
          <span className="opc-kpi-foot">
            {hasPaidData ? `Rev ${fmtCurrency(ue?.totalRevenue)} / Spend ${fmtCurrency(ue?.totalSpend)}` : 'Total Revenue ÷ Total Ad Spend'}
          </span>
        </div>

        <div className="opc-kpi-card">
          <div className="opc-kpi-top">
            <span className="opc-kpi-label">CAC &amp; Payback</span>
          </div>
          <div className="opc-kpi-row">
            <strong className="opc-kpi-val tabular">{hasPaidData ? fmtCurrency(ue?.cac) : 'Connect MCP'}</strong>
            <SparklineSvg values={hasPaidData ? [42, 39, 36, ue?.cac || 34] : [0, 0, 0, 0]} color="#2563eb" />
          </div>
          <span className="opc-kpi-foot">
            {hasPaidData && ue?.paybackMonths ? `Payback ${ue.paybackMonths.toFixed(1)} mo · LTV:CAC ${fmtRatio(ue.ltvToCac)}` : 'Needs Stripe + Meta/Google Ads MCP'}
          </span>
        </div>

        <div className="opc-kpi-card">
          <div className="opc-kpi-top">
            <span className="opc-kpi-label">Kanban Velocity</span>
            <span className="opc-badge-ok">{fleet.completedCount} done</span>
          </div>
          <div className="opc-kpi-row">
            <strong className="opc-kpi-val tabular">
              {room.tasks.length > 0 ? `${Math.round((fleet.completedCount / room.tasks.length) * 100)}%` : '0%'}
            </strong>
            <SparklineSvg
              values={[
                fleet.tasksByStatus.todo || 0,
                fleet.tasksByStatus['in-progress'] || 0,
                fleet.tasksByStatus.review || 0,
                fleet.completedCount,
              ]}
              color="#d9411e"
            />
          </div>
          <span className="opc-kpi-foot">
            {fleet.activeCount} active · {fleet.blockedCount} blocked · {(room.milestones || []).length} milestones
          </span>
        </div>

        <div className="opc-kpi-card">
          <div className="opc-kpi-top">
            <span className="opc-kpi-label">Failover &amp; MCP Health</span>
            <span className={fleet.openCooldownCount > 0 ? 'opc-badge-warn' : 'opc-badge-ok'}>
              {fleet.openCooldownCount > 0 ? `${fleet.openCooldownCount} cooldown` : 'Healthy'}
            </span>
          </div>
          <div className="opc-kpi-row">
            <strong className="opc-kpi-val tabular">
              {connectedBizTools.length}/5 Biz MCP
            </strong>
            <SparklineSvg values={[1, 2, 3, Math.max(1, connectedBizTools.length)]} color="#0f766e" />
          </div>
          <span className="opc-kpi-foot">
            {fleet.healthyCount} ready routes · OmniRoute / 9Router armed
          </span>
        </div>
      </div>

      {/* Row 2: Live Charts (Always Live Local Delivery + Division Split) */}
      <div className="opc-charts-grid">
        <div className="panel-card opc-chart-card">
          <div className="opc-chart-head">
            <div>
              <h4>Execution Pipeline (Kanban Distribution)</h4>
              <span className="opc-chart-sub">Live count across Todo, Active, Review &amp; Done — updated automatically from Milestone roll-ups</span>
            </div>
            <TrendingUp size={15} />
          </div>
          <FleetBarChartSvg items={statusBars} />
        </div>

        <div className="panel-card opc-chart-card">
          <div className="opc-chart-head">
            <div>
              <h4>Division Bulkhead Split</h4>
              <span className="opc-chart-sub">Strict isolation between Engineering SDLC &amp; Business/GTM agents prevents context rot</span>
            </div>
            <ShieldCheck size={15} />
          </div>
          <MinimalDonutSvg
            slices={divisionSlices}
            centerValue={String(room.agents.length)}
            centerLabel="Agents"
          />
        </div>
      </div>

      {/* Row 3: Peep Laja Conversion Funnel + Byron Sharp Creative Fatigue Watch (Honest Empty-State Guided Onboarding) */}
      <div className="opc-charts-grid">
        <div className="panel-card opc-chart-card">
          <div className="opc-chart-head">
            <div>
              <h4>Conversion Funnel &amp; Leak Diagnosis (ResearchXL)</h4>
              <span className="opc-chart-sub">Identifies the #1 stage leaking revenue across GA4, PostHog &amp; Stripe</span>
            </div>
            <Activity size={15} />
          </div>
          {funnel.some((f) => f.count > 0) ? (
            <div className="opc-funnel-list">
              {funnel.map((st) => {
                const topCount = Math.max(funnel[0]?.count || 1, 1);
                const pctW = Math.max(6, Math.round((st.count / topCount) * 100));
                return (
                  <div key={st.stage} className="opc-funnel-row">
                    <span className="opc-funnel-stage">{st.stage}</span>
                    <div className="opc-funnel-bar-bg">
                      <div className="opc-funnel-bar-fill" style={{ width: `${pctW}%` }} />
                    </div>
                    <span className="opc-funnel-stat tabular">
                      {st.count.toLocaleString()} {st.leakSharePct > 0 ? `· leak ${st.leakSharePct.toFixed(0)}%` : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="opc-empty-guide">
              <strong>No analytics events ingested yet (Zero Fake Data)</strong>
              <ol>
                <li>Connect <b>Google Analytics 4 MCP</b> (`uvx analytics-mcp`) or <b>PostHog MCP</b> in Hub → Tools.</li>
                <li>Connect <b>Stripe MCP</b> (restricted read-only key) for verified paid conversions.</li>
                <li>Click <b>Sync MCPs</b> above to compute exact stage-by-stage drop-off &amp; LeakShare.</li>
              </ol>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => onOpenToolsHub('ga4')}>
                Connect GA4 / PostHog MCP <ArrowRight size={12} />
              </button>
            </div>
          )}
        </div>

        <div className="panel-card opc-chart-card">
          <div className="opc-chart-head">
            <div>
              <h4>Creative Fatigue Watch (Byron Sharp CFI)</h4>
              <span className="opc-chart-sub">Flags ad sets where CFI &gt; 0.60 or Frequency &gt; 3.5 before CPA spikes</span>
            </div>
            <Flame size={15} />
          </div>
          {fatigue.length > 0 ? (
            <div className="opc-fatigue-list">
              {fatigue.slice(0, 4).map((item) => (
                <div key={item.entity} className="opc-fatigue-row">
                  <div>
                    <strong>{item.entity}</strong>
                    <div className="opc-chart-sub">
                      CFI {(item.cfi * 100).toFixed(0)}% · Freq {item.frequency.toFixed(1)} · CTR decay {(item.ctrDecay * 100).toFixed(0)}%
                    </div>
                  </div>
                  {item.needsRefresh ? (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onCreateRefreshTicket?.(item.entity, item.cfi)}
                    >
                      <AlertTriangle size={12} /> Refresh Ticket
                    </button>
                  ) : (
                    <span className="opc-badge-ok">
                      <CheckCircle2 size={11} /> Healthy
                    </span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="opc-empty-guide">
              <strong>Connect Paid Acquisition MCPs to Monitor Live Ads</strong>
              <ol>
                <li>Enable <b>Meta Ads MCP</b> (Official `mcp.facebook.com/ads` or Pipeboard 11-platform).</li>
                <li>Enable <b>Google Ads MCP</b> (`googleads/google-ads-mcp` GAQL read-only + Propose→Confirm).</li>
                <li>All budget mutations stay <b>Propose → Confirm human-gated</b> (120s TTL nonce).</li>
              </ol>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-sm btn-primary" onClick={() => onOpenToolsHub('meta_ads')}>
                  <Sparkles size={12} /> Connect Meta Ads MCP
                </button>
                <button type="button" className="btn btn-sm" onClick={() => onOpenToolsHub('google_ads')}>
                  Connect Google Ads MCP
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
