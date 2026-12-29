'use strict';

/**
 * Hands single files to Natero's own window, so large videos and PDFs stream instead of being
 * copied through the app. Only this computer, only files that were opened, each behind a random key.
 */
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');

const TYPES = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif',
  mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
  mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', flac: 'audio/flac',
};
const MAX_OPEN = 64;
const open = new Map();
let starting = null;

function handle(req, res, port) {
  const deny = (code) => res.writeHead(code).end();
  if (req.headers.host !== `127.0.0.1:${port}`) return deny(403);
  if (req.method !== 'GET' && req.method !== 'HEAD') return deny(405);
  const entry = open.get(String(req.url).split(/[/?]/)[1]);
  if (!entry) return deny(404);
  const headers = {
    'Content-Type': entry.type,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
    // Natero's window has no web address of its own, so it reads as a foreign page. The key protects the file.
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
    ...(entry.csp ? { 'Content-Security-Policy': entry.csp } : {}),
  };
  if (entry.body) {
    res.writeHead(200, { ...headers, 'Content-Length': entry.body.length });
    return void res.end(req.method === 'HEAD' ? undefined : entry.body);
  }
  fs.stat(entry.file, (err, st) => {
    if (err || !st.isFile()) return deny(404);
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    let from = 0;
    let to = st.size - 1;
    if (range && (range[1] || range[2])) {
      from = range[1] ? Number(range[1]) : Math.max(0, st.size - Number(range[2]));
      to = range[1] && range[2] ? Math.min(Number(range[2]), st.size - 1) : st.size - 1;
      if (from > to || from >= st.size) return res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }).end();
      headers['Content-Range'] = `bytes ${from}-${to}/${st.size}`;
    }
    res.writeHead(headers['Content-Range'] ? 206 : 200, { ...headers, 'Content-Length': to - from + 1 });
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(entry.file, { start: from, end: to });
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  });
}

function start() {
  starting ||= new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => handle(req, res, server.address()?.port));
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.unref();
      resolve(server);
    });
  });
  return starting;
}

async function share(entry, name) {
  const server = await start();
  const key = crypto.randomBytes(18).toString('base64url');
  open.set(key, entry);
  while (open.size > MAX_OPEN) open.delete(open.keys().next().value);
  return `http://127.0.0.1:${server.address().port}/${key}/${encodeURIComponent(name)}`;
}

async function shareFile(file) {
  const type = TYPES[path.extname(file).slice(1).toLowerCase()];
  if (!type) return { ok: false, error: 'This file type has no preview.' };
  return { ok: true, url: await share({ file, type }, path.basename(file)) };
}

/** A page Natero wrote itself. It may not run scripts or load anything. */
async function sharePage(html, name = 'page.html') {
  return share({ body: Buffer.from(html), type: 'text/html; charset=utf-8', csp: "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; sandbox allow-popups allow-popups-to-escape-sandbox" }, name);
}

async function closeMedia() {
  open.clear();
  const server = await starting;
  starting = null;
  server?.close();
  server?.closeAllConnections();
}

module.exports = { shareFile, sharePage, closeMedia };
