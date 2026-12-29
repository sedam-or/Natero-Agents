'use strict';

/** Reads names and chosen entries of a ZIP in memory. Nothing is ever unpacked to disk. */
const zlib = require('zlib');

const MAX_ENTRIES = 5000;
const MAX_ENTRY_BYTES = 30 * 1024 * 1024;

function listZip(buf) {
  let end = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error('This ZIP is damaged or incomplete.');
  const count = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  if (count > MAX_ENTRIES) throw new Error(`This ZIP holds more than ${MAX_ENTRIES} files.`);
  const out = [];
  for (let i = 0; i < count; i += 1) {
    if (at + 46 > buf.length || buf.readUInt32LE(at) !== 0x02014b50) throw new Error('This ZIP is damaged or incomplete.');
    const nameLength = buf.readUInt16LE(at + 28);
    out.push({
      name: buf.toString('utf8', at + 46, at + 46 + nameLength),
      method: buf.readUInt16LE(at + 10),
      encrypted: (buf.readUInt16LE(at + 8) & 1) === 1,
      packed: buf.readUInt32LE(at + 20),
      size: buf.readUInt32LE(at + 24),
      offset: buf.readUInt32LE(at + 42),
    });
    at += 46 + nameLength + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
  return out;
}

/** The limit holds for what really comes out, not for the size the file claims. */
function readEntry(buf, entry, max = MAX_ENTRY_BYTES) {
  if (entry.encrypted) throw new Error('This file is protected with a password.');
  const at = entry.offset;
  if (at + 30 > buf.length || buf.readUInt32LE(at) !== 0x04034b50) throw new Error('This ZIP is damaged or incomplete.');
  const start = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28);
  const raw = buf.subarray(start, start + entry.packed);
  if (entry.method === 0) return raw.subarray(0, max);
  if (entry.method !== 8) throw new Error('This ZIP uses an unknown compression.');
  return zlib.inflateRawSync(raw, { maxOutputLength: max });
}

module.exports = { listZip, readEntry };
