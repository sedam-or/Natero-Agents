'use strict';

/**
 * Turns an HTML page from the project into a PNG, a print PDF or an MP4, on this computer.
 *
 * For a video every frame is set by time: CSS and Web Animations are moved to that moment, and a
 * page may also define window.renderFrame(seconds). The result is the same on every computer and
 * does not depend on its speed. FFmpeg makes the file; it is used when installed, not shipped.
 */

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { pathToFileURL, fileURLToPath } = require('url');
const { resolveConfinedPath } = require('../preview/artifact-watcher.cjs');

const MAX_SIDE = 4096;
const MAX_SECONDS = 90;

function validate(workspaceRoot, input) {
  const fail = (error) => ({ ok: false, error });
  const page = resolveConfinedPath(workspaceRoot, String(input.path || ''));
  if (!page.ok) return fail(page.error);
  if (!/\.html?$/i.test(page.absPath) || !fs.existsSync(page.absPath)) return fail('Give the path of an HTML file in this project.');
  const out = resolveConfinedPath(workspaceRoot, String(input.out || ''));
  if (!out.ok) return fail(out.error);
  const format = path.extname(out.absPath).slice(1).toLowerCase();
  if (!['png', 'jpg', 'pdf', 'mp4'].includes(format)) return fail('The output has to end in .png, .jpg, .pdf or .mp4.');
  const width = Math.round(Number(input.width) || 1080);
  const height = Math.round(Number(input.height) || 1080);
  if (width < 16 || height < 16 || width > MAX_SIDE || height > MAX_SIDE) return fail(`Width and height are between 16 and ${MAX_SIDE}.`);
  if (format === 'mp4' && (width % 2 || height % 2)) return fail('A video needs an even width and height.');
  const seconds = Number(input.seconds) || 0;
  if (format === 'mp4' && !(seconds > 0 && seconds <= MAX_SECONDS)) return fail(`Give the length in seconds, at most ${MAX_SECONDS}.`);
  let audio = null;
  if (input.audio) {
    audio = resolveConfinedPath(workspaceRoot, String(input.audio));
    if (!audio.ok || !fs.existsSync(audio.absPath)) return fail('The sound file was not found in this project.');
  }
  return {
    ok: true, format, width, height, seconds,
    page: page.absPath,
    out: out.absPath,
    outRel: out.relPath,
    audio: audio?.absPath || null,
    fps: Math.min(60, Math.max(10, Math.round(Number(input.fps) || 30))),
    paper: input.paper_mm && Number(input.paper_mm.width) > 0 && Number(input.paper_mm.height) > 0 ? { width: Number(input.paper_mm.width) / 25.4, height: Number(input.paper_mm.height) / 25.4 } : null,
  };
}

const PREPARE = `(async () => {
  await document.fonts.ready;
  await Promise.all([...document.images].map((i) => i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; })));
  const missing = [...document.images].filter((i) => !i.naturalWidth).map((i) => i.getAttribute('src'));
  const e = document.documentElement;
  return { missing, tooWide: e.scrollWidth > innerWidth, tooHigh: e.scrollHeight > innerHeight };
})()`;

const frameScript = (t) => `(async () => {
  document.getAnimations().forEach((a) => { a.pause(); a.currentTime = ${t * 1000}; });
  document.querySelectorAll('video').forEach((v) => { v.pause(); });
  if (typeof window.renderFrame === 'function') await window.renderFrame(${t});
  await new Promise((r) => requestAnimationFrame(() => r()));
})()`;

