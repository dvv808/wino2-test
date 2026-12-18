import type { PartnerId } from "../person/partners";

/**
 * Which partner files were opened when and how often (Bestand → Kunden hot pills "Zuletzt geöffnet" /
 * "Häufigsten geöffnet"). Every openPartner call records one opening; kept in localStorage. Files without real
 * openings get a made-up, stable history so the lists are never empty on a fresh start.
 */

type Entry = { last: number; count: number };
const KEY = "wino.kunden.opened.v1";

function load(): Record<string, Entry> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
}

let store = load();

export function recordOpen(id: PartnerId) {
  const prev = store[id];
  store = { ...store, [id]: { last: Date.now(), count: (prev?.count ?? seeded(id)?.count ?? 0) + 1 } };
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    /* storage full: keep it in memory */
  }
}

function hash(text: string) {
  let h = 7;
  for (const char of text) h = (h * 31 + char.charCodeAt(0)) % 100003;
  return h;
}

/** Made-up history: about half the files, opened 1–24 times, last time within the past 30 days. */
function seeded(id: string): Entry | null {
  const h = hash(id);
  if (h % 100 >= 55) return null;
  const DAY = 86400000;
  return { last: Date.now() - ((h % 30) * DAY + (h % 9) * 3600000) - DAY, count: 1 + (h % 24) };
}

export function openedOf(id: PartnerId | undefined): Entry | null {
  if (!id) return null;
  return store[id] ?? seeded(id);
}
