import { useState } from 'react';

/** An explanation strip that stays closed once the user has said "Got it". */
export function useGuide(name: string): [boolean, () => void] {
  const key = `natero-guide-${name}`;
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(key) !== 'closed';
    } catch {
      return true;
    }
  });
  const close = () => {
    setOpen(false);
    try {
      localStorage.setItem(key, 'closed');
    } catch {}
  };
  return [open, close];
}
