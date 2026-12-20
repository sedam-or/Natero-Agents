import React, { useEffect, useState } from 'react';
import { EyeOff } from 'lucide-react';

export type MascotMood =
  | 'greeting'
  | 'thinking'
  | 'working'
  | 'happy'
  | 'excited'
  | 'sleepy';

interface Props {
  variant?: 'hero' | 'mini';
  mood?: MascotMood;
  liveCount?: number;
  delegatedCount?: number;
  interactive?: boolean;
  onInteract?: (nextMood: MascotMood) => void;
  onToggleQuietFocus?: () => void;
}

const MOOD_LIST: { id: MascotMood; label: string; emoji: string; lines: string[] }[] = [
  {
    id: 'greeting',
    label: 'Greet',
    emoji: '👋',
    lines: [
      'Ready to ship. Pick a project or launch a team.',
      'All agents keep separate MCP tools, prompts, and memory.',
    ],
  },
  {
    id: 'thinking',
    label: 'Think',
    emoji: '🤔',
    lines: [
      'Mapping context, dissent, and trade-offs...',
      'Coordinating CLI dependencies across the workspace...',
    ],
  },
  {
    id: 'working',
    label: 'Focus',
    emoji: '⚡',
    lines: [
      'CLIs live. Checkpoints & MCP synced.',
      'Real-time PTY streaming and session history active.',
    ],
  },
  {
    id: 'happy',
    label: 'Shipped',
    emoji: '✨',
    lines: [
      'Shipped cleanly. Session history saved.',
      'Workspace clean and ready for the next task.',
    ],
  },
  {
    id: 'excited',
    label: 'Launch',
    emoji: '🚀',
    lines: [
      "Full crew live — let's ship this.",
      'Multi-CLI orchestration ready at full speed.',
    ],
  },
  {
    id: 'sleepy',
    label: 'Idle',
    emoji: '💤',
    lines: [
      'Standing by — click anytime to wake.',
      'Waiting quietly until your next instruction.',
    ],
  },
];

