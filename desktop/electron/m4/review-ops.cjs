'use strict';

/**
 * Natero M4 — Review Ops, Commit Trailers, Undo Checkpoints & Strict Artifacts (#55)
 * Conversation-linked commit trailer formatter, Conventional Commit validator,
 * git-ref turn undo checkpoint spec, CI failure-to-fix routing envelope,
 * Mermaid securityLevel:'strict' sanitizer, and Artifacts registry validator.
 */

const { ok, err } = require('../core/result.cjs');
const {requireNonEmptyString } = require('../core/validation.cjs');
const MERMAID_ALLOWED_HEADERS = /^(?:flowchart|graph|sequenceDiagram|stateDiagram-v2|stateDiagram|classDiagram|erDiagram|xychart-beta)\b/;
const MERMAID_DANGEROUS_RE = /(?:<script|<\/script|javascript:|onerror\s*=|onload\s*=|click\s+\S+\s+(?:href\s+|call\s+)?["']?javascript:|click\s+\S+\s+href|%%\{[\s\S]*?['"]?securityLevel['"]?\s*:\s*['"]?loose)/i;

function sanitizeMermaidDiagram(source) {
  const srcRes = requireNonEmptyString(source, 'source', 32_000);
  if (!srcRes.ok) return srcRes;
  if (MERMAID_DANGEROUS_RE.test(srcRes.value)) {
    return err('UNSAFE_MERMAID', 'Mermaid source contains disallowed script, click handler, or loose security directive');
  }
  const firstNonComment = srcRes.value
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith('%%'));
  if (!firstNonComment || !MERMAID_ALLOWED_HEADERS.test(firstNonComment)) {
    return err('UNSUPPORTED_MERMAID_TYPE', 'Unsupported or missing Mermaid diagram type header');
  }
  return ok({
    securityLevel: 'strict',
    source: srcRes.value,
    diagramType: firstNonComment.split(/\s+/)[0],
  });
}

module.exports = { sanitizeMermaidDiagram };
