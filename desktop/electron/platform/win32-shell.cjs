'use strict';

const path = require('path');

/**
 * Deep module encapsulating Windows 11 desktop conventions, shell resolution,
 * Fluent 2 window options, WSL2 discovery, and external terminal popout logic.
 */

const MIN_WIN_WIDTH = 960;
const MIN_WIN_HEIGHT = 640;
const DEFAULT_WIN_WIDTH = 1460;
const DEFAULT_WIN_HEIGHT = 920;

const WIN32_JOB_OBJECT_SPEC = Object.freeze({
  limitFlag: 'JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE',
  creationFlag: 'PROC_THREAD_ATTRIBUTE_JOB_LIST',
  minWindowsBuild: 18309, // Windows 10 1809+ required for ConPTY
  guarantees: [
    'All child CLI and conhost.exe processes terminate when last job handle closes',
    'Applies even after forced TerminateProcess / Task Manager kill',
    'Requires no administrator elevation (asInvoker)',
  ],
});

/**
 * Resolve default interactive shell executable for the active OS.
 * Never returns /bin/bash on win32.
 */
function resolveDefaultShell({
  platform = process.platform,
  env = process.env,
  resolveBinary = () => null,
} = {}) {
  const safeEnv = env && typeof env === 'object' ? env : {};
  if (platform === 'win32') {
    const candidates = [
      { id: 'pwsh', bin: 'pwsh.exe', args: ['-NoLogo'] },
      { id: 'powershell', bin: 'powershell.exe', args: ['-NoLogo', '-NoProfile'] },
      { id: 'wsl', bin: 'wsl.exe', args: [] },
      { id: 'cmd', bin: 'cmd.exe', args: [] },
    ];
    for (const c of candidates) {
      const hit = resolveBinary(c.bin);
      if (hit) {
        return { id: c.id, bin: hit, args: c.args.slice(), fallback: false };
      }
    }
    const comspec = typeof safeEnv.ComSpec === 'string' && safeEnv.ComSpec.trim()
      ? safeEnv.ComSpec.trim()
      : 'powershell.exe';
    const isCmd = /cmd\.exe$/i.test(comspec);
    return {
      id: isCmd ? 'cmd' : /pwsh/i.test(comspec) ? 'pwsh' : 'powershell',
      bin: comspec,
      args: isCmd ? [] : ['-NoLogo', '-NoProfile'],
      fallback: true,
    };
  }

  const shellEnv = typeof safeEnv.SHELL === 'string' && safeEnv.SHELL.trim() ? safeEnv.SHELL.trim() : '';
  if (shellEnv) {
    return { id: path.basename(shellEnv) || 'bash', bin: shellEnv, args: ['-l'], fallback: false };
  }
  const bashHit = resolveBinary('bash');
  return { id: 'bash', bin: bashHit || '/bin/bash', args: ['-l'], fallback: !bashHit };
}

/**
 * Clamp persisted or default window dimensions inside the active display workArea.
 */
function clampWindowBounds({ workArea, savedBounds } = {}) {
  const wa = workArea && typeof workArea === 'object' ? workArea : {};
  const waW = Math.max(MIN_WIN_WIDTH, Math.round(Number(wa.width) || DEFAULT_WIN_WIDTH));
  const waH = Math.max(MIN_WIN_HEIGHT, Math.round(Number(wa.height) || DEFAULT_WIN_HEIGHT));
  const waX = Number.isFinite(Number(wa.x)) ? Math.round(Number(wa.x)) : 0;
  const waY = Number.isFinite(Number(wa.y)) ? Math.round(Number(wa.y)) : 0;

  const sb = savedBounds && typeof savedBounds === 'object' ? savedBounds : {};
  const reqW = Math.round(Number(sb.width) || DEFAULT_WIN_WIDTH);
  const reqH = Math.round(Number(sb.height) || DEFAULT_WIN_HEIGHT);

  const width = Math.max(Math.min(MIN_WIN_WIDTH, waW), Math.min(reqW, waW));
  const height = Math.max(Math.min(MIN_WIN_HEIGHT, waH), Math.min(reqH, waH));

  let x;
  let y;
  if (Number.isFinite(Number(sb.x)) && Number.isFinite(Number(sb.y))) {
    x = Math.max(waX, Math.min(Math.round(Number(sb.x)), waX + waW - width));
    y = Math.max(waY, Math.min(Math.round(Number(sb.y)), waY + waH - height));
  } else {
    x = waX + Math.round((waW - width) / 2);
    y = waY + Math.round((waH - height) / 2);
  }

  return { width, height, x, y, isMaximized: Boolean(sb.isMaximized) };
}

/**
 * Build BrowserWindow options tuned for Windows 11 Mica + titleBarOverlay
 * or clean Linux Glass chrome without startup color flashes.
 */
