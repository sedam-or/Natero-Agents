'use strict';

const { execFileSync } = require('child_process');
const fs = require('fs');

function runGit(workspaceRoot, args) {
  return execFileSync('git', args, {
    cwd: workspaceRoot,
    encoding: 'utf8',
    shell: false,
    timeout: 4000,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function classifyCommit(subject) {
  const s = String(subject || '').trim();
  if (/^[a-z]+(\([^)]*\))?!:/.test(s) || /BREAKING CHANGE/i.test(s)) return 'Breaking';
  if (/^feat(\([^)]*\))?:/i.test(s)) return 'Features';
  if (/^fix(\([^)]*\))?:/i.test(s)) return 'Fixes';
  if (/^sec(urity)?(\([^)]*\))?:/i.test(s) || /\b(cve|ssrf|xss|rls|auth)\b/i.test(s)) return 'Security';
  return 'Other';
}

function extractTicketId(text) {
  const s = String(text || '');
  // Natero's own form first: a subject may also name other codes, such as an acceptance criterion.
  const m = s.match(/\b[A-Z]{2,8}-S\d+-\d+\b/) || s.match(/\b[A-Z]{2,8}-\d{1,5}\b/);
  return m ? m[0] : null;
}

function getSdlcSnapshot(workspaceRoot) {
  const root = String(workspaceRoot || '').trim();
  if (!root || !fs.existsSync(root)) {
    return { ok: true, isGitRepo: false, branch: null, ahead: 0, behind: 0, dirtyCount: 0, branches: [], commits: [], draftChangelogMd: '' };
  }
  try {
    const inside = runGit(root, ['rev-parse', '--is-inside-work-tree']);
    if (inside !== 'true') {
      return { ok: true, isGitRepo: false, branch: null, ahead: 0, behind: 0, dirtyCount: 0, branches: [], commits: [], draftChangelogMd: '' };
    }
  } catch {
    return { ok: true, isGitRepo: false, branch: null, ahead: 0, behind: 0, dirtyCount: 0, branches: [], commits: [], draftChangelogMd: '' };
  }

  let branch = null;
  let ahead = 0;
  let behind = 0;
  let dirtyCount = 0;
  const branches = [];
  const commits = [];

  try {
    branch = runGit(root, ['rev-parse', '--abbrev-ref', 'HEAD']) || null;
  } catch {}

  try {
    const statusOut = runGit(root, ['status', '--porcelain=v1', '-b']);
    const lines = statusOut.split(/\r?\n/).filter(Boolean);
    for (const line of lines) {
      if (line.startsWith('## ')) {
        const am = line.match(/ahead (\d+)/);
        const bm = line.match(/behind (\d+)/);
        if (am) ahead = Number(am[1]) || 0;
        if (bm) behind = Number(bm[1]) || 0;
      } else {
        dirtyCount += 1;
      }
    }
  } catch {}

  try {
    const brOut = runGit(root, ['branch', '--format=%(HEAD)|%(refname:short)|%(objectname:short)']);
    for (const line of brOut.split(/\r?\n/).filter(Boolean)) {
      const [headMark, name, sha] = line.split('|');
      if (name) {
        branches.push({ name: name.trim(), current: headMark.trim() === '*', sha: (sha || '').trim() });
      }
    }
  } catch {}

  try {
    const logOut = runGit(root, ['log', '-n', '30', '--format=%H\t%ad\t%s', '--date=short']);
    for (const line of logOut.split(/\r?\n/).filter(Boolean)) {
      const [sha, date, ...rest] = line.split('\t');
      const subject = rest.join('\t').trim();
      if (!sha || !subject) continue;
      commits.push({
        sha: sha.trim(),
        date: (date || '').trim(),
        subject,
        group: classifyCommit(subject),
        ticketId: extractTicketId(subject),
      });
    }
  } catch {}

  const grouped = { Breaking: [], Features: [], Security: [], Fixes: [], Other: [] };
  for (const c of commits) {
    (grouped[c.group] || grouped.Other).push(c);
  }
  const mdLines = [`## Draft Changelog (${branch || 'HEAD'})`, ''];
  for (const [grp, items] of Object.entries(grouped)) {
    if (items.length === 0) continue;
    mdLines.push(`### ${grp}`);
    for (const it of items) {
      const ticketTag = it.ticketId ? ` [${it.ticketId}]` : '';
      mdLines.push(`- ${it.subject}${ticketTag} (\`${it.sha.slice(0, 7)}\`)`);
    }
    mdLines.push('');
  }

  return {
    ok: true,
    isGitRepo: true,
    branch,
    ahead,
    behind,
    dirtyCount,
    branches,
    commits,
    draftChangelogMd: mdLines.join('\n').trim() + '\n',
  };
}

function isEngineeringAgent(agent) {
  if (!agent) return false;
  if (agent.division === 'engineering') return true;
  if (agent.division === 'business') return false;
  const label = `${agent.role || ''} ${agent.name || ''}`.toLowerCase();
  return !/\b(growth|ads|marketing|sales|social|copy|content|gtm)\b/.test(label);
}

function filterEngineeringItems({ tasks = [], mail = [], agents = [] } = {}) {
  const engAgents = (agents || []).filter(isEngineeringAgent);
  const engIds = new Set(engAgents.map((a) => a.id));
  const engNames = new Set(engAgents.map((a) => String(a.name || '').toLowerCase()));

  return {
    agents: engAgents,
    tasks: (tasks || []).filter((t) => !t.assigned_agent_id || engIds.has(t.assigned_agent_id)),
    mail: (mail || []).filter(
      (m) => engNames.has(String(m.from || '').toLowerCase()) || engNames.has(String(m.to || '').toLowerCase())
    ),
  };
}

module.exports = {
  getSdlcSnapshot,
  filterEngineeringItems,
  isEngineeringAgent,
  classifyCommit,
  extractTicketId,
};
