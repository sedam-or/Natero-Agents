'use strict';

/** One page for reading in Natero and for the PDF, so both always say the same. No scripts, no outside content. */

const fs = require('fs');
const path = require('path');

const WORDS = {
  id: {
    lang: 'id', report: 'Laporan', by: 'Disusun oleh', answer: 'Kesimpulan', metrics: 'Angka utama', findings: 'Temuan', done: 'Yang selesai', problems: 'Masalah',
    decisions: 'Perlu keputusan Anda', unknowns: 'Yang belum pasti', sources: 'Sumber dan bukti', contents: 'Isi', table: 'Lihat sebagai tabel', period: 'Periode', value: 'Nilai', source: 'Sumber',
    noSource: 'Sumber tidak dicantumkan', page: 'Halaman',
    verdict: { approve: 'Disarankan: setuju', revise: 'Disarankan: perbaiki dulu', block: 'Disarankan: hentikan', needs_human_decision: 'Menunggu keputusan Anda' },
  },
  en: {
    lang: 'en', report: 'Report', by: 'Written by', answer: 'Conclusion', metrics: 'Key numbers', findings: 'Findings', done: 'What is done', problems: 'Problems',
    decisions: 'Your decision is needed', unknowns: 'What is not certain', sources: 'Sources and evidence', contents: 'Contents', table: 'Show as a table', period: 'Period', value: 'Value', source: 'Source',
    noSource: 'No source given', page: 'Page',
    verdict: { approve: 'Advice: approve', revise: 'Advice: improve first', block: 'Advice: stop', needs_human_decision: 'Waiting for your decision' },
  },
};

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function languageOf(report) {
  if (WORDS[report.language]) return report.language;
  const text = `${report.title} ${report.executive_summary} ${(report.findings || []).join(' ')}`.toLowerCase();
  const id = (text.match(/\b(yang|dan|dengan|untuk|belum|tidak|sudah|dari|pada|akan|perlu)\b/g) || []).length;
  const en = (text.match(/\b(the|and|with|for|not|is|are|from|will|needs?)\b/g) || []).length;
  return id > en ? 'id' : 'en';
}

const clean = (v, max) => String(v ?? '').trim().slice(0, max);
const list = (v, max, chars = 400) => (Array.isArray(v) ? v : []).map((x) => clean(x, chars)).filter(Boolean).slice(0, max);

/** Optional parts an agent may add. A series keeps only real numbers, so a gap is never drawn as zero. */
function normalizeExtras(payload = {}) {
  const metrics = (Array.isArray(payload.metrics) ? payload.metrics : []).slice(0, 6).map((m) => ({
    label: clean(m?.label, 60),
    value: clean(m?.value, 30),
    change: clean(m?.change, 80),
    source: clean(m?.source, 160),
    unit: clean(m?.unit, 20),
    chart: m?.chart === 'bar' ? 'bar' : 'line',
    series: (Array.isArray(m?.series) ? m.series : [])
      .filter((p) => p && typeof p.value === 'number' && Number.isFinite(p.value) && clean(p.label, 40))
      .slice(0, 31)
      .map((p) => ({ label: clean(p.label, 40), value: p.value })),
  })).filter((m) => m.label && m.value);
  const sources = (Array.isArray(payload.sources) ? payload.sources : []).slice(0, 25).map((s) => ({
    title: clean(s?.title || s?.url, 200),
    url: /^https?:\/\//i.test(String(s?.url || '')) ? clean(s.url, 600) : '',
    note: clean(s?.note, 200),
  })).filter((s) => s.title);
  return {
    metrics,
    done: list(payload.done, 8),
    problems: list(payload.problems, 8),
    unknowns: list(payload.unknowns, 6),
    sources,
    language: WORDS[payload.language] ? payload.language : '',
  };
}

function ticks(min, max) {
  const span = max - min || Math.abs(max) || 1;
  const raw = span / 3;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * mag).find((n) => n >= raw);
  const out = [];
  for (let v = Math.floor(min / step) * step; v < max + step; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}

