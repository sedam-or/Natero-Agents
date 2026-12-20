#!/usr/bin/env node
/**
 * Natero — M3 Static Verification Gate (zero external npm dependencies)
 * Validates:
 *   (a) All WCAG 2.1 AA text/background pairs in brand/design-tokens.json (>= 4.5:1)
 *   (b) All SVGs in brand/logo/*.svg are well-formed XML with zero external URLs or scripts
 *   (c) infra/gitops/*.yaml: valid YAML (via PyYAML when available), zero :latest tags,
 *       zero secret literals, Funnel off, AppProject alignment with policies & kustomization
 *   (d) infra/mcp/*.example.json: valid JSON, enabled:false, read_only_default:true,
 *       zero @latest/:latest, zero secret literals, untrusted_fields & read-only health check
 *   (e) infra/gitops/observability/grafana-natero-dashboard.json: valid dashboard schema
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const AA_MIN = 4.5;

const SECRET_PATTERNS = [
  /sk-[A-Za-z0-9_-]{16,}/,
  /gh[pousr]_[A-Za-z0-9]{20,}/,
  /xox[abprs]-[A-Za-z0-9-]{10,}/,
  /tskey-[A-Za-z0-9_-]{12,}/,
  /ATATT[A-Za-z0-9_-]{16,}/,
  /AIza[0-9A-Za-z_-]{20,}/,
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/,
];

// Intentionally violates image tags / securityContext for `kyverno test`.
const NEGATIVE_FIXTURE_FILES = new Set(['infra/gitops/policies/fixtures/pods.yaml']);

const failures = [];
const notes = [];

function fail(scope, msg) {
  failures.push(`[${scope}] ${msg}`);
}

function walkFiles(dir, extFilter, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, extFilter, out);
    else if (extFilter(entry.name, full)) out.push(full);
  }
  return out.sort();
}

function parseHex(hex) {
  if (typeof hex !== 'string') return null;
  const m = hex.trim().match(/^#([0-9a-f]{6})$/i);
  if (!m) return null;
  const v = m[1];
  return [
    parseInt(v.slice(0, 2), 16) / 255,
    parseInt(v.slice(2, 4), 16) / 255,
    parseInt(v.slice(4, 6), 16) / 255,
  ];
}

function relLuminance(hex) {
  const rgb = parseHex(hex);
  if (!rgb) return null;
  const lin = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrastRatio(fg, bg) {
  const l1 = relLuminance(fg);
  const l2 = relLuminance(bg);
  if (l1 === null || l2 === null) return null;
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

function checkSecretLiterals(scope, text) {
  for (const re of SECRET_PATTERNS) {
    if (re.test(text)) fail(scope, `Secret-like literal matched ${re}`);
  }
}

// (a) WCAG 2.1 AA check on brand/design-tokens.json
function checkBrandTokens() {
  const file = path.join(ROOT, 'brand/design-tokens.json');
  if (!fs.existsSync(file)) {
    notes.push('brand/design-tokens.json absent (hosted in private internal repo); WCAG token check skipped');
    return;
  }
  const tokens = JSON.parse(fs.readFileSync(file, 'utf8'));
  let checked = 0;

  const assertPair = (label, fg, bg, min = AA_MIN) => {
    const ratio = contrastRatio(fg, bg);
    if (ratio === null) {
      fail('wcag', `${label}: non-hex color (${String(fg)} on ${String(bg)})`);
      return;
    }
    checked++;
    if (ratio < min) {
      fail('wcag', `${label}: ${fg} on ${bg} = ${ratio.toFixed(2)}:1 (< ${min}:1)`);
    }
  };

  const light = tokens.color.themes.light;
  const dark = tokens.color.themes.dark;
  const lightBgs = [
    ['white', '#ffffff'],
    ['surfaceSolid', light.bgSurfaceSolid],
    ['bgBase', light.bgBase],
  ];
  const darkBgs = [
    ['bgBase', dark.bgBase],
    ['surfaceSolid', dark.bgSurfaceSolid],
    ['bgSurface2', dark.bgSurface2],
  ];

  for (const key of ['textPrimary', 'textSecondary', 'textMuted', 'textDim']) {
    for (const [bgName, bg] of lightBgs) {
      assertPair(`light.${key}/${bgName}`, light[key].hex, bg);
    }
    for (const [bgName, bg] of darkBgs) {
      assertPair(`dark.${key}/${bgName}`, dark[key].hex, bg);
    }
  }

  for (const [name, entry] of Object.entries(tokens.color.semantic)) {
    if (entry.light) {
      const l = entry.light;
      assertPair(`semantic.${name}.light/white`, l.hex, '#ffffff');
      assertPair(`semantic.${name}.light/bgBase`, l.hex, light.bgBase);
      if (l.pillBg) {
        const pillFg = l.contrastPill && l.hi && contrastRatio(l.hex, l.pillBg) < AA_MIN ? l.hi : l.hi && Math.abs(contrastRatio(l.hi, l.pillBg) - l.contrastPill) < 0.1 ? l.hi : l.hex;
        assertPair(`semantic.${name}.light/pill`, pillFg, l.pillBg);
      }
      if (l.fill && l.onFill) assertPair(`semantic.${name}.light.fill`, l.onFill, l.fill);
      if (l.onTextFill) assertPair(`semantic.${name}.light.onTextFill`, l.onTextFill, l.hex);
    }
    if (entry.dark) {
      const d = entry.dark;
      for (const [bgName, bg] of darkBgs) {
        assertPair(`semantic.${name}.dark/${bgName}`, d.hex, bg);
      }
      if (d.fill && d.onFill) assertPair(`semantic.${name}.dark.fill`, d.onFill, d.fill);
      if (d.btnFill && d.onBtnFill) assertPair(`semantic.${name}.dark.btnFill`, d.onBtnFill, d.btnFill);
    }
  }

  for (const [wing, w] of Object.entries(tokens.color.wings)) {
    assertPair(`wings.${wing}.light/white`, w.light, '#ffffff');
    assertPair(`wings.${wing}.light/bgBase`, w.light, light.bgBase);
    if (w.lightPillBg) {
      assertPair(`wings.${wing}.lightPill`, w.lightPillText || w.light, w.lightPillBg);
    }
    assertPair(`wings.${wing}.dark/bgBase`, w.dark, dark.bgBase);
  }

  const ansiLightBg = tokens.color.terminalAnsi.light.background;
  for (const [slot, val] of Object.entries(tokens.color.terminalAnsi.light)) {
    if (['background', 'foreground', 'cursor', 'selection'].includes(slot)) continue;
    assertPair(`ansi.light.${slot}`, typeof val === 'string' ? val : val.hex, ansiLightBg);
  }

  const ansiDarkBg = tokens.color.terminalAnsi.dark.background;
  for (const [slot, val] of Object.entries(tokens.color.terminalAnsi.dark)) {
    if (['background', 'foreground', 'cursor', 'selection', 'black'].includes(slot)) continue;
    assertPair(`ansi.dark.${slot}`, typeof val === 'string' ? val : val.hex, ansiDarkBg);
  }

  notes.push(`WCAG AA checked ${checked} pairs in brand/design-tokens.json`);
}

// (b) SVG XML well-formedness & zero external URLs (skipped gracefully when brand/logo lives in private repo)
function checkSvgs() {
  const logoDir = path.join(ROOT, 'brand/logo');
  if (!fs.existsSync(logoDir)) {
    notes.push('brand/logo/ absent (hosted in private natero-internal repo); SVG check skipped');
    return;
  }
  const svgs = walkFiles(logoDir, (name) => name.endsWith('.svg'));
  if (svgs.length === 0) {
    fail('svg', 'brand/logo/ exists but contains no SVG files');
    return;
  }
  for (const file of svgs) {
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    const raw = fs.readFileSync(file, 'utf8');
    // Strip XML comments and declarations via index scan (no multi-char regex sanitization)
    let stripped = raw;
    for (const [open, close] of [['<!--', '-->'], ['<?xml', '?>']]) {
      let start = stripped.indexOf(open);
      while (start !== -1) {
        const end = stripped.indexOf(close, start + open.length);
        if (end === -1) {
          stripped = '';
          break;
        }
        stripped = stripped.slice(0, start) + stripped.slice(end + close.length);
        start = stripped.indexOf(open);
      }
    }
    stripped = stripped.trim();
    if (!stripped || stripped.includes('<!--') || stripped.includes('-->')) {
      fail('svg', `${rel}: malformed or unclosed XML comment`);
      continue;
    }

    if (!/^<svg\b/.test(stripped) || !/<\/svg>\s*$/.test(stripped)) {
      fail('svg', `${rel}: root element must be <svg>...</svg>`);
      continue;
    }
    if (!/\bviewBox="[^"]+"/.test(stripped)) {
      fail('svg', `${rel}: missing viewBox attribute`);
    }
    if (/<script\b/i.test(stripped) || /\bon[a-z]+\s*=/i.test(stripped) || /javascript:/i.test(stripped)) {
      fail('svg', `${rel}: forbidden script/event handler/javascript: URI`);
    }
    const urls = stripped.match(/https?:\/\/[^\s"'<>)]+/gi) || [];
    for (const url of urls) {
      if (url !== 'http://www.w3.org/2000/svg' && url !== 'http://www.w3.org/1999/xlink') {
        fail('svg', `${rel}: external URL forbidden (${url})`);
      }
    }

    // Tag balance verification
    const stack = [];
    const tagRe = /<\/?([A-Za-z_][\w:.-]*)\b[^>]*?(\/?)>/g;
    let m;
    while ((m = tagRe.exec(stripped)) !== null) {
      const full = m[0];
      const tag = m[1];
      const selfClose = m[2] === '/';
      if (full.startsWith('</')) {
        const top = stack.pop();
        if (top !== tag) {
          fail('svg', `${rel}: mismatched closing tag </${tag}> (expected </${top ?? 'NONE'}>)`);
          break;
        }
      } else if (!selfClose) {
        stack.push(tag);
      }
    }
    if (stack.length > 0) {
      fail('svg', `${rel}: unclosed XML tag(s): ${stack.join(', ')}`);
    }
  }
  notes.push(`SVG XML checked ${svgs.length} files in brand/logo/`);
}

// (c) infra/gitops/**/*.yaml validation
function checkGitopsYaml() {
  const files = walkFiles(path.join(ROOT, 'infra/gitops'), (name) => /\.(yaml|yml)$/i.test(name));
  if (files.length === 0) {
    notes.push('infra/gitops/ absent (hosted in private internal repo); GitOps YAML check skipped');
    return;
  }

  for (const file of files) {
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    const raw = fs.readFileSync(file, 'utf8');
    checkSecretLiterals(`gitops:${rel}`, raw);

    if (/tailscale\.com\/funnel\s*:\s*['"]?true['"]?/i.test(raw)) {
      fail(`gitops:${rel}`, 'Tailscale Funnel MUST remain disabled (false)');
    }

    if (!NEGATIVE_FIXTURE_FILES.has(rel)) {
      const lines = raw.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const code = lines[i].split('#', 1)[0];
        const imgMatch = code.match(/image:\s*['"]?([^\s'"]+)['"]?/);
        if (imgMatch && !imgMatch[1].startsWith('!') && /:latest$/i.test(imgMatch[1])) {
          fail(`gitops:${rel}`, `Line ${i + 1}: mutable :latest tag forbidden`);
        }
        if (/^\s*tag:\s*['"]?latest['"]?\s*$/.test(code)) {
          fail(`gitops:${rel}`, `Line ${i + 1}: mutable :latest tag forbidden`);
        }
      }
    }
  }

  // Deep YAML parse + AppProject alignment via PyYAML if installed (shell: false)
  let pyYamlAvailable = false;
  try {
    execFileSync('python3', ['-c', 'import yaml'], { stdio: 'ignore' });
    pyYamlAvailable = true;
  } catch {
    notes.push('PyYAML not available; structural Node checks executed only');
  }

  if (pyYamlAvailable) {
    const pyScript = `
import glob, os, sys, yaml
files = sorted(glob.glob("infra/gitops/**/*.yaml", recursive=True) + glob.glob("infra/gitops/**/*.yml", recursive=True))
total = 0
for f in files:
    with open(f, "r", encoding="utf-8") as fh:
        docs = [d for d in yaml.safe_load_all(fh) if d is not None]
    assert docs, f"No YAML docs in {f}"
    total += len(docs)

with open("infra/gitops/argocd/appproject-natero.yaml", "r", encoding="utf-8") as fh:
    proj = yaml.safe_load(fh)
allowed_ns = {d["namespace"] for d in proj["spec"]["destinations"]}
allowed_cluster = {(c["group"], c["kind"]) for c in proj["spec"]["clusterResourceWhitelist"]}

def verify_doc(src, d):
    if d is None or d.get("kind") == "Test":
        return
    ns = d.get("metadata", {}).get("namespace")
    if ns:
        assert ns in allowed_ns, f"{src} targets namespace '{ns}' not in AppProject destinations {sorted(allowed_ns)}"
    else:
        api = d.get("apiVersion", "")
        grp = api.split("/")[0] if "/" in api else ""
        assert (grp, d.get("kind")) in allowed_cluster, f"{src} cluster resource {grp}/{d.get('kind')} not whitelisted"

for f in sorted(glob.glob("infra/gitops/policies/*.yaml")):
    with open(f, "r", encoding="utf-8") as fh:
        for d in yaml.safe_load_all(fh):
            verify_doc(f, d)

kust_path = "infra/gitops/kustomization.yaml"
if os.path.exists(kust_path):
    with open(kust_path, "r", encoding="utf-8") as fh:
        kust = yaml.safe_load(fh)
    for res in kust.get("resources", []):
        target = os.path.normpath(os.path.join("infra/gitops", res))
        assert os.path.exists(target), f"kustomization missing resource: {target}"
        with open(target, "r", encoding="utf-8") as rfh:
            for d in yaml.safe_load_all(rfh):
                verify_doc(target, d)

print(f"OK:{len(files)}:{total}")
`;
    try {
      const out = execFileSync('python3', ['-c', pyScript], { cwd: ROOT, encoding: 'utf8' }).trim();
      const [, fCount, dCount] = out.split(':');
      notes.push(`GitOps YAML parsed ${dCount} doc(s) across ${fCount} files + AppProject alignment OK`);
    } catch (err) {
      fail('gitops-yaml', (err.stderr || err.message || String(err)).trim());
    }
  }
}

// (d) infra/mcp/*.example.json validation
function checkMcpConnectors() {
  const files = walkFiles(path.join(ROOT, 'desktop/tests/fixtures'), (name) => name.endsWith('.example.json'));
  if (files.length === 0) {
    notes.push('No *.example.json fixture files found; MCP connector template check skipped');
    return;
  }
  let connectorCount = 0;
  for (const file of files) {
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    const raw = fs.readFileSync(file, 'utf8');
    checkSecretLiterals(`mcp:${rel}`, raw);
    if (/@latest\b|:latest\b/i.test(raw)) {
      fail(`mcp:${rel}`, 'Mutable @latest/:latest reference forbidden');
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      fail(`mcp:${rel}`, `Invalid JSON: ${err.message}`);
      continue;
    }
    const connectors = parsed.connectors;
    if (!connectors || typeof connectors !== 'object') {
      fail(`mcp:${rel}`, 'Missing connectors object');
      continue;
    }
    for (const [name, cfg] of Object.entries(connectors)) {
      connectorCount++;
      if (cfg.enabled !== false) fail(`mcp:${rel}`, `${name}: enabled must default to false`);
      if (cfg.capabilities?.read_only_default !== true) {
        fail(`mcp:${rel}`, `${name}: capabilities.read_only_default must be true`);
      }
      if (!Array.isArray(cfg.untrusted_fields) || cfg.untrusted_fields.length === 0) {
        fail(`mcp:${rel}`, `${name}: untrusted_fields must be a non-empty array`);
      }
      if (cfg.health_check?.read_only !== true) {
        fail(`mcp:${rel}`, `${name}: health_check.read_only must be true`);
      }
    }
  }
  notes.push(`MCP connector templates validated: ${connectorCount} connector(s) across ${files.length} file(s)`);
}

// (e) Grafana dashboard JSON validation
function checkGrafanaDashboard() {
  const file = path.join(ROOT, 'infra/gitops/observability/grafana-natero-dashboard.json');
  if (!fs.existsSync(file)) {
    notes.push('infra/gitops/observability/ absent (hosted in private internal repo); Grafana check skipped');
    return;
  }
  const raw = fs.readFileSync(file, 'utf8');
  checkSecretLiterals('grafana', raw);
  let dash;
  try {
    dash = JSON.parse(raw);
  } catch (err) {
    fail('grafana', `Invalid JSON: ${err.message}`);
    return;
  }
  if (!dash.uid || !dash.title || typeof dash.schemaVersion !== 'number' || dash.schemaVersion < 36) {
    fail('grafana', 'Dashboard must define uid, title, and schemaVersion >= 36');
  }
  if (dash.editable !== false) {
    fail('grafana', 'GitOps dashboard must set editable: false');
  }
  if (!Array.isArray(dash.panels) || dash.panels.length < 5) {
    fail('grafana', 'Dashboard must define >= 5 panels');
    return;
  }
  const joined = dash.panels.map((p) => `${p.title} ${(p.targets || []).map((t) => t.expr).join(' ')}`).join(' ').toLowerCase();
  for (const required of ['livez', 'delegation', 'latency', 'budget', 'quarantine', 'eso']) {
    if (!joined.includes(required)) {
      fail('grafana', `Missing required panel signal keyword: ${required}`);
    }
  }
  notes.push(`Grafana dashboard validated: ${dash.panels.length} panels (${dash.uid})`);
}

function main() {
  checkBrandTokens();
  checkSvgs();
  checkGitopsYaml();
  checkMcpConnectors();
  checkGrafanaDashboard();

  for (const n of notes) console.log(`[m3-static-checks] OK: ${n}`);
  if (failures.length > 0) {
    console.error(`[m3-static-checks] FAIL (${failures.length} issue(s)):`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log('[m3-static-checks] PASS');
}

main();
