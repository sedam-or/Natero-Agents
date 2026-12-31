import React from 'react';
import { ChevronsUpDown, Crown, Eye, Map as MapIcon, Settings, Square, Terminal } from 'lucide-react';
import { en } from '../text/en';
import './places.css';

export type Place = keyof typeof en.places;

const ICONS = { ceo: Crown, work: MapIcon, agents: Terminal, results: Eye, settings: Settings };
const TOP: Place[] = ['ceo', 'work', 'agents', 'results'];

/** The one navigation: the project on top, five places, and "Stop all" while something runs. */
export const PlaceNav: React.FC<{
  project: string;
  place: Place;
  waiting: number;
  running: number;
  onPlace: (place: Place) => void;
  onProjects: () => void;
  onStopAll: () => void;
}> = ({ project, place, waiting, running, onPlace, onProjects, onStopAll }) => {
  const item = (p: Place) => {
    const Icon = ICONS[p];
    return (
      <button key={p} type="button" className="place-link" aria-current={place === p ? 'page' : undefined} onClick={() => onPlace(p)}>
        <Icon size={18} aria-hidden={true} />
        <span>{en.places[p]}</span>
        {p === 'ceo' && waiting > 0 && <span className="place-count">{waiting}</span>}
      </button>
    );
  };
  return (
    <nav className="place-nav" aria-label="Places">
      <button type="button" className="place-project" onClick={onProjects} title="Switch project (Ctrl+O opens a folder)">
        <span className="place-project-name">{project}</span>
        <ChevronsUpDown size={15} aria-hidden={true} />
      </button>
      {TOP.map(item)}
      <div className="place-nav-end">
        {running > 0 && (
          <button type="button" className="place-link place-stop" onClick={onStopAll} title="Ends every agent and the programs they started">
            <Square size={16} aria-hidden={true} />
            <span>Stop all ({running})</span>
          </button>
        )}
        {item('settings')}
      </div>
    </nav>
  );
};
