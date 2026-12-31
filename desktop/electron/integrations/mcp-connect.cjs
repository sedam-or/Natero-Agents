'use strict';

/**
 * Opens connections for the gateway: local servers over stdio, remote ones over HTTP.
 * Sign-in uses the official MCP client. Only a click in the app may open the browser, so an
 * agent can never start a sign-in, and tokens stay in the operating system's encrypted store.
 */

const crypto = require('crypto');
const dns = require('dns');
const http = require('http');
const https = require('https');
const { Readable } = require('stream');
const fs = require('fs');
const net = require('net');
const path = require('path');
const { validateSafeToolUrl } = require('./tool-hub.cjs');

const SIGN_IN_PORT = 47831;
const SIGN_IN_TIMEOUT_MS = 5 * 60_000;

function isPrivateAddress(address) {
  const ip = String(address).toLowerCase().replace(/^::ffff:/, '');
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
  }
  return ip === '::' || ip === '::1' || /^(fc|fd|fe[89ab]|ff)/.test(ip);
}

/** Every address is checked, including the ones a server names during sign-in. */
/**
 * Like fetch, but connects only to the addresses that were already checked (R-92). A name that answers
 * differently a moment later cannot send the request somewhere else.
 */
function pinnedFetch(input, init, addresses) {
  const url = new URL(String(input?.url || input));
  const request = new Request(url, init);
  return request.arrayBuffer().then((buffer) => new Promise((resolve, reject) => {
    const headers = { ...Object.fromEntries(request.headers), 'accept-encoding': 'identity' };
    const body = Buffer.from(buffer);
    if (body.length) headers['content-length'] = String(body.length);
    const lookup = (_host, options, done) => (options.all ? done(null, addresses) : done(null, addresses[0].address, addresses[0].family));
    const req = (url.protocol === 'https:' ? https : http).request(url, { method: request.method, headers, lookup, signal: init?.signal || undefined }, (res) => {
      const empty = request.method === 'HEAD' || [101, 204, 205, 304].includes(res.statusCode);
      if (empty) res.resume();
      const answer = new Headers();
      for (let i = 0; i < res.rawHeaders.length; i += 2) answer.append(res.rawHeaders[i], res.rawHeaders[i + 1]);
      resolve(new Response(empty ? null : Readable.toWeb(res), { status: res.statusCode, statusText: res.statusMessage, headers: answer }));
    });
    req.on('error', (err) => reject(Object.assign(new TypeError(`fetch failed: ${err.message}`), { cause: err })));
    req.end(body.length ? body : undefined);
  }));
}

function createGuardedFetch({ allowLocalhost = false, fetchFn = null, lookup = dns.promises.lookup } = {}) {
  return async (input, init) => {
    const url = String(input?.url || input);
    const check = validateSafeToolUrl(url, { allowLocalhostExplicit: allowLocalhost });
    if (!check.ok) throw new Error(check.error);
    const host = new URL(url).hostname.replace(/^\[|\]$/g, '');
    const local = host === 'localhost' || host === '127.0.0.1' || host === '::1';
    let found = null;
    if (!local && !net.isIP(host)) {
      found = await lookup(host, { all: true });
      if (found.some((f) => isPrivateAddress(f.address))) throw new Error(`On this network ${host} points to a private network address. A DNS filter may be blocking it. Natero did not connect.`);
    }
    for (let left = 2; ; left -= 1) {
      try {
        if (fetchFn) return await fetchFn(input, init);
        // ponytail: a redirect is not followed, so it cannot lead past the check. Follow and re-check if a server needs it.
        return found ? await pinnedFetch(input, init, found) : await fetch(input, { ...init, redirect: 'error' });
      } catch (err) {
        // Only when no connection was made, so nothing can have been sent twice.
        const code = err?.cause?.code;
        if (left === 0 || init?.signal?.aborted || (code !== 'UND_ERR_CONNECT_TIMEOUT' && code !== 'EAI_AGAIN')) throw err;
      }
    }
  };
}

