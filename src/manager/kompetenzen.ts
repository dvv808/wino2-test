/**
 * Kompetenzen per person (made up, stable): the two of their Abteilung first ("Mein Wissen" in the Organigramm person
 * modal), then 1–4 more from a shared pool. Searchable in Home → Wissen → Organigramm.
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

/** Kompetenzen the Wissen → Organigramm search offers as chips under the search field. */
export const KOMPETENZ_CHIPS = ["Feuerversicherungen", "Betriebliche Vorsorge", "KFZ-Versicherungen"];

const hash = (text: string) => [...text].reduce((s, ch) => (Math.imul(s, 31) + ch.charCodeAt(0)) >>> 0, 11);
const cache = new Map<string, string[]>();

export function kompetenzenOf(name: string, abteilung: string, role = "", extern = false): string[] {
  const key = `${name}|${abteilung}|${extern}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const base = extern
    ? ["Kooperation", "Vermittlung"]
    : BY_ABTEILUNG.find(([re]) => re.test(`${abteilung} ${role}`))?.[1] ?? ["Kundenberatung", "Versicherungsrecht"];
  const out = [...base];
  const h = hash(name);
  const extra = extern ? 0 : 1 + (h % 4);
  for (let i = 0; out.length < base.length + extra && i < 40; i++) {
    const pick = POOL[hash(`${name}:${i}`) % POOL.length];
    if (!out.includes(pick)) out.push(pick);
  }
  cache.set(key, out);
  return out;
}
