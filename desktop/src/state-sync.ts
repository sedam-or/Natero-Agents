import type { AppState } from './types';

/**
 * Keeps the window's copy of the project data in step with the main process.
 *
 * Agents write to the same data, so every copy handed to React carries `sync_base`: the version it
 * was made from. It travels along with `{ ...state }`, which means that even a handler holding an
 * old copy tells the main process what it started from, and only its real changes are applied.
 */

export type SyncedState = AppState & { sync_base?: string };

export interface SaveResult {
  ok: boolean;
  state?: AppState;
  code?: string;
  error?: string;
  /** Fields somebody else had changed first, so this save did not change them. */
  conflicts?: string[];
}

interface Pending {
  state: SyncedState;
  base: string;
  view: string;
}

interface Options {
  save: (payload: { state: AppState; base: string; view: string }) => Promise<SaveResult>;
  reload: () => Promise<AppState>;
  onState: (state: SyncedState) => void;
  onError: (message: string) => void;
  onConflict?: () => void;
  delayMs?: number;
}

function revisionOf(state: AppState): number {
  return (state as { revision?: number }).revision ?? 0;
}

export function createStateSync({ save, reload, onState, onError, onConflict, delayMs = 150 }: Options) {
  let pending: Pending | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  let sending = 0;
  let waiting: AppState | null = null;
  // Versions the main process has not seen, with the version each one was made from.
  const unsaved = new Map<string, string>();

  const show = (state: AppState) => onState({ ...state, sync_base: `rev:${revisionOf(state)}` });

  const resolveBase = (token: string): string => {
    let t = token;
    while (unsaved.has(t)) t = unsaved.get(t) as string;
    return t;
  };

  const showNewest = (state: AppState) => {
    const newest = waiting && revisionOf(waiting) > revisionOf(state) ? waiting : state;
    waiting = null;
    show(newest);
  };

  const send = async (job: Pending): Promise<boolean> => {
    const { sync_base: _omit, ...state } = job.state;
    const id = job.view.slice('view:'.length);
    let res: SaveResult;
    try {
      res = await save({ state: state as AppState, base: resolveBase(job.base), view: id });
    } catch (err) {
      res = { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
    sending -= 1;
    if (res.ok && res.state) {
      unsaved.delete(job.view);
      // A new number for a ticket is not a lost change.
      if (res.conflicts?.some((c) => !/^ticket \S+ renumbered/.test(c))) onConflict?.();
      if (!pending && sending === 0) showNewest(res.state);
      return true;
    }
    onError(res.error || 'Could not save.');
    if (res.code === 'STALE_STATE' && !pending && sending === 0) showNewest(await reload());
    return false;
  };

  const flush = (): Promise<boolean> => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (!pending) return queue.then(() => true);
    const job = pending;
    pending = null;
    sending += 1;
    const result = queue.then(() => send(job));
    queue = result.catch(() => false);
    return result;
  };

  return {
    /** Show `next` now and save it shortly after. */
    persist(next: SyncedState): void {
      const base = next.sync_base || `rev:${revisionOf(next)}`;
      // Made from another copy than the edit still waiting here: save that one first.
      if (pending && base !== pending.view) void flush();
      const view = `view:${crypto.randomUUID()}`;
      const state = { ...next, sync_base: view };
      unsaved.set(view, base);
      pending = { state, base, view };
      onState(state);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void flush(), delayMs);
    },
    flush,
    /** New data from the main process (an agent wrote something). */
    receive(state: AppState): void {
      if (pending || sending > 0) {
        if (!waiting || revisionOf(state) > revisionOf(waiting)) waiting = state;
        void flush();
        return;
      }
      show(state);
    },
  };
}
