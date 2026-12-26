'use strict';

/**
 * What a running agent is doing, read from its terminal. "Running" alone says nothing to the user.
 *
 * A permission question is remembered until the user answers: a TUI keeps repainting its spinner
 * after asking, which pushes the question out of any tail of the output.
 */
// Spaces are optional: a TUI that moves the cursor between words leaves none once colour codes are stripped.
const PERMISSION_PROMPT_RE =
  /requesting\s*permission\s*for|yes,\s*(and\s*)?don'?t\s*ask\s*again|tool\s*permission\s*command\s*code\s*needs|do\s*you\s*want\s*to\s*(proceed|make\s*this\s*edit)\?|\(y\/n\)/i;
const QUIET_AFTER_MS = 8000;

/** Keys that answer a question. Moving the cursor between the choices does not. */
const answersPrompt = (data) => /^\x1b$|^[^\x1b]*[\r\n\x03123456789yn]/i.test(String(data));

/** CommandCode rewrites the window title while idle; that is not the agent doing anything. */
const hasVisibleText = (chunk) =>
  String(chunk)
    .replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)?/g, '')
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]|\x1b./g, '')
    .replace(/[\x00-\x20]/g, '') !== '';

function activityOf({ startedAt, firstByteAt, lastByteAt, asking = false }, now = Date.now()) {
  if (!firstByteAt) return 'starting';
  if (asking) return 'needs-you';
  return now - (lastByteAt || startedAt) < QUIET_AFTER_MS ? 'working' : 'waiting';
}

module.exports = { activityOf, hasVisibleText, answersPrompt, PERMISSION_PROMPT_RE, QUIET_AFTER_MS };
