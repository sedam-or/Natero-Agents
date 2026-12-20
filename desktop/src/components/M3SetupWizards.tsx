import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Compass, RotateCcw, Search, Sparkles, X } from 'lucide-react';
import {
  BilingualText,
  RecoveryErrorKind,
  SetupStepSpec,
  ThreeStepSetupShell,
} from './ThreeStepSetupShell';

export type JourneyCategory = 'all' | 'core' | 'enterprise' | 'integrations' | 'remote';

export interface JourneySpec {
  id: string;
  num: number;
  category: Exclude<JourneyCategory, 'all'>;
  targetTime: string;
  title: BilingualText;
  summary: BilingualText;
  errorKind: RecoveryErrorKind;
  steps: readonly [SetupStepSpec, SetupStepSpec, SetupStepSpec];
}

function makeJourneySteps(
  s1Title: BilingualText,
  s1Hint: BilingualText,
  s1Presets: [string, string, string?],
  s2Title: BilingualText,
  s2Hint: BilingualText,
  s2Presets: [string, string],
  s3Title: BilingualText,
  s3Hint: BilingualText,
  s3Cta: BilingualText,
  preflightLabel: BilingualText
): readonly [SetupStepSpec, SetupStepSpec, SetupStepSpec] {
  return [
    {
      id: 'preset',
      title: s1Title,
      hint: s1Hint,
      primaryCta: { en: 'Continue', id: 'Lanjut' },
      secondaryCta: { en: 'Preview Recovery', id: 'Cek Pemulihan' },
      presets: [
        { id: 'recommended', label: { en: s1Presets[0], id: s1Presets[0] }, detail: { en: 'Auto-detected safe default', id: 'Default aman otomatis' }, badge: 'Default' },
        { id: 'custom', label: { en: s1Presets[1], id: s1Presets[1] }, detail: { en: s1Presets[2] || 'Optional alternative preset', id: s1Presets[2] || 'Preset alternatif opsional' } },
      ],
      preflight: [
        { label: { en: 'Zero secrets on disk', id: 'Tanpa secret di disk' }, state: 'ready' },
        { label: { en: 'Max 3 steps', id: 'Maks 3 langkah' }, state: 'ready' },
      ],
    },
    {
      id: 'auth',
      title: s2Title,
      hint: s2Hint,
      primaryCta: { en: 'Run Preflight', id: 'Jalankan Cek' },
      secondaryCta: { en: 'Test Fail-Closed', id: 'Uji Fail-Closed' },
      presets: [
        { id: 'broker', label: { en: s2Presets[0], id: s2Presets[0] }, detail: { en: 'Zero-read ephemeral session', id: 'Sesi singkat zero-read' }, badge: 'Safe' },
        { id: 'alt', label: { en: s2Presets[1], id: s2Presets[1] }, detail: { en: 'Read-only default scope', id: 'Cakupan baca saja' } },
      ],
      preflight: [
        { label: preflightLabel, state: 'pending' },
        { label: { en: 'Fail-closed guard', id: 'Guard fail-closed' }, state: 'ready' },
      ],
    },
    {
      id: 'verify',
      title: s3Title,
      hint: s3Hint,
      primaryCta: s3Cta,
      secondaryCta: { en: 'Simulate Error', id: 'Simulasi Error' },
      presets: [
        { id: 'activate', label: { en: 'Activate & Monitor', id: 'Aktifkan & Pantau' }, detail: { en: 'Rollback checkpoint enabled', id: 'Checkpoint rollback aktif' }, badge: 'Verified' },
        { id: 'readonly', label: { en: 'Start Read-Only', id: 'Mulai Baca Saja' }, detail: { en: 'Elevate later via approval', id: 'Naikkan akses nanti' } },
      ],
      preflight: [
        { label: preflightLabel, state: 'ready' },
        { label: { en: 'Rollback ready', id: 'Rollback siap' }, state: 'ready' },
      ],
    },
  ];
}

