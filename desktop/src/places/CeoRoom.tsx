import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, CircleDashed, Clock, Loader2, Terminal } from 'lucide-react';
import { MessageComposer } from '../components/MessageComposer';
import { ReportReader } from '../components/ReportReader';
import { en } from '../text/en';
import type { Agent, DivisionInfo, ExecutiveReport, FailedMessage, Room, TaskItem } from '../types';
import { nextStep, type AgentActivity, type NextAction } from '../utils/next-step';
import { divisionStates, emptyReason, ticketRef, visitReport, type Decision, type ReportLine } from '../utils/decisions';
import './places.css';

const text = en.room;
const SHOWN = 3;

export interface CeoRoomProps {
  room: Room;
  decisions: Decision[];
  activity: Record<string, AgentActivity>;
  unmerged: string[];
  interrupted: Parameters<typeof visitReport>[2];
  busy: boolean;
  onNotify: (msg: string) => void;
  onAction: (action: NextAction) => void;
  onOpenAgent: (id: string) => void;
  onOpenTicket: (taskId: string) => void;
  onOpenWork: () => void;
  onOpenMemory: () => void;
  /** Something about a waiting run or message changed. */
  onSettled: () => void;
  onOpenDivisions: () => void;
  /** Set when the user came here to ask about a ticket or a page. */
  about: string | null;
  onClearAbout: () => void;
}

/** When the user was last here, so the report only says what is new. */
function useLastVisit(roomId: string) {
  const key = `natero:visit:${roomId}`;
  const [since] = useState(() => localStorage.getItem(key) || '');
  useEffect(() => {
    const save = () => localStorage.setItem(key, new Date().toISOString());
    window.addEventListener('beforeunload', save);
    return () => {
      window.removeEventListener('beforeunload', save);
      save();
    };
  }, [key]);
  return since;
}

const LINE_ICON = { done: CheckCircle2, problem: AlertTriangle, unknown: CircleDashed };
const STATE_ICON = { attention: Clock, working: Loader2, open: CircleDashed, quiet: CheckCircle2 };

