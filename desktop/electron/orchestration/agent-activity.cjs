'use strict';

/**
 * What a running agent is doing, read from its terminal. "Running" alone says nothing to the user.
 *
 * A permission question is remembered until the user answers: a TUI keeps repainting its spinner
 * after asking, which pushes the question out of any tail of the output.
 */
// Spaces are optional: a TUI that moves the cursor between words leaves none once colour codes are stripped.
const PERMISSION_PROMPT_RE =
  /requesting\s*permission\s*for|allow\s*calling\s*this\s*tool\?|yes,\s*allow\s*tool\s*call|yes,\s*(and\s*)?don'?t\s*ask\s*again|command\s*code\s*needs\s*to\s*(execute|run|use|read|edit|write|create|delete|access|fetch)\b|no,\s*or\s*tell\s*command\s*code\s*what|tool\s*permission\s*command\s*code\s*needs|do\s*you\s*want\s*to\s*(proceed\s*\?|(make|create|run|write|delete)\s*this\b)|yes,\s*allow\s*all\s*edits|\(y\/n\)/i;
const QUIET_AFTER_MS = 8000;

/**
 * Whole phrases that CLIs print when the account has run out. Single words such as "quota" or "429"
 * are left out: an agent working on rate limits prints those all day.
 */
const QUOTA_MESSAGE_RE =
  /(you(?:'ve|\s*have)\s*(?:hit|reached|exceeded|used\s*up)\s*(?:your|the)\s*(?:[\w-]+\s*){0,3}(?:limit|quota)|(?:individual|weekly|daily|monthly|5-hour|usage)\s*(?:quota|limit)\s*reached|quota\s*limit\s*reached|quota\s*(?:exhausted|exceeded)\s*for\s*(?:this|your)|you\s*exceeded\s*your\s*current\s*quota|(?:insufficient|out\s*of|no\s*(?:more|remaining))\s*credits?\b|credit\s*balance\s*is\s*too\s*low)[^\n]{0,120}/i;

/** The CLI's own line about a used-up quota, or null. */
const quotaMessageIn = (plain) => QUOTA_MESSAGE_RE.exec(String(plain))?.[0].replace(/\s+/g, ' ').trim() || null;

/** CommandCode exits with 5 when rate limited and 10 when credits have run out. */
const quotaExit = (provider, code) => (provider === 'commandcode' || provider === 'cmd') && (code === 5 || code === 10);

/** Keys that answer a question. Moving the cursor between the choices does not. */
const answersPrompt = (data) => /^\x1b$|^[^\x1b]*[\r\n\x03123456789yn]/i.test(String(data));

/** CommandCode rewrites the window title while idle; that is not the agent doing anything. */
const hasVisibleText = (chunk) =>
  String(chunk)
    .replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)?/g, '')
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]|\x1b./g, '')
    .replace(/[\x00-\x20]/g, '') !== '';

function activityOf({ startedAt, firstByteAt, lastByteAt, asking = false, quota = null }, now = Date.now()) {
  if (!firstByteAt) return 'starting';
  if (asking) return 'needs-you';
  if (now - (lastByteAt || startedAt) < QUIET_AFTER_MS) return 'working';
  // Only an agent that has also gone quiet is stopped by its quota; one that quotes the phrase works on.
  return quota ? 'quota' : 'waiting';
}

/** The last error that the CLI itself printed on a line of its own, such as "Error: Connection error." */
function lastErrorIn(plain) {
  const lines = String(plain).split(/\r?\n/).slice(-80);
  const line = lines.reverse().find((l) => /^\W*(api\s+)?error:\s*\S/i.test(l));
  return line ? line.replace(/^\W+/, '').replace(/\s+/g, ' ').trim().slice(0, 160) : null;
}

const squeeze = (s) => String(s).replace(/[\s\u2500-\u257f\u2800-\u28ff│>]+/g, '');

/**
 * Did the CLI take over the typed text? It shows the beginning or the end in its input box, or a
 * line such as "[Pasted text #1]". Nothing of that means the text went into a screen still loading.
 */
function showsTyped(plain, text) {
  if (/\[?\s*pasted\s*(text|content|#?\d)/i.test(plain)) return true;
  const seen = squeeze(plain);
  const wanted = squeeze(text);
  if (!wanted) return true;
  // CommandCode folds a pasted text of several lines into "[First words… +3L]".
  for (const [, start] of String(plain).matchAll(/\[([^[\]\n]{2,60}?)\s*(?:…|\.{3})\s*\+\s*\d+\s*L(?:ines?)?\s*\]/gi)) {
    if (wanted.startsWith(squeeze(start))) return true;
  }
  const n = Math.min(14, wanted.length);
  return seen.includes(wanted.slice(0, n)) || seen.includes(wanted.slice(-n));
}

module.exports = { showsTyped, lastErrorIn, quotaMessageIn, quotaExit, activityOf, hasVisibleText, answersPrompt, PERMISSION_PROMPT_RE, QUIET_AFTER_MS };