export const M3_JOURNEYS: JourneySpec[] = [
  {
    id: 'first-run',
    num: 1,
    category: 'core',
    targetTime: '< 45 s',
    title: { en: 'First-Run Onboarding', id: 'Onboarding Pertama' },
    summary: { en: 'Project folder -> Team/CLI preset -> Launch Lead Agent.', id: 'Folder proyek -> Tim/CLI -> Luncurkan Agen Utama.' },
    errorKind: 'corrupt_state',
    steps: makeJourneySteps(
      { en: 'Pick Folder', id: 'Pilih Folder' },
      { en: 'Select a repo folder. Natero never uploads your files or falls back to $HOME.', id: 'Pilih folder repo. Natero tidak mengunggah berkas atau jatuh ke $HOME.' },
      ['Builder Duo (Lead + Dev)', 'Interactive Shell Fallback'],
      { en: 'Choose CLI', id: 'Pilih CLI' },
      { en: 'Turbo Mode pairs with pre-task Git checkpoints and a 500/day cap.', id: 'Mode Turbo dilengkapi checkpoint Git dan batas 500/hari.' },
      ['Auto-detected AI CLI', 'Local bash / PowerShell'],
      { en: 'Launch Lead', id: 'Luncurkan Utama' },
      { en: 'Attaches scoped NATERO_AGENT_TOKEN via env only (never repo files).', id: 'Melampirkan token via env saja (bukan file repo).' },
      { en: 'Launch Lead Agent', id: 'Luncurkan Agen Utama' },
      { en: 'Git checkpoint ready', id: 'Checkpoint Git siap' }
    ),
  },
  {
    id: 'multi-workspace-ceo',
    num: 2,
    category: 'core',
    targetTime: '< 60 s',
    title: { en: 'Multi-Workspace + CEO Copilot', id: 'Multi-Workspace + CEO Copilot' },
    summary: { en: 'Isolated wings under one CEO with HandoffContract ACLs.', id: 'Sayap terisolasi di bawah satu CEO dengan ACL HandoffContract.' },
    errorKind: 'rate_limit_injection',
    steps: makeJourneySteps(
      { en: 'Select Wings', id: 'Pilih Sayap' },
      { en: 'Keep Dev, QA, Growth, and Ops folders disjoint under CEO Copilot.', id: 'Pisahkan folder Dev, QA, Growth, dan Ops di bawah CEO Copilot.' },
      ['General-Purpose (4 Wings)', 'Board of Directors (7 Wings)'],
      { en: 'Verify Isolation', id: 'Cek Isolasi' },
      { en: 'Confirms realpath disjointness and zero symlink overlaps.', id: 'Memastikan realpath terpisah tanpa tumpang tindih symlink.' },
      ['Separate Wing Folders', 'Create Subfolders Automatically'],
      { en: 'Launch CEO', id: 'Luncurkan CEO' },
      { en: 'Enables Anti-Yes-Man review, maxHops 5, and digest-only CEO chat.', id: 'Mengaktifkan review silang, maxHops 5, dan ringkasan CEO.' },
      { en: 'Launch CEO Copilot', id: 'Luncurkan CEO Copilot' },
      { en: 'Paths disjoint', id: 'Path terpisah' }
    ),
  },
  {
    id: 'theme-a11y',
    num: 3,
    category: 'core',
    targetTime: '< 15 s',
    title: { en: 'Brand Theme & Accessibility', id: 'Tema & Aksesibilitas' },
    summary: { en: 'Daylight Ceramic Glass / Carbon Obsidian / Reduced Motion.', id: 'Daylight Ceramic Glass / Carbon Obsidian / Gerak Minim.' },
    errorKind: 'corrupt_state',
    steps: makeJourneySteps(
      { en: 'Pick Theme', id: 'Pilih Tema' },
      { en: 'WCAG 2.1 AA Electric Cobalt, Signal Coral, and Kinetic Cyan tokens.', id: 'Token WCAG 2.1 AA Electric Cobalt, Signal Coral, dan Kinetic Cyan.' },
      ['Daylight Ceramic Glass', 'Carbon Obsidian Dark'],
      { en: 'Comfort Sync', id: 'Sinkron Nyaman' },
      { en: 'Apply prefers-reduced-motion and optional Alacritty TOML color sync.', id: 'Terapkan gerak minim dan sinkron warna Alacritty opsional.' },
      ['Match OS Reduced Motion', 'Sync Alacritty Theme'],
      { en: 'Save Theme', id: 'Simpan Tema' },
      { en: 'Applies cleanly across desktop UI and ANSI light/dark terminals.', id: 'Diterapkan ke UI desktop dan terminal ANSI terang/gelap.' },
      { en: 'Save & Done', id: 'Simpan & Selesai' },
      { en: 'AA contrast >= 4.5:1', id: 'Kontras AA >= 4.5:1' }
    ),
  },
  {
    id: 'k3s-argocd',
    num: 4,
    category: 'enterprise',
    targetTime: '< 5 min',
    title: { en: 'K3s + Argo CD GitOps', id: 'GitOps K3s + Argo CD' },
    summary: { en: 'Optional Enterprise tier with Kyverno, ESO v1, and zero WAN ports.', id: 'Tier Enterprise opsional dengan Kyverno, ESO v1, dan 0 port publik.' },
    errorKind: 'kyverno_deny',
    steps: makeJourneySteps(
      { en: 'Pick Target', id: 'Pilih Target' },
      { en: 'Optional tier. Natero Desktop never requires Kubernetes.', id: 'Tier opsional. Natero Desktop tidak pernah memerlukan Kubernetes.' },
      ['Generate infra/gitops/ Bundle', 'Connect Existing K3s'],
      { en: 'Tailnet Auth', id: 'Auth Tailnet' },
      { en: 'Connect read-only Argo CD RBAC strictly over *.ts.net.', id: 'Hubungkan RBAC Argo CD baca-saja khusus melalui *.ts.net.' },
      ['OpenBao OIDC Token Ref', 'Argo CD Read-Only Token'],
      { en: 'Verify Sync', id: 'Verifikasi Sinkron' },
      { en: 'Checks Argo CD health, Kyverno policies, and 0 public ports.', id: 'Cek kesehatan Argo CD, policy Kyverno, dan 0 port publik.' },
      { en: 'Enable GitOps View', id: 'Aktifkan GitOps' },
      { en: 'Kyverno policy active', id: 'Policy Kyverno aktif' }
    ),
  },
  {
    id: 'secrets-broker',
    num: 5,
    category: 'enterprise',
    targetTime: '< 60 s',
    title: { en: 'Secrets Broker (Zero-Read)', id: 'Broker Secret (Zero-Read)' },
    summary: { en: 'OpenBao, Infisical, 1Password, or Vault via symbolic refs only.', id: 'OpenBao, Infisical, 1Password, atau Vault via referensi simbolik.' },
    errorKind: 'auth_401_403',
    steps: makeJourneySteps(
      { en: 'Pick Broker', id: 'Pilih Broker' },
      { en: 'OpenBao (MPL-2.0) is default open-source. Raw keys are blocked.', id: 'OpenBao (MPL-2.0) default open-source. Kunci mentah diblokir.' },
      ['OpenBao (MPL-2.0)', 'Infisical / 1Password'],
      { en: 'Bind Refs', id: 'Ikat Referensi' },
      { en: 'Enter ${SECRET_REF:...} paths only; values stay redacted.', id: 'Masukkan path ${SECRET_REF:...} saja; nilai tetap disamarkan.' },
      ['Short-Lived OIDC Session', 'OS Keychain Fallback'],
      { en: 'Verify Probe', id: 'Uji Redaksi' },
      { en: 'Checks raw/URL/base64 redaction before enabling broker.', id: 'Cek redaksi raw/URL/base64 sebelum mengaktifkan broker.' },
      { en: 'Activate Broker', id: 'Aktifkan Broker' },
      { en: '0 values displayed', id: '0 nilai ditampilkan' }
    ),
  },
  {
    id: 'observability',
    num: 6,
    category: 'enterprise',
    targetTime: '< 90 s',
    title: { en: 'Observability (OTel + Sentry)', id: 'Observabilitas (OTel + Sentry)' },
    summary: { en: 'BYO OTel Collector, Grafana/Loki, and redacted Sentry triage.', id: 'OTel Collector mandiri, Grafana/Loki, dan triase Sentry.' },
    errorKind: 'auth_401_403',
    steps: makeJourneySteps(
      { en: 'Pick Stack', id: 'Pilih Stack' },
      { en: 'BYO only — Natero sends zero telemetry to Natero servers.', id: 'Mandiri — Natero tidak mengirim telemetri ke server Natero.' },
      ['OTel + Grafana/Loki/Sentry', 'Local Rotating JSONL Only'],
      { en: 'Connect OTLP', id: 'Hubungkan OTLP' },
      { en: 'Binds 4317/4318 endpoint with secret-redaction processor ON.', id: 'Mengikat endpoint 4317/4318 dengan redaksi secret aktif.' },
      ['ClusterIP / Tailnet OTLP', 'Sentry OAuth Read-Only'],
      { en: 'Canary Check', id: 'Cek Canary' },
      { en: 'Sends fake secret marker and confirms [REDACTED] arrival.', id: 'Mengirim marker secret palsu dan memastikan [REDACTED].' },
      { en: 'Enable Observability', id: 'Aktifkan' },
      { en: 'Canary scrubbed', id: 'Canary tersamar' }
    ),
  },
  {
    id: 'issue-trackers',
    num: 7,
    category: 'integrations',
    targetTime: '< 60 s',
    title: { en: 'Jira / Linear / GitHub Issues', id: 'Jira / Linear / GitHub Issues' },
    summary: { en: 'Read-only ticket sync with untrusted-data envelope protection.', id: 'Sinkron tiket baca-saja dengan proteksi data tak tepercaya.' },
    errorKind: 'rate_limit_injection',
    steps: makeJourneySteps(
      { en: 'Pick Tracker', id: 'Pilih Tracker' },
      { en: 'Ticket descriptions are always wrapped as untrusted data.', id: 'Deskripsi tiket selalu dibungkus sebagai data tak tepercaya.' },
      ['Jira Cloud / Linear', 'GitHub / GitLab / Forgejo'],
      { en: 'Auth & Scope', id: 'Auth & Cakupan' },
      { en: 'Read-only default; closing tickets always needs human approval.', id: 'Default baca-saja; menutup tiket selalu perlu persetujuan.' },
      ['OAuth 2.0 PKCE (Read-Only)', 'Broker PAT Reference'],
      { en: 'Verify Loop', id: 'Cek Loop' },
      { en: 'Scans sample tickets for prompt injection before enabling.', id: 'Memindai contoh tiket dari prompt injection sebelum aktif.' },
      { en: 'Enable Ticket Loop', id: 'Aktifkan Loop' },
      { en: 'Injection scan clean', id: 'Pindai injeksi bersih' }
    ),
  },
  {
    id: 'qa-browser',
    num: 8,
    category: 'integrations',
    targetTime: '< 90 s',
    title: { en: 'QA Test Mgmt & Browser QA', id: 'QA Test Mgmt & Browser QA' },
    summary: { en: 'TestRail/Xray/Qase + isolated Playwright + Loophole Auditor.', id: 'TestRail/Xray/Qase + Playwright terisolasi + Auditor.' },
    errorKind: 'rate_limit_injection',
    steps: makeJourneySteps(
      { en: 'Pick QA Suite', id: 'Pilih Paket QA' },
      { en: 'Pairs pinned @playwright/mcp (--isolated) with opposing Auditor.', id: 'Memasangkan @playwright/mcp terisolasi dengan Auditor.' },
      ['Closed-Loop QA Preset', 'Repo Tests Only (Offline)'],
      { en: 'Target URL', id: 'URL Target' },
      { en: 'Allowlist localhost or staging only (blocks file:// & 169.254.*).', id: 'Izinkan localhost atau staging saja (blokir file:// & IMDS).' },
      ['http://127.0.0.1 Preview', 'Staging HTTPS Allowlist'],
      { en: 'Run Smoke', id: 'Uji Smoke' },
      { en: 'Confirms redacted Allure trace and opposing model family.', id: 'Memastikan trace Allure teredaksi dan model auditor berbeda.' },
      { en: 'Enable QA Loop', id: 'Aktifkan QA' },
      { en: 'Trace redacted', id: 'Trace teredaksi' }
    ),
  },
  {
    id: 'figma-mcp',
    num: 9,
    category: 'integrations',
    targetTime: '< 60 s',
    title: { en: 'Figma MCP Token Sync', id: 'Sinkron Token Figma MCP' },
    summary: { en: 'Variables <-> brand/design-tokens.json + WCAG AA gate.', id: 'Variables <-> brand/design-tokens.json + cek WCAG AA.' },
    errorKind: 'auth_401_403',
    steps: makeJourneySteps(
      { en: 'Link File', id: 'Tautkan File' },
      { en: 'Official https://mcp.figma.com/mcp endpoint; files stay read-only.', id: 'Endpoint resmi https://mcp.figma.com/mcp; file tetap baca-saja.' },
      ['Official Figma MCP', 'Read-Only Frame Spec'],
      { en: 'OAuth PKCE', id: 'OAuth PKCE' },
      { en: 'Minimal read scopes stored ephemerally via Secret Broker.', id: 'Cakupan baca minimal disimpan sementara lewat Broker.' },
      ['files:read + variables:read', 'Code Connect Preview'],
      { en: 'AA Diff Check', id: 'Cek Diff AA' },
      { en: 'Blocks any token pair below WCAG 2.1 AA (4.5:1).', id: 'Menolak pasangan token di bawah WCAG 2.1 AA (4.5:1).' },
      { en: 'Enable Figma Sync', id: 'Aktifkan Figma' },
      { en: 'WCAG AA 100% pass', id: 'WCAG AA lulus 100%' }
    ),
  },
  {
    id: 'penpot',
    num: 10,
    category: 'integrations',
    targetTime: '< 90 s',
    title: { en: 'Penpot Self-Hosted Sync', id: 'Sinkron Penpot Mandiri' },
    summary: { en: 'Open-source DTCG token sync with strict TLS & loopback WS.', id: 'Sinkron token DTCG open-source dengan TLS ketat & WS lokal.' },
    errorKind: 'auth_401_403',
    steps: makeJourneySteps(
      { en: 'Server URL', id: 'URL Server' },
      { en: 'Connect HTTPS tailnet Penpot or 127.0.0.1:9001 offline.', id: 'Hubungkan Penpot HTTPS tailnet atau 127.0.0.1:9001 lokal.' },
      ['https://penpot.*.ts.net', 'http://127.0.0.1:9001'],
      { en: 'Token Ref', id: 'Ref Token' },
      { en: 'Broker-managed token; plugin WS stays strictly loopback.', id: 'Token di broker; WebSocket plugin hanya loopback.' },
      ['Broker Access Token', 'Localhost Plugin Only'],
      { en: 'DTCG Import', id: 'Impor DTCG' },
      { en: 'Validates JSON schema and AA contrast before updating tokens.', id: 'Validasi skema JSON dan kontras AA sebelum update.' },
      { en: 'Enable Penpot Sync', id: 'Aktifkan Penpot' },
      { en: 'TLS + schema valid', id: 'TLS + skema valid' }
    ),
  },
  {
    id: 'docs-comms',
    num: 11,
    category: 'integrations',
    targetTime: '< 60 s',
    title: { en: 'Docs & Comms (Draft-Only)', id: 'Dokumen & Komunikasi' },
    summary: { en: 'Notion, Obsidian (no symlinks), Slack, Discord, Telegram, Email.', id: 'Notion, Obsidian (anti-symlink), Slack, Discord, Telegram, Email.' },
    errorKind: 'rate_limit_injection',
    steps: makeJourneySteps(
      { en: 'Pick Tool', id: 'Pilih Tool' },
      { en: 'Safe default: allowlisted read + draft-only write (no auto-send).', id: 'Default aman: baca daftar izin + draf saja (tanpa kirim otomatis).' },
      ['Obsidian Vault (Local)', 'Notion / Slack / Discord'],
      { en: 'Allowlist', id: 'Daftar Izin' },
      { en: 'Blocks .obsidian/**, symlinks, @everyone, and private DMs.', id: 'Blokir .obsidian/**, symlink, @everyone, dan DM pribadi.' },
      ['Selected Subfolder / Channel', 'Broker Bot Token'],
      { en: 'Verify Draft', id: 'Uji Draf' },
      { en: 'Confirms read cap (<= 2 MiB) and draft-only guard active.', id: 'Memastikan batas baca (<= 2 MiB) dan guard draf aktif.' },
      { en: 'Activate Connector', id: 'Aktifkan' },
      { en: 'Draft-only enforced', id: 'Mode draf aktif' }
    ),
  },
  {
    id: 'tailscale-android',
    num: 12,
    category: 'remote',
    targetTime: '< 90 s',
    title: { en: 'Tailscale + Android Companion', id: 'Tailscale + Android Companion' },
    summary: { en: 'Private *.ts.net bridge, Funnel-OFF check, 120s QR & Biometric.', id: 'Jembatan *.ts.net privat, cek Funnel-OFF, QR 120d & Biometrik.' },
    errorKind: 'funnel_off',
    steps: makeJourneySteps(
      { en: 'Tailnet Check', id: 'Cek Tailnet' },
      { en: 'Strictly optional VPS/remote mode. Zero public ports opened.', id: 'Mode VPS/remote opsional. Nol port publik dibuka.' },
      ['Tailscale Serve (*.ts.net)', 'Read-Only Demo Mode'],
      { en: 'Pair QR (120s)', id: 'Pairing QR (120d)' },
      { en: 'Single-use QR defaults paired phone to Viewer role.', id: 'QR sekali pakai memberi peran Viewer secara default.' },
      ['Generate 120s QR Code', 'Copy One-Time Code'],
      { en: 'Biometric Lock', id: 'Kunci Biometrik' },
      { en: 'Requires fingerprint/face for approvals & writes on Android.', id: 'Wajib sidik jari/wajah untuk persetujuan di Android.' },
      { en: 'Finish Pairing', id: 'Selesai Pairing' },
      { en: 'Funnel OFF verified', id: 'Funnel MATI terverifikasi' }
    ),
  },
  {
    id: 'cli-failover',
    num: 13,
    category: 'remote',
    targetTime: '< 45 s',
    title: { en: 'CLI Account Quota Failover', id: 'Failover Kuota Akun CLI' },
    summary: { en: 'Isolated 0700 profile pools with 429 cooldown handoff.', id: 'Pool profil 0700 terisolasi dengan perpindahan cooldown 429.' },
    errorKind: 'rate_limit_injection',
    steps: makeJourneySteps(
      { en: 'Create Pool', id: 'Buat Pool' },
      { en: 'Each profile uses its own 0700 folder; never overwrites ~/.claude.', id: 'Tiap profil memakai folder 0700 sendiri tanpa menimpa global.' },
      ['Work + Personal Profiles', 'Single Default Profile'],
      { en: 'Set Order', id: 'Atur Urutan' },
      { en: 'Switch on 429 while preserving Anti-Yes-Man model diversity.', id: 'Pindah saat 429 sambil menjaga keragaman model.' },
      ['Priority 1 -> 2 Cooldown 15m', 'Ask Before Family Change'],
      { en: 'Verify 0700', id: 'Cek 0700' },
      { en: 'Blocks launch if folder permissions become group/world readable.', id: 'Blokir peluncuran jika izin folder terlalu terbuka.' },
      { en: 'Activate Pool', id: 'Aktifkan Pool' },
      { en: 'Permissions 0700 locked', id: 'Izin 0700 terkunci' }
    ),
  },
];

