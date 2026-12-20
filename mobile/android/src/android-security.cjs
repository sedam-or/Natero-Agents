'use strict';

/**
 * M6 (#40, #41): Android Companion Security & UX Policy Module.
 * - Strict *.ts.net HTTPS allowlist (blocks cleartext HTTP & non-tailnet domains)
 * - Android Keystore vault alias & BiometricPrompt step-up policy gate
 * - Built-in read-only Demo Mode, Tailscale status helper & QR pairing URI parser
 */

const TS_HOST_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.ts\.net$/i;

function validateTailnetTlsUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch (e) {
    return { ok: false, error: { code: 'URL_INVALID', message: e.message } };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: { code: 'TLS_REQUIRED', message: 'Android companion enforces HTTPS only (cleartext blocked).' } };
  }
  if (!TS_HOST_RE.test(parsed.hostname)) {
    return { ok: false, error: { code: 'HOST_NOT_TAILNET', message: `Host "${parsed.hostname}" is outside strict *.ts.net allowlist.` } };
  }
  return { ok: true, value: { origin: parsed.origin, hostname: parsed.hostname.toLowerCase() } };
}

function parsePairingQrUri(rawUri, nowMs = Date.now()) {
  let parsed;
  try {
    parsed = new URL(String(rawUri || '').trim());
  } catch (e) {
    return { ok: false, error: { code: 'QR_INVALID', message: e.message } };
  }
  if (parsed.protocol !== 'natero:' || parsed.hostname !== 'pair') {
    return { ok: false, error: { code: 'QR_SCHEME_MISMATCH', message: 'Expected natero://pair?... QR URI.' } };
  }
  const host = String(parsed.searchParams.get('host') || '').toLowerCase();
  const code = String(parsed.searchParams.get('code') || '');
  const exp = Number(parsed.searchParams.get('exp') || 0);
  if (!TS_HOST_RE.test(host)) {
    return { ok: false, error: { code: 'QR_HOST_BLOCKED', message: 'QR pairing host must match *.ts.net.' } };
  }
  if (!/^[a-f0-9]{16,128}$/i.test(code)) {
    return { ok: false, error: { code: 'QR_CODE_INVALID', message: 'QR pairing code must be a hex token.' } };
  }
  if (!Number.isFinite(exp) || exp <= nowMs) {
    return { ok: false, error: { code: 'QR_EXPIRED', message: 'QR pairing code has expired.' } };
  }
  return { ok: true, value: { host, code, exp, tlsOrigin: `https://${host}` } };
}

function evaluateBiometricStepUp({ keystoreBacked = false, biometricPassed = false, action = 'write' } = {}) {
  if (action === 'read') {
    return { ok: true, value: { allowed: true, mode: 'read-only' } };
  }
  if (!keystoreBacked) {
    return { ok: false, error: { code: 'KEYSTORE_REQUIRED', message: 'Step-up token must be stored in Android Keystore hardware vault.' } };
  }
  if (!biometricPassed) {
    return { ok: false, error: { code: 'BIOMETRIC_REQUIRED', message: 'BiometricPrompt verification is required for mutating remote commands.' } };
  }
  return { ok: true, value: { allowed: true, mode: 'step-up-write' } };
}

function resolveTailscaleHelperState({ tailscaleInstalled = false, vpnActive = false, demoMode = true } = {}) {
  if (vpnActive) {
    return { state: 'connected', canConnectLive: true, hint: 'Tailscale VPN active — ready to pair with *.ts.net node.' };
  }
  if (!tailscaleInstalled) {
    return { state: demoMode ? 'demo-readonly' : 'missing-tailscale', canConnectLive: false, hint: 'Install Tailscale or explore offline in built-in Read-Only Demo Mode.' };
  }
  return { state: 'vpn-disconnected', canConnectLive: false, hint: 'Enable Tailscale VPN toggle to reach your private Natero host.' };
}

module.exports = {
  validateTailnetTlsUrl,
  parsePairingQrUri,
  evaluateBiometricStepUp,
  resolveTailscaleHelperState,
};
