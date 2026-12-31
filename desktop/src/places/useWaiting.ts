import { useCallback, useEffect, useState } from 'react';
import type { FailedMessage, InterruptedRun, Room } from '../types';

/** What waits for the user but is not part of the project document. */
export function useWaiting(room: Room | null, onError: (msg: string) => void) {
  const [interrupted, setInterrupted] = useState<InterruptedRun[]>([]);
  const [failedMessages, setFailed] = useState<FailedMessage[]>([]);
  const [limited, setLimited] = useState<Array<{ ticketId: string; reason: string }>>([]);
  const roomId = room?.id;

  const refresh = useCallback(() => {
    if (!roomId) return;
    const api = window.nateroAPI;
    const report = (err: Error) => onError(`Could not read what is waiting: ${err.message}`);
    api.runs.interrupted(roomId).then(setInterrupted, report);
    api.messages.problems(roomId).then(setFailed, report);
    api.runsLimited(roomId).then(setLimited, report);
    // onError is recreated on every render of App and does not change what is loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  useEffect(refresh, [refresh, room?.tasks]);
  useEffect(() => window.nateroAPI.messages.onChanged(refresh), [refresh]);

  return { interrupted, failedMessages, limited, refresh };
}