/** Encrypted values, one file. Without a real keyring nothing is written; the value lives until Natero closes. */
function createSecretStore({ file, safeStorage }) {
  const memory = new Map();
  const canEncrypt = () => {
    try {
      return safeStorage.isEncryptionAvailable() && safeStorage.getSelectedStorageBackend?.() !== 'basic_text';
    } catch {
      return false;
    }
  };
  const read = () => {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      return {};
    }
  };
  const write = (all) => {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(all), { mode: 0o600 });
    fs.renameSync(tmp, file);
  };
  return {
    persistent: canEncrypt,
    get(key) {
      if (memory.has(key)) return memory.get(key);
      const raw = canEncrypt() ? read()[key] : null;
      if (!raw) return null;
      try {
        return JSON.parse(safeStorage.decryptString(Buffer.from(raw, 'base64')));
      } catch {
        return null;
      }
    },
    set(key, value) {
      if (!canEncrypt()) return void memory.set(key, value);
      write({ ...read(), [key]: safeStorage.encryptString(JSON.stringify(value)).toString('base64') });
    },
    delete(prefix) {
      for (const k of memory.keys()) if (k.startsWith(prefix)) memory.delete(k);
      const all = read();
      const kept = Object.fromEntries(Object.entries(all).filter(([k]) => !k.startsWith(prefix)));
      if (Object.keys(kept).length !== Object.keys(all).length) write(kept);
    },
  };
}

/** Providers with a fixed list of clients refuse at registration. The way around is their own list. */
function explain(tool, err) {
  const message = String(err?.message || err);
  return /dynamic client registration|invalid_client_metadata/i.test(message)
    ? `${tool.name} accepts only clients it knows, and Natero is not one of them. Choose Codex or Claude Code as the way in, or fill in the ID of your own app.`
    : message;
}

class SignInNeeded extends Error {
  constructor(name) {
    super(`${name} needs a sign-in from the user.`);
    this.name = 'UnauthorizedError';
  }
}

function createOAuthProvider({ tool, store, onRedirect = null, redirectUrl = `http://127.0.0.1:${SIGN_IN_PORT}/callback` }) {
  const base = `oauth:${tool.id}:${crypto.createHash('sha256').update(String(tool.baseUrl)).digest('hex').slice(0, 16)}:`;
  let verifier = '';
  const state = crypto.randomBytes(24).toString('base64url');
  return {
    expectedState: state,
    storePrefix: base,
    get redirectUrl() {
      return redirectUrl;
    },
    get clientMetadata() {
      return {
        client_name: 'Natero',
        client_uri: 'https://natero.web.id',
        redirect_uris: [redirectUrl],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
      };
    },
    state: () => state,
    clientInformation: () => {
      const known = tool.oauthClientId ? { client_id: tool.oauthClientId } : store.get(`${base}client`) || undefined;
      // Registering Natero with a provider is part of signing in, so it also waits for the user's click.
      if (!known && !onRedirect) throw new SignInNeeded(tool.name);
      return known;
    },
    saveClientInformation: (info) => store.set(`${base}client`, info),
    tokens: () => store.get(`${base}tokens`) || undefined,
    saveTokens: (tokens) => store.set(`${base}tokens`, tokens),
    redirectToAuthorization: (url) => {
      if (!onRedirect) throw new SignInNeeded(tool.name);
      return onRedirect(url);
    },
    saveCodeVerifier: (v) => {
      verifier = v;
    },
    codeVerifier: () => verifier,
    invalidateCredentials: (scope) => {
      if (scope === 'all' || scope === 'tokens') store.delete(`${base}tokens`);
      if (scope === 'all' || scope === 'client') store.delete(`${base}client`);
    },
  };
}

/** ${NAME} in a catalogue entry is filled from the user's own settings, then the environment. */
function resolveServerEnv(template = {}, { settings = {}, secret = '', secretEnv = '', env = process.env } = {}) {
  const out = {};
  const missing = [];
  for (const [key, raw] of Object.entries(template)) {
    const value = String(raw).replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_m, name) => settings[name] || (name === secretEnv ? secret : '') || env[name] || '');
    if (value) out[key] = value;
    else missing.push(key);
  }
  if (secretEnv && secret && !out[secretEnv]) out[secretEnv] = secret;
  return { env: out, missing };
}

