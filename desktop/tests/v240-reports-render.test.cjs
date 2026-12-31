'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { renderReport, normalizeExtras, pdfName, languageOf } = require('../electron/reports/report-page.cjs');
const { validate } = require('../electron/files/page-render.cjs');

const base = { title: 'Laporan <b>x</b>', verdict: 'approve', author_agent: 'CEO', created_at: '2026-12-29T00:00:00Z', executive_summary: 'Ini yang sudah selesai dan belum.', findings: [], decisions_needed: [], evidence_refs: [] };

test('report: text from agents cannot become markup, and links must be web addresses', () => {
  const extra = normalizeExtras({ sources: [{ title: '<img src=x onerror=1>', url: 'javascript:alert(1)' }, { title: 'Baik', url: 'https://example.com/?a=1&b=2' }] });
  const html = renderReport({ ...base, ...extra });
  assert.doesNotMatch(html, /<img|javascript:|<b>x/);
  assert.match(html, /href="https:\/\/example\.com\/\?a=1&amp;b=2"/);
  assert.equal(languageOf(base), 'id');
  assert.equal(pdfName(base), '2026-12-29-Laporan-bxb.pdf');
});

test('report: a gap in the data stays a gap, and a number without a source says so', () => {
  const [m] = normalizeExtras({ metrics: [{ label: 'Pesanan', value: '10', series: [{ label: 'a', value: 1 }, { label: 'b', value: null }, { label: 'c', value: '3' }, { label: 'd', value: 4 }] }] }).metrics;
  assert.deepEqual(m.series.map((p) => p.label), ['a', 'd']);
  assert.match(renderReport({ ...base, metrics: [m] }), /Sumber tidak dicantumkan/);
  // Flat, negative and single values must not break the chart.
  for (const values of [[0, 0], [5, 5], [-3, 4], [1e9, 2]]) {
    const html = renderReport({ ...base, metrics: normalizeExtras({ metrics: [{ label: 'x', value: '1', chart: 'bar', series: values.map((value, i) => ({ label: String(i), value })) }] }).metrics });
    assert.doesNotMatch(html, /NaN|Infinity/);
  }
});

test('page render: only project files, known formats and sane sizes', (t) => {
  const ws = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'natero-render-')));
  t.after(() => fs.rmSync(ws, { recursive: true, force: true }));
  fs.writeFileSync(path.join(ws, 'a.html'), '<p>x');
  const v = (o) => validate(ws, { path: 'a.html', out: 'o.png', ...o });
  assert.equal(v({}).ok, true);
  assert.equal(v({ out: '../o.png' }).ok, false);
  assert.equal(v({ path: '../../etc/passwd' }).ok, false);
  assert.equal(v({ out: 'o.exe' }).ok, false);
  assert.equal(v({ width: 99999 }).ok, false);
  assert.equal(v({ out: 'o.mp4' }).ok, false, 'needs a length');
  assert.equal(v({ out: 'o.mp4', seconds: 5, width: 1081 }).ok, false, 'odd size');
  assert.equal(v({ out: 'o.mp4', seconds: 5, audio: 'none.wav' }).ok, false);
  assert.equal(v({ out: 'o.mp4', seconds: 5 }).ok, true);
});

test('report: waiting for a decision means naming it, and publishing again replaces the open one', () => {
  const { validateExecutiveReport, addReport } = require('../electron/orchestration/milestone-engine.cjs');
  const base = { trigger: 'sprint_review', title: 'Iklan Desember', verdict: 'needs_human_decision', executive_summary: 'x', author_agent: 'CEO Lead' };
  assert.match(validateExecutiveReport(base).error, /does not say which/);
  for (const verdict of [undefined, 'Approve ']) assert.match(validateExecutiveReport({ ...base, verdict }).error, /does not say which/);
  const first = validateExecutiveReport({ ...base, decisions_needed: ['Pindahkan budget?'] }).report;
  const second = validateExecutiveReport({ ...base, title: 'iklan desember', decisions_needed: ['Pindahkan budget?', 'Jeda video?'] }).report;
  assert.deepEqual(addReport([first], second).map((r) => r.id), [second.id]);
  assert.equal(addReport([{ ...first, status: 'approved' }], second).length, 2, 'an answered report stays');
});

test('report: the decision comes right after the conclusion, before the contents', () => {
  const html = renderReport({ ...base, ...normalizeExtras({}), verdict: 'needs_human_decision', findings: ['f'], done: ['d'], problems: ['p'], unknowns: ['u'], decisions_needed: ['Lanjut?'] });
  const at = (text) => html.indexOf(text);
  assert.ok(at('id="h-answer"') < at('id="h-decisions"') && at('id="h-decisions"') < at('<nav ') && at('<nav ') < at('id="h-findings"'));
  assert.doesNotMatch(html, /href="#h-decisions"/);
});

test('report: long numbers fit beside the chart', () => {
  for (const chart of ['bar', 'line']) {
    const html = renderReport({ ...base, ...normalizeExtras({ metrics: [{ label: 'Biaya', value: 'x', chart, series: [{ label: 'a', value: 2980000000 }, { label: 'b', value: 3340000000 }] }] }) });
    const ends = [...html.matchAll(/<text x="([\d.]+)" y="[\d.]+" text-anchor="end">([^<]+)</g)];
    assert.ok(ends.length >= 3);
    for (const [, x, text] of ends) assert.ok(Number(x) >= text.length * 7, `${text} starts left of the page`);
    const end = html.match(/class="strong" x="([\d.]+)" y="[\d.]+">([^<]+)</);
    if (chart === 'line') assert.ok(Number(end[1]) + end[2].length * 7 <= 640);
  }
});
