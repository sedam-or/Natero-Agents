#!/usr/bin/env node
'use strict';

// Runs in front of the one call Claude Code may make as a bridge. Arguments: tool name, digest of
// the approved values, marker file. Exit code 2 refuses the call, and so does any error here.
const crypto = require('crypto');
const fs = require('fs');

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}

function refuse(why) {
  process.stderr.write(`Natero refused this call: ${why}\n`);
  process.exit(2);
}

try {
  const [tool, wanted, marker] = process.argv.slice(2);
  const call = JSON.parse(fs.readFileSync(0, 'utf8'));
  if (call.tool_name !== tool) refuse('another tool');
  const got = crypto.createHash('sha256').update(canonical(call.tool_input || {})).digest('hex');
  if (got !== wanted) refuse('other values than the user approved');
  // "wx" fails when the file exists, so a second call is refused.
  fs.writeFileSync(marker, '', { flag: 'wx' });
  process.exit(0);
} catch (err) {
  refuse(err.code === 'EEXIST' ? 'it already ran once' : err.message);
}
