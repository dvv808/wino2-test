import * as a from "../assets/index";
import type { PartnerId } from "./partners";

/**
 * Running cases on a partner file (Schaden, Angebot, Kooperation, Stammdaten …): made up per partner but stable, so
 * the partner Dashboard (Workflows | To-Dos card, Begleiteter Prozess) and the partner Workflows page show the same.
 * Each case has one open To-Do and belongs to a guided process (Phase, Schritt x von y).
 */
export type CaseFlow = {
  id: string;
  title: string;
  kind: string;
  icon: string;
  /** Current step, as in the Figma "Schritt" column. */
  step: string;
  todo: string;
  due: string;
  phase: string;
  stepNo: number;
  steps: number;
};

type Kind = Omit<CaseFlow, "id" | "due">;

const PERSON: Kind[] = [
  { title: "Angebot: KH", kind: "Angebot", icon: a.bestandOffer, step: "Angebot in Berechnung", todo: "Angebote der Versicherer vergleichen", phase: "Angebots Phase", stepNo: 1, steps: 5 },
  { title: "Schaden: FE", kind: "Schaden", icon: a.iconDamage, step: "Schaden in Prüfung", todo: "Schadenmeldung an Versicherer senden", phase: "Schadenabwicklung", stepNo: 2, steps: 4 },
  { title: "Kooperation", kind: "Kooperation", icon: a.cooperation, step: "AV Vollmacht hochladen", todo: "AV Vollmacht hochladen", phase: "Kooperation", stepNo: 3, steps: 4 },
  { title: "Stammdaten aktualisieren", kind: "Stammdaten", icon: a.stammdaten, step: "Kunde befragen", todo: "Kunde zu geänderten Daten befragen", phase: "Stammdatenprüfung", stepNo: 1, steps: 3 },
  { title: "Angebot: Haushalt", kind: "Angebot", icon: a.bestandOffer, step: "Unterlagen anfordern", todo: "Wohnfläche und Bauart erfragen", phase: "Angebots Phase", stepNo: 2, steps: 5 },
  { title: "Schaden: Glasbruch", kind: "Schaden", icon: a.iconDamage, step: "Rechnung prüfen", todo: "Rechnung der Werkstatt prüfen", phase: "Schadenabwicklung", stepNo: 3, steps: 4 },
];

const COMPANY: Kind[] = [
  { title: "Angebot: Betriebsbündel", kind: "Angebot", icon: a.bestandOffer, step: "Angebot in Berechnung", todo: "Angebote der Versicherer vergleichen", phase: "Angebots Phase", stepNo: 1, steps: 5 },
  { title: "Schaden: Fuhrpark", kind: "Schaden", icon: a.iconDamage, step: "Schaden in Prüfung", todo: "Schadenmeldung an Versicherer senden", phase: "Schadenabwicklung", stepNo: 2, steps: 4 },
  { title: "Kooperation", kind: "Kooperation", icon: a.cooperation, step: "AV Vollmacht hochladen", todo: "AV Vollmacht hochladen", phase: "Kooperation", stepNo: 3, steps: 4 },
  { title: "Stammdaten aktualisieren", kind: "Stammdaten", icon: a.stammdaten, step: "Kunde befragen", todo: "Firmenbuchauszug anfordern", phase: "Stammdatenprüfung", stepNo: 1, steps: 3 },
  { title: "Angebot: Haftpflicht", kind: "Angebot", icon: a.bestandOffer, step: "Risikoanalyse", todo: "Umsatz und Mitarbeiterzahl erfragen", phase: "Angebots Phase", stepNo: 2, steps: 5 },
  { title: "Schaden: Maschinenbruch", kind: "Schaden", icon: a.iconDamage, step: "Sachverständiger beauftragt", todo: "Gutachten abwarten", phase: "Schadenabwicklung", stepNo: 2, steps: 4 },
];

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return h >>> 0;
}

function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

const cache = new Map<string, CaseFlow[]>();

/** 3–5 open cases per partner, the first always an Angebot (it leads the Begleiteter Prozess). */
export function caseFlowsOf(id: PartnerId, company: boolean, today: string): CaseFlow[] {
  const key = `${id}|${today}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const pool = company ? COMPANY : PERSON;
  const h = hash(String(id));
  const count = 3 + (h % 3);
  const rest = pool.slice(1).sort((x, y) => hash(`${id}${x.title}`) - hash(`${id}${y.title}`));
  const list = [pool[0], ...rest].slice(0, count).map((kind, i) => ({
    ...kind,
    id: `case-${id}-${i}`,
    due: addDays(today, ((h >>> (i * 3)) % 9) - 2),
  }));
  cache.set(key, list);
  return list;
}
