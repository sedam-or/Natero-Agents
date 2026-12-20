'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { getOsProfile } = require('../electron/platform/os-profile.cjs');

test('getOsProfile returns Windows .exe adaptive profile', () => {
  const p = getOsProfile('win32', { ComSpec: 'C:\\Program Files\\PowerShell\\7\\pwsh.exe' });
  assert.equal(p.id, 'win32');
  assert.equal(p.primaryTarget, 'exe');
  assert.equal(p.ptyBackend, 'conpty');
  assert.equal(p.defaultShell, 'pwsh');
  assert.equal(p.primaryFocus, true);
  assert.equal(p.windowFrame, 'native-win32');
  assert.ok(p.targets.some((t) => t.endsWith('.exe')));
});

test('getOsProfile defaults Windows shell to powershell when ComSpec is cmd/empty', () => {
  const p = getOsProfile('win32', {});
  assert.equal(p.defaultShell, 'powershell');
  assert.equal(p.dataDirHint, '%APPDATA%\\natero');
});

test('getOsProfile returns Linux .AppImage adaptive profile', () => {
  const zsh = getOsProfile('linux', { SHELL: '/usr/bin/zsh' });
  assert.equal(zsh.id, 'linux');
  assert.equal(zsh.primaryTarget, 'AppImage');
  assert.equal(zsh.ptyBackend, 'posix-forkpty');
  assert.equal(zsh.defaultShell, 'zsh');
  assert.equal(zsh.terminalPopout, 'Alacritty');
  assert.equal(zsh.primaryFocus, true);

  const fish = getOsProfile('linux', { SHELL: '/usr/bin/fish' });
  assert.equal(fish.defaultShell, 'fish');

  const bash = getOsProfile('linux', {});
  assert.equal(bash.defaultShell, 'bash');
});

test('getOsProfile returns non-primary fallback for other platforms', () => {
  const mac = getOsProfile('darwin', {});
  assert.equal(mac.primaryFocus, false);
  assert.equal(mac.modKey, 'Cmd');
  assert.equal(mac.openProjectShortcut, 'Cmd+O');
});
