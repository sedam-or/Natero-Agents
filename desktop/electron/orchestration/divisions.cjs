'use strict';

/**
 * How each division of a one-person company works, and the checks a ticket must pass.
 *
 * Rules are few on purpose. A check is only required when the ticket puts something in public,
 * releases software, touches personal data, signs or spends. Other work stays with one agent.
 * Checks are enforced here: a prompt can be forgotten, a refused move cannot.
 */

const DIVISIONS = [
  {
    id: 'gtm',
    name: 'GTM',
    match: /gtm|growth|market|sales|seo|content|ads|brand|social|copy/i,
    starts: 'A goal, who it is for, a budget and the claims that may be used.',
    steps: ['Read the market and the customers', 'Decide the message', 'Make content and ads', 'Launch after approval', 'Measure and write what was learned'],
    checks: ['claims', 'brand'],
    asks: 'Publishing, spending and contacting people.',
    delivers: 'Material, a paused campaign or post, and a report with sources.',
    measures: 'Cost per customer, share of visitors who sign up, and orders. Never clicks alone.',
  },
  {
    id: 'legal',
    name: 'Legal and GRC',
    match: /legal|compliance|grc|privacy|risk|contract|governance/i,
    starts: 'What will change, which data and countries it touches, and who the supplier is.',
    steps: ['List the duties', 'Name the risk and who carries it', 'Choose a control', 'Keep the proof', 'Set a date to look again'],
    checks: [],
    asks: 'Every legal decision. Contracts, tax, disputes and data leaks go to a professional.',
    delivers: 'A draft, a list of risks with their controls, and proof. Not legal advice.',
    measures: 'Open high risks, controls without proof, and overdue reviews.',
  },
  {
    id: 'qa',
    name: 'QA',
    match: /\bqa\b|quality|test|review/i,
    starts: 'Criteria that were written before the work, and the result to check.',
    steps: ['Pick the parts with the highest risk', 'Write the test plan', 'Run automatic tests', 'Explore by hand', 'Report bugs and test again after the fix'],
    checks: [],
    asks: 'Accepting a known bug.',
    delivers: 'Pass or fail for each criterion, with proof someone else can repeat.',
    measures: 'Bugs found after release, and checks that had to be repeated.',
  },
  {
    id: 'engineering',
    name: 'Engineering and DevSecOps',
    match: /engineer|develop|front|back|devops|sre|security|infra|mobile|data eng|architect|\bdev\b|ops/i,
    starts: 'A ticket with criteria, the design, and what may not break.',
    steps: ['Reproduce or design', 'Write code with tests in a branch', 'Review', 'Staging', 'Release with a way back', 'Watch it'],
    checks: ['qa'],
    asks: 'Merging, production, deleting data and new paid services.',
    delivers: 'A pull request, test results, and how to undo it.',
    measures: 'Time to production, failed releases, and time to recover.',
  },
  {
    id: 'product',
    name: 'Product and Design',
    match: /product|design|ui|ux|research/i,
    starts: 'A user problem with its evidence.',
    steps: ['Describe the problem', 'Choose what matters most', 'Write requirements', 'Prototype', 'Compare the result with the design'],
    checks: [],
    asks: 'Priorities, and dropping something that was promised.',
    delivers: 'Requirements with criteria, a prototype, and what was left out.',
    measures: 'People who reach their goal, and features that are used again.',
  },
  {
    id: 'finance',
    name: 'Finance',
    match: /financ|account|billing|payment|budget/i,
    starts: 'Bank and payment exports, invoices and budgets.',
    steps: ['Collect', 'Match with the bank', 'Compare with the budget', 'Warn before a limit', 'Close the month'],
    checks: [],
    asks: 'Every payment, refund and price change. Tax questions go to a professional.',
    delivers: 'Cash position, spending per campaign and tool, and open invoices.',
    measures: 'Months of cash left, spending against budget, and unmatched entries.',
  },
  {
    id: 'support',
    name: 'Support',
    match: /support|customer|success|community/i,
    starts: 'A message from a customer.',
    steps: ['Sort by urgency', 'Look for a known answer', 'Draft a reply', 'Turn a bug into a ticket', 'Tell Product what returns often'],
    checks: [],
    asks: 'Sending a reply, refunds and promises.',
    delivers: 'A draft reply, a linked ticket, and a list of repeated questions.',
    measures: 'Time to first reply, and customers who come back with the same problem.',
  },
  {
    id: 'data',
    name: 'Data and Knowledge',
    match: /data|analyt|knowledge|docs|insight/i,
    starts: 'A question, and the source that can answer it.',
    steps: ['Write down what the number means', 'Take it from its source', 'Check gaps and doubles', 'Record it', 'Save decisions in project memory'],
    checks: [],
    asks: 'Sharing personal data.',
    delivers: 'Numbers with source and date, and what is not known.',
    measures: 'Numbers without a source, and reports that had to be corrected.',
  },
];