function createPageRenderer({ BrowserWindow, session, findFfmpeg }) {
  let busy = Promise.resolve();
  let count = 0;

  async function render(workspaceRoot, input) {
    const job = validate(workspaceRoot, input);
    if (!job.ok) return job;
    const ffmpeg = job.format === 'mp4' ? findFfmpeg() : null;
    if (job.format === 'mp4' && !ffmpeg) return { ok: false, error: 'FFmpeg is needed for a video and is not installed. PNG and PDF work without it.' };

    const own = session.fromPartition(`page-render-${process.pid}-${(count += 1)}`, { cache: false });
    const root = fs.realpathSync(workspaceRoot);
    const blocked = [];
    // The page is made by an agent: it sees files of this project and nothing on the internet.
    own.webRequest.onBeforeRequest((details, done) => {
      let allowed = /^(data|blob|devtools):/.test(details.url);
      if (details.url.startsWith('file:')) {
        try {
          const real = fs.realpathSync(fileURLToPath(details.url.split(/[?#]/)[0]));
          const inside = path.relative(root, real);
          // Hidden files hold secrets and history, and a picture could carry them out.
          allowed = inside !== '' && !inside.startsWith('..') && !path.isAbsolute(inside) && (inside.startsWith(path.join('.natero', 'files') + path.sep) || !inside.split(path.sep).some((p) => p.startsWith('.'))) && !/\.(pem|key|p12|pfx)$/i.test(inside);
        } catch {
          allowed = false;
        }
      }
      if (!allowed) blocked.push(details.url.slice(0, 120));
      done({ cancel: !allowed });
    });
    own.setPermissionRequestHandler((_wc, _permission, answer) => answer(false));
    const win = new BrowserWindow({ show: false, width: job.width, height: job.height, webPreferences: { session: own, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false,
      // A hidden window draws no frames; an off-screen one does.
      offscreen: true } });
    const wc = win.webContents;
    wc.setFrameRate(60);
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    wc.on('will-navigate', (e) => e.preventDefault());
    let late = null;
    const limit = setTimeout(() => {
      late = 'It took too long. Use a shorter video or a simpler page.';
      win.destroy();
    }, 60_000 + job.seconds * job.fps * 700);
    try {
      await wc.loadURL(pathToFileURL(job.page).href);
      wc.debugger.attach('1.3');
      const cdp = (method, params) => wc.debugger.sendCommand(method, params);
      await cdp('Emulation.setDeviceMetricsOverride', { width: job.width, height: job.height, deviceScaleFactor: 1, mobile: false });
      const state = await wc.executeJavaScript(PREPARE);
      fs.mkdirSync(path.dirname(job.out), { recursive: true });
      const shot = async (format) => Buffer.from((await cdp('Page.captureScreenshot', { format, ...(format === 'jpeg' ? { quality: 95 } : {}), captureBeyondViewport: false })).data, 'base64');

      if (job.format === 'pdf') {
        const size = job.paper || { width: job.width / 96, height: job.height / 96 };
        fs.writeFileSync(job.out, await wc.printToPDF({ pageSize: size, printBackground: true, margins: { top: 0, bottom: 0, left: 0, right: 0 }, preferCSSPageSize: !job.paper, generateTaggedPDF: true }));
      } else if (job.format === 'mp4') {
        await video(job, ffmpeg, wc, shot);
      } else {
        if (Number(input.at) > 0) await wc.executeJavaScript(frameScript(Number(input.at)));
        fs.writeFileSync(job.out, await shot(job.format === 'jpg' ? 'jpeg' : 'png'));
      }
      const warnings = [
        state.missing.length ? `Pictures that did not load: ${state.missing.join(', ')}` : '',
        blocked.length ? `Blocked, because only project files may be used: ${[...new Set(blocked)].slice(0, 5).join(', ')}` : '',
        state.tooHigh || state.tooWide ? `The content is larger than ${job.width} x ${job.height}, so part of it is cut off.` : '',
      ].filter(Boolean);
      return { ok: true, path: job.outRel, bytes: fs.statSync(job.out).size, width: job.width, height: job.height, ...(job.format === 'mp4' ? { seconds: job.seconds, fps: job.fps } : {}), warnings };
    } catch (err) {
      return { ok: false, error: `The page could not be rendered: ${late || err.message}` };
    } finally {
      clearTimeout(limit);
      if (!win.isDestroyed()) win.destroy();
    }
  }

  async function video(job, ffmpeg, wc, shot) {
    const args = ['-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(job.fps), '-i', 'pipe:0'];
    if (job.audio) args.push('-i', job.audio);
    args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart');
    if (job.audio) args.push('-c:a', 'aac', '-b:a', '192k', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11,apad', '-ar', '48000');
    args.push('-t', String(job.seconds), job.out);
    const proc = spawn(ffmpeg, args, { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
    let tail = '';
    proc.stderr.on('data', (d) => {
      tail = (tail + d).slice(-400);
    });
    const ended = new Promise((resolve, reject) => {
      proc.on('error', reject);
      proc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(tail.trim() || `FFmpeg stopped with ${code}`))));
    });
    ended.catch(() => {});
    proc.stdin.on('error', () => {});
    try {
      const frames = Math.round(job.seconds * job.fps);
      for (let i = 0; i < frames && proc.exitCode === null; i += 1) {
        await wc.executeJavaScript(frameScript(i / job.fps));
        const image = await shot('jpeg');
        if (!proc.stdin.write(image)) await Promise.race([new Promise((r) => proc.stdin.once('drain', r)), ended]);
      }
      proc.stdin.end();
      await ended;
    } catch (err) {
      proc.kill();
      throw err;
    }
  }

  // One at a time, so a long video does not slow down the agents' other work.
  return (workspaceRoot, input) => {
    const next = busy.then(() => render(workspaceRoot, input));
    busy = next.catch(() => {});
    return next;
  };
}

module.exports = { createPageRenderer, validate };
