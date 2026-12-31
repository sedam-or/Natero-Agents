'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const failoverRouter = require('../cli/model-failover-router.cjs');
const vault = require('../knowledge/vault.cjs');

const SETUP_GUIDES = {
  commandcode: {
    initial_setup: {
      prerequisites: ['Node.js >= 22.22.2 (for OmniRoute)', 'CommandCode CLI (`cmd`) installed on PATH'],
      config_files: ['.commandcode/mcp.json', '.natero/agents.json'],
      exact_snippets: [
        'cmd --version && cmd status',
        'cmd -m deepseek/deepseek-v4.1-flash --effort high --local-only',
      ],
      verify_commands: ['natero-ctl doctor --scope clis', 'cmd --version'],
      doc_url: 'https://natero.web.id/docs/how-to/commandcode-and-failover/',
    },
    omniroute_failover: {
      prerequisites: ['OmniRoute >= 3.8.55 or 9Router running on http://127.0.0.1:20128/v1'],
      config_files: ['.natero/router-combos.json'],
      exact_snippets: ['OPENAI_BASE_URL=http://127.0.0.1:20128/v1 CMD_LOCAL_ONLY=1 cmd -m deepseek/deepseek-v4.1-flash'],
      verify_commands: ['curl -s http://127.0.0.1:20128/v1/models'],
      doc_url: 'https://natero.web.id/docs/how-to/commandcode-and-failover/',
    },
  },
  opencode: {
    initial_setup: {
      prerequisites: ['OpenCode CLI (`opencode`) installed', 'OmniRoute or 9Router proxy on 127.0.0.1:20128/v1'],
      config_files: ['opencode.json', '.natero/router-combos.json'],
      exact_snippets: [
        JSON.stringify(failoverRouter.buildOpenCodeRouterConfig({}), null, 2),
      ],
      verify_commands: ['opencode --version', 'natero-ctl doctor --scope router'],
      doc_url: 'https://natero.web.id/docs/how-to/commandcode-and-failover/',
    },
  },
  antigravity: {
    initial_setup: {
      prerequisites: ['Antigravity CLI (`agy`) installed', 'Persistent Natero MCP staged under ~/.local/share/natero/runtime/bin/natero-mcp.cjs'],
      config_files: ['.agents/mcp_config.json', '.agents/hooks.json', '.agents/agents/<id>.md'],
      exact_snippets: ['agy --no-server --add-dir .agents/skills/<id>'],
      verify_commands: ['natero-ctl doctor --scope mcp'],
      doc_url: 'https://natero.web.id/docs/reference/cli-and-mcp/',
    },
  },
};

