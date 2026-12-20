'use strict';

const { ok, err } = require('../core/result.cjs');

const RDS_HOST_RE = /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.rds\.amazonaws\.com$/i;
const CLOUD_SQL_CONN_RE = /^[a-z][a-z0-9-]{4,62}:[a-z0-9-]+:[a-z0-9-]+$/i;
const ALLOWED_DB_ENGINES = new Set(['postgres', 'mysql', 'sqlite']);

/**
 * Validate bastionless private database connector config (AWS RDS IAM or GCP Cloud SQL).
 * Never stores plaintext passwords or disables TLS certificate verification.
 */
function validatePrivateDbTarget(config = {}) {
  if (!config || typeof config !== 'object') {
    return err('VALIDATION_ERROR', 'Database config must be an object.');
  }
  const engine = String(config.engine || '').trim().toLowerCase();
  if (!ALLOWED_DB_ENGINES.has(engine)) {
    return err('UNSUPPORTED_ENGINE', `Unsupported DB engine "${engine}" (allowed: postgres, mysql, sqlite).`);
  }
  const mode = String(config.mode || 'direct').trim().toLowerCase();

  if (mode === 'aws-rds-iam') {
    const host = String(config.host || '').trim();
    const region = String(config.region || '').trim();
    if (!RDS_HOST_RE.test(host)) {
      return err('INVALID_RDS_HOST', 'AWS RDS IAM host must match *.rds.amazonaws.com.');
    }
    if (!/^[a-z]{2}-[a-z]+-\d$/.test(region)) {
      return err('INVALID_AWS_REGION', 'AWS region format is invalid.');
    }
    return ok({
      engine,
      mode,
      host,
      port: Number(config.port) || (engine === 'mysql' ? 3306 : 5432),
      region,
      tlsMode: 'verify-full',
      readOnly: config.readOnly !== false,
    });
  }

  if (mode === 'gcp-cloud-sql') {
    const instance = String(config.instanceConnectionName || '').trim();
    if (!CLOUD_SQL_CONN_RE.test(instance)) {
      return err('INVALID_CLOUD_SQL_INSTANCE', 'Cloud SQL connection name must match project:region:instance.');
    }
    return ok({
      engine,
      mode,
      instanceConnectionName: instance,
      privateIp: true,
      tlsMode: 'verify-full',
      readOnly: config.readOnly !== false,
    });
  }

  if (mode === 'direct') {
    if (engine === 'sqlite') {
      const file = String(config.filePath || '').trim();
      if (!file || file.includes('\0')) {
        return err('INVALID_SQLITE_PATH', 'SQLite filePath must be a non-empty path without null bytes.');
      }
      return ok({ engine, mode, filePath: file, readOnly: config.readOnly !== false });
    }
    const host = String(config.host || '').trim();
    if (!host || host.includes('\0') || /[\s/\\]/.test(host)) {
      return err('INVALID_DB_HOST', 'Database host is invalid.');
    }
    return ok({
      engine,
      mode,
      host,
      port: Number(config.port) || (engine === 'mysql' ? 3306 : 5432),
      tlsMode: config.tlsMode === 'disable' ? 'require' : (config.tlsMode || 'verify-full'),
      readOnly: config.readOnly !== false,
    });
  }

  return err('UNSUPPORTED_DB_MODE', `Unsupported DB connector mode "${mode}".`);
}

module.exports = {
  validatePrivateDbTarget,
};
