import { useEffect, useState } from "react";

/**
 * Mailbox threads kept per mailbox (partner file or own inbox) while the app runs, so every folder of the same
 * mailbox (Eingang, Gesendete, Archiv, Senden geplant …) sees the same mails after reply, archive or delete.
 */
const boxes = new Map<string, unknown[]>();
const listeners = new Set<() => void>();

export function getBox<T>(key: string, seed: () => T[]): T[] {
  if (!boxes.has(key)) boxes.set(key, seed());
  return boxes.get(key) as T[];
}

export function setBox<T>(key: string, next: T[]) {
  boxes.set(key, next);
  listeners.forEach((fn) => fn());
}

/** Re-renders when any mailbox changes. */
export function useMailVersion() {
  const [, setV] = useState(0);
  useEffect(() => {
    const fn = () => setV((v) => v + 1);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
}
