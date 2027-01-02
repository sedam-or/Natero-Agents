# Data and storage

Everything is on your computer.

## Database

`state.db` is SQLite. Each project and each item in its lists is its own row with its own version. A write is one transaction, so an interrupted save leaves the previous version. Runs, their actions and messages to agents have their own tables. The full [schema](reference-database.md) is listed.

## Files in the data folder

| File | What it holds |
| --- | --- |
| `state.db` | projects, agents, tickets, memory, runs, messages |
| `state.db.bak.1` to `.bak.3` | rolling backups, at most one every 10 minutes |
| `state.json` | data of 2.3.0, left as it was |
| `state.json.v2-backup` | copy made when the data moved to the database |
| `tool-secrets.json` | secrets of connected services, encrypted with the system keyring |
| `window-state.json` | window size and place |
| `runtime/` | helper files for running agents |

If the data cannot be read, Natero blocks writing, keeps the damaged file as `.corrupt.*`, and lets you choose a backup. Nothing is replaced until you do.

## Merging

The merge compares three versions: the one the writer started from, the stored one and the new one. Different fields and different list items are combined. For the same field, a save from the window keeps the stored value and tells you. Saves by the main process keep the newest value.

## Messages

A delivered message is kept for 7 days. A message that cannot be delivered is held for up to 24 hours and stays visible.

## What leaves your computer

Natero has no telemetry. Your AI command-line tools send prompts and code to their own providers under their terms. Services you connect receive what an agent sends to them. See [Privacy](../privacy.md).