function chart(metric, words, number) {
  const points = metric.series;
  const W = 640;
  const H = 210;
  const T = 18;
  const B = 34;
  const values = points.map((p) => p.value);
  const scale = ticks(Math.min(0, ...values), Math.max(0, ...values));
  const lo = scale[0];
  const hi = scale[scale.length - 1];
  const show = (v) => number.format(v);
  // Room for the longest number beside the plot, at about 8 units a character.
  const room = (list) => Math.max(...list.map((v) => show(v).length)) * 8 + 16;
  const L = Math.max(64, room(scale));
  const R = Math.max(76, metric.chart === 'bar' ? 0 : room([values[values.length - 1]]));
  const y = (v) => T + (H - T - B) * (1 - (v - lo) / (hi - lo || 1));
  const slot = (W - L - R) / points.length;
  const x = (i) => (metric.chart === 'bar' || points.length === 1 ? L + slot * (i + 0.5) : L + ((W - L - R) * i) / (points.length - 1));
  const every = Math.ceil(points.length / 7);
  const last = points.length - 1;
  const grid = scale.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="${v === 0 ? 'axis' : 'grid'}"/><text x="${L - 10}" y="${y(v) + 4}" text-anchor="end">${esc(show(v))}</text>`).join('');
  const labels = points.map((p, i) => (i % every === 0 || i === last) && !(i !== last && last - i < every) ? `<text x="${x(i)}" y="${H - 10}" text-anchor="middle">${esc(p.label)}</text>` : '').join('');
  let marks;
  if (metric.chart === 'bar') {
    const w = Math.min(24, slot - 2);
    marks = points.map((p, i) => {
      const top = Math.min(y(p.value), y(0));
      const h = Math.max(1, Math.abs(y(p.value) - y(0)));
      const r = Math.min(4, h, w / 2);
      const left = x(i) - w / 2;
      const d = p.value >= 0
        ? `M${left},${top + h}V${top + r}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}V${top + h}Z`
        : `M${left},${top}V${top + h - r}q0,${r} ${r},${r}h${w - 2 * r}q${r},0 ${r},${-r}V${top}Z`;
      const label = points.length <= 8 ? `<text class="strong" x="${x(i)}" y="${p.value >= 0 ? top - 6 : top + h + 14}" text-anchor="middle">${esc(show(p.value))}</text>` : '';
      return `<path d="${d}" class="mark"><title>${esc(p.label)}: ${esc(show(p.value))}</title></path>${label}`;
    }).join('');
  } else {
    marks = `<path class="line" d="${points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join('')}"/>${points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.value)}" r="${i === last ? 4.5 : 9}" class="${i === last ? 'dot' : 'hit'}"><title>${esc(p.label)}: ${esc(show(p.value))}</title></circle>`).join('')}<text class="strong" x="${x(last) + 10}" y="${y(points[last].value) + 4}">${esc(show(points[last].value))}</text>`;
  }
  const first = points[0];
  const summary = `${metric.label}: ${first.label} ${show(first.value)}, ${points[last].label} ${show(points[last].value)}`;
  return `<figure><figcaption>${esc(metric.label)}${metric.unit ? ` (${esc(metric.unit)})` : ''}</figcaption>
<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(summary)}">${grid}${marks}${labels}</svg>
<details><summary>${words.table}</summary><table><thead><tr><th scope="col">${words.period}</th><th scope="col">${words.value}${metric.unit ? ` (${esc(metric.unit)})` : ''}</th></tr></thead><tbody>${points.map((p) => `<tr><td>${esc(p.label)}</td><td>${esc(show(p.value))}</td></tr>`).join('')}</tbody></table></details></figure>`;
}

let fontCss = null;
function fonts() {
  if (fontCss !== null) return fontCss;
  const face = (family, file, weight) => {
    try {
      return `@font-face{font-family:${family};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, 'fonts', file)).toString('base64')}) format('woff2');font-weight:${weight}}`;
    } catch {
      return '';
    }
  };
  fontCss = face('Schibsted', 'schibsted-grotesk-latin-wght-normal.woff2', '400 900') + face('Figtree', 'figtree-latin-wght-normal.woff2', '300 900');
  return fontCss;
}

