import { useSyncExternalStore } from "react";
import type { CalendarEntry } from "../home/calendar/calendarData";
import { addDays, hhmm, KALENDER, parseIso, weekStart } from "../home/calendar/calendarData";
import { SEED_FROM, SEED_TO, seedKalenderWeek } from "../home/calendar/yearSeed";
import { ABTEILUNGEN, slugOf, TEAM } from "../manager/hrmTeam";
import { taggeld } from "../manager/reisen";
import { extraPartnerList, FILE_PARTNERS, getPartner, type PartnerId } from "../person/partners";

/**
 * Termine (Figma Wino 19623:319209 overlay, Wino - Concepts 13561:77380 Termin view). Every Kalender Termin gets its
 * details from here: Typ, Kunde (a Wino partner file when there is one), Teilnehmer, Dokumentation status, Ort /
 * Teams and the Reise. All derived from the seeded Kalender entry, so the same Termin looks the same everywhere.
 * What the user changes (Themen, Dokumentation, Bearbeiten, Löschen) lives in memory here (a reload resets).
 */

export type TerminTyp = "beratung" | "meeting" | "schaden" | "versicherer" | "intern" | "weiterbildung";

export const TYP: Record<TerminTyp, { label: string; short: string; dot: string; abschluss: string; oberflaeche: string }> = {
  beratung: { label: "Termin - mit Beratung", short: "Beratung", dot: "#FFBC39", abschluss: "Beratung abschließen", oberflaeche: "Beratungsoberfläche öffnen" },
  meeting: { label: "Kundenmeeting", short: "Kundenmeeting", dot: "#2B7396", abschluss: "Meeting abschließen", oberflaeche: "Terminoberfläche öffnen" },
  schaden: { label: "Schadenbesichtigung", short: "Schadenbesichtigung", dot: "#D23552", abschluss: "Besichtigung abschließen", oberflaeche: "Besichtigung öffnen" },
  versicherer: { label: "Versicherertermin", short: "Versicherertermin", dot: "#348D2C", abschluss: "Termin abschließen", oberflaeche: "Terminoberfläche öffnen" },
  intern: { label: "Interner Termin", short: "Interner Termin", dot: "#6C7A84", abschluss: "Termin abschließen", oberflaeche: "Terminoberfläche öffnen" },
  weiterbildung: { label: "Weiterbildung", short: "Weiterbildung", dot: "#F5B400", abschluss: "Termin abschließen", oberflaeche: "Terminoberfläche öffnen" },
};

/** Besprechungsthemen per Typ (Beratung / Kundenmeeting as in Figma; Schaden its own). */
export const THEMEN: Record<TerminTyp, string[]> = {
  beratung: ["Stammdaten", "Kooperation", "Risikoanalyse", "Versicherungsanalyse", "Angebote", "Schäden"],
  meeting: ["Stammdaten", "Kooperation", "Risikoanalyse", "Versicherungsanalyse", "Angebote", "Schäden"],
  schaden: ["Schadenhergang", "Fotodokumentation", "Sachverständiger", "Deckung prüfen", "Schadenmeldung an Versicherer"],
  versicherer: ["Konditionen", "Produktneuheiten", "Offene Schäden"],
  intern: ["Agenda", "Offene Punkte", "Entscheidungen", "Nächste Schritte"],
  weiterbildung: ["Lerninhalte", "Unterlagen", "Erkenntnisse", "Umsetzung im Team"],
};

export type InviteStatus = "zugesagt" | "offen" | "abgesagt";
export type Teilnehmer = { name: string; status: InviteStatus; host?: boolean; photo?: string };

export type Reise = {
  abfahrt: number;
  abfahrtOrt: string;
  ankunft: number;
  ankunftOrt: string;
  km: number;
  minuten: number;
  diaeten: number;
  fahrzeug: string;
};

export type Termin = {
  id: string;
  entry: CalendarEntry;
  typ: TerminTyp;
  title: string;
  kunde: string | null;
  partnerId: PartnerId | null;
  online: boolean;
  ort: string | null;
  teams: string | null;
  nummer: string;
  winter: Teilnehmer[];
  extern: Teilnehmer[];
  erstelltVon: string;
  zugewiesenVon: string;
  reise: Reise | null;
  workflow: { title: string; nummer: string } | null;
};

