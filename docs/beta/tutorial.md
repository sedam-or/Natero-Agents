# Your first hour

This walks you from nothing to a merged change. The pictures come from beta 1 with a made-up sample project, Harbor Books. To take them without an AI account, its agents run a plain shell, so no agent has answered anything in these pictures.

## 1. Get ready

1. Install Git and at least one AI command-line tool, and sign in to it. Start it once in a normal terminal to be sure it answers.
2. [Install Natero](install.md).
3. Make a folder with at least one commit:

```bash
mkdir harbor-books && cd harbor-books
echo "# Harbor Books: a small bookshop that hosts readings" > README.md
git init && git add . && git commit -m "Start"
```

## 2. Open the project

Start Natero and choose **Open Project Folder** (`Ctrl+O`). The start page shows the tools it found on your computer and the projects you opened before.

![The start page with the tools found and one project](../assets/beta-start.webp)

## 3. Set up a team

Choose **Set up team**, pick a tool, and describe what you want, for example:

> Propose a team for an events page: a lead that coordinates, a frontend engineer who writes `site/`, a content editor who writes `site/events.json`, and a tester who writes `tests/`. Three small tickets. The page waits for the data, and the tests wait for the page.

The tool proposes agents and tickets. Nothing exists yet. Read what each agent may touch, then choose **Approve & Launch**.

## 4. Talk to the lead

The project opens in the **CEO room**. Write in the message box at the bottom. The list **Needs your decision** is the one place to look: plans to approve, questions, permission requests, failed checks and results to review.

For a larger goal the lead returns a plan. Read the order of tickets and choose **Approve plan**.

## 5. Watch the work

Open **Agents** to see each terminal. It is the real tool: you can type into it, answer its questions, or stop it.

![The Agents place with the team on the left and a terminal on the right](../assets/beta-agents.webp)

**Work** shows tickets and numbers for the whole project.

![The Work place with ticket counts and agents by division](../assets/beta-work.webp)

## 6. Decide

Open a ticket. You see what changed, which checks passed or failed and why, what it waits for, and the notes of the team.

![A ticket whose claims check did not pass](../assets/beta-ticket.webp)

Choose **Approve**, or write what should change and choose **Send back**. **Accept anyway** overrules a failed check and asks for your reason.

## 7. Merge

Choose **Merge**. The files are now in your project folder, on the branch you had open. Nothing was pushed. Look at the result under **Results → Preview**.

## If something stops

- **An agent asks for permission:** answer in its terminal.
- **Quota is used up:** wait for the reset, or choose **Switch CLI** to continue the same ticket with another tool.
- **You closed Natero:** open the project again. Interrupted tickets are listed with what was finished. Choose **Continue**.
- **Anything else:** see [Questions and problems](faq.md), or **Settings → Doctor**.
