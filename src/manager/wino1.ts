import { useEffect, useState } from "react";
import * as a from "../assets/index";
import type { Card } from "../person/stammdaten";
import { leadsOf, memberOf } from "./organigramm";

/**
 * Externe Quellen → Wino 1 Beschäftigungsdaten (Wino - Concepts 21856:70271): the employment record as it came over
 * from Wino 1. Five cards: Ereignisse, Arbeitszeitmodell, Personalnummer, Berechtigungen, Vorgesetzter. The values
 * start made up per person (stable, in the Wino 1 wording "Fünf_Tage_Woche", "Default"); each card can be edited in
 * the modal (Wino1Editor) and is then kept per person in localStorage.
 */

export type Wino1Input = {
  name: string;
  /** dd.mm.yyyy */
  eintritt: string;
  abteilung: string;
  /** Wochenstunden, e.g. "38,5". */
  wochenstunden?: string;
  urlaub?: string;
  lead?: boolean;
};

export type W1Ereignis = { art: string; von: string; bis: string; bemerkung: string };
export type W1Berechtigung = { mandat: string; abteilung: string; stelle: string; von: string; bis: string };
export type W1Data = {
  ereignisse: W1Ereignis[];
  arbeitszeit: { bis: string; tage: string[]; wochenarbeitszeit: string; vza: string; urlaub: string; modell: string; zeitrahmen: string; druck: string };
  personalnummer: { gueltigBis: string; nummer: string; bemerkung: string };
  berechtigungen: W1Berechtigung[];
  vorgesetzter: string;
};
export type W1CardId = "ereignisse" | "arbeitszeit" | "personalnummer" | "berechtigungen" | "vorgesetzter";
export const W1_TITLE: Record<W1CardId, string> = {
  ereignisse: "Ereignisse",
  arbeitszeit: "Arbeitszeitmodell",
  personalnummer: "Personalnummer",
  berechtigungen: "Berechtigungen",
  vorgesetzter: "Vorgesetzter",
};
export const W1_ICON: Record<W1CardId, string> = {
  ereignisse: a.w1Favourite,
  arbeitszeit: a.w1TimeRecord,
  personalnummer: a.w1Creator,
  berechtigungen: a.w1Key,
  vorgesetzter: a.w1Responsible,
};
export const WEEKDAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag"];

const hash = (text: string) => {
  let s = 0;
  for (const ch of text) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return s;
};

