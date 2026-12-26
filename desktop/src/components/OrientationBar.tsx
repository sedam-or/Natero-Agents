import React from 'react';
import { ArrowRight, CheckCircle2, CircleAlert, CircleDot, Loader2 } from 'lucide-react';
import type { NextAction, NextStep } from '../utils/next-step';

const ICONS = { attention: CircleAlert, active: Loader2, idle: CircleDot, done: CheckCircle2 };

/** Where you are, what is happening, what to do next. One line, one button. */
export const OrientationBar: React.FC<{
  place: string;
  step: NextStep;
  busy: boolean;
  onAction: (action: NextAction) => void;
}> = ({ place, step, busy, onAction }) => {
  const Icon = ICONS[step.tone];
  return (
    <section className={`orient-bar tone-${step.tone}`} aria-label="What is happening">
      <span className="orient-place">{place}</span>
      {/* Keyed on the headline so a change of state is seen as it happens. */}
      <div key={step.headline} className="orient-state" role="status">
        <Icon size={15} className="orient-icon" aria-hidden={true} />
        <strong>{step.headline}</strong>
        <span>{step.detail}</span>
      </div>
      {step.action && (
        <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => onAction(step.action!)}>
          {busy ? 'Starting…' : step.action.label}
          <ArrowRight size={12} aria-hidden={true} />
        </button>
      )}
      <span className="orient-version" title="Natero version you are running">
        Natero v{__APP_VERSION__}
      </span>
    </section>
  );
};
