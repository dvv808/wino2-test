import { ME } from "../chat/chatStore";
import { TEAM, isEmployee, type TeamMember } from "./hrmTeam";
import { isEhemalig } from "./aufloesung";
import {
  ANGEBOTE,
  SEED_ANGEBOTE,
  abmelden,
  anmelden,
  buchungOf,
  onWeiterbildungChange,
  patchOf,
  restorePatch,
  setAngebote,
  syncBookings,
  teilnehmerOf,
  type Angebot,
  type Weiterbildung,
} from "./weiterbildung";

/**
 * HRM → Module → Workflows → Weiterbildungs-Manager (Figma Wino 23291:503660, wizard 18526:291533). HRM manages the
 * Bildungsangebote everyone books from (Wissen, Kalender, Mein Bereich): list (Offen / Abgeschlossen / Entwurf), detail
 * (Bildungsdetails, Teilnehmer | Eingeladen, Dokumente, Lernerfolgskontrolle) and the wizard "Weiterbildung anlegen"
 * (1 Allgemein, [Lernerfolgskontrolle: Intern + toggle], Mitarbeiter / Teilnehmer, Ausbildungskosten, Dokumente,
 * Zusammenfassung & Abschliessen). The Figma "on hold" marks are ignored (Dave): costs, Arbeitszeit toggle and the
 * Fragen-Editor are built.
 *
 * Ausbildungskosten: Gesamtkosten Brutto are shared equally by the Teilnehmer; Kostenübernahme Winter (AG, %) splits each
 * share into Winter (AG-Anteil) and Mitarbeiter (MA-Anteil). A Winter amount can be edited per person ("Manuell
 * editiert"), the Mitarbeiter amount is then the rest of that person's share. Rückerstattungsvereinbarung adds the
 * Rückerstattung folder under Dokumente zur Bildung.
 *
 * Eingeladen = may see and book it (Wissen, Kalender dropdown). Teilnehmer = booked for them: lands in their
 * Mein Bereich → Weiterbildung (Ausstehend) and the Kalender notifications; Teilnehmer is always also Eingeladen.
 * Stored in localStorage `wino.wbManager.v1`; bookings live in weiterbildung.ts as before.
 */

export type WbDoc = { id: string; folder: string[]; name: string; at: string; by: string; kommentar?: string };

type Store = {
  /** Created in the wizard (incl. Entwürfe). */
  created: Angebot[];
  /** Edits of seeded Angebote. */
  edits: Record<string, Partial<Angebot>>;
  deleted: string[];
  /** Eingeladen per Angebot (Teilnehmer come on top). */
  eingeladen: Record<string, string[]>;
  docs: Record<string, WbDoc[]>;
  kosten: Record<string, WbKosten>;
  lernerfolg: Record<string, WbLernerfolg>;
};

export type WbKosten = {
  /** Gesamtkosten Brutto (all Teilnehmer together), EUR. */
  brutto: number;
  /** Kostenübernahme Winter (AG), percent. */
  agProzent: number;
  rueckerstattung: boolean;
  /** Winter (AG) share per person, edited by hand; the Mitarbeiter pays the rest of their share. */
  manuell: Record<string, number>;
};
export type WbAntwort = { id: string; text: string; richtig: boolean };
export type WbFrage = { id: string; frage: string; antworten: WbAntwort[] };
/** Lernerfolgskontrolle (Intern + toggle): unlocked for the Teilnehmer from `ab` (ISO) `uhrzeit`; then locked. */
export type WbLernerfolg = { ab: string; uhrzeit: string; fragen: WbFrage[] };

const KEY = "wino.wbManager.v1";
let store: Store = load();
const listeners = new Set<() => void>();

function load(): Store {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "{}");
    return {
      created: raw.created ?? [],
      edits: raw.edits ?? {},
      deleted: raw.deleted ?? [],
      eingeladen: raw.eingeladen ?? {},
      docs: raw.docs ?? {},
      kosten: raw.kosten ?? {},
      lernerfolg: raw.lernerfolg ?? {},
    };
  } catch {
    return { created: [], edits: {}, deleted: [], eingeladen: {}, docs: {}, kosten: {}, lernerfolg: {} };
  }
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    /* private mode */
  }
  sync();
  listeners.forEach((fn) => fn());
}
function sync() {
  const seeded = SEED_ANGEBOTE.map((c) => ({ ...c, ...store.edits[c.id] }));
  const all = [...seeded, ...store.created];
  setAngebote(all.filter((c) => !c.entwurf && !store.deleted.includes(c.id)), all);
}
sync();
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== KEY) return;
    store = load();
    sync();
    listeners.forEach((fn) => fn());
  });
}

