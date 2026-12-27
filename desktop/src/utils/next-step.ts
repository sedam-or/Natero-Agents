import type { Agent, Room, TaskItem } from '../types';

export type AgentActivity = 'starting' | 'working' | 'waiting' | 'needs-you' | 'quota';

export type NextAction =
  | { kind: 'setup'; label: string }
  | { kind: 'open-agent'; label: string; agentId: string }
  | { kind: 'start-ticket'; label: string; agentId: string; ticketId: string }
  | { kind: 'open-board'; label: string; ticketId: string }
  | { kind: 'merge'; label: string; ticketIds: string[] }
  | { kind: 'switch-cli'; label: string; agentId: string };

export interface NextStep {
  tone: 'attention' | 'active' | 'idle' | 'done';
  headline: string;
  detail: string;
  action?: NextAction;
}

const ref = (task: TaskItem) => task.ticket_id || task.id.slice(0, 8);

const names = (agents: Agent[]) =>
  agents.length > 2 ? `${agents.length} agents` : agents.map((a) => a.name).join(' and ');

/** A ticket whose earlier tickets are all finished. */
const ready = (room: Room, task: TaskItem) =>
  (task.depends_on ?? []).every((id) => room.tasks.find((t) => t.id === id || t.ticket_id === id)?.status === 'done');

/**
 * The one thing the user should know or do now. Ordered by urgency: something is blocked
 * on the user, then work in progress, then what to start next.
 */
export function nextStep(room: Room, activity: Record<string, AgentActivity>, unmerged: string[] = []): NextStep {
  const agents = room.agents;
  if (agents.length === 0) {
    return {
      tone: 'idle',
      headline: 'This project has no team yet',
      detail: 'Describe what you want to build and approve the proposed team.',
      action: { kind: 'setup', label: 'Set up team' },
    };
  }

  const inState = (state: AgentActivity) => agents.filter((a) => activity[a.id] === state);

  const asking = inState('needs-you');
  if (asking.length > 0) {
    return {
      tone: 'attention',
      headline: `${names(asking)} ${asking.length === 1 ? 'is' : 'are'} asking for permission`,
      detail: 'Work is paused until you answer in the terminal.',
      action: { kind: 'open-agent', label: 'Answer', agentId: asking[0].id },
    };
  }

  const spent = inState('quota');
  if (spent.length > 0) {
    return {
      tone: 'attention',
      headline: `${names(spent)} ran out of quota`,
      detail: 'Wait for it to reset, or continue the same work on the next CLI in the agent\'s list.',
      action: { kind: 'switch-cli', label: 'Switch CLI', agentId: spent[0].id },
    };
  }

  // Their buttons sit in the cards right below, so this line only points at them.
  const requests = (room.approvals ?? []).filter((a) => a.status === 'pending').length;
  if (requests > 0) {
    return {
      tone: 'attention',
      headline: requests === 1 ? 'An agent is waiting for your decision' : `${requests} decisions are waiting for you`,
      detail: 'Allow or reject below.',
    };
  }

  const busy = [...inState('working'), ...inState('starting')];
  if (busy.length > 0) {
    const task = room.tasks.find((t) => t.status === 'in-progress' && busy.some((a) => a.id === t.assigned_agent_id));
    const starting = busy.every((a) => activity[a.id] === 'starting');
    return {
      tone: 'active',
      headline: `${names(busy)} ${busy.length === 1 ? 'is' : 'are'} ${starting ? 'starting' : 'working'}`,
      detail: task ? `On ${ref(task)}: ${task.title}` : 'You can watch the terminal or wait here.',
      action: { kind: 'open-agent', label: 'Watch', agentId: busy[0].id },
    };
  }

  const review = room.tasks.filter((t) => t.status === 'review');
  if (review.length > 0) {
    return {
      tone: 'attention',
      headline: review.length === 1 ? `${ref(review[0])} is ready for your review` : `${review.length} tickets are ready for your review`,
      detail: 'See what changed, then approve it or send it back.',
      action: { kind: 'open-board', label: 'Review', ticketId: review[0].id },
    };
  }

  // Approved work still sits in the agents' own copies of the project until it is merged.
  const finished = room.tasks.filter((t) => t.status === 'done' && unmerged.includes(ref(t))).map(ref);
  if (finished.length > 0) {
    return {
      tone: 'attention',
      headline: finished.length === 1 ? `${finished[0]} is done but not in your project folder yet` : `${finished.length} finished tickets are not in your project folder yet`,
      detail: 'Merging copies their files into the branch you have open. Nothing is pushed.',
      action: { kind: 'merge', label: 'Merge', ticketIds: finished },
    };
  }

  const allDone = room.tasks.length > 0 && room.tasks.every((t) => t.status === 'done');
  const waiting = inState('waiting');
  if (waiting.length > 0 && !allDone) {
    const first = waiting.find((a) => a.coordinator) ?? waiting[0];
    return {
      tone: 'idle',
      headline: `${first.name} is waiting for you`,
      detail: 'Read the last answer and reply in the terminal.',
      action: { kind: 'open-agent', label: 'Reply', agentId: first.id },
    };
  }

  const open = room.tasks.filter((t) => t.status !== 'done' && ready(room, t));
  const task = open.find((t) => t.status === 'in-progress') ?? open[0];
  const lead = agents.find((a) => a.coordinator) ?? agents[0];
  if (task) {
    const owner = agents.find((a) => a.id === task.assigned_agent_id) ?? lead;
    return {
      tone: 'idle',
      headline: `Next: ${ref(task)} ${task.title}`,
      detail: `Nobody is running. Starting ${owner.name} uses your CLI quota.`,
      action: { kind: 'start-ticket', label: `Start ${owner.name}`, agentId: owner.id, ticketId: ref(task) },
    };
  }

  return {
    tone: allDone ? 'done' : 'idle',
    headline: allDone ? 'All tickets are done' : 'No tickets yet',
    detail: `Tell ${lead.name} what you want next.`,
    action: { kind: 'open-agent', label: `Talk to ${lead.name}`, agentId: lead.id },
  };
}
