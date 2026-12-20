import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Copy, Terminal, X } from 'lucide-react';

interface Props {
  detectedCliCount: number;
  runtimeWarning?: string | null;
  onOpenSetup: (journeyId?: string) => void;
  onDismiss: () => void;
}

const DEFAULT_QUICKSTARTS = [
  { id: 'claude', label: 'Claude', command: 'npm install -g @anthropic-ai/claude-code' },
  { id: 'codex', label: 'Codex', command: 'npm install -g @openai/codex' },
  { id: 'pwsh', label: 'PowerShell 7', command: 'winget install --id Microsoft.PowerShell --source winget' },
  { id: 'wsl', label: 'WSL2 Ubuntu', command: 'wsl --install -d Ubuntu' },
];

export const WindowsOnboardingBanner: React.FC<Props> = ({
  detectedCliCount,
  runtimeWarning,
  onOpenSetup,
  onDismiss,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [wslDistros, setWslDistros] = useState<string[]>([]);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    window.nateroAPI?.detectWsl?.().then((res) => {
      if (res && Array.isArray(res.distros)) setWslDistros(res.distros);
    }).catch((err) => {
      console.warn('[natero] detectWsl unavailable:', err);
    });
  }, []);

  if (detectedCliCount > 0 && !runtimeWarning) return null;

  const copyCmd = (id: string, cmd: string) => {
    navigator.clipboard?.writeText(cmd).catch((err) => {
      console.warn('[natero] clipboard write failed:', err);
    });
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
  };

  return (
    <section className="win-onboard-compact" role="region" aria-label="Quick CLI Onboarding">
      <div className="win-onboard-row">
        <div className="win-onboard-title">
          <Terminal size={14} color="var(--accent)" aria-hidden={true} />
          <strong>
            {runtimeWarning || 'No local AI CLIs in PATH (0 ready)'}
          </strong>
          {wslDistros.length > 0 && (
            <span className="mini-chip live">WSL2: {wslDistros.join(', ')}</span>
          )}
        </div>
        <div className="win-onboard-actions">
          <button type="button" className="btn btn-sm" onClick={() => setExpanded((v) => !v)}>
            {expanded ? 'Hide Commands' : 'Install Commands'}
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpenSetup('first-run')}>
            3-Step Setup <ArrowRight size={12} aria-hidden={true} />
          </button>
          <button type="button" className="icon-btn" style={{ width: 26, height: 26 }} onClick={onDismiss} aria-label="Dismiss onboarding banner">
            <X size={13} />
          </button>
        </div>
      </div>

      {expanded && (
        <div className="win-onboard-cmds">
          {DEFAULT_QUICKSTARTS.map((q) => (
            <button
              key={q.id}
              type="button"
              className="win-cmd-chip"
              onClick={() => copyCmd(q.id, q.command)}
              title={`Copy: ${q.command}`}
            >
              <strong>{q.label}</strong>
              <code>{q.command}</code>
              {copiedId === q.id ? <Check size={12} color="var(--success)" /> : <Copy size={12} />}
            </button>
          ))}
        </div>
      )}
    </section>
  );
};
