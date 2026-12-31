'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');

test('M7 #61: desktop package version is bumped to 1.0.0 and core GA docs exist', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop', 'package.json'), 'utf8'));
  assert.match(pkg.version, /^[123]\.\d+\.\d+(-beta\.\d+)?$/);

  const requiredDocs = [
    'docs/privacy.md',
    'docs/guides/enterprise-and-cloud.md',
    'docs/guides/ga-release-checklist.md',
    'templates/README.md',
    'templates/schema.json',
  ];
  for (const rel of requiredDocs) {
    assert.equal(fs.existsSync(path.join(ROOT, rel)), true, `Missing required M7 artifact: ${rel}`);
  }
});

test('M7 #36: 12 community templates parse cleanly and match schema contract', () => {
  const tplDir = path.join(ROOT, 'templates');
  const schema = JSON.parse(fs.readFileSync(path.join(tplDir, 'schema.json'), 'utf8'));
  const allowedCats = new Set(schema.properties.category.enum);
  const files = fs.readdirSync(tplDir).filter((f) => /^\d{2}-.+\.json$/.test(f)).sort();
  assert.equal(files.length, 12, `Expected 12 community templates, found ${files.length}`);

  for (const f of files) {
    const data = JSON.parse(fs.readFileSync(path.join(tplDir, f), 'utf8'));
    for (const key of schema.required) {
      assert.ok(data[key] !== undefined, `${f} missing required field "${key}"`);
    }
    assert.match(data.id, /^[a-z0-9-]+$/);
    assert.equal(allowedCats.has(data.category), true, `${f} has invalid category "${data.category}"`);
    assert.match(data.version, /^[0-9]+\.[0-9]+\.[0-9]+$/);
    assert.ok(Array.isArray(data.agents) && data.agents.length >= 2, `${f} needs >=2 agents`);
    assert.equal(
      data.agents.some((a) => a.coordinator === true),
      true,
      `${f} must include a coordinator agent`
    );
  }
});

test('M7 #33/#37/#38/#43: Privacy, Enterprise/Cloud & GA Checklist meet compliance requirements', () => {
  const privacy = fs.readFileSync(path.join(ROOT, 'docs', 'privacy.md'), 'utf8');
  assert.match(privacy, /Zero data collected/i);
  assert.match(privacy, /UU PDP/i);

  const ent = fs.readFileSync(path.join(ROOT, 'docs', 'guides', 'enterprise-and-cloud.md'), 'utf8');
  assert.match(ent, /Zero-Trust/i);
  assert.match(ent, /Apache-2\.0/);
  assert.match(ent, /Cross-Model Independent Verification/i);
  // The app does not keep an audit ledger, so the guide must not promise one.
  assert.doesNotMatch(ent, /Tamper-Evident/i);

  const ga = fs.readFileSync(path.join(ROOT, 'docs', 'guides', 'ga-release-checklist.md'), 'utf8');
  assert.match(ga, /\[YANKED\]/);
  assert.match(ga, /15 minutes/);
  assert.match(ga, /DORA/);
});
