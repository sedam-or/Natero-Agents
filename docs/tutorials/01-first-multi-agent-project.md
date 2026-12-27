# Your first project

You will have a small team build one page, review it, and merge it. This takes about 15 minutes, most of it waiting, and uses the quota of your CLIs.

**Navigation:** [Docs Home](../index.md) · [Getting started](../getting-started.md) · [Working with a team](../guides/multi-agent-workflows.md)

## Before you start

- Natero is installed, and you are signed in to at least one AI CLI.
- You have a folder with a Git repository that has at least one commit. For a new folder:

  ```bash
  mkdir harbor-books && cd harbor-books
  echo "# Harbor Books: a small bookshop that hosts readings" > README.md
  git init && git add . && git commit -m "Start"
  ```

## 1. Open the folder

Choose **Open Project Folder** (`Ctrl+O`). The status line says that the project has no team yet.

## 2. Describe the work

Choose **Set up team**, select a CLI, and write what you want. For example:

> Propose a team for an events page: a lead that coordinates, a frontend engineer who writes `site/`, a content editor who writes `site/events.json`, and a tester who writes `tests/`. Three small tickets. The page waits for the data, and the tests wait for the page.

![The proposal](../assets/natero-v230-proposal.webp)

Read what each agent may touch. Then choose **Approve & Launch**.

## 3. Follow the status line

The board opens under **Cockpit → Milestones & Kanban**. The first ticket moves to **In Progress**. If an agent asks for permission, choose **Answer** and reply in its terminal.

## 4. Review the first ticket

When a ticket is ready, choose **Review**. Open **Show the changes**, then **Approve** it or send it back with a note. The next ticket starts with the files of the first one.

## 5. Merge and look at it

When the tickets are done, choose **Merge**. The files are now in your project folder and nothing has been pushed. Open **Hub → Preview Studio** to see the page.

![The page in Preview Studio](../assets/natero-v230-preview.webp)

## If you close Natero in between

Open the project again. Tickets that were interrupted are listed with what was already finished. Choose **Continue** to go on.
