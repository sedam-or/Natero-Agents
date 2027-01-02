# How work moves

## A ticket

```text
todo  ->  in progress  ->  review  ->  done  ->  merged
              ^               |
              +---- sent back +
```

| Status | Meaning | Who moves it on |
| --- | --- | --- |
| `todo` | Written down, not started | The lead or an agent |
| `in-progress` | An agent has it | The agent, when it finishes |
| `review` | Waiting for your review | You |
| `done` | Approved | Merge is a separate step |

A ticket can also be marked as needing your decision, or blocked with a reason. "Done" does not mean "merged".

## From goal to tickets

A plan is a milestone. Its states and the allowed moves:

| From | May become |
| --- | --- |
| draft | proposed, active, archived |
| proposed | draft, active, archived |
| active | needs decision, blocked, ready for review, archived |
| needs decision | active, blocked, ready for review |
| blocked | active, needs decision, archived |
| ready for review | active, completed |
| completed | archived, active |
| archived | draft |

Only you can approve the tasks of a proposed plan.

## A handoff

A handoff needs a short summary of what was done and at least one instruction for testing it. Natero refuses unsafe file paths, refuses circles, and scans the text for hidden instructions; a suspicious one is set aside and not delivered. After 3 rounds on one ticket (at most 10 if set higher) the matter comes to you.

## A check

Checks are added from the words in a ticket title and from the connected tools an agent uses. An agent that did not make the work records **pass** with proof, or **fail** with a note. While a check is open or failed, the ticket cannot be merged. You may accept it anyway, with a reason. The words and proofs are in [Divisions and checks](reference-divisions.md).

## A worktree

1. Natero creates `.worktrees/<ticket>` on the branch `natero/<ticket>/<agent>` from your current commit.
2. Results of tickets this one depends on are merged into it.
3. The agent works there. Uncommitted work is committed on the ticket's branch.
4. After your approval, **Merge** runs `git merge --no-ff` into your open branch.
5. On a conflict the merge is undone, and you are told which files both sides changed.
6. After 24 hours a clean, merged worktree is removed. Anything unsaved or unmerged is kept.

## What an agent is doing

Natero reads the terminal:

| Shown as | Rule |
| --- | --- |
| Starting | No output yet |
| Needs you | The tool printed a permission question |
| Working | Output within the last 8 seconds |
| Out of quota | Quiet, and the tool printed that its quota or credit is used up |
| Waiting | Quiet |

## Runs

| Status | Considered overdue after |
| --- | --- |
| queued | 10 minutes |
| starting | 3 minutes |
| running | 4 hours |
| needs you | 24 hours |
| waiting for quota | 24 hours |
| disconnected | 7 days |

A run ends as done, cancelled or failed. Actions an agent took through Natero are recorded, so a resumed agent does not add the same ticket or send the same message twice.

## Silence and lost messages

An agent that stops without recording a result is reminded once after 90 seconds. After 180 seconds you are told. A message that did not arrive stays listed until you send it again or discard it.

## An approval

An agent asks, and only Natero's window can answer. A yes covers that agent, that action and that target, once, for 15 minutes. Text from an agent claiming approval is ignored.