interface Props {
  open: boolean;
  initialJourneyId?: string | null;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

export const M3SetupWizards: React.FC<Props> = ({ open, initialJourneyId, onClose, onNotify }) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<JourneyCategory>('all');
  const [activeId, setActiveId] = useState<string | null>(initialJourneyId || null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setActiveId(initialJourneyId || null);
  }, [initialJourneyId, open]);

  useEffect(() => {
    if (!open || activeId) return;
    closeRef.current?.focus();
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open, activeId, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return M3_JOURNEYS.filter((j) => {
      if (category !== 'all' && j.category !== category) return false;
      if (!q) return true;
      return (
        j.title.en.toLowerCase().includes(q) ||
        j.title.id.toLowerCase().includes(q) ||
        j.summary.en.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  if (!open) return null;

  const activeJourney = activeId ? M3_JOURNEYS.find((j) => j.id === activeId) || null : null;

  if (activeJourney) {
    return (
      <ThreeStepSetupShell
        title={activeJourney.title}
        subtitle={activeJourney.summary}
        steps={activeJourney.steps}
        defaultErrorKind={activeJourney.errorKind}
        onNotify={onNotify}
        onClose={() => setActiveId(null)}
        onComplete={(presets, lang) => {
          onNotify?.(
            lang === 'en'
              ? `Configured "${activeJourney.title.en}" (${presets.join(', ')})`
              : `Konfigurasi "${activeJourney.title.id}" selesai (${presets.join(', ')})`
          );
          setActiveId(null);
        }}
      />
    );
  }

  return (
    <div className="tsw-backdrop" onClick={onClose}>
      <div
        className="tsw-shell catalog"
        role="dialog"
        aria-modal="true"
        aria-label="3-Step Setup Catalog"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="tsw-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Compass size={18} color="var(--accent)" aria-hidden={true} />
            <div>
              <h2>3-Step Setup Journeys</h2>
              <p className="tsw-subtitle">All 13 workflows capped at 3 steps · EN/ID · Fail-closed recovery</p>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="m3-icon-btn"
            onClick={onClose}
            aria-label="Close setup catalog"
          >
            <X size={16} />
          </button>
        </header>

        <div className="tsw-catalog-toolbar">
          <div className="search-wrap" style={{ flex: 1, minWidth: 200 }}>
            <Search size={13} className="search-icon" aria-hidden={true} />
            <input
              className="search-input"
              placeholder="Search 13 setup journeys..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="chip-wrap">
            {(['all', 'core', 'enterprise', 'integrations', 'remote'] as JourneyCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                className={`cap-chip ${category === cat ? 'active' : ''}`}
                onClick={() => setCategory(cat)}
              >
                {cat === 'all' ? 'All (13)' : cat}
              </button>
            ))}
          </div>
        </div>

        <div className="tsw-body">
          {filtered.length === 0 ? (
            <div className="empty-state">
              <p>No setup journeys match &ldquo;{query}&rdquo;.</p>
              <button
                type="button"
                className="m3-btn-primary"
                onClick={() => {
                  setQuery('');
                  setCategory('all');
                }}
              >
                <RotateCcw size={14} aria-hidden={true} /> Show All 13 Journeys
              </button>
            </div>
          ) : (
            <div className="tsw-catalog-grid">
              {filtered.map((j) => (
                <button
                  key={j.id}
                  type="button"
                  className="tsw-journey-card"
                  onClick={() => setActiveId(j.id)}
                >
                  <div className="tsw-preset-top">
                    <span className="tsw-journey-num tabular">#{j.num}</span>
                    <span className="tsw-badge">{j.targetTime}</span>
                  </div>
                  <strong>{j.title.en}</strong>
                  <span className="tsw-journey-summary">{j.summary.en}</span>
                  <span className="tsw-journey-cta">
                    <Sparkles size={11} aria-hidden={true} /> 3 steps
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