const CSS = `
:root{--ink:#10261c;--soft:#4b6156;--line:#d5e3da;--paper:#fff;--tint:#eef7f1;--green:#17734a;--deep:#0d3b28;--warn:#8a4b00;--warn-tint:#fdf3e2}
*{box-sizing:border-box}html{background:var(--tint)}
body{margin:0;color:var(--ink);font:17px/1.6 Figtree,system-ui,sans-serif;overflow-wrap:break-word}
main{max-width:860px;margin:32px auto;background:var(--paper);border-radius:20px;overflow:hidden}
header{background:var(--deep);color:#fff;padding:44px 56px 40px}
header p{margin:0;color:#cfe6d9;font-size:15px}
h1{font:700 36px/1.15 Schibsted,system-ui,sans-serif;margin:14px 0 18px;letter-spacing:-.01em;text-wrap:balance}
.verdict{display:inline-block;margin-top:20px;padding:6px 14px;border-radius:999px;background:#fff;color:var(--deep);font-weight:650;font-size:15px}
.body{padding:12px 56px 56px}
section{margin-top:36px}h2{font:700 23px/1.25 Schibsted,system-ui,sans-serif;margin:0 0 12px}
.answer{font-size:21px;line-height:1.5;margin:0;max-width:36em}
ul,ol{margin:0;padding-left:22px}li{margin:8px 0;padding-left:4px}li::marker{color:var(--green)}
.decide{background:var(--warn-tint);border-radius:14px;padding:22px 26px}.decide h2{color:var(--warn)}.decide li::marker{color:var(--warn);font-weight:700}
.numbers{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:0 32px;margin:0}
.numbers>div{border-top:2px solid var(--green);padding:12px 0 18px}
dt{font-size:15px;color:var(--soft)}dd{margin:0}.big{font:700 32px/1.2 Schibsted,system-ui,sans-serif}.note{font-size:15px;color:var(--soft)}
figure{margin:28px 0 0;break-inside:avoid}figcaption{font-weight:650;margin-bottom:6px}
svg{display:block;width:100%;height:auto}svg text{font:13px Figtree,system-ui,sans-serif;fill:var(--soft)}svg .strong{fill:var(--ink);font-weight:650}
.grid{stroke:#e3ece6}.axis{stroke:#a9bdb1}.line{fill:none;stroke:var(--green);stroke-width:2;stroke-linejoin:round;stroke-linecap:round}.mark{fill:var(--green)}.dot{fill:var(--green);stroke:#fff;stroke-width:2}.hit{fill:transparent}
summary{cursor:pointer;color:var(--green);font-size:15px;margin-top:6px}summary:focus-visible,a:focus-visible{outline:3px solid var(--green);outline-offset:3px;border-radius:4px}
table{border-collapse:collapse;margin-top:8px;width:100%;font-size:15px}th,td{text-align:left;border-bottom:1px solid var(--line);padding:6px 8px}td:last-child,th:last-child{text-align:right;font-variant-numeric:tabular-nums}
a{color:var(--green)}.sources{font-size:16px}.sources span{display:block;color:var(--soft);font-size:15px}
nav{display:none}
@media (max-width:640px){header,.body{padding-left:24px;padding-right:24px}main{margin:0;border-radius:0}h1{font-size:29px}}
@media print{
@page{size:A4;margin:18mm 17mm 20mm}
html,body{background:#fff}body{font-size:11.5pt;line-height:1.5}main{max-width:none;margin:0;border-radius:0}
header{border-radius:14px;padding:26pt 28pt;-webkit-print-color-adjust:exact;print-color-adjust:exact}h1{font-size:27pt}header p,.verdict{font-size:10.5pt}
.body{padding:0}.answer{font-size:14pt}h2{font-size:16pt;break-after:avoid}section{margin-top:22pt}li,.numbers>div{break-inside:avoid}
.decide{break-inside:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact}.big{font-size:21pt}dt,.note,.sources,.sources span,table{font-size:10.5pt}
.mark,.dot{-webkit-print-color-adjust:exact;print-color-adjust:exact}details{display:none}
.long nav{display:block;margin-top:22pt;break-inside:avoid}.long nav ol{columns:2;column-gap:28pt;padding-left:18pt}.long nav a{color:var(--ink);text-decoration:none}
}`;

