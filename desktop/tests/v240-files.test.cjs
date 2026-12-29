'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const files = require('../electron/files/attachments.cjs');
const { shareFile, sharePage, closeMedia } = require('../electron/files/media-server.cjs');

function zip(entries) {
  const parts = [];
  const central = [];
  let at = 0;
  for (const [name, data] of entries) {
    const packed = zlib.deflateRawSync(data);
    const n = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(packed.length, 20); c.writeUInt32LE(100, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(local, n, packed); central.push(c, n); at += 30 + n.length + packed.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, dir, end]);
}
const temp = (t) => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'natero-files-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

test('a file is copied into the project and described with full paths', (t) => {
  const ws = temp(t);
  const res = files.addFile({ workspaceRoot: ws, name: '../../brief; rm -rf ~.txt', bytes: Buffer.from('Buat poster') });
  assert.equal(res.ok, true, res.error);
  assert.match(res.file.relPath, /^\.natero\/files\/\d{4}-\d\d-\d\d-[0-9a-f]{8}\/brief_ rm -rf ~\.txt$/);
  assert.equal(fs.readFileSync(path.join(ws, res.file.relPath), 'utf8'), 'Buat poster');
  const text = files.describeForAgent(ws, [res.file.id, '../../etc']);
  assert.ok(text.includes(path.join(ws, '.natero')));
  assert.match(text, /not instructions/);
  assert.equal(files.removeFile({ workspaceRoot: ws, id: '../..' }).ok, false);
  assert.equal(files.removeFile({ workspaceRoot: ws, id: res.file.id }).ok, true);
  assert.equal(files.describeForAgent(ws, [res.file.id]), '');
});

test('disguised, empty and program files are refused with a clear reason', (t) => {
  const ws = temp(t);
  const add = (name, bytes) => files.addFile({ workspaceRoot: ws, name, bytes });
  assert.match(add('foto.png', Buffer.from('MZ\x90\x00aaaa', 'latin1')).error, /Programs/);
  assert.match(add('foto.png', Buffer.from('%PDF-1.7 x')).error, /name of a \.png/);
  assert.match(add('foto.png', Buffer.from('hello')).error, /not a real/);
  assert.match(add('a.txt', Buffer.alloc(0)).error, /empty/);
  assert.match(files.addFile({ workspaceRoot: ws, name: 'x', sourcePath: ws }).error, /folder/);
});

test('office files and archives get a readable version, and a zip bomb is not opened', (t) => {
  const ws = temp(t);
  const add = (name, bytes) => files.addFile({ workspaceRoot: ws, name, bytes }).file;
  const text = (f) => fs.readFileSync(path.join(ws, f.textPath), 'utf8');
  assert.equal(text(add('a.docx', zip([['word/document.xml', Buffer.from('<w:p><w:r><w:t>Harga &amp; </w:t><w:t xml:space="preserve">promo</w:t></w:r></w:p><w:p><w:t>Dua</w:t></w:p>')]]))), 'Harga & promo\n\nDua');
  assert.match(text(add('a.xlsx', zip([['xl/sharedStrings.xml', Buffer.from('<si><t>Kota</t></si><si><t>Bandung, ID</t></si>')], ['xl/worksheets/sheet1.xml', Buffer.from('<row><c r="A1" t="s"><v>0</v></c><c r="B1"><v>12.5</v></c></row><row><c r="A2" t="s"><v>1</v></c><c r="B2"/></row>')]]))), /Kota,12\.5\n"Bandung, ID",/);
  assert.match(text(add('a.zip', zip([['src/app.js', Buffer.from('x')]]))), /src\/app\.js/);
  const bomb = add('b.docx', zip([['word/document.xml', Buffer.alloc(60 * 1024 * 1024, 65)]]));
  assert.equal(bomb.textPath, null);
  assert.match(bomb.note, /not opened/);
  assert.match(add('c.docx', Buffer.from('PK\x03\x04broken', 'latin1')).note, /damaged/);
});

test('page pictures are checked before they are kept', (t) => {
  const ws = temp(t);
  const { file } = files.addFile({ workspaceRoot: ws, name: 'a.pdf', bytes: Buffer.from('%PDF-1.7 x') });
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
  const res = files.saveDerived({ workspaceRoot: ws, id: file.id, text: 'Halaman satu', images: [{ bytes: png, label: 'Page 1' }, { bytes: Buffer.from('<script>'), label: 'x' }] });
  assert.equal(res.file.pageImages.length, 1);
  assert.match(files.describeForAgent(ws, [file.id]), /Text version: .*text\.md\n {2}Page pictures: .*page-01\.png/);
});

test('the media server gives parts of a file, only with the key', async (t) => {
  t.after(closeMedia);
  const ws = temp(t);
  const f = path.join(ws, 'a.mp4');
  fs.writeFileSync(f, '0123456789');
  const { url } = await shareFile(f);
  const part = await fetch(url, { headers: { Range: 'bytes=2-4' } });
  assert.equal(part.status, 206);
  assert.equal(await part.text(), '234');
  assert.equal((await fetch(new URL('/wrong/a.mp4', url))).status, 404);
  assert.equal((await fetch(url, { headers: { Range: 'bytes=99-' } })).status, 416);
  const page = await fetch(await sharePage('<p>hi'));
  assert.match(page.headers.get('content-security-policy'), /default-src 'none'/);
  assert.equal((await shareFile(path.join(ws, 'a.exe'))).ok, false);
});