const WOCHENTAG = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const MONAT = ["Jänner", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
/** "Montag 22. Mai 2026" */
export const longDay = (day: string) => {
  const d = parseIso(day);
  return `${WOCHENTAG[d.getDay()]} ${d.getDate()}. ${MONAT[d.getMonth()]} ${d.getFullYear()}`;
};
/** "24.05.2026" */
export const dmy = (day: string) => day.split("-").reverse().join(".");
export const timeRange = (e: { start: number; end: number }) => `${hhmm(e.start)} - ${hhmm(e.end)}`;

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  // final avalanche, so ids that differ only at the end still spread
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const pick = <T>(list: T[], seed: string) => list[Math.floor(hash(seed) * list.length) % list.length];

const VERSICHERER = ["Allianz", "Donau", "Generali", "GRAWE", "Merkur", "UNIQA", "Wiener Städtische", "Zürich", "VAV", "Oberösterreichische"];
const ME = "Julia Atkinson";
const CODE = "abcdefghjkmnpqrstuvwxyz23456789";

function partnerByName(name: string): PartnerId | null {
  return [...Object.values(FILE_PARTNERS), ...extraPartnerList()].find((p) => p.name === name)?.id ?? null;
}

/** Calendar id → whose calendar it is (own = Julia Atkinson). */
const calOwner = (id: string) => (id === "lucy" ? ME : KALENDER.find((k) => k.id === id)?.name ?? ME);

function typOf(e: CalendarEntry): { typ: TerminTyp; kunde: string | null } {
  const m = /^Kundentermin (.+)$/.exec(e.title);
  if (m) {
    const r = hash(`${e.id}-typ`);
    return { typ: r < 0.5 ? "beratung" : r < 0.8 ? "meeting" : "schaden", kunde: m[1] };
  }
  if (VERSICHERER.includes(e.title)) return { typ: "versicherer", kunde: e.title };
  return { typ: "intern", kunde: null };
}

/**
 * Who a Termin belongs to, i.e. where its tab opens: a Kunde → that partner file; an internal Termin about an
 * Abteilung → that Abteilung tab; everything else internal (and Versicherer Termine) → Winter, the Management tab.
 */
export type TerminOwner = { kind: "partner"; id: PartnerId } | { kind: "abteilung"; slug: string; name: string } | { kind: "winter" };

const TOPIC_ABTEILUNG: [RegExp, string][] = [
  [/Unternehmensführung|Geschäftsführung/i, "Unternehmensführung"],
  [/Marketing/i, "Marketing"],
  [/Bewerbung|Feedbackgespräch|Mitarbeitergespräch/i, "HR-Management"],
  [/Budget|Finanz/i, "Finanzmanagement"],
  [/IT-|Wino 2|Datenschutz|DSGVO/i, "IT-Management"],
  [/Schaden/i, "Schaden & Leistung"],
  [/KFZ/i, "Fachabteilung KFZ-Versicherungen"],
  [/Kundenservice|Kundenberat/i, "Kundenberater"],
];

export function ownerOf(t: Pick<Termin, "partnerId" | "typ" | "entry">): TerminOwner {
  if (t.partnerId) return { kind: "partner", id: t.partnerId };
  if (t.typ === "intern") {
    const title = (state.orig[t.entry.id] ?? t.entry).title;
    const hit = TOPIC_ABTEILUNG.find(([re]) => re.test(title));
    const dept = hit ? ABTEILUNGEN.find((d) => d.name === hit[1]) : undefined;
    if (dept) return { kind: "abteilung", slug: slugOf(dept.name), name: dept.name };
  }
  return { kind: "winter" };
}

/** The tab key of a Termin: the partner id, "abt:<slug>" or "winter". */
export function terminKey(t: Pick<Termin, "partnerId" | "typ" | "entry">): string {
  const o = ownerOf(t);
  return o.kind === "partner" ? o.id : o.kind === "abteilung" ? `abt:${o.slug}` : "winter";
}

function colleagues(seed: string, host: string, count: number): Teilnehmer[] {
  const pool = TEAM.filter((m) => m.name !== host && !/Bewerber/.test(m.abteilung ?? ""));
  const out: Teilnehmer[] = [];
  for (let i = 0; out.length < count && i < 12; i++) {
    const m = pick(pool, `${seed}-c${i}`);
    if (out.some((x) => x.name === m.name)) continue;
    const r = hash(`${seed}-s${i}`);
    out.push({ name: m.name, photo: m.photo, status: r < 0.6 ? "zugesagt" : r < 0.85 ? "offen" : "abgesagt" });
  }
  return out;
}

function fahrzeugOf(seed: string) {
  return pick(["VW Passat · LI 3312 AG", "Skoda Octavia · LI 2741 W", "Audi A4 · LI 5188 W"], seed);
}

/** Builds the Termin of a Kalender entry. `trip`: the seeded Reise around it (Kundentermine far away). */
export function terminOf(e: CalendarEntry, trip?: CalendarEntry | null, hostName?: string): Termin {
  const { typ, kunde } = typOf(e);
  const host = hostName ?? calOwner(e.calendar);
  const hostPhoto = TEAM.find((m) => m.name === host)?.photo;
  const online = !!e.teams && !e.ort;
  const nr = Array.from({ length: 4 }, (_, i) => CODE[Math.floor(hash(`${e.id}-n${i}`) * CODE.length)]).join("");
  const winter: Teilnehmer[] = [{ name: host, photo: hostPhoto, status: "zugesagt", host: true }, ...colleagues(e.id, host, typ === "intern" ? 3 : Math.floor(hash(`${e.id}-k`) * 2) + 1)];
  const partnerId = kunde && typ !== "versicherer" ? partnerByName(kunde) : null;
  const extern: Teilnehmer[] = [];
  if (kunde) {
    const r = hash(`${e.id}-x`);
    extern.push({ name: kunde, status: r < 0.75 ? "zugesagt" : r < 0.9 ? "offen" : "abgesagt" });
    if (typ === "schaden") extern.push({ name: pick(["Ing. Markus Gutachter (Sachverständiger)", "Sachverständigenbüro Steiner"], e.id), status: "zugesagt" });
    if (typ === "versicherer") extern.push({ name: `Maklerbetreuung ${kunde}`, status: "zugesagt" });
  }
  let reise: Reise | null = null;
  if (e.ort && !online && typ !== "intern") {
    const before = trip ? e.start - trip.start : 15;
    const after = trip ? trip.end - e.end : 15;
    const minuten = before + after;
    const km = Math.max(4, Math.round((minuten / 60) * 75));
    reise = {
      abfahrt: e.start - before,
      abfahrtOrt: trip ? "Abfahrt Büro Schladming" : "Abfahrt Büro",
      ankunft: e.end + after,
      ankunftOrt: "Ankunft Büro",
      km,
      minuten: e.end + after - (e.start - before),
      diaeten: taggeld(e.end + after - (e.start - before)),
      fahrzeug: fahrzeugOf(e.id),
    };
  }
  const p = partnerId ? getPartner(partnerId) : null;
  const ort = e.ort ? (p?.address && typ !== "versicherer" ? `${p.address[0]}, ${p.address[1]}` : e.ort) : null;
  const zugewiesen = hash(`${e.id}-z`) < 0.5 ? host : pick(["Philip Winter", "Gertrud Badura", "Julia Heigl"], `${e.id}-zz`);
  return {
    id: e.id,
    entry: e,
    typ,
    title: e.title,
    kunde,
    partnerId,
    online,
    ort,
    teams: e.teams ? `Teams Event #${String(100000 + Math.floor(hash(`${e.id}-t`) * 899999))}` : null,
    nummer: `#T${nr}`,
    winter,
    extern,
    erstelltVon: zugewiesen === host ? host : zugewiesen,
    zugewiesenVon: zugewiesen,
    reise,
    workflow: kunde && typ !== "intern" ? { title: `${typ === "schaden" ? "Schadenfall" : "Geschäftstermin"} ${kunde}`, nummer: `#${Math.floor(hash(`${e.id}-w`) * 900000 + 100000)}${nr.toUpperCase()}` } : null,
  };
}

// ---------------------------------------------------------------- year index (Termine of one Kunde)

let yearCache: { today: string; termine: Termin[] } | null = null;

/** Every own Kundentermin of the seeded year, with its Reise (for the switcher in the Termin view). */
function allOwnTermine(today: string): Termin[] {
  if (yearCache?.today === today) return yearCache.termine;
  const termine: Termin[] = [];
  for (let monday = weekStart(SEED_FROM); monday <= SEED_TO; monday = addDays(monday, 7)) {
    const seed = seedKalenderWeek(monday, today, null);
    for (const e of seed.entries) {
      if (e.calendar !== "lucy" || e.kind !== "termin") continue;
      const trip = seed.entries.find((x) => x.kind === "reise" && x.calendar === e.calendar && x.day === e.day && x.start <= e.start && x.end >= e.end) ?? null;
      termine.push(terminOf(e, trip));
    }
  }
  yearCache = { today, termine };
  return termine;
}

/** A Termin with the user's edits on top: Typ, Kunde and Teilnehmer stay those of the original entry. */
function withEdit(base: Termin): Termin {
  const e = state.edited[base.id];
  if (!e) return base;
  const p = base.partnerId ? getPartner(base.partnerId) : null;
  const ort = e.ort ? (p?.address && base.typ !== "versicherer" && e.ort === base.entry.ort ? base.ort : e.ort) : null;
  const online = !!e.teams && !e.ort;
  const shift = e.start - base.entry.start;
  const reise = base.reise && ort && !online ? { ...base.reise, abfahrt: base.reise.abfahrt + shift, ankunft: base.reise.ankunft + (e.end - base.entry.end) } : null;
  return { ...base, entry: e, title: e.title, ort, online, teams: e.teams ? base.teams ?? `Teams Event #${base.nummer.slice(2)}` : null, reise };
}

/** The Termin of a Kalender entry as shown now (an edited entry keeps its original Typ / Kunde). */
export function terminForEntry(e: CalendarEntry, trip?: CalendarEntry | null, host?: string): Termin {
  const orig = state.orig[e.id] ?? e;
  return withEdit(terminOf(orig, trip, host));
}

/** Termine of one partner, by date (edited ones with their edits, deleted ones left out). */
export function termineOfPartner(partnerId: PartnerId, today: string): Termin[] {
  return allOwnTermine(today)
    .filter((t) => t.partnerId === partnerId && !state.deleted.has(t.id))
    .map(withEdit)
    .sort((x, y) => (x.entry.day + hhmm(x.entry.start)).localeCompare(y.entry.day + hhmm(y.entry.start)));
}

export function findTermin(id: string, today: string): Termin | null {
  const t = allOwnTermine(today).find((x) => x.id === id);
  if (t) return withEdit(t);
  // Termine of shared / other people's calendars: registered when opened from the overlay.
  const o = state.opened[id];
  return o ? withEdit(terminOf(state.orig[id] ?? o.entry, o.trip, o.host)) : null;
}

/** The Termine the switcher steps through: every Termin with this Kunde, otherwise the same series (same title). */
export function termineOfSeries(t: Termin, today: string): Termin[] {
  if (t.partnerId) {
    const own = termineOfPartner(t.partnerId, today);
    if (own.some((x) => x.id === t.id)) return own;
    return [...own, t].sort((x, y) => (x.entry.day + hhmm(x.entry.start)).localeCompare(y.entry.day + hhmm(y.entry.start)));
  }
  const title = (state.orig[t.id] ?? t.entry).title;
  const list = allOwnTermine(today)
    .filter((x) => x.entry.title === title && !state.deleted.has(x.id))
    .map(withEdit)
    .sort((x, y) => (x.entry.day + hhmm(x.entry.start)).localeCompare(y.entry.day + hhmm(y.entry.start)));
  return list.some((x) => x.id === t.id) ? list : [t];
}

// ---------------------------------------------------------------- user state

export type TerminWork = {
  themen: Record<string, boolean>;
  eigene: string[];
  files: string[];
  dokuDone: boolean;
  protokoll: string;
  ergebnis: string;
  notizen: Record<string, string>;
};

type State = {
  work: Record<string, TerminWork>;
  edited: Record<string, CalendarEntry>;
  /** The seeded entry before the first edit (keeps Typ and Kunde). */
  orig: Record<string, CalendarEntry>;
  deleted: Set<string>;
  /** Termin tab per partner file: which Termin it shows and whether it is the active view. */
  tabs: Record<string, { id: string; active: boolean }>;
  /** Termin without a partner file (intern, Versicherer): its tab sits in Home → Planner. */
  home: { id: string; active: boolean } | null;
  /** Termine opened from the overlay, so findTermin knows them (other calendars). */
  opened: Record<string, { entry: CalendarEntry; trip: CalendarEntry | null; host?: string }>;
};

let state: State = { work: {}, edited: {}, orig: {}, deleted: new Set(), tabs: {}, home: null, opened: {} };
let version = 0;
const listeners = new Set<() => void>();
function commit(next: State) {
  state = next;
  version += 1;
  listeners.forEach((fn) => fn());
}
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
/** Re-renders on every Termin change. */
export function useTermine() {
  useSyncExternalStore(subscribe, () => version);
  return state;
}

function defaultWork(t: Termin, today: string): TerminWork {
  const themen = THEMEN[t.typ];
  const on: Record<string, boolean> = {};
  themen.forEach((th, i) => (on[th] = hash(`${t.id}-th${i}`) < 0.3));
  if (themen.length && !Object.values(on).some(Boolean)) on[themen[1] ?? themen[0]] = true;
  return { themen: on, eigene: [], files: [], dokuDone: t.entry.day < today && hash(`${t.id}-d`) < 0.55, protokoll: "", ergebnis: "", notizen: {} };
}

export function workOf(t: Termin, today: string): TerminWork {
  return state.work[t.id] ?? defaultWork(t, today);
}
export function setWork(t: Termin, today: string, patch: Partial<TerminWork>) {
  commit({ ...state, work: { ...state.work, [t.id]: { ...workOf(t, today), ...patch } } });
}

/** Dokumentation status shown on the overlay / view: null when nothing is due yet. */
export function dokuStatus(t: Termin, today: string): "offen" | "abgeschlossen" | "ausstehend" | null {
  if (t.typ === "intern") return null;
  const w = workOf(t, today);
  if (w.dokuDone) return "abgeschlossen";
  return t.entry.day <= today ? "offen" : "ausstehend";
}

/** `original`: the entry as it was before (kept once, so Typ / Kunde never change by editing). */
export function editTermin(entry: CalendarEntry, original: CalendarEntry) {
  commit({ ...state, edited: { ...state.edited, [entry.id]: entry }, orig: { ...state.orig, [entry.id]: state.orig[entry.id] ?? original } });
}
export function deleteTermin(id: string) {
  const deleted = new Set(state.deleted);
  deleted.add(id);
  commit({ ...state, deleted });
}
export function restoreTermin(id: string) {
  const deleted = new Set(state.deleted);
  deleted.delete(id);
  commit({ ...state, deleted });
}
export const isDeleted = (id: string) => state.deleted.has(id);
export const editedEntries = () => Object.values(state.edited);
export const editedOf = (id: string) => state.edited[id];

// ---------------------------------------------------------------- Termin tab inside the partner file

export function openTerminTab(partnerId: string, id: string) {
  commit({ ...state, tabs: { ...state.tabs, [partnerId]: { id, active: true } } });
}
export function setTerminTabActive(partnerId: string, active: boolean) {
  const tab = state.tabs[partnerId];
  if (!tab || tab.active === active) return;
  commit({ ...state, tabs: { ...state.tabs, [partnerId]: { ...tab, active } } });
}
export function closeTerminTab(partnerId: string) {
  const tabs = { ...state.tabs };
  delete tabs[partnerId];
  commit({ ...state, tabs });
}
export const terminTabOf = (partnerId: string) => state.tabs[partnerId] ?? null;

/** Opens a Termin from the Kalender overlay as a tab of its owner (partner file, Abteilung, Winter). */
export function openTermin(t: Termin, trip: CalendarEntry | null, host?: string) {
  const opened = { ...state.opened, [t.id]: { entry: state.orig[t.id] ?? t.entry, trip, host } };
  // Partner file, Abteilung tab or Winter (Management): the tab of its owner.
  commit({ ...state, opened, tabs: { ...state.tabs, [terminKey(t)]: { id: t.id, active: true } } });
}
export const homeTerminTab = () => state.home;
export function setHomeTerminActive(active: boolean) {
  if (!state.home || state.home.active === active) return;
  commit({ ...state, home: { ...state.home, active } });
}
export function openHomeTermin(id: string) {
  commit({ ...state, home: { id, active: true } });
}
export function closeHomeTermin() {
  commit({ ...state, home: null });
}
