/**
 * Terminansicht of a Weiterbildung (Figma "Mein Bereich: Weiterbildungen" → Terminansicht): its own tab in Mein Bereich,
 * next to Bestand ("<Titel> / Termin: dd.mm.yyyy"), with the pills Termin | Lernerfolgskontrolle. Opened from the
 * Weiterbildung list, the Kalendereinträge overlay and the Kalender card ("Terminoberfläche"). Kept for the session.
 */
export type WbTab = { wbId: string; terminId?: string; pill: "termin" | "lernerfolg"; active: boolean };

const KEY = "wino.wbTermin.v1";
let tab: WbTab | null = read();
const listeners = new Set<() => void>();

function read(): WbTab | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || "null");
  } catch {
    return null;
  }
}
function write(next: WbTab | null) {
  tab = next;
  try {
    if (next) sessionStorage.setItem(KEY, JSON.stringify(next));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
  listeners.forEach((fn) => fn());
}

export const wbTab = () => tab;
export function onWbTab(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function openWbTermin(wbId: string, terminId?: string, pill: WbTab["pill"] = "termin") {
  write({ wbId, terminId, pill, active: true });
}
export const setWbTab = (patch: Partial<WbTab>) => tab && write({ ...tab, ...patch });
export const closeWbTermin = () => write(null);