export const CeoRoom: React.FC<CeoRoomProps> = (p) => {
  const { room } = p;
  const [tab, setTab] = useState<'summary' | 'chat'>(p.about ? 'chat' : 'summary');
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [reading, setReading] = useState<ExecutiveReport | null>(null);
  const [divisions, setDivisions] = useState<DivisionInfo[]>([]);
  const [messages, setMessages] = useState<FailedMessage[]>([]);
  const lead = room.agents.find((a) => a.coordinator) ?? room.agents[0] ?? null;
  const [to, setTo] = useState('');
  const recipient = room.agents.find((a) => a.id === to) ?? lead;
  const since = useLastVisit(room.id);
  const lines = useMemo(() => visitReport(room, since, p.interrupted), [room, since, p.interrupted]);
  const running = Object.values(p.activity).filter((a) => a === 'working' || a === 'starting').length;
  const step = nextStep(room, p.activity, p.unmerged);

  useEffect(() => {
    window.nateroAPI.divisions.list().then((r) => setDivisions(r.divisions), () => setDivisions([]));
  }, []);
  useEffect(() => {
    if (tab !== 'chat') return;
    const read = () => window.nateroAPI.messages.recent(room.id).then(setMessages, () => setMessages([]));
    read();
    return window.nateroAPI.messages.onChanged(read);
  }, [tab, room.id]);

  /** Runs one answer, says why if it failed, and reloads what is waiting. */
  const run = async (id: string, work: () => Promise<{ ok: boolean; error?: string }>, done?: () => void) => {
    setBusy(id);
    const res = await work().catch((err: Error) => ({ ok: false, error: err.message }));
    setBusy(null);
    p.onSettled();
    if (!res.ok) p.onNotify(res.error || 'That did not work');
    else done?.();
  };

  const api = window.nateroAPI;
  const actions = (d: Decision): Array<[string, () => void]> => {
    const a = en.decision.actions;
    const roomId = room.id;
    switch (d.kind) {
      case 'permission': {
        const answer = (approve: boolean) => () => void run(d.id, () => api.approvals.decide({ roomId, approvalId: d.target, approve }));
        return [[a.reject, answer(false)], [a.allow, answer(true)]];
      }
      case 'terminal':
        return [[a.answer, () => p.onOpenAgent(d.target)]];
      case 'quota':
        return [[a.switchCli, () => p.onAction({ kind: 'switch-cli', label: a.switchCli, agentId: d.target })]];
      case 'interrupted': {
        const agent = p.interrupted?.find((r) => r.runId === d.target)?.agentId;
        return [
          [a.leave, () => void run(d.id, () => api.runs.dismiss({ roomId, runId: d.target }))],
          [a.continue, () => void run(d.id, () => api.runs.resume({ roomId, runId: d.target }), () => agent && p.onOpenAgent(agent))],
        ];
      }
      case 'message':
        return [
          [a.discard, () => void run(d.id, () => api.messages.dismiss(d.target))],
          [a.sendAgain, () => void run(d.id, () => api.messages.retry(d.target))],
        ];
      case 'report':
        return [[a.read, () => setReading(room.executive_reports?.find((r) => r.id === d.target) ?? null)]];
      case 'plan':
        return [
          [a.open, p.onOpenWork],
          [a.approvePlan, () => void run(d.id, () => api.milestones!.approve({ roomId, milestoneId: d.target, humanApproved: true }))],
        ];
      case 'milestone':
        return [[a.open, p.onOpenWork]];
      case 'review':
        return [[a.review, () => p.onOpenTicket(d.target)]];
      case 'merge':
        return [[a.merge, () => p.onAction({ kind: 'merge', label: a.merge, ticketIds: [ticketRef(room.tasks.find((t) => t.id === d.target)!)] })]];
      case 'memory':
        return [[a.memory, p.onOpenMemory]];
      default:
        return [[a.open, () => p.onOpenTicket(d.target)]];
    }
  };

  const openEvidence = (line: ReportLine) => {
    if (line.evidence.kind === 'ticket') p.onOpenTicket(line.evidence.id);
    else if (line.evidence.kind === 'report') setReading(room.executive_reports?.find((r) => r.id === line.evidence.id) ?? null);
    else p.onOpenWork();
  };

  const shown = all ? p.decisions : p.decisions.slice(0, SHOWN);
  const inProgress = room.tasks.filter((t) => t.status === 'in-progress');
  const goals = (room.milestones ?? []).filter((m) => m.status === 'active');
  const states = divisionStates(room, divisions, p.activity);
  const holder = (t: TaskItem): Agent | undefined => room.agents.find((a) => a.id === t.assigned_agent_id);

  return (
    <div className="ceo">
      <header className="place-head">
        <h1>{en.places.ceo}</h1>
        <p role="status">{text.waiting(p.decisions.length)}</p>
        <div className="place-tabs" role="tablist" aria-label={en.places.ceo}>
          {(['summary', 'chat'] as const).map((id) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
              {text[id]}
            </button>
          ))}
        </div>
      </header>

      <div className="ceo-body">
        <div className="ceo-main">
          {tab === 'summary' ? (
            <>
              {lines.length > 0 && (
                <section aria-labelledby="ceo-since">
                  <h2 id="ceo-since">{text.since}</h2>
                  <ul className="report-lines">
                    {lines.slice(0, 3).map((line, i) => {
                      const Icon = LINE_ICON[line.kind];
                      return (
                        <li key={i} className={`report-line ${line.kind}`}>
                          <span className="report-kind"><Icon size={16} aria-hidden={true} />{en.report[line.kind]}</span>
                          <button type="button" className="link" onClick={() => openEvidence(line)}>{line.text}</button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
              <section aria-labelledby="ceo-decide">
                <h2 id="ceo-decide">{text.decide}</h2>
                {p.decisions.length === 0 ? (
                  <div className="decision-empty">
                    <p>{en.empty[emptyReason(room, running, lines)]}</p>
                    {step.action && step.tone !== 'attention' && (
                      <button type="button" className="btn btn-primary" disabled={p.busy} onClick={() => p.onAction(step.action!)}>
                        {step.action.label}
                      </button>
                    )}
                  </div>
                ) : (
                  <ul className="decision-list">
                    {shown.map((d) => (
                      <li key={d.id} className={`decision level-${d.level}`}>
                        <div className="decision-text">
                          <h3>{d.title}</h3>
                          <p>{d.detail}</p>
                          {d.values && <pre className="approval-values">{pretty(d.values)}</pre>}
                        </div>
                        <div className="decision-actions">
                          {actions(d).map(([label, act], i, list) => (
                            <button key={label} type="button" className={`btn ${i === list.length - 1 ? 'btn-primary' : ''}`} disabled={busy === d.id || p.busy} onClick={act}>
                              {label}
                            </button>
                          ))}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {p.decisions.length > SHOWN && !all && (
                  <button type="button" className="link" onClick={() => setAll(true)}>{text.showAll(p.decisions.length)}</button>
                )}
              </section>
            </>
          ) : (
            <ul className="chat-log" aria-label={text.chat}>
              {messages.length === 0 && <li className="chat-empty">{text.noMessages}</li>}
              {chat(room, messages).map((m) => (
                <li key={m.key} className={m.mine ? 'mine' : undefined}>
                  <strong>{m.who}</strong>
                  <p>{m.text}</p>
                  {m.note && <span>{m.note}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>

        <aside className="ceo-side">
          <section aria-labelledby="ceo-running">
            <h2 id="ceo-running">{text.running}</h2>
            {goals.slice(0, 1).map((m) => {
              const mine = room.tasks.filter((t) => t.milestone_id === m.id);
              const done = mine.filter((t) => t.status === 'done').length;
              return (
                <button key={m.id} type="button" className="goal" onClick={p.onOpenWork}>
                  <strong>{m.title}</strong>
                  <progress value={done} max={Math.max(mine.length, 1)} aria-hidden={true} />
                  <span>{text.progress(done, mine.length)}</span>
                </button>
              );
            })}
            <ul className="running-list">
              {inProgress.slice(0, 2).map((t) => (
                <li key={t.id}>
                  <button type="button" className="link" onClick={() => p.onOpenTicket(t.id)}>{ticketRef(t)} {t.title}</button>
                  {holder(t) && (
                    <button type="button" className="icon-btn" aria-label={text.terminal(holder(t)!.name)} title={text.terminal(holder(t)!.name)} onClick={() => p.onOpenAgent(holder(t)!.id)}>
                      <Terminal size={15} aria-hidden={true} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {inProgress.length === 0 && goals.length === 0 && <p className="muted">{text.noRunning}</p>}
          </section>
          <section aria-labelledby="ceo-divisions">
            <h2 id="ceo-divisions">{text.divisions}</h2>
            {(['technical', 'business'] as const).map((group) => (
              <div key={group}>
                <h3>{text[group]}</h3>
                <ul className="division-list">
                  {states.filter((s) => s.group === group).map((s) => {
                    const Icon = STATE_ICON[s.state];
                    return (
                      <li key={s.id} className={s.state}>
                        <Icon size={16} aria-hidden={true} />
                        <strong>{s.name}</strong>
                        <span>{s.open ? text.open_work(s.open) : text.idle}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            <button type="button" className="link" onClick={p.onOpenDivisions}>{text.openDivisions}</button>
          </section>
        </aside>
      </div>

      <div className="ceo-compose">
        {room.agents.length > 1 && (
          <label>
            {text.to}
            <select className="input" value={recipient?.id ?? ''} onChange={(e) => setTo(e.target.value)}>
              {room.agents.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </label>
        )}
        <MessageComposer roomId={room.id} workspaceRoot={room.workspace_path} agent={recipient} placeholder={text.messagePlaceholder} onNotify={p.onNotify} about={p.about} onClearAbout={p.onClearAbout} />
      </div>

      {reading && <ReportReader roomId={room.id} report={reading} onClose={() => setReading(null)} onNotify={p.onNotify} />}
    </div>
  );
};

function pretty(args: string) {
  try {
    const parsed = JSON.parse(args) as Record<string, unknown>;
    return Object.keys(parsed).length === 0 ? 'No values' : JSON.stringify(parsed, null, 2);
  } catch {
    return args;
  }
}

/** What the user sent and what agents wrote on their tickets, oldest first. Shown as plain text. */
function chat(room: Room, messages: FailedMessage[]) {
  const name = (id: string) => room.agents.find((a) => a.id === id)?.name || 'A removed agent';
  const sent = messages.map((m) => ({ key: m.id, at: m.createdAt, mine: true, who: `${en.room.you} → ${name(m.agentId)}`, text: m.text, note: en.room.status[m.status] }));
  const notes = room.tasks.flatMap((t) =>
    (t.notes ?? []).map((n) => ({ key: n.id, at: n.at, mine: false, who: `${n.author} · ${ticketRef(t)}`, text: n.text, note: '' }))
  );
  return [...sent, ...notes].sort((a, b) => a.at.localeCompare(b.at)).slice(-60);
}
