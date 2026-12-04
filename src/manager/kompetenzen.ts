import { useEffect, useState } from "react";
/**
 * Kompetenzen per person (made up, stable): the two of their Abteilung first ("Mein Wissen" in the Organigramm person
 * modal), then 1–4 more picked at random from every other Abteilung's Kompetenzen and a shared pool. Searchable in Home → Wissen → Organigramm.
 */

const BY_ABTEILUNG: [RegExp, string[]][] = [
  [/Unternehmensführung|Geschäftsführung/, ["Unternehmensstrategie", "Versicherungsrecht"]],
  [/Finanz/, ["Finanzen & Controlling", "Rechnungswesen"]],
  [/HR/, ["HRM", "Arbeitsrecht"]],
  [/Office/, ["Organisation", "Kundenservice"]],
  [/IT/, ["IT-Infrastruktur", "Datenschutz"]],
  [/Marketing/, ["Marketing", "Kommunikation"]],
  [/Kundenberater/, ["Kundenberatung", "Risikomanagement"]],
  [/Betriebsversicherung/, ["Betriebsversicherungen", "Feuerversicherungen"]],
  [/Vorsorge/, ["Betriebliche Vorsorge", "Pensionsvorsorge"]],
  [/KFZ/, ["KFZ-Versicherungen", "Flottenlösungen"]],
  [/Personenversicherung/, ["Personenversicherungen", "Krankenversicherung"]],
  [/Schaden/, ["Schadensregulierung", "Versicherungsrecht"]],
];

const POOL = [
  "Feuerversicherungen",
  "Betriebliche Vorsorge",
  "HRM",
  "Haftpflicht",
  "Rechtsschutz",
  "Cyberversicherung",
  "Transportversicherung",
  "Lebensversicherung",
  "Unfallversicherung",
  "Gewerbeversicherung",
  "KFZ-Versicherungen",
  "Projektmanagement",
  "Reporting",
  "Vertragsprüfung",
  "Schadenservice",
];

/** Everything a person can know besides their own Abteilung: all Abteilung Kompetenzen plus the pool. */
const ALL = [...new Set([...BY_ABTEILUNG.flatMap(([, list]) => list), ...POOL])];

/** Kompetenzen the Wissen → Organigramm search offers as chips under the search field. */
export const KOMPETENZ_CHIPS = ["Feuerversicherungen", "Betriebliche Vorsorge", "KFZ-Versicherungen"];

/**
 * Edited per person (Mitarbeiter tab → Dashboard card → Kompetenzen → Bearbeiten): their own Kompetenzen and "Über
 * mich" text. Kept in localStorage `wino.kompetenzen.v1`, all tabs follow. Without an edit the made-up defaults apply.
 */
type Own = { kompetenzen?: string[]; bio?: string };
const KEY = "wino.kompetenzen.v1";
let own: Record<string, Own> = readOwn();
let version = 0;
const listeners = new Set<() => void>();
function readOwn(): Record<string, Own> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
}
function emit() {
  version += 1;
  listeners.forEach((fn) => fn());
}
if (typeof window !== "undefined")
  window.addEventListener("storage", (event) => {
    if (event.key !== KEY) return;
    own = readOwn();
    emit();
  });
export function saveOwnProfile(name: string, next: Own) {
  own = { ...own, [name]: { ...own[name], ...next } };
  try {
    localStorage.setItem(KEY, JSON.stringify(own));
  } catch {
    /* private mode */
  }
  emit();
}
/** Re-render on edits; returns a number that changes with every edit (for memo deps). */
export function useKompetenzenVersion() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const fn = () => setTick((n) => n + 1);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return version;
}
/**
 * People created in Mitarbeiter anlegen (and the test Bewerber Dave Vice) have nothing made up: no "Über mich" and
 * no Kompetenzen until they are entered in the Profil (the card then shows the empty state).
 */
export const FRESH = new Set<string>();
/** The person's own "Über mich" text, else the given default ("" for people created in Mitarbeiter anlegen). */
export const bioOf = (name: string, fallback: string) => own[name]?.bio?.trim() || (FRESH.has(name) ? "" : fallback);
/** Every Kompetenz offered as a bubble: the Abteilung ones, the pool and all that people added themselves (A–Z). */
export function kompetenzKatalog(): string[] {
  const set = new Set<string>([...BY_ABTEILUNG.flatMap(([, list]) => list), ...POOL, ...Object.values(own).flatMap((o) => o.kompetenzen ?? [])]);
  return [...set].sort((x, y) => x.localeCompare(y, "de"));
}
/** Female job titles ("Leiterin …", "Beraterin …"), same rule as `isFemale` in HrmSettings. */
export const isFemaleRole = (role: string) => /\b\w+(erin|entin|orin|anin|tin)\b/i.test(role);
/** The made-up "Über mich" text (Organigramm overlay, person modal, Mitarbeiter card). */
export function defaultBio(name: string, role: string, abteilung: string, jahr: string, female: boolean, extern = false) {
  return extern
    ? `Ich bin ${name} und arbeite als ${role} mit Winter Versicherungsmakler zusammen.`
    : `Ich bin ${name} und arbeite${jahr ? ` seit ${jahr}` : ""} bei Winter Versicherungsmakler${abteilung ? ` im Bereich ${abteilung}` : ""}. Als ${role || (female ? "Mitarbeiterin" : "Mitarbeiter")} bringe ich mein Fachwissen in das Team ein.`;
}

const hash = (text: string) => [...text].reduce((s, ch) => (Math.imul(s, 31) + ch.charCodeAt(0)) >>> 0, 11);
const cache = new Map<string, string[]>();

export function kompetenzenOf(name: string, abteilung: string, role = "", extern = false): string[] {
  const edited = own[name]?.kompetenzen;
  if (edited) return edited;
  if (FRESH.has(name)) return [];
  const key = `${name}|${abteilung}|${extern}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const base = extern
    ? ["Kooperation", "Vermittlung"]
    : BY_ABTEILUNG.find(([re]) => re.test(`${abteilung} ${role}`))?.[1] ?? ["Kundenberatung", "Versicherungsrecht"];
  const out = [...base];
  const h = hash(name);
  const extra = extern ? 0 : 1 + (h % 4);
  // Extras come from every Abteilung as well (a Finanzmanagement member can know HRM too), picked at random per person.
  for (let i = 0; out.length < base.length + extra && i < 60; i++) {
    const pick = ALL[hash(`${name}:${i}`) % ALL.length];
    if (!out.includes(pick)) out.push(pick);
  }
  cache.set(key, out);
  return out;
}