function createConnector({ store, resolveSecret, openExternal, version = '0.0.0', sdk } = {}) {
  const load = () => sdk || { ...require('@modelcontextprotocol/client'), ...require('@modelcontextprotocol/client/stdio') };

  function newClient() {
    const { Client } = load();
    return new Client({ name: 'natero', version }, { capabilities: {} });
  }

  async function transportFor(tool, cwd, authProvider) {
    const { StdioClientTransport, StreamableHTTPClientTransport, getDefaultEnvironment } = load();
    const secret = tool.secretRef ? await resolveSecret(tool.secretRef) : '';
    if (tool.secretRef && !secret) throw new Error(`The secret ${tool.secretRef} is empty or cannot be read.`);
    if (tool.transport === 'stdio') {
      if (!tool.command) throw new Error('No start command is set.');
      const { env, missing } = resolveServerEnv(tool.env, { settings: tool.settings, secret, secretEnv: tool.secretEnv });
      if (missing.length) throw new Error(`Still empty: ${missing.join(', ')}.`);
      const transport = new StdioClientTransport({ command: tool.command, args: tool.args || [], env: { ...getDefaultEnvironment(), ...env }, cwd, stderr: 'pipe' });
      let tail = '';
      transport.stderr?.on('data', (d) => {
        tail = (tail + d).slice(-600);
      });
      transport.lastWords = () => tail.trim().split('\n').slice(-3).join(' ');
      return transport;
    }
    const check = validateSafeToolUrl(tool.baseUrl, { allowLocalhostExplicit: tool.allowLocalhostExplicit });
    if (!check.ok || !check.url) throw new Error(check.error || 'No address is set.');
    return new StreamableHTTPClientTransport(new URL(check.url), {
      fetch: createGuardedFetch({ allowLocalhost: tool.allowLocalhostExplicit }),
      redirectPolicy: 'same-origin',
      ...(secret
        ? { requestInit: { headers: { Authorization: `Bearer ${secret}` } } }
        : { authProvider: authProvider || createOAuthProvider({ tool, store }) }),
    });
  }

  async function open(tool, cwd, { timeoutMs = 45_000, authProvider } = {}) {
    const client = newClient();
    const transport = await transportFor(tool, cwd, authProvider);
    try {
      await client.connect(transport, { timeout: timeoutMs });
    } catch (err) {
      await transport.close?.().catch(() => {});
      const words = transport.lastWords?.();
      if (words && err && !/unauthorized/i.test(err.name || '')) err.message = `${err.message} (${words})`;
      err.transport = transport;
      throw err;
    }
    return { client, transport };
  }

  /** Started by a click. Opens the provider's page and waits for the answer on this computer only. */
  async function signIn(tool, cwd) {
    let settle;
    const answer = new Promise((resolve, reject) => {
      settle = { resolve, reject };
    });
    answer.catch(() => {});
    let expected = '';
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname !== '/callback') return res.writeHead(404).end();
      const good = url.searchParams.get('state') === expected && (url.searchParams.get('code') || url.searchParams.get('error'));
      res.writeHead(good ? 200 : 400, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" });
      res.end(`<!doctype html><meta charset="utf-8"><title>Natero</title><body style="font:18px system-ui;padding:3rem"><p>${good ? 'Selesai. Anda bisa menutup halaman ini dan kembali ke Natero.<br>Done. You can close this page and return to Natero.' : 'This sign-in answer does not belong to Natero.'}</p>`);
      if (good) settle.resolve(url.searchParams);
    });
    const listen = (port) =>
      new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, '127.0.0.1', () => resolve(server.address().port));
      });
    let port;
    try {
      port = await listen(SIGN_IN_PORT);
    } catch {
      port = await listen(0);
    }
    const timer = setTimeout(() => settle.reject(new Error('The sign-in was not finished in five minutes.')), SIGN_IN_TIMEOUT_MS);
    const provider = createOAuthProvider({ tool, store, redirectUrl: `http://127.0.0.1:${port}/callback`, onRedirect: (url) => openExternal(String(url)) });
    expected = provider.expectedState;
    // An old registration may carry another return address.
    if (!tool.oauthClientId) provider.invalidateCredentials('client');
    provider.invalidateCredentials('tokens');
    try {
      const first = await open(tool, cwd, { authProvider: provider });
      await first.client.close();
      return { ok: true, signedIn: false };
    } catch (err) {
      if (err?.name !== 'UnauthorizedError') return { ok: false, error: explain(tool, err) };
      try {
        await err.transport.finishAuth(await answer);
        const second = await open(tool, cwd, { authProvider: provider });
        await second.client.close();
        return { ok: true, signedIn: true };
      } catch (late) {
        return { ok: false, error: late?.message || String(late) };
      }
    } finally {
      clearTimeout(timer);
      server.close();
      server.closeAllConnections();
    }
  }

  function signOut(tool) {
    store.delete(createOAuthProvider({ tool, store }).storePrefix);
  }

  return { open, signIn, signOut };
}

module.exports = { pinnedFetch, createConnector, createSecretStore, createOAuthProvider, createGuardedFetch, resolveServerEnv, isPrivateAddress };
