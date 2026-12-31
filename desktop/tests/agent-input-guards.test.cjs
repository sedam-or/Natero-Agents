'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { sanitizeMermaidDiagram } = require('../electron/m4/review-ops.cjs');
const { buildSafeGitWorktreeCommand } = require('../electron/m3/fleet-ops.cjs');

test('a diagram from an agent is drawn only if it is a known kind without scripts or links', () => {
  const good = sanitizeMermaidDiagram('%% note\nflowchart LR\n  A --> B');
  assert.equal(good.value.diagramType, 'flowchart');
  assert.equal(good.value.securityLevel, 'strict');
  for (const bad of ['flowchart LR\n  click A href "https://x"', 'graph TD\n  A["<script>x</script>"]', '%%{init: {"securityLevel": "loose"}}%%\ngraph TD']) {
    assert.equal(sanitizeMermaidDiagram(bad).error.code, 'UNSAFE_MERMAID', bad);
  }
  assert.equal(sanitizeMermaidDiagram('pie title x').error.code, 'UNSUPPORTED_MERMAID_TYPE');
  assert.equal(sanitizeMermaidDiagram('').ok, false);
});

test('a branch or folder name cannot smuggle a command or an option into git', () => {
  const base = { repoPath: '/r', worktreePath: '/r/.worktrees/T1', branchName: 'natero/T1' };
  const good = buildSafeGitWorktreeCommand(base);
  assert.equal(good.value.shell, false);
  assert.deepEqual(good.value.args, ['-C', path.resolve('/r'), 'worktree', 'add', '-b', 'natero/T1', path.resolve('/r/.worktrees/T1'), 'HEAD']);
  const code = (patch) => buildSafeGitWorktreeCommand({ ...base, ...patch }).error.code;
  assert.equal(code({ branchName: 'a;rm -rf /' }), 'UNSAFE_ARGUMENT');
  assert.equal(code({ worktreePath: '/x/$(id)' }), 'UNSAFE_ARGUMENT');
  assert.equal(code({ branchName: '--force' }), 'INVALID_BRANCH');
  assert.equal(code({ baseRef: 'a..b' }), 'INVALID_REF');
  assert.equal(code({ worktreePath: '/r' }), 'INVALID_WORKTREE_PATH');
  for (const missing of ['repoPath', 'worktreePath', 'branchName']) assert.equal(buildSafeGitWorktreeCommand({ ...base, [missing]: '' }).ok, false, missing);
});

