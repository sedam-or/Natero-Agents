import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Terminal, X } from 'lucide-react';

interface Props {
  detectedCliCount: number;
  runtimeWarning?: string | null;
  onOpenSetup: (journeyId?: string) => void;
  onDismiss: () => void;
}

export const WindowsOnboardingBanner: React.FC<Props> = ({
  detectedCliCount,
  runtimeWarning,
  onOpenSetup,
  onDismiss,
}) => {
  const [stepChecked, setStepChecked] = useState<[boolean, boolean, boolean]>([false, false, false]);

  const toggle = (idx: 0 | 1 | 2) => {
    setStepChecked((prev) => {
      const next: [boolean, boolean, boolean] = [...prev];
      next[idx] = !next[idx];
      return next;
    });
  };

  if (detectedCliCount > 0 && !runtimeWarning) return null;

  return (
    <section className="win-onboard-banner" role="region" aria-label="CLI Onboarding Guidance">
      <div className="win-onboard-head">
        <div className="win-onboard-title">
          <Terminal size={15} color="var(--accent)" aria-hidden={true} />
          <strong>
            {runtimeWarning ? 'Runtime check needed before launching agents' : 'No local AI CLIs detected yet (0 ready)'}
          </strong>
        </div>
        <button
          type="button"
          className="m3-icon-btn"
          style={{ minWidth: 32, minHeight: 32 }}
          onClick={onDismiss}
          aria-label="Dismiss onboarding banner"
        >
          <X size={14} />
        </button>
      </div>

      <p className="win-onboard-desc">
        {runtimeWarning ||
          'Natero runs local CLIs directly on your machine with zero cloud lock-in. Complete these 3 quick steps to start shipping.'}
      </p>

      <div className="win-onboard-steps">
        <button type="button" className={`win-onboard-step ${stepChecked[0] ? 'done' : ''}`} onClick={() => toggle(0)}>
          <CheckCircle2 size={13} aria-hidden={true} />
          <span>1. Install a CLI (Claude, Codex, Gemini, OpenCode, or agy)</span>
        </button>
        <button type="button" className={`win-onboard-step ${stepChecked[1] ? 'done' : ''}`} onClick={() => toggle(1)}>
          <CheckCircle2 size={13} aria-hidden={true} />
          <span>2. Sign in once in your terminal and verify PATH</span>
        </button>
        <button type="button" className={`win-onboard-step ${stepChecked[2] ? 'done' : ''}`} onClick={() => toggle(2)}>
          <CheckCircle2 size={13} aria-hidden={true} />
          <span>3. Launch a project folder or start in interactive shell mode</span>
        </button>
      </div>

      <div className="win-onboard-actions">
        <button type="button" className="m3-btn-primary" style={{ minHeight: 36 }} onClick={() => onOpenSetup('first-run')}>
          Open 3-Step Setup <ArrowRight size={13} aria-hidden={true} />
        </button>
        <button type="button" className="m3-btn-secondary" style={{ minHeight: 36 }} onClick={() => onOpenSetup('cli-failover')}>
          CLI Profile Guide
        </button>
      </div>
    </section>
  );
};