const CHECKS = {
  qa: { label: 'QA test', by: /\bqa\b|quality|test|review/i, proof: 'Which criteria were tested, how, and the result.' },
  claims: { label: 'Claims and legal', by: /legal|compliance|grc|privacy|review/i, proof: 'Each claim with its source, plus licences and required labels.' },
  brand: { label: 'Brand', by: /brand|design|creative|review/i, proof: 'Name, logo, tone, sizes and spelling were compared with the brand.' },
  privacy: { label: 'Personal data', by: /legal|compliance|grc|privacy|security/i, proof: 'Which data, why, how long, who can see it, and how it is deleted.' },
  security: { label: 'Security', by: /security|devsecops|review/i, proof: 'What was attacked or scanned, and what was found.' },
};

const TRIGGERS = [
  { checks: ['claims', 'brand'], words: /\b(publish|launch|campaign|advert\w*|\bads?\b|poster|press release|landing page|iklan|kampanye|terbitkan|publikasi|promosi|brosur|baliho)\b/i },
  { checks: ['qa'], words: /\b(release|deploy\w*|production|hotfix|rollback|rilis|produksi)\b/i },
  { checks: ['privacy'], words: /\b(personal data|customer (data|emails?|list)|data pribadi|data pelanggan|email pelanggan|nik|ktp)\b/i },
  { checks: ['qa', 'security'], words: /\b(login|password|auth\w*|payment|checkout|kata sandi|pembayaran)\b/i },
];

function divisionFor(text) {
  // The more specific divisions come first; Engineering matches many words.
  const order = ['qa', 'legal', 'finance', 'support', 'product', 'gtm', 'data', 'engineering'];
  const value = String(text || '');
  return order.map((id) => DIVISIONS.find((d) => d.id === id)).find((d) => d.match.test(value)) || null;
}

/** Checks for a new ticket: what its title calls for, plus what its author asked for. */
function checksFor({ title = '', checks = [] } = {}) {
  // The title says what the ticket delivers. A description also mentions things around it.
  const text = String(title);
  const wanted = new Set((Array.isArray(checks) ? checks : []).filter((c) => Object.hasOwn(CHECKS, c)));
  for (const t of TRIGGERS) if (t.words.test(text)) t.checks.forEach((c) => wanted.add(c));
  return [...wanted].map((id) => ({ id, status: 'open', by: null, by_id: null, note: '', evidence: [], at: null }));
}

const openChecks = (task) => (Array.isArray(task.checks) ? task.checks : []).filter((c) => c.status !== 'passed');

const nameOf = (agent) => `${agent.role || ''} ${agent.name || ''}`;

/** Someone who did not make the work, preferably with the right role. */
function checkersFor(room, task, id) {
  const makers = new Set([task.maker_agent_id, task.assigned_agent_id].filter(Boolean));
  const others = (room.agents || []).filter((a) => !makers.has(a.id));
  const fit = others.filter((a) => CHECKS[id].by.test(nameOf(a)));
  return fit.length ? fit : others.filter((a) => a.coordinator);
}

