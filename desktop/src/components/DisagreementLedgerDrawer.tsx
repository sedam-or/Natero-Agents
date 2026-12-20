import React, { useMemo, useState } from 'react';
import {
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';

export interface DiversityReviewItem {
  id: string;
  wing: string;
  title: string;
  authorProvider: string;
  reviewerProvider: string;
  authorClaim: string;
  reviewerCritique: string;
  severity: 'low' | 'moderate' | 'high';
  dissentScore: number;
}

export interface LedgerDecisionEntry {
  id: string;
  wing: string;
  verdict: 'approved' | 'revised' | 'blocked';
  summary: string;
  authorProvider: string;
  reviewerProvider: string;
  timestamp: string;
  prevHash: string;
  hash: string;
}

export const INITIAL_REVIEWS: DiversityReviewItem[] = [
  {
    id: 'rev-1',
    wing: 'dev',
    title: 'Windows SHA256SUMS filename normalization',
    authorProvider: 'claude',
    reviewerProvider: 'codex',
    authorClaim: 'Normalize spaces to dots after upload inside release notes only.',
    reviewerCritique: 'Insufficient: sha256sum -c reads asset filenames directly; rename staged artifacts BEFORE hashing.',
    severity: 'high',
    dissentScore: 82,
  },
  {
    id: 'rev-2',
    wing: 'ops',
    title: 'Tailscale Ingress Funnel assertion',
    authorProvider: 'gemini',
    reviewerProvider: 'claude',
    authorClaim: 'Setting funnel: false in Ingress annotation guarantees private exposure.',
    reviewerCritique: 'Verify via live tailscale serve status check too so operator drift fails closed.',
    severity: 'moderate',
    dissentScore: 54,
  },
];

export const INITIAL_LEDGER: LedgerDecisionEntry[] = [
  {
    id: 'dec-01',
    wing: 'ops',
    verdict: 'approved',
    summary: 'Rename release artifacts spaces-to-dots prior to SHA256SUMS generation.',
    authorProvider: 'claude',
    reviewerProvider: 'codex',
    timestamp: '2026-12-20 16:40Z',
    prevHash: 'GENESIS',
    hash: 'e4a1c9f0b238',
  },
  {
    id: 'dec-02',
    wing: 'dev',
    verdict: 'revised',
    summary: 'Lower desktop header wrapping breakpoint so 1024x768 fits Open Project Folder CTA.',
    authorProvider: 'gemini',
    reviewerProvider: 'claude',
    timestamp: '2026-12-20 16:45Z',
    prevHash: 'e4a1c9f0b238',
    hash: '7b30d84e19a2',
  },
];

interface DrawerProps {
  open: boolean;
  reviews: DiversityReviewItem[];
  ledger: LedgerDecisionEntry[];
  chainValid: boolean;
  onRequestReReview: (id: string) => void;
  onRecordDecision: (review: DiversityReviewItem, verdict: 'approved' | 'revised' | 'blocked') => void;
  onClose: () => void;
}

export const DisagreementLedgerDrawer: React.FC<DrawerProps> = ({
  open,
  reviews,
  ledger,
  chainValid,
  onRequestReReview,
  onRecordDecision,
  onClose,
}) => {
  const [tab, setTab] = useState<'diff' | 'ledger'>('diff');
  const [query, setQuery] = useState('');
  const [wingFilter, setWingFilter] = useState('all');
  const [verdictFilter, setVerdictFilter] = useState('all');

  const filteredLedger = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ledger.filter((entry) => {
      if (wingFilter !== 'all' && entry.wing !== wingFilter) return false;
      if (verdictFilter !== 'all' && entry.verdict !== verdictFilter) return false;
      if (!q) return true;
      return (
        entry.summary.toLowerCase().includes(q) ||
        entry.hash.toLowerCase().includes(q) ||
        entry.authorProvider.toLowerCase().includes(q) ||
        entry.reviewerProvider.toLowerCase().includes(q)
      );
    });
  }, [ledger, query, wingFilter, verdictFilter]);

  if (!open) return null;

  return (
    <div className="m3-backdrop right" onClick={onClose}>
      <aside
        className="m3-drawer right dl-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Disagreement Diff and Decision Ledger"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="m3-drawer-head">
          <div className="m3-head-title">
            <ShieldAlert size={16} color="var(--signal-coral)" aria-hidden={true} />
            <div>
              <h2>Reviews &amp; Decision Ledger</h2>
              <div className="m3-head-sub">Cross-model dissent · Immutable SHA-256 chain</div>
            </div>
          </div>
          <button type="button" className="m3-icon-btn" onClick={onClose} aria-label="Close reviews drawer">
            <X size={16} />
          </button>
        </div>

        <div className="dl-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'diff'}
            className={`dl-tab ${tab === 'diff' ? 'active' : ''}`}
            onClick={() => setTab('diff')}
          >
            Disagreement Diff ({reviews.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'ledger'}
            className={`dl-tab ${tab === 'ledger' ? 'active' : ''}`}
            onClick={() => setTab('ledger')}
          >
            Decision Ledger ({ledger.length})
          </button>
        </div>

        <div className="m3-drawer-body">
          {tab === 'diff' ? (
            <div className="hd-list">
              {reviews.map((rev) => {
                const sameProvider = rev.authorProvider.toLowerCase() === rev.reviewerProvider.toLowerCase();
                return (
                  <article key={rev.id} className="dl-review-card">
                    <div className="hd-card-top">
                      <strong>{rev.title}</strong>
                      <span className={`dl-devil-badge sev-${rev.severity}`}>
                        <ShieldAlert size={11} aria-hidden={true} /> Devil&apos;s Advocate · {rev.severity} ({rev.dissentScore})
                      </span>
                    </div>

                    <div className="dl-compare-grid">
                      <div className="dl-side author">
                        <span className="micro-label">Author · {rev.authorProvider}</span>
                        <p>{rev.authorClaim}</p>
                      </div>
                      <div className="dl-side reviewer">
                        <span className="micro-label">Reviewer · {rev.reviewerProvider}</span>
                        <p>{rev.reviewerCritique}</p>
                      </div>
                    </div>

                    {sameProvider && (
                      <div className="hd-risk-note">
                        Blocked: authorProvider must differ from reviewerProvider for independent review.
                      </div>
                    )}

                    <div className="hd-actions">
                      <button
                        type="button"
                        className="m3-btn-primary"
                        disabled={sameProvider}
                        onClick={() => onRecordDecision(rev, 'revised')}
                      >
                        Record Decision
                      </button>
                      <button type="button" className="m3-btn-secondary" onClick={() => onRequestReReview(rev.id)}>
                        Request Re-Review
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="dl-ledger-pane">
              <div className={`dl-chain-badge ${chainValid ? 'valid' : 'tampered'}`}>
                {chainValid ? <ShieldCheck size={13} aria-hidden={true} /> : <ShieldAlert size={13} aria-hidden={true} />}
                <span>{chainValid ? 'Verified Chain (SHA-256 linked)' : 'Tamper Alert — hash mismatch detected'}</span>
              </div>

              <div className="dl-filters">
                <div className="search-wrap" style={{ flex: 1 }}>
                  <Search size={13} className="search-icon" aria-hidden={true} />
                  <input
                    className="search-input"
                    placeholder="Search decisions, hashes, providers..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
                <select className="select dl-select" aria-label="Filter by wing" value={wingFilter} onChange={(e) => setWingFilter(e.target.value)}>
                  <option value="all">All wings</option>
                  <option value="dev">dev</option>
                  <option value="ops">ops</option>
                  <option value="qa">qa</option>
                  <option value="ceo">ceo</option>
                </select>
                <select className="select dl-select" aria-label="Filter by verdict" value={verdictFilter} onChange={(e) => setVerdictFilter(e.target.value)}>
                  <option value="all">All verdicts</option>
                  <option value="approved">approved</option>
                  <option value="revised">revised</option>
                  <option value="blocked">blocked</option>
                </select>
              </div>

              <div className="hd-list">
                {filteredLedger.map((entry) => (
                  <article key={entry.id} className="dl-ledger-item">
                    <div className="hd-card-top">
                      <span className="hd-route mono">{entry.wing} · {entry.authorProvider} vs {entry.reviewerProvider}</span>
                      <span className={`dl-verdict ${entry.verdict}`}>{entry.verdict}</span>
                    </div>
                    <p className="hd-summary">{entry.summary}</p>
                    <div className="hd-meta mono">
                      hash: {entry.hash} · prev: {entry.prevHash} · {entry.timestamp}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
