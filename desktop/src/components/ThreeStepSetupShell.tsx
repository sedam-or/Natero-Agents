import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Globe,
  RotateCcw,
  ShieldAlert,
  X,
} from 'lucide-react';

export type SetupLang = 'en' | 'id';

export type RecoveryErrorKind =
  | 'auth_401_403'
  | 'kyverno_deny'
  | 'rate_limit_injection'
  | 'funnel_off'
  | 'corrupt_state';

export interface BilingualText {
  en: string;
  id: string;
}

export interface PreflightBadge {
  label: BilingualText;
  state: 'ready' | 'pending' | 'blocked';
}

export interface SetupStepSpec {
  id: string;
  title: BilingualText;
  hint: BilingualText;
  primaryCta: BilingualText;
  secondaryCta?: BilingualText;
  presets: { id: string; label: BilingualText; detail: BilingualText; badge?: string }[];
  preflight: PreflightBadge[];
}

export interface RecoverySpec {
  kind: RecoveryErrorKind;
  title: BilingualText;
  message: BilingualText;
  cta: BilingualText;
  failClosedNote: BilingualText;
}

export const RECOVERY_CATALOG: Record<RecoveryErrorKind, RecoverySpec> = {
  auth_401_403: {
    kind: 'auth_401_403',
    title: { en: 'Access expired or denied (401/403)', id: 'Akses kedaluwarsa atau ditolak (401/403)' },
    message: {
      en: 'Your token expired or lacks read access. Previous working state stays untouched.',
      id: 'Token kedaluwarsa atau tidak memiliki akses baca. Konfigurasi sebelumnya tetap aman.',
    },
    cta: { en: 'Re-authenticate Broker', id: 'Autentikasi Ulang Broker' },
    failClosedNote: { en: 'Fail-closed: no stale token written.', id: 'Fail-closed: tidak ada token lama disimpan.' },
  },
  kyverno_deny: {
    kind: 'kyverno_deny',
    title: { en: 'Blocked by Kyverno Policy', id: 'Diblokir oleh Kebijakan Kyverno' },
    message: {
      en: 'AdmissionDeny rejected an untagged (:latest) or root image. Production stayed on the last healthy version.',
      id: 'AdmissionDeny menolak image :latest atau root. Produksi tetap di versi sehat terakhir.',
    },
    cta: { en: 'Open Policy Fix Diff', id: 'Buka Diff Perbaikan Policy' },
    failClosedNote: { en: 'Fail-closed: zero privileged pod admitted.', id: 'Fail-closed: tidak ada pod privileged masuk.' },
  },
  rate_limit_injection: {
    kind: 'rate_limit_injection',
    title: { en: 'Paused: 429 Quota or Injection Alert', id: 'Dijeda: Kuota 429 / Peringatan Injeksi' },
    message: {
      en: 'Sync halted due to rate limiting (429) or suspicious prompt-injection text (risk >= 50).',
      id: 'Sinkronisasi dihentikan karena batas kuota (429) atau teks prompt-injection (risiko >= 50).',
    },
    cta: { en: 'Inspect & Retry Safely', id: 'Periksa & Coba Aman' },
    failClosedNote: { en: 'Fail-closed: quarantined text cannot trigger tools.', id: 'Fail-closed: teks karantina tidak bisa memicu tool.' },
  },
  funnel_off: {
    kind: 'funnel_off',
    title: { en: 'Tailscale Funnel Check Failed', id: 'Pemeriksaan Tailscale Funnel Gagal' },
    message: {
      en: 'Tailscale Funnel must remain OFF so your host is never exposed to the public internet.',
      id: 'Tailscale Funnel harus MATI agar host tidak pernah terbuka ke internet publik.',
    },
    cta: { en: 'Copy Funnel-Off Command', id: 'Salin Perintah Matikan Funnel' },
    failClosedNote: { en: 'Fail-closed: pairing QR refused while public.', id: 'Fail-closed: QR pairing ditolak saat publik.' },
  },
  corrupt_state: {
    kind: 'corrupt_state',
    title: { en: 'Corrupt state.json Detected', id: 'state.json Rusak Terdeteksi' },
    message: {
      en: 'We could not parse your workspace state safely. Original file was preserved as a backup.',
      id: 'State workspace tidak dapat dibaca aman. Berkas asli disimpan sebagai cadangan.',
    },
    cta: { en: 'Restore Latest Backup', id: 'Pulihkan Backup Terbaru' },
    failClosedNote: { en: 'Fail-closed: saves blocked until restored.', id: 'Fail-closed: penyimpanan diblokir hingga pulih.' },
  },
};