function recordCheck(room, task, input, agent, now = new Date().toISOString()) {
  const fail = (code, error, status = 400) => ({ ok: false, code, error, status });
  const label = task.ticket_id || task.id;
  const id = String(input.check || '');
  if (!CHECKS[id]) return fail('UNKNOWN_CHECK', `Choose one of: ${Object.keys(CHECKS).join(', ')}.`);
  if (!['pass', 'fail'].includes(input.verdict)) return fail('VALIDATION_ERROR', 'The verdict is "pass" or "fail".');
  if (agent && [task.maker_agent_id, task.assigned_agent_id].includes(agent.id)) {
    const who = checkersFor(room, task, id).map((a) => a.name);
    return fail('MAKER_CANNOT_CHECK', `You worked on ${label}, so someone else has to check it${who.length ? `: ${who.join(' or ')}` : '. No other agent can, so ask the user'}.`, 403);
  }
  if (agent && !checkersFor(room, task, id).some((a) => a.id === agent.id)) {
    return fail('NOT_ALLOWED', `${CHECKS[id].label} is for ${checkersFor(room, task, id).map((a) => a.name).join(' or ') || 'the user'}.`, 403);
  }
  const evidence = (Array.isArray(input.evidence) ? input.evidence : []).map((e) => String(e || '').trim().slice(0, 300)).filter(Boolean).slice(0, 10);
  const note = String(input.note || '').trim().slice(0, 800);
  if (input.verdict === 'pass' && evidence.length === 0) return fail('EVIDENCE_MISSING', `A pass needs proof. ${CHECKS[id].proof}`);
  if (input.verdict === 'fail' && !note) return fail('VALIDATION_ERROR', 'Say what has to change.');
  const entry = { id, status: input.verdict === 'pass' ? 'passed' : 'failed', by: agent?.name || 'User', by_id: agent?.id || null, note, evidence, at: now };
  const list = Array.isArray(task.checks) ? task.checks : [];
  task.checks = list.some((c) => c.id === id) ? list.map((c) => (c.id === id ? entry : c)) : [...list, entry];
  // Work that changes after a check has to be checked again, so a failed ticket goes back open.
  if (entry.status === 'failed') task.status = 'in-progress';
  if (task.stalled_at) {
    task.blocked_reason = null;
    task.stalled_at = null;
  }
  task.updated_at = now;
  return { ok: true, task, open: openChecks(task).map((c) => c.id) };
}

/*
 * What a division may not do (R-13). Checked in code, because a prompt can be forgotten.
 * A role that also builds software is never treated as a business role.
 */
const BUSINESS = ['gtm', 'legal', 'finance', 'support'];
const TECHNICAL = ['engineering', 'qa'];
const BUILDS = /engineer|develop|devops|\bsre\b|architect|programmer|\bdev\b/i;
const CODE_FILE = /\.(c|m)?[jt]sx?$|\.(py|go|rs|java|kt|rb|php|sh|sql|vue|svelte|swift|c|cpp|h)$|(^|\/)(package(-lock)?\.json|Dockerfile)$|^\.github\/|(^|\/)src\//i;
const AD_TOOL = /(^|[_\-. ])ads?([_\-. ]|$)|campaign|ad_?set|iklan|kampanye/i;

function sideOf(agent) {
  if (!agent || agent.coordinator) return null;
  const id = divisionFor(nameOf(agent))?.id;
  if (BUSINESS.includes(id) && !BUILDS.test(nameOf(agent))) return 'business';
  return TECHNICAL.includes(id) ? 'technical' : null;
}

/** Why this work may not be handed over by this maker, or null. */
function codeRefusal(maker, files) {
  if (sideOf(maker) !== 'business') return null;
  const code = (files || []).filter((f) => CODE_FILE.test(f));
  return code.length ? `${maker.name} works in a business division and may not change code: ${code.slice(0, 5).join(', ')}. Ask an engineering agent to make this change.` : null;
}

/** Why this agent may not call this connected tool, or null. */
function toolRefusal(agent, toolName) {
  if (sideOf(agent) !== 'technical' || !AD_TOOL.test(String(toolName || ''))) return null;
  return `${agent.name} works in a technical division and may not use advertising tools.`;
}

/** Checks that an action calls for, whatever the ticket was titled (R-80). */
const ACTIONS = [
  { checks: ['claims', 'brand'], words: /\b(publish|post|campaign|advert\w*|ads?|iklan|kampanye)\b/i },
  { checks: ['qa'], words: /\b(deploy|release|rollout|rollback)\b/i },
  { checks: ['privacy'], words: /\b(send|email|contact|contacts|subscriber|customer|message)\b/i },
  { checks: ['qa', 'security'], words: /\b(payment|charge|refund|invoice|checkout|payout)\b/i },
];

