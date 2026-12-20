'use strict';

/**
 * M6 (#28): Optional Tailscale IP / MagicDNS Remote Bridge.
 * - Strict RFC 6598 CGNAT (100.64.0.0/10) & *.ts.net MagicDNS validation
 * - Fail-closed WhoIs tailnet identity verification
 * - One-time QR pairing codes -> HMAC-SHA256 step-up write tokens (read-only default)
 * - Sliding-window rate limiting + strict security headers for remote-web PWA
 */

const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { ok, err } = require('../core/result.cjs');

const MAGIC_DNS_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.ts\.net$/i;
const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function isTailscaleIp(ip, { allowLoopback = false } = {}) {
  if (typeof ip !== 'string') return false;
  const trimmed = ip.trim();
  if (allowLoopback && (trimmed === '127.0.0.1' || trimmed === '::1')) return true;
  // Tailscale IPv6 ULA prefix fd7a:115c:a1e0::/48
  if (/^fd7a:115c:a1e0:[0-9a-f:]+$/i.test(trimmed)) return true;
  const m = IPV4_RE.exec(trimmed);
  if (!m) return false;
  const parts = m.slice(1).map((n) => Number(n));
  if (parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  // RFC 6598 Tailscale CGNAT: 100.64.0.0/10 -> 100.64.0.0 - 100.127.255.255
  return parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127;
}

function isMagicDnsHost(host) {
  if (typeof host !== 'string') return false;
  const h = host.trim().toLowerCase();
  if (!h || h.length > 253 || h.includes('..') || h.includes('*')) return false;
  return MAGIC_DNS_RE.test(h);
}

function verifyWhoIsIdentity(whois, allowedLogins = []) {
  if (!whois || typeof whois !== 'object') {
    return err('WHOIS_MISSING', 'Tailscale WhoIs identity is required (fail-closed).');
  }
  const login = String(whois?.UserProfile?.LoginName || whois?.loginName || '').trim().toLowerCase();
  const nodeName = String(whois?.Node?.ComputedName || whois?.nodeName || '').trim();
  if (!login || !login.includes('@')) {
    return err('WHOIS_INVALID_LOGIN', 'Tailscale WhoIs response lacks a valid LoginName.');
  }
  const normalizedAllow = Array.isArray(allowedLogins)
    ? allowedLogins.map((s) => String(s).trim().toLowerCase()).filter(Boolean)
    : [];
  if (normalizedAllow.length > 0 && !normalizedAllow.includes(login)) {
    return err('WHOIS_UNAUTHORIZED', `Tailnet identity "${login}" is not in allowedLogins.`);
  }
  return ok({ login, nodeName: nodeName || 'tailnet-peer' });
}

function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function createBridgeSessionManager({ secret, tokenTtlMs = 15 * 60 * 1000, pairTtlMs = 5 * 60 * 1000 } = {}) {
  const signingKey = secret ? String(secret) : crypto.randomBytes(32).toString('hex');
  const pairCodes = new Map();
  const rateBuckets = new Map();

  function signPayload(data) {
    return crypto.createHmac('sha256', signingKey).update(data).digest('hex');
  }

  function createQrPairing({ magicDnsHost, nowMs = Date.now() }) {
    if (!isMagicDnsHost(magicDnsHost)) {
      return err('INVALID_MAGIC_DNS', 'Pairing host must be a valid *.ts.net MagicDNS hostname.');
    }
    const code = crypto.randomBytes(16).toString('hex');
    const exp = nowMs + pairTtlMs;
    pairCodes.set(code, { host: magicDnsHost.toLowerCase(), exp, used: false });
    const uri = `natero://pair?host=${encodeURIComponent(magicDnsHost.toLowerCase())}&code=${code}&exp=${exp}`;
    return ok({ code, host: magicDnsHost.toLowerCase(), exp, uri });
  }

  function redeemPairingCode({ code, login, scope = 'write', nowMs = Date.now() }) {
    const rec = pairCodes.get(String(code || ''));
    if (!rec) return err('PAIR_NOT_FOUND', 'Pairing code does not exist.');
    if (rec.used) return err('PAIR_REPLAYED', 'Pairing code has already been redeemed.');
    if (nowMs > rec.exp) {
      pairCodes.delete(code);
      return err('PAIR_EXPIRED', 'Pairing code expired; generate a new QR code.');
    }
    rec.used = true;
    const exp = nowMs + tokenTtlMs;
    const nonce = crypto.randomBytes(8).toString('hex');
    const safeLogin = String(login || 'tailnet-user').replace(/[^a-zA-Z0-9@._-]/g, '');
    const body = `${safeLogin}|${scope}|${exp}|${nonce}`;
    const sig = signPayload(body);
    return ok({ token: `${Buffer.from(body, 'utf8').toString('base64url')}.${sig}`, exp, scope, login: safeLogin });
  }

  function verifyStepUpToken(token, { requiredScope = 'write', nowMs = Date.now() } = {}) {
    if (typeof token !== 'string' || !token.includes('.')) {
      return err('TOKEN_MISSING', 'Step-up write token is required for mutating remote actions.');
    }
    const [b64, sig] = token.split('.');
    if (!b64 || !sig) return err('TOKEN_MALFORMED', 'Malformed step-up token.');
    const body = Buffer.from(b64, 'base64url').toString('utf8');
    const expected = signPayload(body);
    if (!safeEqualHex(sig, expected)) {
      return err('TOKEN_INVALID_SIG', 'Invalid step-up token signature.');
    }
    const [login, scope, expStr] = body.split('|');
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || nowMs > exp) {
      return err('TOKEN_EXPIRED', 'Step-up write token expired; re-authenticate with biometric/QR.');
    }
    if (requiredScope === 'write' && scope !== 'write') {
      return err('TOKEN_INSUFFICIENT_SCOPE', 'Read-only token cannot execute write/prompt actions.');
    }
    return ok({ login, scope, exp });
  }

  function checkRateLimit(peerKey, { maxPerMinute = 60, nowMs = Date.now() } = {}) {
    const bucket = rateBuckets.get(peerKey) || [];
    const recent = bucket.filter((ts) => nowMs - ts < 60_000);
    if (recent.length >= maxPerMinute) {
      rateBuckets.set(peerKey, recent);
      return err('RATE_LIMITED', 'Too many remote requests from this peer; retry shortly.');
    }
    recent.push(nowMs);
    rateBuckets.set(peerKey, recent);
    return ok({ remaining: maxPerMinute - recent.length });
  }

  return { createQrPairing, redeemPairingCode, verifyStepUpToken, checkRateLimit };
}

