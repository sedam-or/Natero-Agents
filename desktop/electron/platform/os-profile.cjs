'use strict';

/**
 * OS-adaptive runtime profile for Natero's focused desktop targets:
 * Linux (.AppImage) and Windows (.exe — NSIS Installer & Portable).
 */

function getOsProfile(platform = process.platform, env = process.env) {
  const safePlatform = typeof platform === 'string' ? platform : 'linux';
  const safeEnv = env && typeof env === 'object' ? env : {};

  if (safePlatform === 'win32') {
    const comspec = typeof safeEnv.ComSpec === 'string' && safeEnv.ComSpec.trim()
      ? safeEnv.ComSpec.trim()
      : 'powershell.exe';
    return {
      id: 'win32',
      label: 'Windows',
      primaryTarget: 'exe',
      targets: ['Natero.Setup.<version>.exe', 'Natero.<version>.exe'],
      ptyBackend: 'conpty',
      defaultShell: /pwsh/i.test(comspec) ? 'pwsh' : 'powershell',
      shellHint: 'PowerShell / ConPTY / WSL2',
      terminalPopout: 'Windows Terminal',
      openProjectShortcut: 'Ctrl+O',
      modKey: 'Ctrl',
      windowFrame: 'native-win32',
      dataDirHint: '%APPDATA%\\natero',
      installGuide: 'Run Natero.Setup.<version>.exe (per-user install, no admin required) or open portable Natero.<version>.exe.',
      uninstallGuide: 'Settings -> Apps -> Installed apps -> Natero -> Uninstall.',
      fontFamily: '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif',
      monoFamily: '"Cascadia Mono", Consolas, monospace',
      primaryFocus: true,
    };
  }

  if (safePlatform === 'linux') {
    const shellEnv = typeof safeEnv.SHELL === 'string' ? safeEnv.SHELL.trim() : '';
    const defaultShell = shellEnv.includes('zsh') ? 'zsh' : shellEnv.includes('fish') ? 'fish' : 'bash';
    return {
      id: 'linux',
      label: 'Linux',
      primaryTarget: 'AppImage',
      targets: ['Natero-<version>-x86_64.AppImage'],
      ptyBackend: 'posix-forkpty',
      defaultShell,
      shellHint: 'POSIX PTY / Alacritty Pop-Out',
      terminalPopout: 'Alacritty',
      openProjectShortcut: 'Ctrl+O',
      modKey: 'Ctrl',
      windowFrame: 'clean-linux',
      dataDirHint: '~/.local/share/natero',
      installGuide: 'chmod +x Natero-<version>-x86_64.AppImage && ./Natero-<version>-x86_64.AppImage',
      uninstallGuide: 'Delete the .AppImage file and ~/.local/share/applications/*Natero*.desktop.',
      fontFamily: 'system-ui, -apple-system, "Inter", "Noto Sans", sans-serif',
      monoFamily: '"JetBrains Mono", "Fira Code", ui-monospace, monospace',
      primaryFocus: true,
    };
  }

  return {
    id: safePlatform,
    label: safePlatform === 'darwin' ? 'macOS' : safePlatform,
    primaryTarget: 'source',
    targets: [],
    ptyBackend: 'posix-forkpty',
    defaultShell: 'zsh',
    shellHint: 'POSIX PTY',
    terminalPopout: 'Terminal',
    openProjectShortcut: safePlatform === 'darwin' ? 'Cmd+O' : 'Ctrl+O',
    modKey: safePlatform === 'darwin' ? 'Cmd' : 'Ctrl',
    windowFrame: safePlatform === 'darwin' ? 'hidden-inset' : 'default',
    dataDirHint: safePlatform === 'darwin' ? '~/Library/Application Support/Natero' : '~/.config/natero',
    installGuide: 'Focused binary releases target Linux (.AppImage) and Windows (.exe); run from source on other OSes.',
    uninstallGuide: 'Remove the local checkout directory and app data folder.',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    monoFamily: 'ui-monospace, Menlo, monospace',
    primaryFocus: false,
  };
}

module.exports = {
  getOsProfile,
};
