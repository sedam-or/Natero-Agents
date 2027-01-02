# Divisions and checks

Eight divisions describe how each kind of work is done. A check must be passed by an agent that did not make the work.

Generated from the source at tag `v3.0.0-beta.1`.

## GTM

- **Starts from:** A goal, who it is for, a budget and the claims that may be used.
- **Steps:** Read the market and the customers → Decide the message → Make content and ads → Launch after approval → Measure and write what was learned
- **Checks:** Claims and legal, Brand
- **Asks you about:** Publishing, spending and contacting people.
- **Delivers:** Material, a paused campaign or post, and a report with sources.
- **Measured by:** Cost per customer, share of visitors who sign up, and orders. Never clicks alone.

## Legal and GRC

- **Starts from:** What will change, which data and countries it touches, and who the supplier is.
- **Steps:** List the duties → Name the risk and who carries it → Choose a control → Keep the proof → Set a date to look again
- **Checks:** none by default
- **Asks you about:** Every legal decision. Contracts, tax, disputes and data leaks go to a professional.
- **Delivers:** A draft, a list of risks with their controls, and proof. Not legal advice.
- **Measured by:** Open high risks, controls without proof, and overdue reviews.

## QA

- **Starts from:** Criteria that were written before the work, and the result to check.
- **Steps:** Pick the parts with the highest risk → Write the test plan → Run automatic tests → Explore by hand → Report bugs and test again after the fix
- **Checks:** none by default
- **Asks you about:** Accepting a known bug.
- **Delivers:** Pass or fail for each criterion, with proof someone else can repeat.
- **Measured by:** Bugs found after release, and checks that had to be repeated.

## Engineering and DevSecOps

- **Starts from:** A ticket with criteria, the design, and what may not break.
- **Steps:** Reproduce or design → Write code with tests in a branch → Review → Staging → Release with a way back → Watch it
- **Checks:** QA test
- **Asks you about:** Merging, production, deleting data and new paid services.
- **Delivers:** A pull request, test results, and how to undo it.
- **Measured by:** Time to production, failed releases, and time to recover.

## Product and Design

- **Starts from:** A user problem with its evidence.
- **Steps:** Describe the problem → Choose what matters most → Write requirements → Prototype → Compare the result with the design
- **Checks:** none by default
- **Asks you about:** Priorities, and dropping something that was promised.
- **Delivers:** Requirements with criteria, a prototype, and what was left out.
- **Measured by:** People who reach their goal, and features that are used again.

## Finance

- **Starts from:** Bank and payment exports, invoices and budgets.
- **Steps:** Collect → Match with the bank → Compare with the budget → Warn before a limit → Close the month
- **Checks:** none by default
- **Asks you about:** Every payment, refund and price change. Tax questions go to a professional.
- **Delivers:** Cash position, spending per campaign and tool, and open invoices.
- **Measured by:** Months of cash left, spending against budget, and unmatched entries.

## Support

- **Starts from:** A message from a customer.
- **Steps:** Sort by urgency → Look for a known answer → Draft a reply → Turn a bug into a ticket → Tell Product what returns often
- **Checks:** none by default
- **Asks you about:** Sending a reply, refunds and promises.
- **Delivers:** A draft reply, a linked ticket, and a list of repeated questions.
- **Measured by:** Time to first reply, and customers who come back with the same problem.

## Data and Knowledge

- **Starts from:** A question, and the source that can answer it.
- **Steps:** Write down what the number means → Take it from its source → Check gaps and doubles → Record it → Save decisions in project memory
- **Checks:** none by default
- **Asks you about:** Sharing personal data.
- **Delivers:** Numbers with source and date, and what is not known.
- **Measured by:** Numbers without a source, and reports that had to be corrected.

## Checks

| Check | Proof required |
| --- | --- |
| QA test | Which criteria were tested, how, and the result. |
| Claims and legal | Each claim with its source, plus licences and required labels. |
| Brand | Name, logo, tone, sizes and spelling were compared with the brand. |
| Personal data | Which data, why, how long, who can see it, and how it is deleted. |
| Security | What was attacked or scanned, and what was found. |

## When a check is added

From the words in a ticket title:

| Checks | Words |
| --- | --- |
| claims, brand | `\b(publish\|launch\|campaign\|advert\w*\|\bads?\b\|poster\|press release\|landing page\|iklan\|kampanye\|terbitkan\|publikasi\|promosi\|brosur\|baliho)\b` |
| qa | `\b(release\|deploy\w*\|production\|hotfix\|rollback\|rilis\|produksi)\b` |
| privacy | `\b(personal data\|customer (data\|emails?\|list)\|data pribadi\|data pelanggan\|email pelanggan\|nik\|ktp)\b` |
| qa, security | `\b(login\|password\|auth\w*\|payment\|checkout\|kata sandi\|pembayaran)\b` |

From the name of a connected tool that an agent uses:

| Checks | Words |
| --- | --- |
| claims, brand | `\b(publish\|post\|campaign\|advert\w*\|ads?\|iklan\|kampanye)\b` |
| qa | `\b(deploy\|release\|rollout\|rollback)\b` |
| privacy | `\b(send\|email\|contact\|contacts\|subscriber\|customer\|message)\b` |
| qa, security | `\b(payment\|charge\|refund\|invoice\|checkout\|payout)\b` |
