'use strict';

const { execFile } = require('child_process');
const { getSecretBrokerSpec } = require('./secret-broker.cjs');

const DEFAULT_TIMEOUT_MS = 10000;
const MAX_OUTPUT_BYTES = 1024 * 1024; // 1 MiB cap

function runExecFile(bin, args, { env, timeoutMs = DEFAULT_TIMEOUT_MS, execFileFn = execFile } = {}) {
  return new Promise((resolve, reject) => {
    execFileFn(
      bin,
      args,
      {
        env,
        timeout: timeoutMs,
        maxBuffer: MAX_OUTPUT_BYTES,
        windowsHide: true,
        shell: false,
      },
      (err, stdout) => {
        if (err) {
          // Never include stdout in error messages to prevent secret leakage
          reject(new Error(`${bin} exited with error: ${err.code || err.message}`));
          return;
        }
        resolve(String(stdout || ''));
      }
    );
  });
}

function parseKeyValueOrJson(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return {};
  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed;
    }
    throw new Error('Expected JSON object secret map');
  }
  const out = {};
  for (const line of trimmed.split(/\r?\n/)) {
    const idx = line.indexOf('=');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      out[key] = val;
    }
  }
  return out;
}

function assertSafeArg(val, name) {
  const s = String(val || '').trim();
  if (!s || s.includes('\0') || s.startsWith('-')) {
    throw new Error(`Invalid ${name} parameter`);
  }
  return s;
}

/**
 * Create parameterized (shell: false) zero-read broker adapters for all 8 enterprise secret managers.
 */
function createBrokerAdapters({ execFileFn = execFile, env = process.env, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const run = (bin, args) => runExecFile(bin, args, { env, timeoutMs, execFileFn });

  return {
    infisical: {
      async fetch(req = {}) {
        const args = ['export', '--format=json'];
        if (req.env) args.push(`--env=${assertSafeArg(req.env, 'env')}`);
        if (req.path) args.push(`--path=${assertSafeArg(req.path, 'path')}`);
        const raw = await run(getSecretBrokerSpec('infisical').cli, args);
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const map = {};
          for (const item of parsed) {
            if (item && item.key && typeof item.value === 'string') map[item.key] = item.value;
          }
          return map;
        }
        return parseKeyValueOrJson(raw);
      },
    },
    doppler: {
      async fetch(req = {}) {
        const args = ['secrets', 'download', '--no-file', '--format=json'];
        if (req.project) args.push('--project', assertSafeArg(req.project, 'project'));
        if (req.config) args.push('--config', assertSafeArg(req.config, 'config'));
        return parseKeyValueOrJson(await run(getSecretBrokerSpec('doppler').cli, args));
      },
    },
    '1password': {
      async fetch(req = {}) {
        const ref = assertSafeArg(req.reference, 'reference');
        if (!ref.startsWith('op://')) throw new Error('1Password reference must start with op://');
        const value = (await run(getSecretBrokerSpec('1password').cli, ['read', ref])).trim();
        const key = assertSafeArg(req.envKey || 'OP_SECRET', 'envKey');
        return { [key]: value };
      },
    },
    'aws-secrets-manager': {
      async fetch(req = {}) {
        const secretId = assertSafeArg(req.secretId, 'secretId');
        const args = ['secretsmanager', 'get-secret-value', '--secret-id', secretId, '--query', 'SecretString', '--output', 'text'];
        if (req.region) args.push('--region', assertSafeArg(req.region, 'region'));
        const raw = await run(getSecretBrokerSpec('aws-secrets-manager').cli, args);
        return parseKeyValueOrJson(raw);
      },
    },
    'hashicorp-vault': {
      async fetch(req = {}) {
        const secretPath = assertSafeArg(req.path, 'path');
        const raw = await run(getSecretBrokerSpec('hashicorp-vault').cli, ['kv', 'get', '-format=json', secretPath]);
        const parsed = JSON.parse(raw);
        const data = (parsed && parsed.data && parsed.data.data) || (parsed && parsed.data) || {};
        return data;
      },
    },
    'bitwarden-secrets': {
      async fetch(req = {}) {
        const args = ['secret', 'list', '--output', 'json'];
        if (req.projectId) args.push(assertSafeArg(req.projectId, 'projectId'));
        const parsed = JSON.parse(await run(getSecretBrokerSpec('bitwarden-secrets').cli, args));
        const map = {};
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item && item.key && typeof item.value === 'string') map[item.key] = item.value;
          }
        }
        return map;
      },
    },
    openbao: {
      async fetch(req = {}) {
        const secretPath = assertSafeArg(req.path, 'path');
        const raw = await run(getSecretBrokerSpec('openbao').cli, ['kv', 'get', '-format=json', secretPath]);
        const parsed = JSON.parse(raw);
        return (parsed && parsed.data && parsed.data.data) || (parsed && parsed.data) || {};
      },
    },
    akeyless: {
      async fetch(req = {}) {
        const name = assertSafeArg(req.name, 'name');
        const raw = await run(getSecretBrokerSpec('akeyless').cli, ['get-secret-value', '--name', name, '--json']);
        return parseKeyValueOrJson(raw);
      },
    },
  };
}

module.exports = {
  createBrokerAdapters,
  parseKeyValueOrJson,
};