function runDoctor({ workspaceRoot = '', room = null, detectedClis = {}, routerBaseUrl = 'http://127.0.0.1:20128/v1', scope = 'all' } = {}) {
  const checks = [];
  const want = (cat) => scope === 'all' || scope === cat;

  if (want('clis')) {
    const installedCount = Object.values(detectedClis || {}).filter(Boolean).length;
    checks.push({
      id: 'CHK-CLI-AVAILABLE',
      title: 'At least one agent CLI is installed',
      category: 'clis',
      status: installedCount > 0 ? 'pass' : 'warn',
      observed: `${installedCount} agent CLIs`,
      expected: '>= 1 AI CLI (commandcode, opencode, agy, claude, codex)',
      severity: installedCount > 0 ? 'info' : 'warn',
      remediation_id: installedCount > 0 ? null : 'REM-CMD-MCP-SYNC',
      manual_cmd: 'which cmd opencode agy claude codex',
    });
    checks.push({
      id: 'CHK-CLI-COMMANDCODE',
      title: 'CommandCode is installed',
      category: 'clis',
      status: detectedClis.commandcode ? 'pass' : 'warn',
      observed: detectedClis.commandcode || 'not found',
      expected: 'CommandCode CLI (`cmd`) on PATH',
      severity: 'info',
      remediation_id: null,
      manual_cmd: 'npm i -g @commandcode/cli',
    });
  }

  if (want('router')) {
    const nodeInfo = failoverRouter.resolveCompatibleNodeBin({ minMajor: 22, minMinor: 22, minPatch: 2 });
    checks.push({
      id: 'CHK-OMNIROUTE-NODE',
      title: 'Node.js is new enough for the optional OmniRoute',
      category: 'router',
      status: nodeInfo.ok ? 'pass' : 'fail',
      observed: nodeInfo.version ? `${nodeInfo.version} (${nodeInfo.binPath})` : 'No Node >= 22.22.2 found',
      expected: 'Node.js >= 22.22.2 for OmniRoute v3.8+',
      severity: nodeInfo.ok ? 'info' : 'error',
      remediation_id: nodeInfo.ok ? null : 'REM-NODE-OMNIROUTE',
      manual_cmd: 'nvm install 22 && nvm use 22',
    });

    const comboPath = workspaceRoot ? path.join(workspaceRoot, '.natero', 'router-combos.json') : '';
    const hasCombo = Boolean(comboPath && fs.existsSync(comboPath));
    checks.push({
      id: 'CHK-ROUTER-COMBO',
      title: 'OmniRoute has a list of backup models',
      category: 'router',
      status: hasCombo ? 'pass' : 'info',
      observed: hasCombo ? '.natero/router-combos.json present' : 'missing .natero/router-combos.json',
      expected: `Declarative failover combo targeting ${routerBaseUrl}`,
      severity: 'info',
      remediation_id: hasCombo ? null : 'REM-ROUTER-COMBO-INIT',
      manual_cmd: 'natero-ctl fix REM-ROUTER-COMBO-INIT --dry-run',
    });
  }

  if (want('mcp') && workspaceRoot) {
    const manifestPath = path.join(workspaceRoot, '.natero', 'agents.json');
    const hasManifest = fs.existsSync(manifestPath);
    checks.push({
      id: 'CHK-MANIFEST-SYNC',
      title: 'The team is written to the project',
      category: 'mcp',
      status: hasManifest ? 'pass' : 'warn',
      observed: hasManifest ? '.natero/agents.json synced' : 'not yet materialized',
      expected: 'Single-source .natero/agents.json manifest',
      severity: 'info',
      remediation_id: hasManifest ? null : 'REM-CMD-MCP-SYNC',
      manual_cmd: 'Open Studio -> Sync .natero/agents.json',
    });
  }

  if (want('worktrees') && workspaceRoot) {
    const excludeFile = path.join(workspaceRoot, '.git', 'info', 'exclude');
    const hasExclude = fs.existsSync(excludeFile) && fs.readFileSync(excludeFile, 'utf8').includes('.worktrees/');
    checks.push({
      id: 'CHK-GIT-EXCLUDE',
      title: 'Ticket folders stay out of Git',
      category: 'worktrees',
      status: !fs.existsSync(path.join(workspaceRoot, '.git')) || hasExclude ? 'pass' : 'warn',
      observed: hasExclude ? '.worktrees/ excluded cleanly' : '.worktrees/ not in .git/info/exclude',
      expected: '.worktrees/ and .natero/reports/ listed in .git/info/exclude',
      severity: 'warn',
      remediation_id: hasExclude ? null : 'REM-OBSIDIAN-EXCLUDE',
      manual_cmd: 'echo ".worktrees/" >> .git/info/exclude',
    });
  }

  if (want('memory') && room) {
    const budget = vault.computeMemoryTokenBudget({
      sharedNotes: room.shared_memory || [],
      agentNotes: (room.agents || []).flatMap((a) => a.memory_notes || []),
    });
    checks.push({
      id: 'CHK-MEMORY-BUDGET',
      title: 'Shared memories are short enough',
      category: 'memory',
      status: budget.overCap ? 'fail' : budget.sharedWarn ? 'warn' : 'pass',
      observed: `${budget.sharedTokens} of ${budget.sharedCap} tokens (${budget.sharedPct}%)`,
      expected: 'less than 75%. Move long documents into the project docs',
      severity: budget.overCap ? 'error' : budget.sharedWarn ? 'warn' : 'info',
      remediation_id: null,
      manual_cmd: 'Open Knowledge and shorten long memory notes',
    });
  }

  const summary = {
    pass: checks.filter((c) => c.status === 'pass').length,
    warn: checks.filter((c) => c.status === 'warn').length,
    fail: checks.filter((c) => c.status === 'fail').length,
  };

  return {
    ok: summary.fail === 0,
    checkedAt: new Date().toISOString(),
    scope,
    summary,
    checks,
  };
}

function generateSetupGuide({ harness = 'commandcode', topic = 'initial_setup' } = {}) {
  const h = String(harness || 'commandcode').toLowerCase();
  const t = String(topic || 'initial_setup').toLowerCase();
  const byHarness = SETUP_GUIDES[h] || SETUP_GUIDES.commandcode;
  const spec = byHarness[t] || byHarness.initial_setup || SETUP_GUIDES.commandcode.initial_setup;
  return {
    ok: true,
    harness: h,
    topic: t,
    ...spec,
  };
}

