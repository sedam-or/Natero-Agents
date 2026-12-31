/** Everything the five places say. Components take their words from here (R-53). */

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const en = {
  places: { ceo: 'CEO room', work: 'Work', agents: 'Agents', results: 'Results', settings: 'Settings' },
  decision: {
    permission: (agent: string, what: string) => `${agent} wants to ${what}`,
    permissionDetail: (reason: string) => `${reason || 'No reason given'} · A yes counts once, for 15 minutes.`,
    terminal: (agent: string) => `${agent} is asking for permission`,
    terminalDetail: 'Work is paused until you answer in its terminal.',
    quota: (agent: string) => `${agent} ran out of quota`,
    quotaDetail: 'Wait for the reset, or continue the same work on the next CLI in its list.',
    interrupted: (ticket: string) => `${ticket} was interrupted`,
    interruptedDetail: (agent: string, reason: string) => `${agent}: ${reason || 'the run stopped'}. Nothing is repeated on its own.`,
    message: (agent: string) => `A message to ${agent} did not arrive`,
    stalled: (ticket: string) => `${ticket} is not moving`,
    failedCheck: (ticket: string, check: string) => `${ticket} did not pass the ${check} check`,
    question: (ticket: string) => `${ticket} needs your answer`,
    report: (title: string) => `Decide: ${title}`,
    plan: (code: string, n: number) => `${code}: approve a plan of ${count(n, 'ticket')}`,
    milestone: (code: string) => `${code} is ready for sign-off`,
    review: (ticket: string) => `${ticket} is ready for your review`,
    merge: (ticket: string) => `${ticket} is approved but not in your project folder`,
    mergeDetail: 'Merging copies its files into the branch you have open. Nothing is pushed.',
    memory: (n: number) => `${count(n, 'proposed memory', 'proposed memories')} to review`,
    memoryDetail: 'Agents read a memory only after you approve it.',
    actions: {
      allow: 'Allow once',
      reject: 'Reject',
      answer: 'Answer',
      switchCli: 'Switch CLI',
      continue: 'Continue',
      leave: 'Leave it',
      sendAgain: 'Send again',
      discard: 'Discard',
      open: 'Open ticket',
      review: 'Review',
      read: 'Read report',
      approve: 'Approve',
      merge: 'Merge',
      memory: 'Review memory',
    },
  },
  report: { done: 'Done', problem: 'Problem', unknown: 'Not certain' },
  empty: {
    newProject: 'This project is new. Tell the lead agent what you want to finish first.',
    noReport: 'No report yet. The first one appears when a ticket finishes or fails.',
    idle: 'Nothing is running. Pick the next ticket, or tell the lead agent what you want.',
    noDecisions: 'Nothing needs your decision. The team keeps working.',
  },
};

export type Text = typeof en;