export const NateroMascot: React.FC<Props> = ({
  variant = 'hero',
  mood: controlledMood,
  liveCount = 0,
  delegatedCount = 0,
  interactive = true,
  onInteract,
  onToggleQuietFocus,
}) => {
  const [internalMood, setInternalMood] = useState<MascotMood>(controlledMood || 'greeting');
  const [hovered, setHovered] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [quoteIdx, setQuoteIdx] = useState(0);

  useEffect(() => {
    if (controlledMood) {
      setInternalMood(controlledMood);
    }
  }, [controlledMood]);

  const activeMood: MascotMood =
    hovered && internalMood === 'sleepy' ? 'greeting' : internalMood;

  const moodMeta = MOOD_LIST.find((m) => m.id === activeMood) || MOOD_LIST[0];
  const quote = moodMeta.lines[quoteIdx % moodMeta.lines.length];

  const handleClick = () => {
    if (!interactive) return;
    const idx = MOOD_LIST.findIndex((m) => m.id === internalMood);
    const next = MOOD_LIST[(idx + 1) % MOOD_LIST.length].id;
    setInternalMood(next);
    setQuoteIdx((q) => q + 1);
    setBurstKey((k) => k + 1);
    onInteract?.(next);
  };

  const selectMood = (next: MascotMood, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setInternalMood(next);
    setQuoteIdx((q) => q + 1);
    setBurstKey((k) => k + 1);
    onInteract?.(next);
  };

  const renderAnimatedSvg = (size: number) => (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className={`natero-svg mood-${activeMood} ${hovered ? 'is-hovered' : ''}`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="ntAura" cx="50%" cy="48%" r="50%">
          <stop offset="0%" stopColor="rgba(79, 70, 229, 0.34)" />
          <stop offset="65%" stopColor="rgba(3, 105, 161, 0.14)" />
          <stop offset="100%" stopColor="rgba(79, 70, 229, 0)" />
        </radialGradient>
        <linearGradient id="ntShell" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="55%" stopColor="#d5dfec" />
          <stop offset="100%" stopColor="#b9c7da" />
        </linearGradient>
        <linearGradient id="ntTorso" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1e2b47" />
          <stop offset="100%" stopColor="#172138" />
        </linearGradient>
        <linearGradient id="ntVisor" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0a0f1c" />
          <stop offset="100%" stopColor="#141a33" />
        </linearGradient>
        <linearGradient id="ntEar" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#818cf8" />
          <stop offset="100%" stopColor="#4f46e5" />
        </linearGradient>
        <linearGradient id="ntGlow" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="55%" stopColor="#4f46e5" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
      </defs>

      {/* Ambient Aura */}
      <circle cx="60" cy="64" r="52" fill="url(#ntAura)" className="nt-aura" />

      {/* Ground Shadow */}
      <ellipse cx="60" cy="109" rx="24" ry="5" fill="rgba(15, 23, 42, 0.14)" className="nt-shadow" />

      {/* Floating Particles by Mood */}
      {activeMood === 'thinking' && (
        <g className="nt-thought-bubbles">
          <circle cx="93" cy="30" r="3" fill="#818cf8" opacity="0.85" />
          <circle cx="101" cy="21" r="4.5" fill="#6366f1" opacity="0.9" />
          <circle cx="109" cy="11" r="6" fill="#4f46e5" opacity="0.95" />
        </g>
      )}
      {activeMood === 'sleepy' && (
        <g className="nt-sleep-zzz" fill="#4f46e5" fontWeight="700" fontFamily="monospace">
          <text x="89" y="34" fontSize="11">z</text>
          <text x="98" y="23" fontSize="14">Z</text>
        </g>
      )}
      {(activeMood === 'happy' || activeMood === 'excited' || activeMood === 'working') && (
        <g className="nt-sparkles">
          <path d="M18 32 L20 26 L22 32 L28 34 L22 36 L20 42 L18 36 L12 34 Z" fill="#38bdf8" />
          <path d="M98 34 L100 29 L102 34 L107 36 L102 38 L100 43 L98 38 L93 36 Z" fill="#fbbf24" />
        </g>
      )}

      {/* Main Animated Bot Group */}
      <g className="nt-bot-group">
        {/* Left Floating Capsule Arm */}
        <g className="nt-arm-left">
          <rect x="20" y="70" width="11" height="22" rx="5.5" fill="url(#ntShell)" stroke="#94a3b8" strokeWidth="1.2" />
          <circle cx="25.5" cy="92" r="3.6" fill="#4f46e5" />
        </g>

        {/* Right Floating Capsule Arm */}
        <g className="nt-arm-right">
          <rect x="89" y="70" width="11" height="22" rx="5.5" fill="url(#ntShell)" stroke="#94a3b8" strokeWidth="1.2" />
          <circle cx="94.5" cy="92" r="3.6" fill="#38bdf8" />
        </g>

        {/* Obsidian Slate Capsule Torso */}
        <rect x="37" y="67" width="46" height="33" rx="16" fill="url(#ntTorso)" stroke="#334155" strokeWidth="1.4" />
        {/* Chest Core Ring */}
        <circle cx="60" cy="83.5" r="8" fill="#0a0f1c" stroke="#4f46e5" strokeWidth="2" />
        <circle cx="60" cy="83.5" r="4.6" fill="url(#ntGlow)" className="nt-chest-core" />

        {/* Head, Owl-Fin Ears & Shipping Beacon */}
        <g className="nt-head-group">
          {/* Twin Indigo Owl-Fin Ears */}
          <path d="M35 28 L30 13 L45 23 Z" fill="url(#ntEar)" stroke="#3730a3" strokeWidth="0.9" strokeLinejoin="round" />
          <path d="M85 28 L90 13 L75 23 Z" fill="url(#ntEar)" stroke="#3730a3" strokeWidth="0.9" strokeLinejoin="round" />

          {/* Center Antenna + Amber Shipping Beacon (#fbbf24) */}
          <line x1="60" y1="22" x2="60" y2="12" stroke="#475569" strokeWidth="3" strokeLinecap="round" />
          <circle cx="60" cy="9" r="5" fill="#fbbf24" className="nt-antenna-bulb" />

          {/* Ceramic-Silver Rounded Squircle Head */}
          <rect x="27" y="21" width="66" height="45" rx="20" fill="url(#ntShell)" stroke="#94a3b8" strokeWidth="1.5" />
          {/* Ear cups */}
          <rect x="21" y="36" width="7" height="15" rx="3.5" fill="#172138" />
          <rect x="92" y="36" width="7" height="15" rx="3.5" fill="#172138" />

          {/* Glossy Obsidian Visor */}
          <rect x="35" y="28.5" width="50" height="29" rx="12" fill="url(#ntVisor)" />
          <path d="M40 31.5 Q60 28.5 79 31.5" stroke="rgba(255,255,255,0.20)" strokeWidth="2" fill="none" strokeLinecap="round" />

          {/* Expressive Eyes */}
          {activeMood === 'sleepy' ? (
            <g stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" fill="none">
              <path d="M43 43.5 Q48 47.5 53 43.5" />
              <path d="M67 43.5 Q72 47.5 77 43.5" />
            </g>
          ) : activeMood === 'happy' || activeMood === 'greeting' ? (
            <g className="nt-eyes-blink">
              <path d="M43 44.5 Q48 37.5 53 44.5" stroke="#38bdf8" strokeWidth="3.4" strokeLinecap="round" fill="none" />
              <path d="M67 44.5 Q72 37.5 77 44.5" stroke="#38bdf8" strokeWidth="3.4" strokeLinecap="round" fill="none" />
              <circle cx="44" cy="49.5" r="2.2" fill="#f472b6" opacity="0.65" />
              <circle cx="76" cy="49.5" r="2.2" fill="#f472b6" opacity="0.65" />
            </g>
          ) : activeMood === 'excited' ? (
            <g fill="#fbbf24" className="nt-eyes-pulse">
              <path d="M48 36.5 L50 41.5 L55 41.5 L51 44.5 L52.5 49.5 L48 46.5 L43.5 49.5 L45 44.5 L41 41.5 L46 41.5 Z" />
              <path d="M72 36.5 L74 41.5 L79 41.5 L75 44.5 L76.5 49.5 L72 46.5 L67.5 49.5 L69 44.5 L65 41.5 L70 41.5 Z" />
            </g>
          ) : activeMood === 'thinking' ? (
            <g className="nt-eyes-think">
              <circle cx="48" cy="41.5" r="4.2" fill="#818cf8" />
              <path d="M66 43.5 L77 43.5" stroke="#38bdf8" strokeWidth="3.2" strokeLinecap="round" />
            </g>
          ) : (
            <g className="nt-eyes-blink">
              <rect x="43" y="37.5" width="9" height="11" rx="4.5" fill="#38bdf8" />
              <rect x="68" y="37.5" width="9" height="11" rx="4.5" fill="#38bdf8" />
              <circle cx="45.5" cy="40.5" r="1.8" fill="#ffffff" />
              <circle cx="70.5" cy="40.5" r="1.8" fill="#ffffff" />
            </g>
          )}

          {/* Expressive Mouth */}
          {activeMood === 'happy' || activeMood === 'greeting' || activeMood === 'excited' ? (
            <path d="M54 50.5 Q60 55 66 50.5" stroke="#34d399" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          ) : activeMood === 'thinking' ? (
            <circle cx="62" cy="51.5" r="2.2" fill="#a5b4fc" />
          ) : (
            <line x1="56" y1="51.5" x2="64" y2="51.5" stroke="#64748b" strokeWidth="2.2" strokeLinecap="round" />
          )}
        </g>
      </g>
    </svg>
  );

  if (variant === 'mini') {
    const autoLabel =
      delegatedCount > 0
        ? `${delegatedCount} delegated`
        : liveCount > 0
        ? `${liveCount} CLI live`
        : moodMeta.label;
    return (
      <div className={`mascot-mini-wrap mood-${activeMood}`}>
        <button
          type="button"
          className={`mascot-mini-pill mood-${activeMood}`}
          onClick={handleClick}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          title={`${moodMeta.emoji} ${quote} (Click to switch mood)`}
        >
          <span key={burstKey} className="mascot-mini-avatar">
            {renderAnimatedSvg(30)}
          </span>
          <span className="mascot-mini-meta">
            <span className="mascot-mini-title">
              Natero {moodMeta.emoji}
            </span>
            <span className="mascot-mini-sub">{autoLabel}</span>
          </span>
        </button>
        {onToggleQuietFocus && (
          <button
            type="button"
            className="mascot-quiet-btn"
            onClick={onToggleQuietFocus}
            title="Quiet Focus Mode — hide Natero Bot"
            aria-label="Enable Quiet Focus Mode (hide Natero Bot)"
          >
            <EyeOff size={13} />
          </button>
        )}
      </div>
    );
  }

  return (
    <section
      className={`mascot-hero-card mood-${activeMood}`}
      onClick={handleClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClick();
        }
      }}
      aria-label="Interactive Natero Bot Mascot"
    >
      <div className="mascot-stage-pair">
        <div key={`3d-${burstKey}`} className="mascot-3d-frame">
          <img src="./natero-mascot.png" alt="Natero 3D Mascot" className="mascot-img" />
          <span className="mascot-orbit-ring" />
        </div>
        <div key={`2d-${burstKey}`} className="mascot-2d-companion" title="Click mascot to cycle mood">
          {renderAnimatedSvg(84)}
        </div>
      </div>

      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 7 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)' }}>
            Welcome back to Natero
          </span>
          <span className="mascot-speech-badge">
            {moodMeta.emoji} {quote}
          </span>
        </div>

        <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
          Less Building, More Shipping. Each agent keeps its own chat-session history, injected MCP tools, custom prompt, and memory — pick a project to resume right where you left off.
        </div>

        <div className="mascot-mood-bar" onClick={(e) => e.stopPropagation()}>
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>
            Mood:
          </span>
          {MOOD_LIST.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`mascot-mood-chip ${activeMood === m.id ? 'active' : ''}`}
              onClick={(e) => selectMood(m.id, e)}
            >
              <span>{m.emoji}</span>
              <span>{m.label}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
