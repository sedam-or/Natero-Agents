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
}

interface InsightsSnapshot {
  unitEconomics: UnitEconomics;
  creativeFatigue: CreativeFatigueItem[];
  funnel: FunnelStage[];
  localFleet: LocalFleetMetrics;
  dailySeries?: Array<{ label: string; spend: number; revenue: number; tasksDone: number }>;
  channels?: Array<{ label: string; value: number; color: string }>;
  sources?: Array<{ source: string; at: string; by: string | null }>;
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

  useEffect(
    () => (window.nateroAPI as any)?.insights?.onChanged?.((ev: { roomId: string }) => ev.roomId === room.id && loadInsights(rangeDays)),
    [room.id, rangeDays]
  );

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
            <BarChart3 size={15} /> Business and delivery
          </h3>
          <p className="opc-section-sub">
            {snapshot?.sources?.length
              ? `Business numbers from ${snapshot.sources.map((x) => `${x.source} (${x.by ? `read by ${x.by}, ` : ''}${new Date(x.at).toLocaleString()})`).join(', ')}.`
              : 'Ticket numbers come from this project. Business numbers appear after an agent has read them from a connected source.'}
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
            loadingLabel="Refreshing…"
            successLabel="Refreshed"
            icon={<RefreshCw size={12} />}
            onAction={async () => {
              await loadInsights(rangeDays);
              return { ok: true };
            }}
          >
            {loading ? 'Refreshing…' : 'Refresh'}
          </ActionButton>
        </div>
      </div>

      {/* Row 1: KPI strip. Trends appear only when real history exists. */}
      <div className="opc-kpi-grid">
        <div className="opc-kpi-card">
          <div className="opc-kpi-top">
            <span className="opc-kpi-label">Revenue per ad spend</span>
            {ue?.attributionDriftFlag && (
              <span className="opc-badge-warn" title="The ad platforms claim much more revenue than you actually received">
                Check attribution
              </span>
            )}
          </div>
          <div className="opc-kpi-row">
            <strong className={`opc-kpi-val tabular ${hasPaidData ? '' : 'none'}`}>{hasPaidData ? fmtRatio(ue?.mer) : 'No data yet'}</strong>
          </div>
          <span className="opc-kpi-foot">
            {hasPaidData ? `Rev ${fmtCurrency(ue?.totalRevenue)} / Spend ${fmtCurrency(ue?.totalSpend)}` : 'Revenue divided by ad spend'}
          </span>
        </div>

        <div className="opc-kpi-card">
          <div className="opc-kpi-top">
            <span className="opc-kpi-label">Cost per new customer</span>
          </div>
          <div className="opc-kpi-row">
            <strong className={`opc-kpi-val tabular ${hasPaidData ? '' : 'none'}`}>{hasPaidData ? fmtCurrency(ue?.cac) : 'No data yet'}</strong>
          </div>
          <span className="opc-kpi-foot">
            {hasPaidData && ue?.paybackMonths ? `Payback ${ue.paybackMonths.toFixed(1)} mo · LTV:CAC ${fmtRatio(ue.ltvToCac)}` : 'Needs ad spend and new customers'}
          </span>
        </div>

        <div className="opc-kpi-card">
          <div className="opc-kpi-top">
            <span className="opc-kpi-label">Tickets done</span>
            <span className="opc-badge-ok">{fleet.completedCount} done</span>
          </div>
          <div className="opc-kpi-row">
            <strong className="opc-kpi-val tabular">
              {room.tasks.length > 0 ? `${Math.round((fleet.completedCount / room.tasks.length) * 100)}%` : '0%'}
            </strong>
          </div>
          <span className="opc-kpi-foot">
            {fleet.activeCount} active · {fleet.blockedCount} blocked · {(room.milestones || []).length} milestones
          </span>
        </div>

        <div className="opc-kpi-card">
          <div className="opc-kpi-top">
            <span className="opc-kpi-label">Business connections</span>
          </div>
          <div className="opc-kpi-row">
            <strong className="opc-kpi-val tabular">
              {connectedBizTools.length} of 5
            </strong>
          </div>
          <span className="opc-kpi-foot">
            Meta Ads, Google Ads, GA4, PostHog, Stripe
          </span>
        </div>
      </div>

      {/* Row 2: Live Charts (Always Live Local Delivery + Division Split) */}
      <div className="opc-charts-grid">
        <div className="panel-card opc-chart-card">
          <div className="opc-chart-head">
            <div>
              <h4>Tickets by status</h4>
              <span className="opc-chart-sub">Counted from this project's board</span>
            </div>
            <TrendingUp size={15} />
          </div>
          <FleetBarChartSvg items={statusBars} />
        </div>

        <div className="panel-card opc-chart-card">
          <div className="opc-chart-head">
            <div>
              <h4>Agents by division</h4>
              <span className="opc-chart-sub">Coding and business agents do not see each other's context</span>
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
              <h4>Conversion funnel</h4>
              <span className="opc-chart-sub">Shows the stage where most people drop out</span>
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
              <strong>No visitor numbers yet</strong>
              <ol>
                <li>Connect <b>Google Analytics 4 MCP</b> (`uvx analytics-mcp`) or <b>PostHog MCP</b> in Hub → Tools.</li>
                <li>Connect <b>Stripe MCP</b> (restricted read-only key) for verified paid conversions.</li>
                <li>Ask an agent, for example: “Read last week's visits, signups and payments and record them.”</li>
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
              <h4>Tired ads</h4>
              <span className="opc-chart-sub">Ads that people see too often and click less</span>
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
                      Seen {item.frequency.toFixed(1)} times per person · clicks down {(item.ctrDecay * 100).toFixed(0)}%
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
              <strong>No ad numbers yet</strong>
              <ol>
                <li>Enable <b>Meta Ads MCP</b> (Official `mcp.facebook.com/ads` or Pipeboard 11-platform).</li>
                <li>Enable <b>Google Ads MCP</b> (`googleads/google-ads-mcp` GAQL read-only + Propose→Confirm).</li>
                <li>Then ask an agent to read the ad sets and record them. Budgets never change without your approval.</li>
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