function renderReport(report, { project = '' } = {}) {
  const words = WORDS[languageOf(report)];
  const number = new Intl.NumberFormat(words.lang === 'id' ? 'id-ID' : 'en-US', { maximumFractionDigits: 2 });
  const date = new Date(report.created_at || Date.now());
  const when = new Intl.DateTimeFormat(words.lang === 'id' ? 'id-ID' : 'en-GB', { dateStyle: 'long' }).format(date);
  const bullets = (items) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
  const metrics = report.metrics || [];
  const parts = [];
  const add = (key, html, extra = '') => parts.push({ key, title: words[key], html, extra });
  if ((report.decisions_needed || []).length) add('decisions', `<ol>${report.decisions_needed.map((d) => `<li>${esc(d)}</li>`).join('')}</ol>`, ' class="decide"');
  if (metrics.length) {
    add('metrics', `<dl class="numbers">${metrics.map((m) => `<div><dt>${esc(m.label)}</dt><dd><span class="big">${esc(m.value)}</span>${m.change ? `<div class="note">${esc(m.change)}</div>` : ''}<div class="note">${m.source ? `${words.source}: ${esc(m.source)}` : words.noSource}</div></dd></div>`).join('')}</dl>${metrics.filter((m) => m.series.length > 1).map((m) => chart(m, words, number)).join('')}`);
  }
  if ((report.findings || []).length) add('findings', bullets(report.findings));
  if ((report.done || []).length) add('done', bullets(report.done));
  if ((report.problems || []).length) add('problems', bullets(report.problems));
  if ((report.unknowns || []).length) add('unknowns', bullets(report.unknowns));
  const evidence = (report.evidence_refs || []).map((e) => `<li>${esc(e)}</li>`);
  const sources = (report.sources || []).map((s) => `<li>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noreferrer">${esc(s.title)}</a>` : esc(s.title)}${s.note ? `<span>${esc(s.note)}</span>` : ''}</li>`);
  if (evidence.length || sources.length) add('sources', `<ol class="sources">${[...sources, ...evidence].join('')}</ol>`);
  const long = parts.length >= 5;
  // What the user has to decide belongs on the first page, before the list of what follows.
  const lead = parts.filter((p) => p.key === 'decisions');
  const rest = parts.filter((p) => p.key !== 'decisions');
  const section = (p) => `<section id="${p.key}"${p.extra} aria-labelledby="h-${p.key}"><h2 id="h-${p.key}">${p.title}</h2>${p.html}</section>`;
  return `<!doctype html><html lang="${words.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(report.title)}</title><style>${fonts()}${CSS}</style></head>
<body${long ? ' class="long"' : ''}><main><header><p>${words.report}${project ? ` · ${esc(project)}` : ''} · ${esc(when)}</p><h1>${esc(report.title)}</h1><p>${words.by} ${esc(report.author_agent || 'CEO Lead')}</p><span class="verdict">${words.verdict[report.verdict] || words.verdict.needs_human_decision}</span></header>
<div class="body"><section aria-labelledby="h-answer"><h2 id="h-answer">${words.answer}</h2><p class="answer">${esc(report.executive_summary)}</p></section>
${lead.map(section).join('')}
<nav aria-label="${words.contents}"><h2>${words.contents}</h2><ol>${rest.map((p) => `<li><a href="#h-${p.key}">${p.title}</a></li>`).join('')}</ol></nav>
${rest.map(section).join('\n')}</div></main></body></html>`;
}

function pdfOptions(report, { project = '' } = {}) {
  const words = WORDS[languageOf(report)];
  return {
    pageSize: 'A4',
    printBackground: true,
    preferCSSPageSize: true,
    generateTaggedPDF: true,
    generateDocumentOutline: true,
    displayHeaderFooter: true,
    headerTemplate: '<span></span>',
    footerTemplate: `<div style="width:100%;margin:0 17mm;font:8pt sans-serif;color:#4b6156;display:flex;justify-content:space-between"><span>${esc(project || report.title).slice(0, 90)}</span><span>${words.page} <span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
  };
}

function pdfName(report) {
  const base = String(report.title).normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 80) || 'laporan';
  return `${String(report.created_at || new Date().toISOString()).slice(0, 10)}-${base}.pdf`;
}

module.exports = { renderReport, normalizeExtras, pdfOptions, pdfName, languageOf };