export function onWbManagerChange(fn: () => void) {
  listeners.add(fn);
  const off = onWeiterbildungChange(fn);
  return () => {
    listeners.delete(fn);
    off();
  };
}

const YEAR = new Date().getFullYear();
const pad = (n: number) => String(n).padStart(2, "0");
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const yearOf = (c: Angebot) => c.jahr ?? YEAR;
export const startOf = (c: Angebot) => `${yearOf(c)}-${c.fix ?? c.von}`;
export const endOf = (c: Angebot) => `${yearOf(c)}-${c.fix ?? c.bis}`;
const dmy = (day: string) => day.split("-").reverse().join(".");
export const datumText = (c: Angebot) => (c.fix || c.von === c.bis ? dmy(startOf(c)) : `${dmy(startOf(c))} - ${dmy(endOf(c))}`);
export const iddOf = (c: Angebot) => c.soll1 + c.soll2 > 0;

/** Every Weiterbildung HRM manages: the bookable ones plus the Entwürfe, newest Zeitraum first. */
export function managerAngebote(): Angebot[] {
  const entwuerfe = store.created.filter((c) => c.entwurf && !store.deleted.includes(c.id));
  return [...ANGEBOTE, ...entwuerfe];
}

export type WbmStatus = "offen" | "abgeschlossen" | "entwurf";
export const WBM_STATUS_LABEL: Record<WbmStatus, string> = { offen: "Offen", abgeschlossen: "Abgeschlossen", entwurf: "Entwurf" };
/** Offen while the Zeitraum has not ended, Abgeschlossen once it has, Entwurf when saved as Entwurf (Figma note). */
export const statusOf = (c: Angebot): WbmStatus => (c.entwurf ? "entwurf" : endOf(c) < todayIso() ? "abgeschlossen" : "offen");

export const employees = () => TEAM.filter((m) => isEmployee(m) && !isEhemalig(m));
export const teilnehmerFor = (c: Angebot): TeamMember[] => teilnehmerOf(c.id, yearOf(c));
export function eingeladenFor(c: Angebot): TeamMember[] {
  const names = new Set([...(store.eingeladen[c.id] ?? []), ...teilnehmerFor(c).map((m) => m.name)]);
  return employees().filter((m) => names.has(m.name));
}
export const bookingFor = (c: Angebot, person: string): Weiterbildung | undefined => buchungOf(person, c.id, yearOf(c));

/* ---------- Ausbildungskosten ---------- */

const hash = (text: string) => [...text].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
const internOf = (c: Angebot) => c.intern ?? c.ort.startsWith("Büro");
/** Made-up but stable costs for the seeded Bildungsangebote: intern ones are kostenlos. */
function seedKosten(c: Angebot): WbKosten {
  if (internOf(c)) return { brutto: 0, agProzent: 100, rueckerstattung: false, manuell: {} };
  const h = hash(c.id);
  const brutto = [450, 600, 800, 1200, 1500, 2400, 3600][h % 7];
  const agProzent = [100, 100, 100, 80, 60, 100, 40][(h >>> 3) % 7];
  return { brutto, agProzent, rueckerstattung: brutto >= 1200, manuell: {} };
}
export const kostenOf = (c: Angebot): WbKosten => store.kosten[c.id] ?? seedKosten(c);
export const emptyKosten = (): WbKosten => ({ brutto: 0, agProzent: 100, rueckerstattung: false, manuell: {} });

export type KostenZeile = { name: string; winter: number; ma: number; total: number; manuell: boolean };
const cents = (n: number) => Math.round(n * 100) / 100;
/**
 * One row per Teilnehmer: equal share of the Brutto (the leftover cents go to the first rows, so the shares add up to
 * the Brutto exactly), split by the AG percentage or the hand-edited Winter amount.
 */
