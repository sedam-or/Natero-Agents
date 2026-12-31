import React, { useEffect, useState } from 'react';
import { MessageCircle, Terminal } from 'lucide-react';
import { en } from '../text/en';
import type { DivisionInfo, Room } from '../types';
import { divisionStates, ticketRef } from '../utils/decisions';
import type { AgentActivity } from '../utils/next-step';
import './places.css';

const text = en.division;

/** One room per division: how it works, who is in it and what is open. Nothing of the others (T-12). */
export const DivisionRooms: React.FC<{
  room: Room;
  activity: Record<string, AgentActivity>;
  onOpenAgent: (id: string) => void;
  onOpenTicket: (id: string) => void;
  onAsk: (about: string) => void;
}> = ({ room, activity, onOpenAgent, onOpenTicket, onAsk }) => {
  const [divisions, setDivisions] = useState<DivisionInfo[]>([]);
  const [shown, setShown] = useState('engineering');
  useEffect(() => {
    window.nateroAPI.divisions.list().then((r) => setDivisions(r.divisions), () => setDivisions([]));
  }, []);
  const division = divisions.find((d) => d.id === shown);
  if (!division) return null;
  const state = divisionStates(room, divisions, activity).find((s) => s.id === shown)!;
  const agents = room.agents.filter((a) => state.agentIds.includes(a.id));
  const tickets = room.tasks.filter((t) => state.ticketIds.includes(t.id));

  return (
    <div className="division-room">
      <div className="division-tabs" role="tablist" aria-label={text.all}>
        {divisions.map((d) => (
          <button key={d.id} type="button" role="tab" aria-selected={d.id === shown} onClick={() => setShown(d.id)}>
            {d.name}
          </button>
        ))}
      </div>
      <header>
        <h2>{division.name}</h2>
        <button type="button" className="btn" onClick={() => onAsk(text.about(division.name))}>
          <MessageCircle size={15} aria-hidden={true} /> {text.ask}
        </button>
      </header>
      <section aria-label={text.open}>
        <h3>{text.open}</h3>
        {tickets.length === 0 && <p className="muted">{text.none}</p>}
        <ul>
          {tickets.slice(0, 6).map((t) => (
            <li key={t.id}>
              <button type="button" className="link" onClick={() => onOpenTicket(t.id)}>{ticketRef(t)} {t.title}</button>
            </li>
          ))}
        </ul>
      </section>
      <section aria-label={text.people}>
        <h3>{text.people}</h3>
        {agents.length === 0 && <p className="muted">{text.nobody}</p>}
        <ul>
          {agents.slice(0, 4).map((a) => (
            <li key={a.id}>
              <span>{a.name} · {a.role}</span>
              <button type="button" className="icon-btn" aria-label={en.room.terminal(a.name)} title={en.room.terminal(a.name)} onClick={() => onOpenAgent(a.id)}>
                <Terminal size={15} aria-hidden={true} />
              </button>
            </li>
          ))}
        </ul>
      </section>
      <dl>
        <dt>{text.starts}</dt>
        <dd>{division.starts}</dd>
        <dt>{text.steps}</dt>
        <dd>{division.steps.join(' → ')}</dd>
        <dt>{text.asks}</dt>
        <dd>{division.asks}</dd>
        <dt>{text.delivers}</dt>
        <dd>{division.delivers}</dd>
        <dt>{text.measures}</dt>
        <dd>{division.measures}</dd>
      </dl>
    </div>
  );
};