interface Props {
  title: BilingualText;
  subtitle: BilingualText;
  steps: readonly [SetupStepSpec, SetupStepSpec, SetupStepSpec];
  advancedNote?: BilingualText;
  defaultErrorKind?: RecoveryErrorKind;
  initialLang?: SetupLang;
  onComplete: (selectedPresets: string[], lang: SetupLang) => void;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

export const ThreeStepSetupShell: React.FC<Props> = ({
  title,
  subtitle,
  steps,
  advancedNote,
  defaultErrorKind = 'auth_401_403',
  initialLang = 'en',
  onComplete,
  onClose,
  onNotify,
}) => {
  const safeSteps = steps.slice(0, 3) as unknown as readonly [SetupStepSpec, SetupStepSpec, SetupStepSpec];
  const [stepIdx, setStepIdx] = useState<0 | 1 | 2>(0);
  const [lang, setLang] = useState<SetupLang>(initialLang);
  const [selections, setSelections] = useState<string[]>(() =>
    safeSteps.map((s) => s.presets[0]?.id || '')
  );
  const [activeError, setActiveError] = useState<RecoveryErrorKind | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [onClose]);

  const current = safeSteps[stepIdx];
  const t = (b: BilingualText) => b[lang];
  const recovery = activeError ? RECOVERY_CATALOG[activeError] : null;

  const handlePrimary = () => {
    if (stepIdx < 2) {
      setStepIdx((stepIdx + 1) as 0 | 1 | 2);
      setActiveError(null);
      return;
    }
    onComplete(selections, lang);
  };

  const handleRecover = () => {
    if (!recovery) return;
    const msg =
      lang === 'en'
        ? `Recovery action queued: ${recovery.cta.en} (no partial mutation).`
        : `Tindakan pemulihan disiapkan: ${recovery.cta.id} (tanpa perubahan parsial).`;
    onNotify?.(msg);
    setActiveError(null);
    if (stepIdx === 2) setStepIdx(1);
  };

