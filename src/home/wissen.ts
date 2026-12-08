import type { Angebot } from "../manager/weiterbildung";

/**
 * Home → Wissen → Weiterbildungen (Figma Wino 18526:296985): which Bildungsangebot is open (detail page) and on which
 * pill (Bildungsdetails | Teilnehmer). Kept for the session so a reload or "Im Wissen öffnen" lands on it.
 */
export type WissenDetail = { id: string; pill: "details" | "teilnehmer" } | null;

const KEY = "wino.wissenWb.v1";
let detail: WissenDetail = read();
const listeners = new Set<() => void>();

function read(): WissenDetail {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || "null");
  } catch {
    return null;
  }
}
function write(next: WissenDetail) {
  detail = next;
  try {
    if (next) sessionStorage.setItem(KEY, JSON.stringify(next));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
  listeners.forEach((fn) => fn());
}

export const wissenDetail = () => detail;
export function onWissenDetail(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export const openWissenAngebot = (id: string, pill: "details" | "teilnehmer" = "details") => write({ id, pill });
export const setWissenPill = (pill: "details" | "teilnehmer") => detail && write({ ...detail, pill });
export const closeWissenAngebot = () => write(null);

/** Made-up addresses of the course places (never real people's addresses). Two lines: street / place. */
const ADRESSEN: Record<string, [string, string]> = {
  "Wifi Gröbming": ["Bildungszentrum Gröbming", "8962 Gröbming, AT"],
  "WIFI Steiermark, Graz": ["WIFI Steiermark, Seminarraum 4", "8010 Graz, AT"],
  "Büro Schladming": ["Büro Schladming,", "Raum: Dachstein"],
  "Büro Kapfenberg": ["Büro Kapfenberg,", "Seminarraum"],
  "Haslingerweg 33, 1160 Wien": ["Haslingerweg 33", "1160 Wien, AT"],
};
export const adresseOf = (c: Angebot): [string, string] => {
  if (c.online) return ["Online", "Webinar"];
  if (ADRESSEN[c.ort]) return ADRESSEN[c.ort];
  // "Straße 1, 1160 Wien" → street / place.
  const i = c.ort.indexOf(",");
  return i > 0 ? [c.ort.slice(0, i).trim(), `${c.ort.slice(i + 1).trim()}, AT`] : [c.ort, "AT"];
};
export const mapsUrl = (c: Angebot) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(adresseOf(c).join(" "))}`;

/** "Intern" (Winter's own courses) or "Extern / <Art>"; plus IDD (Modulstunden) and AZ (gilt als Arbeitszeit). */
export const internOf = (c: Angebot) => c.intern ?? c.ort.startsWith("Büro");
export const artOf = (c: Angebot) => (internOf(c) ? "Intern" : `Extern / ${c.art.replace(" mit Lernerfolg", "")}`);
export const anbieterOf = (c: Angebot) => (internOf(c) ? "Intern (Winter)" : c.anbieter);
