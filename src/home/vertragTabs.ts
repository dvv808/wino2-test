import { useSyncExternalStore } from "react";

/**
 * Open Vertrag tabs per partner file (Figma Wino 8940:68764): the Vertragsliste's open icon puts the Vertrag as a tab
 * into the file's tab bar (next to Stammdaten Workflow, Termin …). Several can be open; one is active at a time.
 * In memory (a reload closes them).
 */
type State = Record<string, { keys: string[]; active: string | null }>;
let state: State = {};
const subs = new Set<() => void>();
const commit = (next: State) => {
  state = next;
  subs.forEach((fn) => fn());
};

export function useVertragTabs() {
  return useSyncExternalStore(
    (fn) => (subs.add(fn), () => subs.delete(fn)),
    () => state,
  );
}
export const vertragTabsOf = (partner: string) => state[partner] ?? { keys: [], active: null };

export function openVertragTab(partner: string, key: string) {
  const cur = vertragTabsOf(partner);
  commit({ ...state, [partner]: { keys: cur.keys.includes(key) ? cur.keys : [...cur.keys, key], active: key } });
}
/** Leaving the Vertrag (another tab, a module pill) keeps its tab parked. */
export function parkVertragTab(partner: string) {
  const cur = state[partner];
  if (!cur?.active) return;
  commit({ ...state, [partner]: { ...cur, active: null } });
}
export function closeVertragTab(partner: string, key: string) {
  const cur = vertragTabsOf(partner);
  commit({ ...state, [partner]: { keys: cur.keys.filter((k) => k !== key), active: cur.active === key ? null : cur.active } });
}
