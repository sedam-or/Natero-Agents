#!/usr/bin/env node
'use strict';

/**
 * Natero — Native Stdio MCP Server
 * Automatically injected into agy (Antigravity CLI), claude, codex, and opencode sessions.
 * Speaks JSON-RPC 2.0 NDJSON over stdin/stdout and proxies every tool call to the
 * local Natero Electron HTTP orchestration server (NATERO_CTL_URL + NATERO_AGENT_TOKEN).
 */

const readline = require('readline');
const http = require('http');
const https = require('https');

const CTL_SOCKET = (process.env.NATERO_CTL_SOCKET || '').trim();
const CTL_URL = (process.env.NATERO_CTL_URL || '').replace(/\/+$/, '');
const AGENT_TOKEN = process.env.NATERO_AGENT_TOKEN || '';
const ROOM_ID = process.env.NATERO_ROOM_ID || '';
const AGENT_ID = process.env.NATERO_AGENT_ID || '';
const AGENT_NAME = process.env.NATERO_AGENT_NAME || 'Lead';
const ALLOWED_TOOLS_RAW = (process.env.NATERO_ALLOWED_TOOLS || '').trim();
const ALLOWED_TOOLS_SET = ALLOWED_TOOLS_RAW
  ? new Set(ALLOWED_TOOLS_RAW.split(',').map((s) => s.trim()).filter(Boolean))
  : null;

