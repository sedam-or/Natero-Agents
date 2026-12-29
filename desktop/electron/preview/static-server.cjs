'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const { resolveConfinedPath } = require('./artifact-watcher.cjs');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

let current = null;

function closePreview() {
  current?.close();
  current?.closeAllConnections();
  current = null;
}

/**
 * Shows a page the way a browser would, with its own styles and scripts.
 * Only the folder of that page, only known file types, only this computer.
 */
function openPreview({ workspaceRoot, relPath }) {
  const page = resolveConfinedPath(workspaceRoot, relPath);
  if (!page.ok) return Promise.resolve(page);
  if (!fs.existsSync(page.absPath)) return Promise.resolve({ ok: false, error: 'The file no longer exists.' });
  closePreview();
  const root = path.dirname(page.absPath);
  const server = http.createServer((req, res) => {
    const deny = (code) => res.writeHead(code, { 'Content-Type': 'text/plain' }).end();
    // A website cannot pose as this server by pointing its own name here.
    if (req.headers.host !== `127.0.0.1:${server.address()?.port}`) return deny(403);
    if (req.method !== 'GET' && req.method !== 'HEAD') return deny(405);
    let name;
    try {
      name = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || path.basename(page.absPath);
    } catch {
      return deny(400);
    }
    if (name.split(/[\\/]/).some((part) => part.startsWith('.'))) return deny(404);
    const file = resolveConfinedPath(root, name);
    const type = TYPES[path.extname(name).toLowerCase()];
    if (!file.ok || !type || !TYPES[path.extname(file.absPath).toLowerCase()]) return deny(404);
    fs.readFile(file.absPath, (err, data) => {
      if (err) return deny(404);
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'; connect-src 'self'; form-action 'none'; frame-src 'none'; object-src 'none'" });
      res.end(req.method === 'HEAD' ? undefined : data);
    });
  });
  current = server;
  return new Promise((resolve) => {
    server.once('error', (err) => resolve({ ok: false, error: err.message }));
    server.listen(0, '127.0.0.1', () =>
      resolve({ ok: true, url: `http://127.0.0.1:${server.address().port}/${encodeURIComponent(path.basename(page.absPath))}` })
    );
  });
}

module.exports = { openPreview, closePreview };