/** Adds what is missing to the ticket and returns the ids that were added. */
function addChecksForAction(task, toolName) {
  const words = String(toolName || '').replace(/[_\-.]+/g, ' ');
  const have = new Set((task.checks || []).map((c) => c.id));
  const added = [...new Set(ACTIONS.filter((a) => a.words.test(words)).flatMap((a) => a.checks))].filter((id) => !have.has(id));
  if (added.length) task.checks = [...(task.checks || []), ...added.map((id) => ({ id, status: 'open', by: null, by_id: null, note: '', evidence: [], at: null }))];
  return added;
}

/** Why a ticket may not go into the project folder yet, or null (R-31). */
function mergeRefusal(task) {
  if (!task) return 'This ticket is no longer on the board.';
  if (task.status !== 'done') return 'Approve this ticket before you merge it.';
  const failed = (task.checks || []).find((c) => c.status === 'failed');
  return failed ? `The ${CHECKS[failed.id]?.label || failed.id} check did not pass.` : null;
}

/** Refuses review until the checks are there. The user can always decide otherwise in the app. */
/** After a passed check: who has to know, so a ticket with several checks does not stop after the first. */
function afterPass(room, task, checkedBy) {
  const label = task.ticket_id || task.id;
  const next = openChecks(task)[0];
  if (!next) {
    const maker = (room.agents || []).find((a) => a.id === (task.maker_agent_id || task.assigned_agent_id));
    return maker ? { agent: maker, onlyIfRunning: true, text: `All checks of ${label} passed. If the ticket has steps left that waited for them, do those now. If not, there is nothing to do.` } : null;
  }
  const who = checkersFor(room, task, next.id);
  // The same person may do several checks; the answer to this call already tells them what is open.
  if (who.some((a) => a.id === checkedBy?.id)) return null;
  if (who.length === 0) return { user: `Nobody on the team can do the ${CHECKS[next.id].label} check. Check it yourself, or add an agent for it.` };
  return {
    agent: who[0],
    text: `${label} now waits for your ${CHECKS[next.id].label} check. ${CHECKS[next.id].proof} Record it with the Natero tool tasks_check: ticket "${label}", check "${next.id}", verdict "pass" with evidence, or "fail" with a note.`,
  };
}

function gate(room, task, agent) {
  const open = openChecks(task);
  if (!agent || open.length === 0) return { ok: true };
  const lines = open.map((c) => {
    const who = checkersFor(room, task, c.id).filter((a) => a.id !== agent.id).map((a) => a.name);
    return `${CHECKS[c.id].label} (${c.id}${c.status === 'failed' ? ', failed' : ''}): ${who.length ? `ask ${who.join(' or ')}` : 'ask the user with tasks_update decision_prompt'}`;
  });
  return {
    ok: false,
    code: 'CHECKS_OPEN',
    status: 409,
    error: `${task.ticket_id || 'This ticket'} is not ready for review. Still open: ${lines.join('; ')}. Hand it over with tasks_handoff; they record the result with tasks_check.`,
  };
}

/** A few lines for the brief, only about the agent's own division and the open checks. */
function briefLines(agent, task = null) {
  const out = [];
  const d = divisionFor(agent ? nameOf(agent) + ` ${agent.scope?.wing || ''}` : '');
  if (d) {
    out.push(`How ${d.name} works: ${d.steps.join(', then ').replace(/, then ([^,]*)$/, ', then $1')}.`);
    out.push(`Start only with: ${d.starts} Deliver: ${d.delivers} Ask the user about: ${d.asks}`);
  }
  const open = task ? openChecks(task) : [];
  if (open.length) out.push(`Before review this ticket needs: ${open.map((c) => `${CHECKS[c.id].label} (${CHECKS[c.id].proof})`).join(' ')} Someone who did not make it records each with the Natero tool tasks_check (ticket, check: ${open.map((c) => c.id).join(' or ')}, verdict, evidence). A note alone does not count.`);
  return out;
}

const view = () => DIVISIONS.map(({ match, ...d }) => ({ ...d, match: match.source }));

module.exports = { DIVISIONS, CHECKS, divisionFor, checksFor, openChecks, checkersFor, recordCheck, afterPass, gate, briefLines, view, mergeRefusal, codeRefusal, toolRefusal, addChecksForAction };