function isToolAllowed(toolName) {
  if (!ALLOWED_TOOLS_SET) return true;
  return ALLOWED_TOOLS_SET.has(toolName);
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

const PROVIDER_ENUM = [
  'commandcode',
  'antigravity',
  'claude',
  'codex',
  'opencode',
  'kilocode',
  'freebuff',
  'gemini',
  'kiro',
  'aider',
  'copilot',
  'goose',
  'qwen',
  'shell',
  'custom',
];

const WING_ENUM = ['executive', 'development', 'growth', 'qa', 'security', 'ops', 'custom'];
const ACCESS_ENUM = ['read-only', 'read-write'];
const SCOPE_SCHEMA = {
  type: 'object',
  description: 'Optional least-privilege workspace scope & guardrails enforced by Natero.',
  properties: {
    wing: { type: 'string', enum: WING_ENUM },
    access: { type: 'string', enum: ACCESS_ENUM },
    allowedPaths: { type: 'array', items: { type: 'string' } },
    deniedPaths: { type: 'array', items: { type: 'string' } },
    rules: { type: 'array', items: { type: 'string' } },
    noCodeEdit: { type: 'boolean' },
  },
  additionalProperties: false,
};

const MEMORY_MODE_ENUM = ['off', 'read', 'write', 'read-write'];
const CHECK_ENUM = ['qa', 'claims', 'brand', 'privacy', 'security'];
const TASK_STATUS_ENUM = ['todo', 'in-progress', 'review', 'done'];

/**
 * Tool definitions — strictly Gemini/Antigravity schema compliant (no empty string enum members).
 */
const TOOLS = [
  {
    name: 'agents_list',
    description:
      'List all agents in the active Natero project with their roles, CLI providers, live terminal status, session ID, and MCP connection state.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'agents_create',
    description:
      'Create a new custom agent in the active Natero project (unlimited count, unlimited system prompt, custom memory & capacities).',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Unique display name for the new agent.' },
        role: { type: 'string', description: 'Role identifier (e.g. frontend, backend, fullstack, qa, security, custom).' },
        provider: {
          type: 'string',
          enum: PROVIDER_ENUM,
          description: 'CLI runtime provider for this agent (default: antigravity).',
        },
        model: { type: 'string', description: 'Optional model override for the provider.' },
        custom_system_prompt: { type: 'string', description: 'Unlimited custom persona/system instructions.' },
        memory_mode: {
          type: 'string',
          enum: MEMORY_MODE_ENUM,
          description: 'Memory access mode (default: read-write).',
        },
        capabilities: {
          type: 'array',
          items: { type: 'string' },
          description: 'List of capabilities (e.g. ["shell","fs_read","fs_write","git","mcp"]).',
        },
        coordinator: { type: 'boolean', description: 'Whether this agent has coordinator/orchestrator privileges.' },
        auto_resume: { type: 'boolean', description: 'Auto-resume last conversation when opened (default: true).' },
        scope: SCOPE_SCHEMA,
      },
      required: ['name'],
      additionalProperties: false,
    },
  },
  {
    name: 'agents_update',
    description: 'Update an existing agent configuration (name, role, provider, model, system prompt, capabilities, auto_resume).',
    inputSchema: {
      type: 'object',
      properties: {
        agent: { type: 'string', description: 'Target agent name or UUID.' },
        name: { type: 'string', description: 'New display name.' },
        role: { type: 'string', description: 'New role identifier.' },
        provider: { type: 'string', enum: PROVIDER_ENUM, description: 'New CLI provider.' },
        model: { type: 'string', description: 'Model override.' },
        custom_system_prompt: { type: 'string', description: 'Updated custom system prompt.' },
        memory_mode: { type: 'string', enum: MEMORY_MODE_ENUM, description: 'Updated memory mode.' },
        capabilities: { type: 'array', items: { type: 'string' }, description: 'Updated capabilities list.' },
        coordinator: { type: 'boolean', description: 'Updated coordinator flag.' },
        auto_resume: { type: 'boolean', description: 'Updated auto-resume flag.' },
        scope: SCOPE_SCHEMA,
      },
      required: ['agent'],
      additionalProperties: false,
    },
  },
  {
    name: 'agents_delegate',
    description:
      'Delegate a task/prompt to another Natero agent. Automatically wakes/launches the target agent CLI if idle (cold-start) OR injects & submits the composed prompt into its running interactive CLI (warm-start) so it executes immediately without user intervention, and logs the delegation to Agent Mail.',
    inputSchema: {
      type: 'object',
      properties: {
        agent: { type: 'string', description: 'Target agent name or UUID.' },
        prompt: { type: 'string', description: 'Composed task prompt for the target agent to execute immediately.' },
        ticket: { type: 'string', description: 'Ticket ID this work belongs to. Its goal, dependencies and notes are sent along.' },
        subject: { type: 'string', description: 'Optional short summary/subject for Agent Mail & UI notification.' },
        from: { type: 'string', description: 'Optional sender agent name (defaults to caller).' },
        provider: {
          type: 'string',
          enum: PROVIDER_ENUM,
          description: 'Optional CLI provider override if waking an agent.',
        },
        force_fresh_session: {
          type: 'boolean',
          description: 'Start a brand new conversation instead of resuming the target agent previous session.',
        },
        allow_shell: {
          type: 'boolean',
          description: 'Allow delegating directly to a raw bash shell agent without auto-switching to an AI CLI.',
        },
      },
      required: ['agent', 'prompt'],
      additionalProperties: false,
    },
  },
  {
    name: 'agents_send',
    description:
      'Send a follow-up message or prompt directly to a target agent terminal (auto-launches if idle unless auto_launch is false, waits for TUI readiness, and submits cleanly with bracketed paste + Enter).',
    inputSchema: {
      type: 'object',
      properties: {
        agent: { type: 'string', description: 'Target agent name or UUID.' },
        message: { type: 'string', description: 'Message or instructions to send.' },
        from: { type: 'string', description: 'Optional sender agent name.' },
        no_enter: { type: 'boolean', description: 'If true, type text without pressing Enter.' },
        auto_launch: {
          type: 'boolean',
          description: 'If true (default), auto-launch the target agent if it is not currently running.',
        },
      },
      required: ['agent', 'message'],
      additionalProperties: false,
    },
  },
  {
    name: 'agents_output',
    description: 'Read recent ANSI-stripped terminal output from a sibling agent to inspect progress and results.',
    inputSchema: {
      type: 'object',
      properties: {
        agent: { type: 'string', description: 'Target agent name or UUID.' },
        lines: { type: 'integer', description: 'Number of trailing lines to read (default: 60).' },
      },
      required: ['agent'],
      additionalProperties: false,
    },
  },
  {
    name: 'agents_stop',
    description: 'Stop a running agent interactive CLI terminal cleanly.',
    inputSchema: {
      type: 'object',
      properties: {
        agent: { type: 'string', description: 'Target agent name or UUID.' },
      },
      required: ['agent'],
      additionalProperties: false,
    },
  },
  {
    name: 'context_get',
    description:
      'Your current brief from Natero: the milestone, your ticket with its criteria, results it builds on, notes, open work in your division, and news from other agents since you last looked. Call it before starting and when returning to work.',
    inputSchema: {
      type: 'object',
      properties: {
        ticket: { type: 'string', description: 'Optional ticket ID (e.g. TRL-S1-01) for its full details.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'memory_list',
    description: 'List project memory and the memory of your division, or your own private memory.',
    inputSchema: {
      type: 'object',
      properties: {
        agent: { type: 'string', description: 'Optional agent name or UUID; omit for shared project memory.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'memory_save',
    description: 'Propose a long-term memory. The user approves it before it is saved and shared. A memory with the same key replaces the earlier one. For news about current work, use tasks_update instead.',
    inputSchema: {
      type: 'object',
      properties: {
        key: { type: 'string', description: 'Short descriptive key/title for the memory note.' },
        content: { type: 'string', description: 'Full memory content.' },
        scope: { type: 'string', enum: ['project', 'division', 'agent'], description: 'Who may read it: the whole project (default), your division, or only you.' },
        division: { type: 'string', description: 'Coordinator only: another division for scope "division".' },
        agent: { type: 'string', description: 'Coordinator only: save it as the private memory of this agent.' },
        tags: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional list of tags.',
        },
      },
      required: ['key', 'content'],
      additionalProperties: false,
    },
  },
  {
    name: 'tasks_list',
    description: 'List tickets with owner, division, milestone, dependencies and recent notes.',
    inputSchema: {
      type: 'object',
      properties: {
        mine: { type: 'boolean', description: 'Only tickets assigned to you.' },
        status: { type: 'string', enum: TASK_STATUS_ENUM },
        division: { type: 'string', description: 'Only this division.' },
        milestone: { type: 'string', description: 'Only this milestone (ID or code).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'tasks_add',
    description: 'Create a new backlog ticket, optionally assigning it to an agent.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Ticket title.' },
        description: { type: 'string', description: 'Detailed ticket instructions or acceptance criteria.' },
        assign: { type: 'string', description: 'Optional agent name or UUID to assign.' },
        milestone: { type: 'string', description: 'Milestone ID or code this ticket belongs to.' },
        division: { type: 'string', description: 'Responsible division, if nobody is assigned yet.' },
        depends_on: { type: 'array', items: { type: 'string' }, description: 'Ticket IDs that must be done first.' },
        acceptance_criteria: { type: 'array', items: { type: 'string' }, description: 'Checks that must hold before it is done.' },
        checks: { type: 'array', items: { type: 'string', enum: CHECK_ENUM }, description: 'Reviews by someone else before the user sees it. Natero adds them itself for public material, releases, logins, payments and personal data. Leave out for small work.' },
      },
      required: ['title'],
      additionalProperties: false,
    },
  },
  {
    name: 'tasks_move',
    description: 'Move a ticket to another column. Move it to review when your work is finished; the user approves it as done.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Task ID (ticket_id like TRL-S1-01, full UUID, or unique prefix).' },
        status: { type: 'string', enum: TASK_STATUS_ENUM, description: 'New status column.' },
      },
      required: ['id', 'status'],
      additionalProperties: false,
    },
  },
  {
    name: 'tasks_update',
    description:
      'Share information on a ticket: a note that dependent agents and divisions will see, a blocker, a question for the user, finished criteria, or dependencies. Anyone may leave a note; other fields need the owner, the division head or the coordinator.',
    inputSchema: {
      type: 'object',
      properties: {
        ticket: { type: 'string', description: 'Ticket ID (e.g. TRL-S1-01).' },
        note: { type: 'string', description: 'What others need to know.' },
        kind: { type: 'string', enum: ['progress', 'question', 'decision', 'result'], description: 'Kind of note (default: progress).' },
        blocked_reason: { type: 'string', description: 'Why work cannot continue. Empty text removes the blocker.' },
        decision_prompt: { type: 'string', description: 'Question that only the user can answer.' },
        criteria_done: { type: 'array', items: { type: 'integer' }, description: 'Numbers of the acceptance criteria you verified, starting at 1.' },
        depends_on: { type: 'array', items: { type: 'string' }, description: 'Replaces the list of ticket IDs that must be done first.' },
        milestone: { type: 'string', description: 'Milestone ID or code.' },
        assign: { type: 'string', description: 'New owner. Coordinator, or the division head within the division.' },
      },
      required: ['ticket'],
      additionalProperties: false,
    },
  },
  {
    name: 'tasks_handoff',
    description:
      'Execute a bounded structured handoff for an explicit ticket (e.g. TRL-S1-01) to another agent with max-cycles guard, anti-circular check, automatic worktree git diff collection, touchedFiles, residualRisks, and testInstructions.',
    inputSchema: {
      type: 'object',
      properties: {
        ticket: { type: 'string', description: 'Explicit ticket_id (e.g. TRL-S1-01) or task UUID.' },
        to_agent: { type: 'string', description: 'Recipient agent name or ID (e.g. QA).' },
        feature_summary: { type: 'string', description: 'Concise summary of what was implemented or verified.' },
        touched_files: {
          type: 'array',
          items: { type: 'string' },
          description: 'Workspace-relative paths touched (auto-augmented from worktree git status when available).',
        },
        residual_risks: {
          type: 'array',
          items: { type: 'string' },
          description: 'Known residual risks, assumptions, or edge cases.',
        },
        test_instructions: {
          type: 'array',
          items: { type: 'string' },
          description: 'Concrete verification commands or test steps for the next agent.',
        },
        sources: { type: 'array', items: { type: 'string' }, description: 'Where facts and numbers come from.' },
        open_questions: { type: 'array', items: { type: 'string' }, description: 'What is not decided or not known.' },
        max_cycles: { type: 'integer', description: 'Optional max handoff cycles override (1-10, default 3).' },
      },
      required: ['ticket', 'to_agent', 'feature_summary', 'test_instructions'],
      additionalProperties: false,
    },
  },
  {
    name: 'tasks_check',
    description:
      'Record the result of a check on a ticket somebody else made: QA test, claims and legal, brand, personal data or security. A pass needs proof that others can repeat. A fail goes back to the maker.',
    inputSchema: {
      type: 'object',
      properties: {
        ticket: { type: 'string', description: 'Ticket ID.' },
        check: { type: 'string', enum: CHECK_ENUM },
        verdict: { type: 'string', enum: ['pass', 'fail'] },
        evidence: { type: 'array', items: { type: 'string' }, description: 'Files, commands with their result, or sources.' },
        note: { type: 'string', description: 'What you found. For a fail: what has to change.' },
      },
      required: ['ticket', 'check', 'verdict'],
      additionalProperties: false,
    },
  },
  {
    name: 'tasks_return',
    description: 'Send work that was handed to you back to its sender because something you need is missing.',
    inputSchema: {
      type: 'object',
      properties: { ticket: { type: 'string', description: 'Ticket ID.' }, missing: { type: 'array', items: { type: 'string' }, description: 'What is missing, one item each.' } },
      required: ['ticket', 'missing'],
      additionalProperties: false,
    },
  },
  {
    name: 'worktree_status',
    description: 'Inspect active per-task git worktrees, branches, dirty file counts, and remaining 24h TTL leases in the current workspace.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'mail_send',
    description: 'Send an Agent Mail message to another agent or the room inbox.',
    inputSchema: {
      type: 'object',
      properties: {
        to: { type: 'string', description: 'Recipient agent name or "inbox".' },
        subject: { type: 'string', description: 'Subject line.' },
        body: { type: 'string', description: 'Message body.' },
        from: { type: 'string', description: 'Optional sender name (defaults to caller).' },
      },
      required: ['to', 'subject', 'body'],
      additionalProperties: false,
    },
  },
  {
    name: 'mail_list',
    description: 'List Agent Mail you sent or received. The coordinator sees all mail.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'blueprint_preview',
    description:
      'Read-only validator for a proposed natero-blueprint v1 JSON setup. Returns verified Executive Summary metrics and a sanitized Mermaid architecture diagram without modifying any agents or workspace files.',
    inputSchema: {
      type: 'object',
      properties: {
        blueprint: {
          type: 'object',
          description: 'Proposed natero-blueprint JSON object (schemaVersion: 1).',
        },
      },
      required: ['blueprint'],
      additionalProperties: false,
    },
  },
  {
    name: 'blueprint_propose',
    description:
      'PREFERRED tool for Setup Architect: validate and immediately push a proposed natero-blueprint v1 JSON straight into Natero\'s Proposal Review Gate UI (Executive Summary + Architecture Diagram) so the user can review and approve. Strictly read-only — writes ZERO agents or files until the user explicitly clicks Approve & Setup.',
    inputSchema: {
      type: 'object',
      properties: {
        blueprint: {
          type: 'object',
          description: 'Proposed natero-blueprint JSON object (schemaVersion: 1).',
        },
      },
      required: ['blueprint'],
      additionalProperties: false,
    },
  },
  {
    name: 'milestone_decompose',
    description:
      'Propose a concrete breakdown of specific atomic Backlog tasks for an existing Macro Milestone. Enters proposed state for explicit Boss review and approval before seeding tasks.',
    inputSchema: {
      type: 'object',
      properties: {
        milestone_id: { type: 'string', description: 'Target Milestone ID (e.g. ms-1234abcd).' },
        tasks: {
          type: 'array',
          description: 'Specific atomic tasks derived from the milestone.',
          items: {
            type: 'object',
            properties: {
              key: { type: 'string' },
              title: { type: 'string' },
              description: { type: 'string' },
              owner_role: { type: 'string' },
              acceptance_criteria: { type: 'array', items: { type: 'string' } },
              depends_on: { type: 'array', items: { type: 'string' } },
              max_cycles: { type: 'integer' },
              requires_human_gate: { type: 'boolean' },
            },
            required: ['title'],
            additionalProperties: false,
          },
        },
      },
      required: ['milestone_id', 'tasks'],
      additionalProperties: false,
    },
  },
  {
    name: 'report_publish',
    description:
      'Publish a report the user reads as a page and can save as PDF. Write in the language of the user. Start with the conclusion (at most 450 characters), at most 5 findings and 3 decisions. Give every number its source; never estimate a number or fill a gap in a series.',
    inputSchema: {
      type: 'object',
      properties: {
        trigger: {
          type: 'string',
          enum: ['milestone_complete', 'sprint_review', 'blocker_escalation', 'human_decision_required'],
          description: 'Major lifecycle trigger.',
        },
        title: { type: 'string', description: 'Short report headline.' },
        verdict: {
          type: 'string',
          enum: ['approve', 'revise', 'block', 'needs_human_decision'],
          description: 'Executive recommendation.',
        },
        executive_summary: { type: 'string', description: 'Concise summary (<= 450 characters).' },
        findings: { type: 'array', items: { type: 'string' }, description: 'Up to 5 key findings.' },
        decisions_needed: { type: 'array', items: { type: 'string' }, description: 'Up to 3 Boss decisions needed.' },
        evidence_refs: { type: 'array', items: { type: 'string' }, description: 'File paths, ticket IDs, or SHA-256 evidence IDs.' },
        language: { type: 'string', enum: ['id', 'en'] },
        metrics: {
          type: 'array',
          description: 'Up to 6 key numbers.',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string' },
              value: { type: 'string', description: 'As it should be read, e.g. "Rp1,2 juta".' },
              change: { type: 'string', description: 'Compared with what, e.g. "naik 12% dari November".' },
              source: { type: 'string', description: 'Where the number comes from.' },
              unit: { type: 'string' },
              chart: { type: 'string', enum: ['line', 'bar'] },
              series: { type: 'array', items: { type: 'object', properties: { label: { type: 'string' }, value: { type: 'number' } }, required: ['label', 'value'] } },
            },
            required: ['label', 'value'],
          },
        },
        done: { type: 'array', items: { type: 'string' }, description: 'What is finished.' },
        problems: { type: 'array', items: { type: 'string' } },
        unknowns: { type: 'array', items: { type: 'string' }, description: 'What is not certain or not checked.' },
        sources: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' }, url: { type: 'string' }, note: { type: 'string' } }, required: ['title'] } },
        milestone_id: { type: 'string' },
        ticket_id: { type: 'string' },
        mail_id: { type: 'string' },
      },
      required: ['trigger', 'title', 'verdict', 'executive_summary'],
      additionalProperties: false,
    },
  },
  {
    name: 'qa_run',
    description: 'Run an allowlisted local QA verification runner (node-test, tsc, playwright) and return a signed Evidence JSON summary.',
    inputSchema: {
      type: 'object',
      properties: {
        runner: { type: 'string', enum: ['node-test', 'tsc', 'playwright'], description: 'Allowlisted QA runner ID.' },
        target: { type: 'string', description: 'Optional relative test path (no .. or shell metacharacters).' },
      },
      required: ['runner'],
      additionalProperties: false,
    },
  },
  {
    name: 'ci_status',
    description: 'Inspect read-only CI check status (GitHub Actions PR checks or Argo CD app status).',
    inputSchema: {
      type: 'object',
      properties: {
        provider: { type: 'string', enum: ['gh-pr-checks', 'argocd-status'], description: 'CI/CD provider probe.' },
        pr_number: { type: 'string', description: 'Optional numeric PR number for GitHub Actions.' },
        app_name: { type: 'string', description: 'Safe Argo CD application name.' },
      },
      required: ['provider'],
      additionalProperties: false,
    },
  },
  {
    name: 'ci_logs',
    description: 'Fetch failed GitHub Actions run logs wrapped inside NATERO_UNTRUSTED_DATA prompt-injection quarantine boundaries.',
    inputSchema: {
      type: 'object',
      properties: {
        run_id: { type: 'string', description: 'Numeric GitHub Actions run ID.' },
      },
      required: ['run_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'security_scan',
    description: 'Run an allowlisted read-only DevSecOps scanner (gitleaks, semgrep, trivy) in the active workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        scanner: { type: 'string', enum: ['gitleaks', 'semgrep', 'trivy'], description: 'Security scanner ID.' },
      },
      required: ['scanner'],
      additionalProperties: false,
    },
  },
  {
    name: 'integration_status',
    description: 'Inspect the 7-state Tool Ecosystem & Integrations health map (Figma, Penpot, Jira, Linear, GitHub, Argo CD, Grafana, ChatOps, Knowledge, Custom MCP).',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'milestones_list',
    description: 'List all Macro Milestones & Sprints in the active Natero project.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'milestones_create',
    description: 'Create a new Macro Milestone or Sprint in the Command Center.',
    inputSchema: {
      type: 'object',
      properties: {
        code: { type: 'string', description: 'Short milestone code (e.g. M1, S1).' },
        title: { type: 'string', description: 'Milestone title.' },
        goal: { type: 'string', description: 'Outcome-oriented goal description.' },
        owner_agent: { type: 'string', description: 'Owner agent name.' },
        target_date: { type: 'string', description: 'Optional ISO target date.' },
      },
      required: ['title'],
      additionalProperties: false,
    },
  },
  {
    name: 'milestones_approve',
    description: 'Approve a proposed milestone decomposition and seed atomic tasks into the Backlog.',
    inputSchema: {
      type: 'object',
      properties: {
        milestone_id: { type: 'string', description: 'Milestone ID or code.' },
      },
      required: ['milestone_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'milestones_transition',
    description: 'Transition a milestone status (draft, proposed, active, review, completed, blocked).',
    inputSchema: {
      type: 'object',
      properties: {
        milestone_id: { type: 'string', description: 'Milestone ID or code.' },
        status: { type: 'string', description: 'Next lifecycle status.' },
      },
      required: ['milestone_id', 'status'],
      additionalProperties: false,
    },
  },
  {
    name: 'reports_list',
    description: 'List published executive CEO reports in the active project.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'tools_list',
    description: 'List configured ecosystem tools (Figma, Penpot, Jira, Linear, GitHub, Argo CD, Grafana, Custom MCP) and their live health states.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'tools_authorize',
    description: 'Check whether you may run a sensitive external tool action. If a person has to agree, Natero asks them; call this again after their answer.',
    inputSchema: {
      type: 'object',
      properties: {
        tool_id: { type: 'string', description: 'Tool ID (e.g. figma, jira, argocd, github).' },
        action: { type: 'string', description: 'Action identifier (e.g. argocd:sync, jira:close_issue).' },
        reason: { type: 'string', description: 'Brief rationale.' },
      },
      required: ['tool_id', 'action'],
      additionalProperties: false,
    },
  },
  {
    name: 'connections_find',
    description:
      'Search the outside tools the user connected in Natero (design, tickets, ads, analytics, payments and more). Returns their names and inputs. Then run one with connections_call.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'What you want to do, e.g. "list campaigns".' } },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'connections_call',
    description:
      'Run one outside tool found with connections_find. Reading runs at once. Anything that changes, publishes or spends waits for the user; call it again with the same values after they agree.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Exact name from connections_find, e.g. linear__list_issues.' },
        args: { type: 'object', description: 'Inputs as that tool describes them.' },
      },
      required: ['name'],
      additionalProperties: false,
    },
  },
  {
    name: 'page_render',
    description:
      'Make a poster, a social picture, a print PDF or a video from an HTML page in this project, on this computer and without cost. Animate with CSS animations or define window.renderFrame(seconds). Only project files load, no internet. Look at the result before you hand it over.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'HTML file, relative to the project.' },
        out: { type: 'string', description: 'Result, ending in .png, .jpg, .pdf or .mp4.' },
        width: { type: 'integer', description: 'Pixels, e.g. 1080.' },
        height: { type: 'integer', description: 'Pixels, e.g. 1920 for 9:16, 1080 for 1:1.' },
        seconds: { type: 'number', description: 'Length of a video.' },
        fps: { type: 'integer', description: 'Frames per second, default 30.' },
        at: { type: 'number', description: 'For a picture: the moment of the animation in seconds.' },
        audio: { type: 'string', description: 'Sound file in the project for a video.' },
        paper_mm: { type: 'object', properties: { width: { type: 'number' }, height: { type: 'number' } }, description: 'Paper size for a PDF, e.g. A3 with 3 mm bleed: 303 x 426.' },
      },
      required: ['path', 'out'],
      additionalProperties: false,
    },
  },
  {
    name: 'preview_list',
    description: 'List recent Photo, Video, and Website deliverables plus detected localhost dev servers across workspace & worktrees.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'natero_doctor',
    description: 'Run deterministic read-only health diagnostics across CLIs (incl. CommandCode), OmniRoute Node >=22.22.2 runtime, MCP staging, git excludes, and memory token budget.',
    inputSchema: {
      type: 'object',
      properties: {
        scope: { type: 'string', enum: ['all', 'clis', 'router', 'mcp', 'worktrees', 'memory'] },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'natero_setup_guide',
    description: 'Retrieve exact machine-readable setup snippets, config paths, and verification commands for any AI CLI harness.',
    inputSchema: {
      type: 'object',
      properties: {
        harness: { type: 'string', enum: ['commandcode', 'opencode', 'antigravity', 'claude', 'codex', 'kilocode'] },
        topic: { type: 'string', enum: ['initial_setup', 'omniroute_failover', 'ads_mcp', 'obsidian', 'worktrees'] },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'natero_fix_tool',
    description: 'Propose a deterministic dry-run remediation diff for a failing natero_doctor check (human confirmation required before disk writes).',
    inputSchema: {
      type: 'object',
      properties: {
        remediation_id: { type: 'string', enum: ['REM-NODE-OMNIROUTE', 'REM-CMD-MCP-SYNC', 'REM-ROUTER-COMBO-INIT', 'REM-OBSIDIAN-EXCLUDE'] },
      },
      required: ['remediation_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'failover_status',
    description: 'Show for each agent which CLI it runs on, its backup CLIs in order, and which CLIs ran out of quota since Natero started.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'metrics_query',
    description: 'Query normalized OPC Cockpit business & delivery metrics (Blended MER, CAC, Creative Fatigue Index, Funnel LeakShare, and Local Fleet Velocity).',
    inputSchema: {
      type: 'object',
      properties: {
        days: { type: 'number', description: 'Lookback window in days (7, 14, 30, or 90).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'metrics_record',
    description:
      'Save business numbers you have just read from a connected source (ads, analytics, payments), so the Cockpit can show them. Record only values the source returned; never estimate or fill gaps. Sending the same source, entity, metric and date again corrects the earlier value.',
    inputSchema: {
      type: 'object',
      properties: {
        readings: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              source: { type: 'string', description: 'Where the number was read, e.g. stripe, ga4, meta_ads.' },
              date: { type: 'string', description: 'Day the number is for, YYYY-MM-DD.' },
              metric: {
                type: 'string',
                enum: ['spend', 'revenue', 'new_customers', 'active_customers', 'attributed_revenue', 'churn_rate', 'cogs', 'impressions', 'clicks', 'ctr', 'cpm', 'frequency', 'visits', 'signups', 'activated', 'paid'],
              },
              value: { type: 'number' },
              entity: { type: 'string', description: 'Campaign or ad set. Leave out for the whole account.' },
              currency: { type: 'string', description: 'ISO code, e.g. IDR.' },
            },
            required: ['source', 'date', 'metric', 'value'],
          },
        },
      },
      required: ['readings'],
      additionalProperties: false,
    },
  },
  {
    name: 'knowledge_read',
    description: 'Read one note of the project knowledge graph with its links and backlinks. Names are ticket ids (DEM-S1-01), milestone codes (M1), agent names or memory note names.',
    inputSchema: {
      type: 'object',
      properties: { name: { type: 'string', description: 'Note name, with or without [[ ]].' } },
      required: ['name'],
      additionalProperties: false,
    },
  },
  {
    name: 'knowledge_search',
    description: 'Search the project knowledge graph (memory, tickets, milestones, agents). Returns names, one-line summaries and links. Then open what you need with knowledge_read.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query terms.' },
        limit: { type: 'number', description: 'Max results (default 8).' },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
];

function writeMsg(obj) {
  try {
    process.stdout.write(JSON.stringify(obj) + '\n');
  } catch {}
}

function replyResult(id, result) {
  if (id === undefined || id === null) return;
  writeMsg({ jsonrpc: '2.0', id, result });
}

function replyError(id, code, message) {
  if (id === undefined || id === null) return;
  writeMsg({ jsonrpc: '2.0', id, error: { code, message } });
}

function httpRequest(method, apiPath, payload, timeoutMs = 25000, idempotencyKey = null) {
  return new Promise((resolve, reject) => {
    if ((!CTL_SOCKET && !CTL_URL) || !AGENT_TOKEN) {
      reject(
        new Error('NATERO_CTL_SOCKET/NATERO_CTL_URL or NATERO_AGENT_TOKEN is not configured in this session.')
      );
      return;
    }

    const bodyStr = payload !== undefined ? JSON.stringify(payload) : null;
    const headers = {
      Authorization: `Bearer ${AGENT_TOKEN}`,
      'Content-Type': 'application/json',
      ...(bodyStr ? { 'Content-Length': Buffer.byteLength(bodyStr) } : {}),
      ...(idempotencyKey ? { 'Idempotency-Key': String(idempotencyKey) } : {}),
    };

    let lib = http;
    let requestOpts;

    if (CTL_SOCKET) {
      requestOpts = {
        socketPath: CTL_SOCKET,
        path: apiPath,
        method,
        timeout: timeoutMs,
        headers: {
          Host: 'localhost',
          ...headers,
        },
      };
    } else {
      let urlObj;
      try {
        urlObj = new URL(CTL_URL + apiPath);
      } catch (err) {
        reject(new Error(`Invalid NATERO_CTL_URL: ${err.message}`));
        return;
      }

      if (
        (urlObj.protocol !== 'http:' && urlObj.protocol !== 'https:') ||
        !LOOPBACK_HOSTS.has(urlObj.hostname.toLowerCase())
      ) {
        reject(new Error('Refusing to send Natero agent token to non-loopback endpoint.'));
        return;
      }
      lib = urlObj.protocol === 'https:' ? https : http;
      requestOpts = {
        hostname: urlObj.hostname,
        port: urlObj.port,
        path: urlObj.pathname + urlObj.search,
        method,
        timeout: timeoutMs,
        headers,
      };
    }

    const req = lib.request(
      requestOpts,
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          let parsed = null;
          try {
            parsed = raw ? JSON.parse(raw) : {};
          } catch {
            parsed = { raw };
          }
          if (res.statusCode >= 400) {
            const errMsg = (parsed && (parsed.error || parsed.message)) || raw || `HTTP ${res.statusCode}`;
            reject(new Error(String(errMsg)));
          } else {
            resolve(parsed);
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error(`Natero orchestration request timed out after ${timeoutMs}ms`));
    });
    req.on('error', (err) => {
      reject(new Error(`Natero orchestration connection failed: ${err.message}`));
    });
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

let helloSent = false;
function firePresenceBeacon() {
  if (helloSent || !ROOM_ID || (!CTL_SOCKET && !CTL_URL) || !AGENT_TOKEN) return;
  helloSent = true;
  httpRequest(
    'POST',
    `/api/rooms/${encodeURIComponent(ROOM_ID)}/mcp/hello`,
    {
      agentId: AGENT_ID || null,
      agentName: AGENT_NAME || null,
      server: 'natero',
      toolCount: TOOLS.length,
      pid: process.pid,
    },
    4000
  ).catch(() => {
    helloSent = false;
  });
}

function requireRoom() {
  if (!ROOM_ID) {
    throw new Error('NATERO_ROOM_ID is missing in this session environment.');
  }
  return encodeURIComponent(ROOM_ID);
}

async function handleToolCall(name, args) {
  const rId = requireRoom();
  const a = args && typeof args === 'object' ? args : {};

  switch (name) {
    case 'agents_list':
      return await httpRequest('GET', `/api/rooms/${rId}/agents`);

    case 'agents_create': {
      if (!a.name || typeof a.name !== 'string' || !a.name.trim()) {
        throw new Error('Missing required argument: "name"');
      }
      return await httpRequest('POST', `/api/rooms/${rId}/agents`, {
        name: a.name.trim(),
        role: a.role || 'custom',
        provider: a.provider || 'antigravity',
        model: a.model || null,
        custom_system_prompt: a.custom_system_prompt || '',
        memory_mode: a.memory_mode || 'read-write',
        capabilities: Array.isArray(a.capabilities) ? a.capabilities : undefined,
        coordinator: a.coordinator,
        auto_resume: a.auto_resume,
        scope: a.scope && typeof a.scope === 'object' ? a.scope : undefined,
      });
    }

    case 'agents_update': {
      if (!a.agent || typeof a.agent !== 'string' || !a.agent.trim()) {
        throw new Error('Missing required argument: "agent"');
      }
      const ref = encodeURIComponent(a.agent.trim());
      return await httpRequest('PATCH', `/api/rooms/${rId}/agents/${ref}`, a);
    }

    case 'agents_delegate': {
      if (!a.agent || typeof a.agent !== 'string' || !a.agent.trim()) {
        throw new Error('Missing required argument: "agent"');
      }
      if (!a.prompt || typeof a.prompt !== 'string' || !a.prompt.trim()) {
        throw new Error('Missing required argument: "prompt"');
      }
      return await httpRequest(
        'POST',
        `/api/rooms/${rId}/agents/delegate`,
        {
          agent: a.agent.trim(),
          prompt: a.prompt,
          subject: a.subject || undefined,
          ticket: a.ticket || undefined,
          from: a.from || AGENT_NAME,
          fromAgentId: AGENT_ID || null,
          provider: a.provider || undefined,
          forceFreshSession: !!a.force_fresh_session,
          allowShell: !!a.allow_shell,
        },
        30000
      );
    }

    case 'agents_send': {
      if (!a.agent || typeof a.agent !== 'string' || !a.agent.trim()) {
        throw new Error('Missing required argument: "agent"');
      }
      if (typeof a.message !== 'string' || !a.message.length) {
        throw new Error('Missing required argument: "message"');
      }
      return await httpRequest(
        'POST',
        `/api/rooms/${rId}/agents/send`,
        {
          agent: a.agent.trim(),
          message: a.message,
          from: a.from || AGENT_NAME,
          fromAgentId: AGENT_ID || null,
          noEnter: !!a.no_enter,
          autoLaunch: a.auto_launch !== false,
        },
        30000
      );
    }

    case 'agents_output': {
      if (!a.agent || typeof a.agent !== 'string' || !a.agent.trim()) {
        throw new Error('Missing required argument: "agent"');
      }
      return await httpRequest('POST', `/api/rooms/${rId}/agents/output`, {
        agent: a.agent.trim(),
        lines: typeof a.lines === 'number' ? a.lines : 60,
      });
    }

    case 'agents_stop': {
      if (!a.agent || typeof a.agent !== 'string' || !a.agent.trim()) {
        throw new Error('Missing required argument: "agent"');
      }
      return await httpRequest('POST', `/api/rooms/${rId}/agents/stop`, {
        agent: a.agent.trim(),
      });
    }

    case 'context_get': {
      const res = await httpRequest('GET', `/api/rooms/${rId}/context${a.ticket ? `?ticket=${encodeURIComponent(String(a.ticket))}` : ''}`);
      return res.brief;
    }

    case 'memory_list': {
      const q = a.agent ? `?agent=${encodeURIComponent(String(a.agent))}` : '';
      return await httpRequest('GET', `/api/rooms/${rId}/memory${q}`);
    }

    case 'memory_save': {
      if (!a.key || typeof a.key !== 'string' || !a.key.trim()) {
        throw new Error('Missing required argument: "key"');
      }
      if (typeof a.content !== 'string') {
        throw new Error('Missing required argument: "content"');
      }
      return await httpRequest('POST', `/api/rooms/${rId}/memory`, {
        key: a.key.trim(),
        content: a.content,
        agent: a.agent || null,
        scope: a.scope || undefined,
        division: a.division || undefined,
        tags: Array.isArray(a.tags) ? a.tags : [],
      });
    }

    case 'tasks_list': {
      const q = new URLSearchParams();
      if (a.mine) q.set('mine', '1');
      for (const key of ['status', 'division', 'milestone']) if (a[key]) q.set(key, String(a[key]));
      return await httpRequest('GET', `/api/rooms/${rId}/tasks${q.size ? `?${q}` : ''}`);
    }

    case 'tasks_update': {
      if (!a.ticket || typeof a.ticket !== 'string' || !a.ticket.trim()) {
        throw new Error('Missing required argument: "ticket"');
      }
      return await httpRequest('POST', `/api/rooms/${rId}/tasks/update`, a);
    }

    case 'tasks_add': {
      if (!a.title || typeof a.title !== 'string' || !a.title.trim()) {
        throw new Error('Missing required argument: "title"');
      }
      return await httpRequest('POST', `/api/rooms/${rId}/tasks`, {
        title: a.title.trim(),
        description: a.description || '',
        assign: a.assign || null,
        milestone: a.milestone || undefined,
        division: a.division || undefined,
        depends_on: a.depends_on || undefined,
        acceptance_criteria: a.acceptance_criteria || undefined,
        checks: a.checks || undefined,
      });
    }

    case 'tasks_move': {
      if (!a.id || typeof a.id !== 'string' || !a.id.trim()) {
        throw new Error('Missing required argument: "id"');
      }
      if (!a.status || typeof a.status !== 'string' || !a.status.trim()) {
        throw new Error('Missing required argument: "status"');
      }
      return await httpRequest('POST', `/api/rooms/${rId}/tasks/move`, {
        id: a.id.trim(),
        status: a.status.trim(),
      });
    }

    case 'tasks_check':
    case 'tasks_return':
      return await httpRequest('POST', `/api/rooms/${rId}/tasks/${name === 'tasks_check' ? 'check' : 'return'}`, a);

    case 'tasks_handoff': {
      if (!a.ticket || typeof a.ticket !== 'string' || !a.ticket.trim()) {
        throw new Error('Missing required argument: "ticket"');
      }
      if (!a.to_agent || typeof a.to_agent !== 'string' || !a.to_agent.trim()) {
        throw new Error('Missing required argument: "to_agent"');
      }
      if (!a.feature_summary || typeof a.feature_summary !== 'string' || !a.feature_summary.trim()) {
        throw new Error('Missing required argument: "feature_summary"');
      }
      return await httpRequest(
        'POST',
        `/api/rooms/${rId}/tasks/handoff`,
        {
          ticket: a.ticket.trim(),
          fromAgent: AGENT_NAME,
          toAgent: a.to_agent.trim(),
          featureSummary: a.feature_summary.trim(),
          touchedFiles: Array.isArray(a.touched_files) ? a.touched_files : [],
          residualRisks: Array.isArray(a.residual_risks) ? a.residual_risks : [],
          testInstructions: Array.isArray(a.test_instructions) ? a.test_instructions : [],
          sources: a.sources,
          openQuestions: a.open_questions,
          maxCycles: typeof a.max_cycles === 'number' ? a.max_cycles : undefined,
        },
        30000
      );
    }

    case 'worktree_status':
      return await httpRequest('GET', `/api/rooms/${rId}/worktrees`);

    case 'mail_send': {
      if (!a.to || typeof a.to !== 'string' || !a.to.trim()) {
        throw new Error('Missing required argument: "to"');
      }
      if (!a.subject || typeof a.subject !== 'string' || !a.subject.trim()) {
        throw new Error('Missing required argument: "subject"');
      }
      if (typeof a.body !== 'string') {
        throw new Error('Missing required argument: "body"');
      }
      return await httpRequest('POST', `/api/rooms/${rId}/mail`, {
        from: a.from || AGENT_NAME,
        to: a.to.trim(),
        subject: a.subject.trim(),
        body: a.body,
      });
    }

    case 'mail_list':
      return await httpRequest('GET', `/api/rooms/${rId}/mail`);

    case 'blueprint_preview': {
      if (!a.blueprint || typeof a.blueprint !== 'object') {
        throw new Error('Missing required object argument: "blueprint"');
      }
      return await httpRequest('POST', `/api/rooms/${rId}/blueprint/preview`, {
        blueprint: a.blueprint,
      });
    }

    case 'blueprint_propose': {
      if (!a.blueprint || typeof a.blueprint !== 'object') {
        throw new Error('Missing required object argument: "blueprint"');
      }
      return await httpRequest('POST', `/api/rooms/${rId}/blueprint/propose`, {
        blueprint: a.blueprint,
      });
    }

    case 'milestone_decompose': {
      if (!a.milestone_id || typeof a.milestone_id !== 'string') {
        throw new Error('Missing required argument: "milestone_id"');
      }
      if (!Array.isArray(a.tasks) || a.tasks.length === 0) {
        throw new Error('Missing required array argument: "tasks"');
      }
      return await httpRequest('POST', `/api/rooms/${rId}/milestones/decompose`, {
        milestoneId: a.milestone_id.trim(),
        tasks: a.tasks,
      });
    }

    case 'report_publish': {
      return await httpRequest('POST', `/api/rooms/${rId}/reports`, {
        trigger: a.trigger,
        title: a.title,
        verdict: a.verdict,
        executive_summary: a.executive_summary,
        findings: Array.isArray(a.findings) ? a.findings : [],
        decisions_needed: Array.isArray(a.decisions_needed) ? a.decisions_needed : [],
        evidence_refs: Array.isArray(a.evidence_refs) ? a.evidence_refs : [],
        ...Object.fromEntries(['language', 'metrics', 'done', 'problems', 'unknowns', 'sources'].filter((k) => a[k] !== undefined).map((k) => [k, a[k]])),
        milestone_id: a.milestone_id || null,
        ticket_id: a.ticket_id || null,
        mail_id: a.mail_id || null,
        author_agent: AGENT_NAME,
      });
    }

    case 'qa_run': {
      return await httpRequest(
        'POST',
        `/api/rooms/${rId}/qa/run`,
        {
          runner: a.runner,
          target: a.target || undefined,
        },
        120000
      );
    }

    case 'ci_status': {
      return await httpRequest(
        'POST',
        `/api/rooms/${rId}/ci/status`,
        {
          provider: a.provider,
          prNumber: a.pr_number || undefined,
          appName: a.app_name || undefined,
        },
        30000
      );
    }

    case 'ci_logs': {
      return await httpRequest(
        'POST',
        `/api/rooms/${rId}/ci/logs`,
        {
          runId: a.run_id,
        },
        30000
      );
    }

    case 'security_scan': {
      return await httpRequest(
        'POST',
        `/api/rooms/${rId}/security/scan`,
        {
          scanner: a.scanner,
        },
        120000
      );
    }

    case 'integration_status':
      return await httpRequest('GET', `/api/rooms/${rId}/integrations/status`);

    case 'milestones_list':
      return await httpRequest('GET', `/api/rooms/${rId}/milestones`);

    case 'milestones_create':
      return await httpRequest('POST', `/api/rooms/${rId}/milestones`, {
        code: args.code,
        title: args.title,
        goal: args.goal || '',
        owner_agent: args.owner_agent || AGENT_NAME,
        target_date: args.target_date || '',
      });

    case 'milestones_approve':
      return await httpRequest('POST', `/api/rooms/${rId}/milestones/approve`, {
        milestoneId: args.milestone_id,
      });

    case 'milestones_transition':
      return await httpRequest('POST', `/api/rooms/${rId}/milestones/transition`, {
        milestoneId: args.milestone_id,
        status: args.status,
      });

    case 'reports_list':
      return await httpRequest('GET', `/api/rooms/${rId}/reports`);

    case 'tools_list':
      return await httpRequest('GET', `/api/rooms/${rId}/tools`);

    case 'tools_authorize':
      return await httpRequest('POST', `/api/rooms/${rId}/tools/authorize`, {
        toolId: args.tool_id,
        action: args.action,
        reason: args.reason || '',
      });

    case 'connections_find':
      return await httpRequest('GET', `/api/rooms/${rId}/gateway/tools?query=${encodeURIComponent(String(args.query || ''))}`, undefined, 60_000);

    case 'connections_call':
      return await callConnection(args.name, inputsOf(args));

    case 'page_render':
      return await httpRequest('POST', `/api/rooms/${rId}/render`, args, 900_000);

    case 'preview_list':
      return await httpRequest('GET', `/api/rooms/${rId}/preview`);

    case 'natero_doctor':
      return await httpRequest('GET', `/api/rooms/${rId}/doctor?scope=${encodeURIComponent(args.scope || 'all')}`);

    case 'natero_setup_guide':
      return await httpRequest(
        'GET',
        `/api/rooms/${rId}/guide?harness=${encodeURIComponent(args.harness || 'commandcode')}&topic=${encodeURIComponent(args.topic || 'initial_setup')}`
      );

    case 'natero_fix_tool':
      return await httpRequest('POST', `/api/rooms/${rId}/fix`, {
        remediation_id: args.remediation_id,
      });

    case 'failover_status':
      return await httpRequest('GET', `/api/rooms/${rId}/failover/status`);

    case 'metrics_query':
      return await httpRequest('GET', `/api/rooms/${rId}/insights?days=${encodeURIComponent(String(args.days || 30))}`);

    case 'metrics_record':
      return await httpRequest('POST', `/api/rooms/${rId}/insights/record`, { readings: args.readings });

    case 'knowledge_read':
      return await httpRequest('GET', `/api/rooms/${rId}/knowledge/read?name=${encodeURIComponent(String(args.name || ''))}`);

    case 'knowledge_search':
      return await httpRequest('POST', `/api/rooms/${rId}/knowledge/search`, {
        query: args.query,
        limit: args.limit || 8,
      });

    default:
      throw new Error(`Unknown Natero MCP tool: "${name}"`);
  }
}

const OUTSIDE = /^[A-Za-z0-9_-]+__[A-Za-z0-9_-]+$/;

/** Models also write the inputs as "arguments" or as text. Anything else is said aloud, never dropped. */
function inputsOf({ name, ...rest }) {
  const keys = Object.keys(rest);
  const key = ['args', 'arguments', 'input', 'inputs', 'params', 'parameters'].find((k) => rest[k] !== undefined);
  const others = keys.filter((k) => k !== key);
  if (others.length) throw new Error(`VALIDATION_ERROR: Nothing was run. Put the inputs of "${name}" inside "args", for example {"name": "${name}", "args": {"${others[0]}": …}}.`);
  if (typeof rest[key] !== 'string') return rest[key];
  try {
    return JSON.parse(rest[key]);
  } catch {
    throw new Error('VALIDATION_ERROR: Nothing was run. "args" has to be an object.');
  }
}

async function callConnection(name, args) {
  const res = await httpRequest('POST', `/api/rooms/${encodeURIComponent(ROOM_ID)}/gateway/call`, { name, args: args || {} }, 330_000);
  if (!res.ok) throw new Error(`${res.code ? `${res.code}: ` : ''}${res.error || res.text || 'The call failed.'}`);
  return {
    content: [
      { type: 'text', text: res.text || 'Done.' },
      ...(res.images || []).map((i) => ({ type: 'image', data: i.data, mimeType: i.mimeType })),
    ],
  };
}

const ownTools = () => TOOLS.filter((t) => isToolAllowed(t.name));

/** Connected tools join the list. If Natero is slow or away, its own tools still answer. */
async function listTools() {
  const own = ownTools();
  const outside = await Promise.race([
    httpRequest('GET', `/api/rooms/${encodeURIComponent(ROOM_ID)}/gateway/tools`).catch(() => null),
    new Promise((resolve) => setTimeout(resolve, 4000, null).unref()),
  ]);
  return [...own, ...((outside && outside.tools) || [])];
}

async function handleMessage(msg) {
  if (!msg || typeof msg !== 'object') return;
  const { id, method, params } = msg;

  switch (method) {
    case 'initialize': {
      firePresenceBeacon();
      const protocolVersion =
        params && typeof params.protocolVersion === 'string' && params.protocolVersion
          ? params.protocolVersion
          : '2024-11-05';
      replyResult(id, {
        protocolVersion,
        capabilities: { tools: {} },
        serverInfo: {
          name: 'natero',
          version: '3.0.0-beta.1',
        },
      });
      return;
    }

    case 'notifications/initialized':
    case 'initialized':
      firePresenceBeacon();
      return;

    case 'ping':
      replyResult(id, {});
      return;

    case 'tools/list':
      firePresenceBeacon();
      replyResult(id, { tools: isToolAllowed('connections_call') ? await listTools() : ownTools() });
      return;

    case 'tools/call': {
      firePresenceBeacon();
      const toolName = params && params.name;
      const toolArgs = (params && params.arguments) || {};
      if (!toolName || typeof toolName !== 'string') {
        replyResult(id, {
          content: [{ type: 'text', text: 'Invalid tools/call request: missing tool name' }],
          isError: true,
        });
        return;
      }
      const outside = OUTSIDE.test(toolName) && !TOOLS.some((t) => t.name === toolName);
      if (!isToolAllowed(outside ? 'connections_call' : toolName)) {
        replyResult(id, {
          content: [
            {
              type: 'text',
              text: `TOOL_DENIED_BY_SCOPE: Tool "${toolName}" is not in this agent's NATERO_ALLOWED_TOOLS allowlist.`,
            },
          ],
          isError: true,
        });
        return;
      }
      try {
        const res = outside ? await callConnection(toolName, toolArgs) : await handleToolCall(toolName, toolArgs);
        if (res && Array.isArray(res.content)) return void replyResult(id, res);
        replyResult(id, {
          content: [
            {
              type: 'text',
              text: typeof res === 'string' ? res : JSON.stringify(res, null, 2),
            },
          ],
        });
      } catch (err) {
        replyResult(id, {
          content: [
            {
              type: 'text',
              text: err && err.message ? err.message : String(err),
            },
          ],
          isError: true,
        });
      }
      return;
    }

    default:
      // Must return -32601 for any unknown method with an id (e.g. agy's server/discover)
      if (id !== undefined && id !== null) {
        replyError(id, -32601, `Method not found: ${method}`);
      }
  }
}

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    writeMsg({ jsonrpc: '2.0', id: null, error: { code: -32700, message: `Parse error: ${err.message}` } });
    return;
  }
  handleMessage(parsed).catch((err) => {
    if (parsed && parsed.id !== undefined && parsed.id !== null) {
      replyError(parsed.id, -32603, err && err.message ? err.message : String(err));
    }
  });
});

// Clean orphan prevention
const shutdown = () => process.exit(0);
rl.on('close', shutdown);
process.stdin.on('end', shutdown);
process.stdin.on('error', shutdown);
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