function proposeOrApplyFix({ workspaceRoot, remediationId, dryRun = true, confirmToken = null, expectedToken = null } = {}) {
  const id = String(remediationId || '').trim();
  const supported = new Set(['REM-NODE-OMNIROUTE', 'REM-CMD-MCP-SYNC', 'REM-ROUTER-COMBO-INIT', 'REM-OBSIDIAN-EXCLUDE']);
  if (!supported.has(id)) {
    return { ok: false, code: 'UNKNOWN_REMEDIATION', error: `Unknown remediation_id: ${id}` };
  }

  const planPayload = JSON.stringify({ workspaceRoot: String(workspaceRoot || ''), remediationId: id });
  const planHash = crypto.createHash('sha256').update(planPayload).digest('hex');

  if (dryRun) {
    return {
      ok: true,
      proposed: true,
      remediationId: id,
      planHash,
      confirmTokenRequired: true,
      diffPreview:
        id === 'REM-ROUTER-COMBO-INIT'
          ? 'Create .natero/router-combos.json targeting http://127.0.0.1:20128/v1 with RTK enabled (0 raw secrets).'
          : id === 'REM-OBSIDIAN-EXCLUDE'
          ? 'Append .worktrees/ and .natero/reports/ to .git/info/exclude.'
          : id === 'REM-NODE-OMNIROUTE'
          ? 'Record compatible Node >= 22.22.2 binary path in .natero/runtime-overrides.json.'
          : 'Write scoped .commandcode/mcp.json pointing to persistent Natero MCP runtime.',
    };
  }

  if (!confirmToken || !expectedToken || confirmToken !== expectedToken) {
    return {
      ok: false,
      code: 'CONFIRM_REQUIRED',
      planHash,
      error: 'Human confirmation token required before applying remediation.',
    };
  }

  if (!workspaceRoot || !fs.existsSync(workspaceRoot)) {
    return { ok: false, code: 'INVALID_WORKSPACE', error: 'Workspace path does not exist.' };
  }

  const nateroDir = path.join(workspaceRoot, '.natero');
  fs.mkdirSync(nateroDir, { recursive: true });

  if (id === 'REM-ROUTER-COMBO-INIT') {
    const outPath = path.join(nateroDir, 'router-combos.json');
    const cfg = failoverRouter.buildOpenCodeRouterConfig({});
    fs.writeFileSync(outPath, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
    return { ok: true, applied: true, remediationId: id, path: outPath };
  }

  if (id === 'REM-NODE-OMNIROUTE') {
    const nodeInfo = failoverRouter.resolveCompatibleNodeBin({ minMajor: 22, minMinor: 22, minPatch: 2 });
    const outPath = path.join(nateroDir, 'runtime-overrides.json');
    fs.writeFileSync(outPath, JSON.stringify({ omnirouteNodeBin: nodeInfo.binPath, version: nodeInfo.version }, null, 2) + '\n', 'utf8');
    return { ok: true, applied: true, remediationId: id, path: outPath, nodeInfo };
  }

  if (id === 'REM-OBSIDIAN-EXCLUDE') {
    const excludeFile = path.join(workspaceRoot, '.git', 'info', 'exclude');
    let fd;
    try {
      fd = fs.openSync(excludeFile, 'a+');
    } catch (err) {
      if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) {
        return { ok: true, applied: false, remediationId: id, note: 'Not a git repository' };
      }
      throw err;
    }
    try {
      const stat = fs.fstatSync(fd);
      const buf = Buffer.alloc(stat.size);
      if (stat.size > 0) fs.readSync(fd, buf, 0, stat.size, 0);
      const existing = buf.toString('utf8');
      const additions = ['.worktrees/', '.natero/reports/'].filter((line) => !existing.includes(line));
      if (additions.length > 0) {
        const suffix = (existing.endsWith('\n') || !existing ? '' : '\n') + additions.join('\n') + '\n';
        fs.writeSync(fd, suffix, null, 'utf8');
      }
      return { ok: true, applied: true, remediationId: id, path: excludeFile, added: additions };
    } finally {
      fs.closeSync(fd);
    }
  }

  // REM-CMD-MCP-SYNC
  const cmdDir = path.join(workspaceRoot, '.commandcode');
  fs.mkdirSync(cmdDir, { recursive: true });
  const mcpPath = path.join(cmdDir, 'mcp.json');
  const stub = { mcpServers: { natero: { command: 'node', args: ['~/.local/share/natero/runtime/bin/natero-mcp.cjs'] } } };
  fs.writeFileSync(mcpPath, JSON.stringify(stub, null, 2) + '\n', 'utf8');
  return { ok: true, applied: true, remediationId: id, path: mcpPath };
}

module.exports = {
  runDoctor,
  generateSetupGuide,
  proposeOrApplyFix,
};