function buildPlatformWindowOptions({
  platform = process.platform,
  isDark = false,
  workArea,
  savedBounds,
  iconPngPath,
  iconIcoPath,
} = {}) {
  const bounds = clampWindowBounds({ workArea, savedBounds });
  const bg = isDark ? '#070d1d' : '#eef4ff';
  const base = {
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    minWidth: MIN_WIN_WIDTH,
    minHeight: MIN_WIN_HEIGHT,
    backgroundColor: bg,
    title: 'Natero',
    icon: platform === 'win32' && iconIcoPath ? iconIcoPath : iconPngPath,
    show: true,
    _isMaximized: bounds.isMaximized,
  };

  if (platform === 'win32') {
    return {
      ...base,
      titleBarStyle: 'hidden',
      backgroundMaterial: 'mica',
      titleBarOverlay: buildTitleBarOverlay(isDark),
    };
  }

  return base;
}

function buildTitleBarOverlay(isDark) {
  return {
    color: '#00000000',
    symbolColor: isDark ? '#f8fafc' : '#0f172a',
    height: 36,
  };
}

/**
 * Honest backend label for UI chips so Windows never displays "bash" when running PowerShell/ConPTY.
 */
function formatBackendBadge({ platform = process.platform, provider = 'shell', cmdBin = '' } = {}) {
  const p = String(provider || 'shell').toLowerCase();
  if (p !== 'shell') return p;
  const bin = String(cmdBin || '').toLowerCase();
  if (bin.includes('pwsh')) return 'pwsh';
  if (bin.includes('powershell')) return 'powershell';
  if (bin.includes('wsl')) return 'wsl';
  if (bin.includes('cmd.exe') || bin === 'cmd') return 'cmd';
  if (platform === 'win32') return 'powershell';
  if (bin.includes('zsh')) return 'zsh';
  if (bin.includes('fish')) return 'fish';
  return 'bash';
}

/**
 * Resolve OS-native external terminal popout command (Windows Terminal -> pwsh -> powershell on win32).
 */
function buildExternalTerminalPopout({
  platform = process.platform,
  cwd = '',
  title = 'Natero',
  resolveBinary = () => null,
} = {}) {
  const safeCwd = String(cwd || '').trim();
  const safeTitle = String(title || 'Natero').slice(0, 64);

  if (platform === 'win32') {
    const wt = resolveBinary('wt.exe') || resolveBinary('wt');
    if (wt) {
      const args = ['new-tab', '--title', safeTitle];
      if (safeCwd) args.push('-d', safeCwd);
      return { kind: 'windows-terminal', bin: wt, args };
    }
    const pwsh = resolveBinary('pwsh.exe') || resolveBinary('pwsh');
    if (pwsh) {
      const args = ['-NoLogo', '-NoExit'];
      if (safeCwd) args.push('-WorkingDirectory', safeCwd);
      return { kind: 'pwsh', bin: pwsh, args };
    }
    const ps = resolveBinary('powershell.exe') || 'powershell.exe';
    return { kind: 'powershell', bin: ps, args: ['-NoLogo', '-NoExit'] };
  }

  const alacritty = resolveBinary('alacritty');
  if (alacritty) {
    const args = safeCwd ? ['--working-directory', safeCwd] : [];
    return { kind: 'alacritty', bin: alacritty, args };
  }

  return null;
}

/**
 * Parse `wsl.exe -l -q` output (handles UTF-16LE NUL bytes and BOM safely).
 */
function parseWslDistros(rawOutput) {
  if (!rawOutput) return [];
  const text = Buffer.isBuffer(rawOutput)
    ? (rawOutput.includes(0) ? rawOutput.toString('utf16le') : rawOutput.toString('utf8'))
    : String(rawOutput);
  return text
    .replace(/\uFEFF/g, '')
    .replace(/\0/g, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && line.length <= 64 && /^[A-Za-z0-9._ -]+$/.test(line));
}

function getWindowsInstallQuickstarts() {
  return [
    { id: 'claude', label: 'Claude Code', command: 'npm install -g @anthropic-ai/claude-code' },
    { id: 'codex', label: 'Codex CLI', command: 'npm install -g @openai/codex' },
    { id: 'gemini', label: 'Gemini CLI', command: 'npm install -g @google/gemini-cli' },
    { id: 'pwsh', label: 'PowerShell 7', command: 'winget install --id Microsoft.PowerShell --source winget' },
    { id: 'wt', label: 'Windows Terminal', command: 'winget install --id Microsoft.WindowsTerminal --source winget' },
    { id: 'wsl', label: 'WSL2 (Ubuntu)', command: 'wsl --install -d Ubuntu' },
  ];
}

module.exports = {
  MIN_WIN_WIDTH,
  MIN_WIN_HEIGHT,
  DEFAULT_WIN_WIDTH,
  DEFAULT_WIN_HEIGHT,
  WIN32_JOB_OBJECT_SPEC,
  resolveDefaultShell,
  clampWindowBounds,
  buildPlatformWindowOptions,
  buildTitleBarOverlay,
  formatBackendBadge,
  buildExternalTerminalPopout,
  parseWslDistros,
  getWindowsInstallQuickstarts,
};