/** dd.mm.yyyy shifted by days. */
function shift(date: string, days: number) {
  const [d, m, y] = date.split(".").map(Number);
  if (!y) return date;
  const t = new Date(y, m - 1, d + days);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(t.getDate())}.${p(t.getMonth() + 1)}.${t.getFullYear()}`;
}

const dienstOf = (abteilung: string) => (abteilung === "Kundenberater" ? "Aussendienst" : "Innendienst");

/** Mo–Fr hours: Vollzeit 38,5 → 8:30 ×4 + 4:30 (as in Figma); part time spreads the hours over five days. */
function weekHours(stunden: number) {
  if (stunden >= 38.5) return ["8:30", "8:30", "8:30", "8:30", "4:30"];
  const per = stunden / 5;
  const hh = Math.floor(per);
  const mm = Math.round((per - hh) * 60);
  const t = `${hh}:${String(mm).padStart(2, "0")}`;
  return [t, t, t, t, t];
}

/** The current Vorgesetzte(r) from the Organigramm (the group the person is Mitglied of). */
export function vorgesetzterOf(name: string) {
  const group = memberOf(name);
  return group ? leadsOf(group).find((p) => p.fns.includes("vorgesetzter") && p.name !== name)?.name ?? "" : "";
}

/** The made-up starting record of a person. */
export function wino1Default(input: Wino1Input): W1Data {
  const h = hash(input.name);
  const eintritt = input.eintritt || "01.01.2018";
  const dienst = dienstOf(input.abteilung);
  const stunden = Number((input.wochenstunden || "38,5").replace(",", ".")) || 38.5;
  const before = h % 3 !== 0;
  const earlier = before ? shift(eintritt, -(400 + (h % 500))) : "";
  const leadSince = input.lead ? shift(eintritt, 365 + (h % 300)) : "";
  return {
    ereignisse: [
      { art: dienst, von: eintritt, bis: "-", bemerkung: leadSince ? `Leitung ab ${leadSince}` : "-" },
      ...(before ? [{ art: "Privatkunden-Abteilung", von: earlier, bis: shift(eintritt, -1), bemerkung: h % 2 ? `Gruppenleiter ab ${earlier}` : "-" }] : []),
    ],
    arbeitszeit: {
      bis: "-",
      tage: weekHours(stunden),
      wochenarbeitszeit: String(stunden),
      vza: String(Math.round((stunden / 38.5) * 100) / 100),
      urlaub: input.urlaub || "25",
      modell: "Fünf_Tage_Woche",
      zeitrahmen: "Default",
      druck: "Default",
    },
    personalnummer: { gueltigBis: "-", nummer: String(1000 + (h % 900)), bemerkung: "-" },
    berechtigungen: [
      { mandat: "Winter", abteilung: dienst, stelle: "Mitarbeiter", von: eintritt, bis: input.lead ? shift(leadSince, -1) : "-" },
      ...(input.lead ? [{ mandat: "Winter", abteilung: dienst, stelle: "Leiter", von: leadSince, bis: "-" }] : []),
    ],
    vorgesetzter: vorgesetzterOf(input.name) || "Philip Winter",
  };
}

// ---------------------------------------------------------------- saved edits

const KEY = "wino.wino1.v1";
const listeners = new Set<() => void>();
function readAll(): Record<string, Partial<W1Data>> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Partial<W1Data>>;
  } catch {
    return {};
  }
}
/** The record: the made-up start, with what was edited and saved on top (per card). */
export function wino1Of(input: Wino1Input): W1Data {
  return { ...wino1Default(input), ...(readAll()[input.name] ?? {}) };
}
export function saveWino1(name: string, part: Partial<W1Data>) {
  try {
    const all = readAll();
    localStorage.setItem(KEY, JSON.stringify({ ...all, [name]: { ...(all[name] ?? {}), ...part } }));
  } catch {
    // not saved
  }
  listeners.forEach((fn) => fn());
}
/** Re-renders when a Wino 1 record is saved (here or in another tab). */
export function useWino1Version() {
  const [v, setV] = useState(0);
  useEffect(() => {
    const fn = () => setV((x) => x + 1);
    listeners.add(fn);
    const storage = (event: StorageEvent) => event.key === KEY && fn();
    window.addEventListener("storage", storage);
    return () => {
      listeners.delete(fn);
      window.removeEventListener("storage", storage);
    };
  }, []);
  return v;
}

// ---------------------------------------------------------------- cards

const dash = (v: string) => (v && v.trim() ? v : "-");

export function wino1Card(id: W1CardId, d: W1Data): Card {
  const base = { id: `w1-${id}`, title: W1_TITLE[id], icon: W1_ICON[id] };
  if (id === "ereignisse")
    return {
      ...base,
      blocks: d.ereignisse.map((e) => ({
        kind: "group",
        caption: `Ereignis ${e.art}`,
        rows: [
          { label: "Ereignis Art", value: dash(e.art) },
          { label: "Ereignis von", value: dash(e.von) },
          { label: "Ereignis bis", value: dash(e.bis) },
        ],
        note: { caption: "Bemerkung", text: dash(e.bemerkung) },
      })),
    } as Card;
  if (id === "arbeitszeit")
    return {
      ...base,
      blocks: [
        { kind: "rows", rows: [{ label: "Bis", value: dash(d.arbeitszeit.bis) }] },
        { kind: "group", caption: "", rows: WEEKDAYS.map((day, i) => ({ label: day, value: dash(d.arbeitszeit.tage[i]) })) },
        {
          kind: "rows",
          rows: [
            { label: "Wochenarbeitszeit", value: dash(d.arbeitszeit.wochenarbeitszeit) },
            { label: "VollzeitÄquivalent", value: dash(d.arbeitszeit.vza) },
            { label: "Urlaubsanspruch", value: dash(d.arbeitszeit.urlaub) },
            { label: "Arbeitszeitmodell", value: dash(d.arbeitszeit.modell) },
            { label: "Zeitrahmen", value: dash(d.arbeitszeit.zeitrahmen) },
            { label: "Zeitaufzeichnung Druck Modell", value: dash(d.arbeitszeit.druck) },
          ],
        },
      ],
    } as Card;
  if (id === "personalnummer")
    return {
      ...base,
      blocks: [
        {
          kind: "rows",
          rows: [
            { label: "Gültig bis", value: dash(d.personalnummer.gueltigBis) },
            { label: "Nummer", value: dash(d.personalnummer.nummer) },
          ],
        },
        { kind: "note", caption: "Bemerkung", text: dash(d.personalnummer.bemerkung) },
      ],
    } as Card;
  if (id === "berechtigungen")
    return {
      ...base,
      blocks: d.berechtigungen.map((b) => ({
        kind: "group",
        caption: `Berechtigung: ${b.mandat} ${b.abteilung}`,
        rows: [
          { label: "Mandat", value: dash(b.mandat) },
          { label: "Abteilung", value: dash(b.abteilung) },
          { label: "Stelle", value: dash(b.stelle) },
          { label: "Gültig von", value: dash(b.von) },
          { label: "Gültig bis", value: dash(b.bis) },
        ],
      })),
    } as Card;
  return { ...base, blocks: [{ kind: "rows", rows: [{ label: "Derzeitige Vorgesetzter", value: dash(d.vorgesetzter) }] }] } as Card;
}

/** Order as in Figma: Ereignisse, Arbeitszeitmodell, Personalnummer, Berechtigungen, Vorgesetzter. */
export const W1_CARDS: W1CardId[] = ["ereignisse", "arbeitszeit", "personalnummer", "berechtigungen", "vorgesetzter"];
export const wino1Cards = (input: Wino1Input): Card[] => {
  const d = wino1Of(input);
  return W1_CARDS.map((id) => wino1Card(id, d));
};