  return (
    <div className="tsw-backdrop" onClick={onClose}>
      <div
        className="tsw-shell"
        role="dialog"
        aria-modal="true"
        aria-label={t(title)}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="tsw-head">
          <div>
            <h2>{t(title)}</h2>
            <p className="tsw-subtitle">{t(subtitle)}</p>
          </div>
          <div className="tsw-head-right">
            <button
              type="button"
              className="tsw-lang-btn"
              onClick={() => setLang((l) => (l === 'en' ? 'id' : 'en'))}
              title="Toggle English / Bahasa Indonesia"
            >
              <Globe size={13} aria-hidden={true} /> {lang.toUpperCase()}
            </button>
            <button
              ref={closeRef}
              type="button"
              className="m3-icon-btn"
              onClick={onClose}
              aria-label="Close setup wizard"
            >
              <X size={16} />
            </button>
          </div>
        </header>

        <nav className="tsw-progress" aria-label="Setup steps">
          {safeSteps.map((st, idx) => {
            const done = idx < stepIdx;
            const active = idx === stepIdx;
            return (
              <div
                key={st.id}
                className={`tsw-step-pill ${active ? 'active' : ''} ${done ? 'done' : ''}`}
                aria-current={active ? 'step' : undefined}
              >
                <span className="tsw-step-num tabular">{done ? <CheckCircle2 size={13} aria-hidden={true} /> : idx + 1}</span>
                <span>{t(st.title)}</span>
              </div>
            );
          })}
          <span className="tsw-step-counter tabular">
            {lang === 'en' ? `Step ${stepIdx + 1} of 3` : `Langkah ${stepIdx + 1} dari 3`}
          </span>
        </nav>

        <div className="tsw-body">
          {recovery ? (
            <section className="tsw-recovery-card" role="alert">
              <div className="tsw-recovery-head">
                <ShieldAlert size={18} color="var(--danger)" aria-hidden={true} />
                <h3>{t(recovery.title)}</h3>
              </div>
              <p>{t(recovery.message)}</p>
              <div className="tsw-recovery-note">{t(recovery.failClosedNote)}</div>
              <div className="tsw-recovery-actions">
                <button type="button" className="m3-btn-primary" onClick={handleRecover}>
                  <RotateCcw size={14} aria-hidden={true} /> {t(recovery.cta)}
                </button>
                <button
                  type="button"
                  className="m3-btn-secondary"
                  onClick={() => setActiveError(null)}
                >
                  {lang === 'en' ? 'Back to Step' : 'Kembali ke Langkah'}
                </button>
              </div>
            </section>
          ) : (
            <>
              <p className="tsw-hint">{t(current.hint)}</p>

              <div className="tsw-preset-grid">
                {current.presets.map((preset) => {
                  const selected = selections[stepIdx] === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={`tsw-preset-card ${selected ? 'active' : ''}`}
                      onClick={() =>
                        setSelections((prev) => prev.map((v, i) => (i === stepIdx ? preset.id : v)))
                      }
                    >
                      <div className="tsw-preset-top">
                        <strong>{t(preset.label)}</strong>
                        {preset.badge && <span className="tsw-badge">{preset.badge}</span>}
                      </div>
                      <span>{t(preset.detail)}</span>
                    </button>
                  );
                })}
              </div>

              <div className="tsw-preflight-row" aria-label="Preflight checks">
                {current.preflight.map((pf, i) => (
                  <span key={i} className={`tsw-pf-pill ${pf.state}`}>
                    {pf.state === 'ready' ? (
                      <CheckCircle2 size={12} aria-hidden={true} />
                    ) : (
                      <AlertTriangle size={12} aria-hidden={true} />
                    )}
                    {t(pf.label)}
                  </span>
                ))}
              </div>
            </>
          )}

          <details className="tsw-advanced">
            <summary>
              <ChevronDown size={13} aria-hidden={true} />
              {lang === 'en' ? 'Advanced options (optional)' : 'Opsi lanjutan (opsional)'}
            </summary>
            <div className="tsw-advanced-inner">
              <p>
                {advancedNote
                  ? t(advancedNote)
                  : lang === 'en'
                  ? 'Zero-read secret refs only. Raw tokens are never written into workspace .agents/mcp_config.json.'
                  : 'Hanya referensi secret zero-read. Token mentah tidak pernah ditulis ke .agents/mcp_config.json.'}
              </p>
              <div className="tsw-error-sim">
                <span className="micro-label">
                  {lang === 'en' ? 'Preview Recovery Card' : 'Pratinjau Kartu Pemulihan'}
                </span>
                <div className="chip-wrap">
                  {(Object.keys(RECOVERY_CATALOG) as RecoveryErrorKind[]).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      className={`cap-chip ${activeError === kind || (!activeError && kind === defaultErrorKind) ? 'active' : ''}`}
                      onClick={() => setActiveError(kind)}
                    >
                      {kind}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </details>
        </div>

        <footer className="tsw-foot">
          <div className="tsw-foot-left">
            {stepIdx > 0 ? (
              <button
                type="button"
                className="tsw-quiet-btn"
                onClick={() => {
                  setActiveError(null);
                  setStepIdx((stepIdx - 1) as 0 | 1 | 2);
                }}
              >
                <ArrowLeft size={14} aria-hidden={true} /> {lang === 'en' ? 'Back' : 'Kembali'}
              </button>
            ) : (
              <button type="button" className="tsw-quiet-btn" onClick={onClose}>
                {lang === 'en' ? 'Cancel' : 'Batal'}
              </button>
            )}
          </div>
          <div className="tsw-foot-right">
            {current.secondaryCta && (
              <button
                type="button"
                className="m3-btn-secondary"
                onClick={() => setActiveError(defaultErrorKind)}
              >
                {t(current.secondaryCta)}
              </button>
            )}
            <button type="button" className="m3-btn-primary" onClick={handlePrimary}>
              {t(current.primaryCta)} <ArrowRight size={14} aria-hidden={true} />
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
