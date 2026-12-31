'use strict';

/**
 * PreToolUse hook for Antigravity (`.agents/hooks.json`). Reads one tool call on stdin and answers
 * on stdout. `{}` changes nothing: the CLI still asks for permission as it normally would.
 * Outside a Natero terminal (no NATERO_AGENT_ID) it never interferes.
 */

const path = require('path');
const fs = require('fs');
const { DEFAULT_SENSITIVE_PATTERNS, evaluatePathAccess } = require('./boundary-firewall.cjs');

const PATH_KEY = /path|file|uri|directory|target/i;
const WRITE_TOOL = /write|edit|replace|create|delete|remove|rename|move/i;
const EXAMPLE_FILE = /\.(example|sample|template)$/i;

function parseList(raw) {
  try {
    const list = JSON.parse(raw || '[]');
    return Array.isArray(list) ? list.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

const unquote = (s) => String(s).trim().replace(/^["']+|["']+$/g, '').replace(/^file:\/\//, '');

/** Paths named by a tool call: path-like arguments, plus file-looking words of a shell command. */
function targetsOf(args) {
  const out = [];
  for (const [key, value] of Object.entries(args || {})) {
    if (typeof value !== 'string') continue;
    if (/^commandline$|^command$/i.test(key)) {
      for (const word of unquote(value).split(/[\s;|&<>()=`]+/)) {
        const clean = unquote(word);
        if (clean && !clean.startsWith('-') && /[./\\]/.test(clean)) out.push(clean);
      }
    } else if (PATH_KEY.test(key)) {
      out.push(unquote(value));
    }
  }
  return out.filter(Boolean);
}

/** Programs that only read. natero-ctl is how a read-only agent gets work done by others. */
const READ_PROGRAMS = new Set(
  'ls dir cat head tail grep rg egrep fgrep wc pwd echo printf stat file which whereis type tree sort uniq cut tr jq diff cmp du df date test true false cd basename dirname realpath readlink find git natero-ctl'.split(' ')
);
const GIT_READS = new Set('status log diff show ls-files rev-parse blame grep describe shortlog'.split(' '));

/** Split a command line into simple commands and redirect targets, respecting quotes. */
function parseShell(line) {
  const commands = [[]];
  const redirects = [];
  let substitution = false;
  let word = null;
  let quote = '';
  let redirecting = false;
  const push = () => {
    if (word === null) return;
    if (redirecting) redirects.push(word);
    else commands[commands.length - 1].push(word);
    word = null;
    redirecting = false;
  };
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (quote !== "'" && (c === '`' || (c === '$' && line[i + 1] === '('))) substitution = true;
    if (quote) {
      if (c === quote) quote = '';
      else if (c === '\\' && quote === '"' && i + 1 < line.length) word += line[(i += 1)];
      else word += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      word ??= '';
    } else if (c === '\\' && i + 1 < line.length) {
      word = (word ?? '') + line[(i += 1)];
    } else if (c === '>') {
      if (/^\d$/.test(word ?? '')) word = null;
      push();
      redirecting = true;
      if (line[i + 1] === '>') i += 1;
      // 2>&1 joins two streams and writes no file.
      if (line[i + 1] === '&') {
        i += 2;
        redirecting = false;
      }
    } else if (';|&\n()'.includes(c)) {
      push();
      commands.push([]);
    } else if (c === ' ' || c === '\t' || c === '<') {
      push();
    } else {
      word = (word ?? '') + c;
    }
  }
  push();
  return { commands: commands.filter((words) => words.length), redirects, substitution };
}

/** Why a read-only agent may not run this, or null when every part of it only reads. */
function writingPart(line, workspace) {
  const { commands, redirects, substitution } = parseShell(line);
  if (substitution) return 'a command inside $( ) or backticks';
  const target = redirects.find((file) => file !== '/dev/null' && !path.resolve(workspace, file).startsWith('/tmp/'));
  if (target) return `writing to ${target}`;
  for (const words of commands) {
    const args = words.filter((w, i) => i > 0 || !/^\w+=/.test(w));
    const program = path.basename(args[0] ?? '').replace(/\.(cjs|cmd)$/, '');
    if (!program) continue;
    if (!READ_PROGRAMS.has(program)) return `"${program}"`;
    if (program === 'git' && !GIT_READS.has(args.slice(1).find((w) => !w.startsWith('-')))) return `"${args.join(' ')}"`;
    if (program === 'find' && args.some((w) => /^-(delete|exec|execdir|ok|fprint|fls)/.test(w))) return '"find" with an action';
    if (program === 'sort' && args.some((w) => w === '-o' || w.startsWith('--output'))) return '"sort -o"';
  }
  return null;
}

/** Antigravity passes a shell command as a JSON string. */
function commandLineOf(args) {
  const raw = args?.CommandLine ?? args?.command;
  if (typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed === 'string') return parsed;
  } catch {}
  return raw;
}

function decide(payload, env = process.env) {
  if (!env.NATERO_AGENT_ID) return {};
  const call = payload?.toolCall || {};
  const workspace = path.resolve(env.NATERO_WORKSPACE || payload?.cwd || process.cwd());
  const mode = env.NATERO_FIREWALL_MODE || 'advisory';
  const targets = targetsOf(call.args);
  const relative = (target) => path.relative(workspace, path.resolve(workspace, target));
  const inside = (rel) => rel && !rel.startsWith('..') && !path.isAbsolute(rel);

  if (env.NATERO_READ_ONLY === '1' && WRITE_TOOL.test(String(call.name || ''))) {
    const file = targets.find((t) => inside(relative(t)));
    if (file) {
      return {
        decision: 'deny',
        reason: `You are read-only in this project, so ${relative(file)} was not changed. Delegate the change: natero-ctl agents delegate "<agent>" "<task>".`,
      };
    }
  }

  const commandLine = commandLineOf(call.args);
  if (env.NATERO_READ_ONLY === '1' && commandLine !== null) {
    const why = writingPart(commandLine, workspace);
    if (why) {
      return {
        decision: 'deny',
        reason: `You are read-only in this project, so this command was not run (${why} can change files). Use reading commands, or delegate: natero-ctl agents delegate "<agent>" "<task>".`,
      };
    }
  }

  // Git runs what is in these later, under the user's own account, so no agent writes them (A-04).
  const gitSetup = /(^|[\\/])\.git[\\/](hooks([\\/]|$)|config$)/i;
  const shellChanges = commandLine !== null && (/core\.hookspath/i.test(commandLine) || (/\.git[\\/](hooks|config)/i.test(commandLine) && writingPart(commandLine, workspace)));
  if (shellChanges || (WRITE_TOOL.test(String(call.name || '')) && targets.some((t) => gitSetup.test(t)))) {
    return { decision: 'deny', reason: 'Natero does not let agents change the Git hooks or Git settings of a project. Ask the user to do it.' };
  }

  if (mode === 'off') return {};
  const deniedPaths = parseList(env.NATERO_DENIED_PATHS);
  for (const target of targets) {
    if (EXAMPLE_FILE.test(target)) continue;
    const rel = relative(target);
    // Outside the project only the file name is judged, so a key in $HOME is still caught.
    const verdict = evaluatePathAccess({
      filePath: inside(rel) ? rel : path.basename(target),
      workspaceRoot: workspace,
      mode: 'strict',
      allowedPaths: [],
      deniedPaths: inside(rel) ? deniedPaths : [],
    });
    if (verdict.allowed || verdict.matchedRule === 'PATH_TRAVERSAL' || verdict.matchedRule === 'NULL_BYTE') continue;
    if (!DEFAULT_SENSITIVE_PATTERNS.includes(verdict.matchedRule) && !deniedPaths.includes(verdict.matchedRule)) continue;
    return {
      decision: mode === 'strict' ? 'deny' : 'ask',
      reason: `Natero boundary guard: ${path.basename(target)} looks like a secret or a denied path (${verdict.matchedRule}).`,
    };
  }
  return {};
}

if (require.main === module) {
  let answer = {};
  try {
    answer = decide(JSON.parse(fs.readFileSync(0, 'utf8')));
  } catch {
    // An unreadable payload must not stop the agent's work.
  }
  process.stdout.write(JSON.stringify(answer));
}

/** Merge Natero's hook into the project's hooks.json without touching the user's own hooks. */
function mergeAgyHooks(existingText, command) {
  let current = {};
  if (existingText && existingText.trim()) {
    current = JSON.parse(existingText);
    if (!current || typeof current !== 'object' || Array.isArray(current)) throw new Error('hooks.json is not an object');
  }
  // Older versions wrote a format of their own that Antigravity cannot read at all.
  if (current.managedBy === 'natero') current = {};
  current['natero-guard'] = { PreToolUse: [{ matcher: '*', hooks: [{ type: 'command', command, timeout: 10 }] }] };
  return JSON.stringify(current, null, 2) + '\n';
}

module.exports = { decide, targetsOf, mergeAgyHooks };