export function splitKosten(k: WbKosten, people: string[]): KostenZeile[] {
  if (!people.length) return [];
  const allCents = Math.round(k.brutto * 100);
  const base = Math.floor(allCents / people.length);
  const rest = allCents - base * people.length;
  return people.map((name, i) => {
    const total = (base + (i < rest ? 1 : 0)) / 100;
    const own = k.manuell[name];
    const winter = own === undefined ? cents((total * k.agProzent) / 100) : Math.min(total, Math.max(0, cents(own)));
    return { name, winter, ma: cents(total - winter), total, manuell: own !== undefined };
  });
}
export const summe = (rows: KostenZeile[]) => ({
  winter: cents(rows.reduce((n, r) => n + r.winter, 0)),
  ma: cents(rows.reduce((n, r) => n + r.ma, 0)),
  total: cents(rows.reduce((n, r) => n + r.total, 0)),
});
export const zeilenOf = (c: Angebot) => splitKosten(kostenOf(c), teilnehmerFor(c).map((m) => m.name));
export const eur = (n: number, digits = 2) =>
  `${n.toLocaleString("de-DE", { minimumFractionDigits: digits, maximumFractionDigits: digits })} EUR`;

/* ---------- Lernerfolgskontrolle ---------- */

export const lernerfolgOf = (c: Angebot): WbLernerfolg | undefined => store.lernerfolg[c.id];
let uid = 0;
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(uid++).toString(36)}`;
export const emptyFrage = (): WbFrage => ({
  id: newId("q"),
  frage: "",
  antworten: [
    { id: newId("a"), text: "", richtig: true },
    { id: newId("a"), text: "", richtig: false },
  ],
});

/* ---------- Dokumente: one folder tree per Weiterbildung (Figma 18526:291166) ---------- */

export const DOCS_ROOT = "Alles zur Weiterbildung";
export type WbFolder = { key: string; name: string; path: string[]; children: WbFolder[]; files: WbDoc[] };

/**
 * Alles zur Weiterbildung → Mitarbeiter → <Teilnehmer> → Zertifikate (only with IDD, Figma note "Folder Structure"),
 * Dokumente zur Bildung → Rückerstattung (only with a Rückerstattungsvereinbarung) and Informationen (the brochure and
 * what was uploaded in the wizard).
 */
export function foldersOf(c: Angebot): WbFolder {
  const own = store.docs[c.id] ?? [];
  const at = (path: string[]) => own.filter((d) => d.folder.join("/") === path.join("/"));
  const node = (path: string[], children: WbFolder[] = [], extra: WbDoc[] = []): WbFolder => ({
    key: path.join("/"),
    name: path[path.length - 1],
    path,
    children,
    files: [...extra, ...at(path)],
  });
  const people = teilnehmerFor(c).map((m) => {
    const base = [DOCS_ROOT, "Mitarbeiter", m.name];
    const w = bookingFor(c, m.name);
    const zert = (w?.zertifikate ?? []).map((name, i): WbDoc => ({ id: `z-${w!.id}-${i}`, folder: [...base, "Zertifikate"], name, at: w!.day, by: m.name }));
    return node(base, iddOf(c) ? [node([...base, "Zertifikate"], [], zert)] : []);
  });
  const brochure: WbDoc = { id: `b-${c.id}`, folder: [DOCS_ROOT, "Dokumente zur Bildung", "Informationen"], name: `${c.file}.pdf`, at: c.erstellt.at, by: c.erstellt.by };
  return node([DOCS_ROOT], [
    node([DOCS_ROOT, "Mitarbeiter"], people),
    node([DOCS_ROOT, "Dokumente zur Bildung"], [
      ...(kostenOf(c).rueckerstattung ? [node([DOCS_ROOT, "Dokumente zur Bildung", "Rückerstattung"])] : []),
      node([DOCS_ROOT, "Dokumente zur Bildung", "Informationen"], [], c.file ? [brochure] : []),
    ]),
  ]);
}
export const countOf = (f: WbFolder): number => f.files.length + f.children.reduce((n, child) => n + countOf(child), 0);

export function addDocs(angebotId: string, folder: string[], names: string[]) {
  const now = new Date().toISOString();
  const add = names.map((name, i): WbDoc => ({ id: `wd-${Date.now().toString(36)}-${i}`, folder, name, at: now, by: ME }));
  store = { ...store, docs: { ...store.docs, [angebotId]: [...(store.docs[angebotId] ?? []), ...add] } };
  save();
}
export function removeDoc(angebotId: string, docId: string) {
  store = { ...store, docs: { ...store.docs, [angebotId]: (store.docs[angebotId] ?? []).filter((d) => d.id !== docId) } };
  save();
}

/* ---------- Wizard ---------- */

export type WbDraft = {
  id?: string;
  titel: string;
  anbieter: string;
  website: string;
  beschreibung: string;
  /** Uploaded in step 1 (Dokumente zur Weiterbildung) or step 3: file names, folder "Informationen". */
  dateien: string[];
  intern: boolean;
  format: "" | "Präsenz" | "Webinar";
  idd: boolean;
  soll1: number;
  soll2: number;
  qualifiziert: boolean;
  arbeitszeit: boolean;
  /** Intern only: adds the Lernerfolgskontrolle step. */
  lernerfolg: boolean;
  lk: WbLernerfolg;
  kosten: WbKosten;
  von: string; // ISO
  bis: string; // ISO
  online: boolean;
  ort: string;
  eingeladen: string[];
  teilnehmer: string[];
};

export function emptyDraft(): WbDraft {
  return {
    titel: "",
    anbieter: "",
    website: "",
    beschreibung: "",
    dateien: [],
    intern: false,
    format: "",
    idd: false,
    soll1: 0,
    soll2: 0,
    qualifiziert: false,
    arbeitszeit: true,
    lernerfolg: false,
    lk: { ab: "", uhrzeit: "", fragen: [emptyFrage()] },
    kosten: emptyKosten(),
    von: "",
    bis: "",
    online: false,
    ort: "",
    eingeladen: [],
    teilnehmer: [],
  };
}

export function draftOf(c: Angebot): WbDraft {
  const intern = c.intern ?? c.ort.startsWith("Büro");
  return {
    id: c.id,
    titel: c.titel,
    anbieter: intern ? "" : c.anbieter,
    website: c.website,
    beschreibung: c.beschreibung,
    dateien: (store.docs[c.id] ?? []).filter((d) => d.folder.includes("Informationen")).map((d) => d.name),
    intern,
    format: c.art === "Webinar" ? "Webinar" : "Präsenz",
    idd: iddOf(c),
    soll1: c.soll1,
    soll2: c.soll2,
    qualifiziert: c.qualifiziert,
    arbeitszeit: c.arbeitszeit,
    lernerfolg: intern && c.lernerfolg,
    lk: lernerfolgOf(c) ?? { ab: endOf(c), uhrzeit: "16:00", fragen: [emptyFrage()] },
    kosten: { ...kostenOf(c), manuell: { ...kostenOf(c).manuell } },
    von: startOf(c),
    bis: endOf(c),
    online: Boolean(c.online),
    ort: c.online ? "" : c.ort,
    eingeladen: eingeladenFor(c).map((m) => m.name),
    teilnehmer: teilnehmerFor(c).map((m) => m.name),
  };
}

/** What is still missing before the wizard can go on (step 1: Titel, Anbieter (Extern), Format, Datum, Ort). */
export function missingOf(d: WbDraft): string[] {
  const out: string[] = [];
  if (!d.titel.trim()) out.push("Titel");
  if (!d.intern && !d.anbieter.trim()) out.push("Anbieter");
  if (!d.format) out.push("Format");
  if (!d.von || !d.bis) out.push("Datum");
  else if (d.bis < d.von) out.push("Datum (Bis vor Von)");
  else if (d.von.slice(0, 4) !== d.bis.slice(0, 4)) out.push("Datum (über den Jahreswechsel: bitte eine 2. Weiterbildung im Folgejahr anlegen)");
  if (d.format !== "Webinar" && !d.online && !d.ort.trim()) out.push("Ort");
  return out;
}

/** Lernerfolgskontrolle step: Freischaltung (Datum, Uhrzeit) and at least one Frage with text and a richtige Antwort. */
export function missingLk(d: WbDraft): string[] {
  const out: string[] = [];
  if (!d.lk.ab) out.push("Datum der Freischaltung");
  if (!d.lk.uhrzeit) out.push("Uhrzeit der Freischaltung");
  const filled = d.lk.fragen.filter((f) => f.frage.trim());
  if (!filled.length) out.push("mindestens eine Frage");
  else if (filled.some((f) => !f.antworten.some((x) => x.richtig && x.text.trim()))) out.push("eine richtige Antwort pro Frage");
  return out;
}

/** Speichern / Als Entwurf speichern: writes the Angebot, the Eingeladenen, books / unbooks the Teilnehmer. */
export function saveDraft(d: WbDraft, entwurf: boolean): Angebot {
  const id = d.id ?? `wbm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const seeded = SEED_ANGEBOTE.find((c) => c.id === id);
  const before = seeded ? { ...seeded, ...store.edits[id] } : store.created.find((c) => c.id === id);
  const webinar = d.format === "Webinar";
  const fields: Angebot = {
    ...(before ?? {
      soll1: 0,
      soll2: 0,
      lernerfolg: false,
      file: "",
      arbeitszeit: true,
      erstellt: { by: ME, at: todayIso() },
    }),
    id,
    titel: d.titel.trim() || "Neue Weiterbildung",
    anbieter: d.intern ? "Winter Versicherungsmakler (intern)" : d.anbieter.trim(),
    website: d.website.trim(),
    beschreibung: d.beschreibung.trim(),
    intern: d.intern,
    art: d.format || "Präsenz",
    soll1: d.idd ? d.soll1 : 0,
    soll2: d.idd ? d.soll2 : 0,
    qualifiziert: d.idd && d.qualifiziert,
    arbeitszeit: d.arbeitszeit,
    // The Fragen-Editor is for Intern; seeded Extern courses with a Lernerfolgskontrolle keep theirs.
    lernerfolg: d.intern ? d.lernerfolg : Boolean(before?.lernerfolg),
    jahr: d.von ? Number(d.von.slice(0, 4)) : YEAR,
    von: d.von ? d.von.slice(5) : "01-10",
    bis: d.bis ? d.bis.slice(5) : d.von ? d.von.slice(5) : "12-15",
    fix: undefined,
    online: webinar || d.online || undefined,
    ort: webinar || d.online ? "Online" : d.ort.trim(),
    entwurf: entwurf || undefined,
  } as Angebot;

  if (seeded) store = { ...store, edits: { ...store.edits, [id]: fields } };
  else store = { ...store, created: before ? store.created.map((c) => (c.id === id ? fields : c)) : [...store.created, fields] };

  const known = new Set((store.docs[id] ?? []).map((x) => x.name));
  const docs = [
    ...(store.docs[id] ?? []),
    ...d.dateien
      .filter((name) => !known.has(name))
      .map((name, i): WbDoc => ({ id: `wd-${Date.now().toString(36)}-${i}`, folder: [DOCS_ROOT, "Dokumente zur Bildung", "Informationen"], name, at: new Date().toISOString(), by: ME })),
  ];
  const eingeladen = [...new Set([...d.eingeladen, ...d.teilnehmer])];
  // Hand-edited Winter amounts only for people who are still Teilnehmer.
  const manuell = Object.fromEntries(Object.entries(d.kosten.manuell).filter(([name]) => d.teilnehmer.includes(name)));
  const lernerfolg = { ...store.lernerfolg };
  if (fields.lernerfolg && d.intern) lernerfolg[id] = { ...d.lk, fragen: d.lk.fragen.filter((f) => f.frage.trim()).map((f) => ({ ...f, antworten: f.antworten.filter((x) => x.text.trim()) })) };
  else delete lernerfolg[id];
  store = {
    ...store,
    docs: { ...store.docs, [id]: docs },
    eingeladen: { ...store.eingeladen, [id]: eingeladen },
    kosten: { ...store.kosten, [id]: { ...d.kosten, manuell } },
    lernerfolg,
  };
  save();

  // Teilnehmer are booked only once the Weiterbildung is saved for real (an Entwurf is nobody's yet).
  if (!entwurf) {
    // Existing bookings follow the edit (new year / dates, Titel, IDD, Ort …) instead of a second booking in the new year.
    if (before) syncBookings(id, yearOf(before));
    const now = teilnehmerFor(fields).map((m) => m.name);
    d.teilnehmer.filter((name) => !now.includes(name)).forEach((name) => anmelden(name, id));
    now.filter((name) => !d.teilnehmer.includes(name)).forEach((name) => {
      const w = bookingFor(fields, name);
      if (w) abmelden(w);
    });
  }
  return fields;
}

/** Löschen (after the confirm prompt): the Weiterbildung and its bookings are gone everywhere. */
export function deleteAngebot(c: Angebot) {
  teilnehmerFor(c).forEach((m) => {
    const w = bookingFor(c, m.name);
    if (w) abmelden(w);
  });
  store = { ...store, deleted: [...store.deleted, c.id] };
  save();
}

/** Teilnehmer ⋮ Löschen: the person did not take part; returns the undo. */
export function removeTeilnehmer(c: Angebot, person: string): (() => void) | null {
  const w = bookingFor(c, person);
  if (!w) return null;
  const before = patchOf(w.id);
  abmelden(w);
  return () => restorePatch(w.id, before);
}