test('preview reads only files inside the project, and says why when it cannot', async (t) => {
  const fs = require('node:fs');
  const os = require('node:os');
  const { execFileSync } = require('node:child_process');
  const preview = require('../electron/preview/artifact-watcher.cjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-preview-'));
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-outside-'));
  t.after(() => [root, outside].forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000020000000308060000', 'hex');
  fs.mkdirSync(path.join(root, 'design'));
  fs.writeFileSync(path.join(root, 'design', 'logo.png'), png);
  fs.writeFileSync(path.join(root, 'icon.svg'), '<svg onload="x()"><script>y()</script></svg>');
  fs.writeFileSync(path.join(root, 'page.html'), '<p>hi</p>');
  fs.writeFileSync(path.join(root, 'empty.png'), '');
  fs.writeFileSync(path.join(outside, 'secret.png'), png);
  fs.symlinkSync(path.join(outside, 'secret.png'), path.join(root, 'link.png'));

  const read = (relPath, extra = {}) => preview.readSafeMediaFile({ workspaceRoot: root, relPath, ...extra });
  assert.match(read('link.png').error, /escapes/);
  assert.match(read('../' + path.basename(outside) + '/secret.png').error, /escapes/);
  assert.match(read(path.join(outside, 'secret.png')).error, /escapes/);
  assert.match(read('a\0b').error, /Invalid/);
  assert.match(read('empty.png').error, /empty/);
  assert.match(read('design/logo.png', { maxBytes: 4 }).error, /limit/);
  assert.match(read('design').error, /regular file/);
  assert.equal(read('missing.png').ok, false);
  assert.equal(read('page.html').text, '<p>hi</p>');
  assert.equal(read('icon.svg').svgSafety.hasUnsafeContent, true);
  assert.equal(preview.resolveConfinedPath(path.join(root, 'nope'), 'x').ok, false);

  const git = (...args) => execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args]);
  git('init', '-q');
  git('add', 'page.html');
  git('commit', '-qm', 'page');
  const found = await preview.discoverDeliverables({ workspaceRoot: root, agents: [{ name: 'Lia', role: 'design' }] });
  const logo = found.deliverables.find((d) => d.relPath === 'design/logo.png');
  assert.deepEqual(logo.dimensions, { width: 2, height: 3 });
  assert.equal(logo.roleHint, 'Lia');
  assert.equal(found.deliverables.find((d) => d.name === 'page.html').gitStatus, 'committed');
  const before = await preview.getGitHeadFileBase64({ workspaceRoot: root, relPath: 'page.html' });
  assert.equal(Buffer.from(before.dataUrl.split(',')[1], 'base64').toString(), '<p>hi</p>');
  assert.equal((await preview.getGitHeadFileBase64({ workspaceRoot: root, relPath: 'icon.svg' })).ok, false);
  assert.equal((await preview.getGitHeadFileBase64({ workspaceRoot: root, relPath: '../x' })).ok, false);
  assert.deepEqual((await preview.discoverDeliverables()).deliverables, []);
  const mail = preview.buildRevisionMailPayload({ deliverable: logo, note: 'Smaller', timestampSec: 75.5, page: 2, viewport: 'phone' });
  assert.match(mail.body, /@01:15\.50 · Page: 2 · Viewport: phone · Dimensions: 2x3/);
  assert.match(preview.buildRevisionMailPayload({ deliverable: logo, approved: true }).subject, /^Approved/);

  // With nobody in the team yet, and roles that match nothing.
  const hints = async (agents) => (await preview.discoverDeliverables({ workspaceRoot: root, agents })).deliverables.find((d) => d.name === 'logo.png').roleHint;
  assert.equal(await hints([]), 'Workspace');
  assert.equal(await hints([{ name: 'Sam', role: 'legal' }]), 'Sam');
  assert.deepEqual(preview.extractLiveDevUrls(), []);
  assert.deepEqual((await preview.discoverDeliverables({ workspaceRoot: outside })).deliverables.map((d) => d.gitStatus), ['committed']);
  assert.equal(preview.readSafeMediaFile({ workspaceRoot: root, relPath: '' }).ok, false);
  assert.doesNotMatch(preview.buildRevisionMailPayload({ deliverable: { name: 'a.pdf' }, timestampSec: 'x', page: 0 }).body, /Timestamp|Page/);
  const bare = preview.buildRevisionMailPayload();
  assert.equal(bare.to, 'Lead');
  assert.match(bare.body, /Deliverable: deliverable\n\nRequested changes:\nPlease review/);

  // A ticket folder shows only what it added or changed.
  const ticket = path.join(root, '..', `${path.basename(root)}-ticket`);
  t.after(() => fs.rmSync(ticket, { recursive: true, force: true }));
  git('worktree', 'add', '-q', '-b', 'natero/T1', ticket);
  fs.writeFileSync(path.join(ticket, 'demo.mp4'), 'x');
  fs.writeFileSync(path.join(ticket, 'notes.txt'), 'x');
  const withTicket = await preview.discoverDeliverables({
    workspaceRoot: root,
    agents: [{ name: 'Vito', role: 'video' }, { name: 'Wira', role: 'frontend' }],
    worktrees: [null, { path: root }, { path: ticket, branch: 'natero/T1' }],
  });
  const added = withTicket.deliverables.filter((d) => d.worktreePath);
  assert.deepEqual(added.map((d) => [d.name, d.kind, d.roleHint]), [['demo.mp4', 'video', 'natero/T1']]);
  assert.equal(withTicket.deliverables.find((d) => d.name === 'page.html').roleHint, 'Wira');
  const urls = preview.extractLiveDevUrls({ a: '\x1b[32mhttp://localhost:5173/x\x1b[0m https://example.com:80', b: '' });
  assert.deepEqual(urls.map((u) => u.port), [5173]);
  assert.deepEqual(['.png', '.mp4', '.html', '.pdf', '.exe', undefined].map(preview.classifyExtension), ['photo', 'video', 'web', 'pdf', null, null]);
});

test('preview reads the size of common pictures and returns nothing for damaged ones', (t) => {
  const fs = require('node:fs');
  const os = require('node:os');
  const preview = require('../electron/preview/artifact-watcher.cjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-size-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const size = (name, bytes) => {
    fs.writeFileSync(path.join(root, name), bytes);
    return preview.readImageDimensions(name, root);
  };
  const gif = Buffer.alloc(16);
  gif.write('GIF89a');
  gif.writeUInt16LE(4, 6);
  gif.writeUInt16LE(5, 8);
  assert.deepEqual(size('a.gif', gif), { width: 4, height: 5 });
  // SOI, one other segment, then the frame header with height and width.
  const jpg = Buffer.from('ffd8ffe000040000ffc0000b080007000601011100ffd9', 'hex');
  assert.deepEqual(size('a.jpg', jpg), { width: 6, height: 7 });
  assert.equal(size('b.jpg', Buffer.alloc(16)), null);
  assert.equal(size('b.gif', Buffer.alloc(16)), null);
  assert.equal(size('b.png', Buffer.alloc(30)), null);
  assert.equal(size('b.webp', Buffer.alloc(40)), null);
  assert.equal(size('tiny.png', Buffer.alloc(3)), null);
  assert.equal(preview.readImageDimensions('../outside.png', root), null);
});