const MIME_BY_EXT = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
});

function startRemoteBridge({
  bindIp = '127.0.0.1',
  port = 0,
  allowLoopback = false,
  magicDnsHost = 'natero-node.tailnet.ts.net',
  staticDir = path.join(__dirname, '..', '..', 'remote-web'),
  sessionManager = createBridgeSessionManager(),
  getStatus = () => ({ ok: true, mode: 'read-only', agents: [] }),
  onCeoPrompt = async () => ok({ queued: true }),
} = {}) {
  if (!isTailscaleIp(bindIp, { allowLoopback })) {
    return Promise.resolve(
      err('UNSAFE_BIND_IP', `Refusing to bind remote bridge to non-Tailscale address "${bindIp}".`)
    );
  }
  if (!isMagicDnsHost(magicDnsHost)) {
    return Promise.resolve(err('INVALID_MAGIC_DNS', `Invalid Tailscale MagicDNS host "${magicDnsHost}".`));
  }

  const resolvedStatic = path.resolve(staticDir);
  const sseClients = new Set();

  function setSecurityHeaders(res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'"
    );
  }

  function sendJson(res, status, payload) {
    setSecurityHeaders(res);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(payload));
  }

  const server = http.createServer((req, res) => {
    const peer = req.socket?.remoteAddress || 'unknown';
    const rl = sessionManager.checkRateLimit(peer);
    if (!rl.ok) return sendJson(res, 429, { ok: false, error: rl.error });

    const reqUrl = new URL(req.url || '/', 'http://localhost');
    const pathname = reqUrl.pathname;

    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, host: magicDnsHost, transport: 'tailscale-bridge' });
    }
    if (req.method === 'GET' && pathname === '/api/status') {
      return sendJson(res, 200, { ok: true, status: getStatus() });
    }
    if (req.method === 'GET' && pathname === '/api/stream') {
      setSecurityHeaders(res);
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      res.write(`event: status\ndata: ${JSON.stringify(getStatus())}\n\n`);
      sseClients.add(res);
      req.on('close', () => sseClients.delete(res));
      return;
    }
    if (req.method === 'POST' && (pathname === '/api/pair/redeem' || pathname === '/api/ceo/prompt')) {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 32 * 1024) req.destroy();
      });
      req.on('end', async () => {
        let parsed;
        try {
          parsed = JSON.parse(body || '{}');
        } catch (parseErr) {
          return sendJson(res, 400, { ok: false, error: { code: 'BAD_JSON', message: parseErr.message } });
        }
        if (pathname === '/api/pair/redeem') {
          const redeemed = sessionManager.redeemPairingCode({
            code: parsed.code,
            login: parsed.login || 'tailnet-member@ts.net',
            scope: parsed.readOnly ? 'read' : 'write',
          });
          return sendJson(res, redeemed.ok ? 200 : 401, redeemed);
        }
        // Gated CEO prompt requires valid step-up write token!
        const authHeader = String(req.headers.authorization || '');
        const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
        const verified = sessionManager.verifyStepUpToken(token, { requiredScope: 'write' });
        if (!verified.ok) return sendJson(res, 403, verified);
        const promptText = String(parsed.prompt || '').trim();
        if (!promptText || promptText.length > 4000) {
          return sendJson(res, 400, err('INVALID_PROMPT', 'Prompt must be 1..4000 characters.'));
        }
        const out = await onCeoPrompt({ prompt: promptText, actor: verified.value.login });
        return sendJson(res, out.ok ? 200 : 400, out);
      });
      return;
    }

    // Serve static remote-web companion assets with strict path-traversal containment
    if (req.method === 'GET') {
      const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const fullPath = path.resolve(resolvedStatic, rel);
      if (!fullPath.startsWith(resolvedStatic + path.sep) && fullPath !== resolvedStatic) {
        return sendJson(res, 403, err('PATH_TRAVERSAL', 'Blocked path traversal attempt.'));
      }
      if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
        return sendJson(res, 404, err('NOT_FOUND', 'Asset not found.'));
      }
      const ext = path.extname(fullPath).toLowerCase();
      setSecurityHeaders(res);
      res.writeHead(200, { 'Content-Type': MIME_BY_EXT[ext] || 'application/octet-stream' });
      fs.createReadStream(fullPath).pipe(res);
      return;
    }

    return sendJson(res, 405, err('METHOD_NOT_ALLOWED', 'Method not allowed.'));
  });

  return new Promise((resolve) => {
    server.once('error', (listenErr) => {
      resolve(err('BRIDGE_LISTEN_ERROR', listenErr.message));
    });
    server.listen(port, bindIp, () => {
      const addr = server.address();
      resolve(
        ok({
          bindIp,
          port: addr.port,
          magicDnsHost,
          broadcast(eventName, payload) {
            const msg = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
            for (const client of sseClients) client.write(msg);
          },
          close() {
            for (const client of sseClients) client.end();
            sseClients.clear();
            return new Promise((done) => server.close(() => done()));
          },
        })
      );
    });
  });
}

module.exports = {
  isTailscaleIp,
  isMagicDnsHost,
  verifyWhoIsIdentity,
  createBridgeSessionManager,
  startRemoteBridge,
};
