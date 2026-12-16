/**
 * Notizbuch (Figma Wino - Concepts 21974:874754): one store for every Notizen menu point. Each place that has a
 * Notizen pill keeps its own notebook (`book` key, e.g. "ma:Julia Heigl", "hrm", "termin:<id>"). In memory: a reload
 * resets. Made-up notes only for the books listed in SEED; every other book starts empty (empty state).
 */
import * as a from "../assets/index";

export type NoteFolder = string;
export const NOTE_FOLDERS: { id: NoteFolder; icon: string }[] = [
  { id: "Termine", icon: a.noteFolderTermine },
  { id: "Angebote", icon: a.noteFolderAngebote },
  { id: "Analysen", icon: a.noteFolderAnalysen },
  { id: "Ideen", icon: a.noteFolderIdeen },
  { id: "Nicht zugewiesen", icon: a.noteFolderNone },
];
export const folderIcon = (f: NoteFolder) => NOTE_FOLDERS.find((x) => x.id === f)?.icon ?? a.noteFolderNone;

/** Own folders per notebook (Ordner anlegen), after the standard ones. */
const ownFolders = new Map<string, string[]>();
export const foldersOf = (book: string) => [...NOTE_FOLDERS.map((f) => f.id), ...(ownFolders.get(book) ?? [])];
export function addFolder(book: string, name: string) {
  const clean = name.trim();
  if (!clean || foldersOf(book).includes(clean)) return;
  ownFolders.set(book, [...(ownFolders.get(book) ?? []), clean]);
  emit();
}

export type NoteTodo = { name: string; am: string; um: string; reminder: boolean; partner: string; kommentar: string };
export type Note = {
  id: string;
  folder: NoteFolder;
  title: string;
  body: string;
  /** ISO date-time of the last edit. */
  at: string;
  created: string;
  /** Linked person (partner / Mitarbeiter), "" = Keine Verknüpfung. */
  link: string;
  termin?: string;
  files: string[];
  todos: NoteTodo[];
  /** Partner-file app the note was written in (e.g. "Verträge"): it then shows under that app's Notizen scope. */
  app?: string;
};

const books = new Map<string, Note[]>();
const listeners = new Set<() => void>();
let version = 0;
export const notesVersion = () => version;
export function onNotes(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
const emit = () => {
  version++;
  listeners.forEach((fn) => fn());
};

let seq = 0;
const nid = () => `n${Date.now().toString(36)}${(seq++).toString(36)}`;

type Seed = [NoteFolder, string, string, string, string?];
const S = (folder: NoteFolder, at: string, title: string, body: string, link = ""): Seed => [folder, at, title, body, link];

/** Made-up notes for the shared areas and the logged-in user. Created people (and Dave Vice) get nothing. */
const SEED: Record<string, Seed[]> = {
  // The logged-in user (Home → Planner → Notizblock, Mein Bereich, her Mitarbeiter tab: one notebook).
  "ma:Julia Atkinson": [
    S("Termine", "2026-12-09T11:51", "Erstkontakt Telefon Lunixo AG", "Kunde ist bei der Allianz, nicht mehr zufrieden.\n\nHatte einen Wasserschaden und die Abwicklung ist nicht gut gelaufen.\n\nHätte gerne eine Rechtsschutzversicherung.\n\nIst jetzt aber 2 Wochen im Urlaub. Danach telefonisch melden. → Reminder setzen.\n\nHabe vereinbart, per Mail die Vollmacht zuzuschicken.", "Lunixo AG"),
    S("Angebote", "2026-12-07T13:33", "Angebot KFZ Flotte", "Flotte mit 12 Fahrzeugen, aktuell bei zwei Versicherern verteilt. Vergleich Uniqa / Generali vorbereiten, Rabattstaffel ab 10 Fahrzeugen anfragen."),
    S("Analysen", "2026-12-04T09:10", "Bestandsanalyse Gewerbe Q4", "Gewerbekunden ohne Betriebsunterbrechung: 14. Liste an die Fachabteilung Betriebsversicherungen weitergeben."),
    S("Ideen", "2026-11-28T16:02", "Newsletter Jahreswechsel", "Kurzer Rückblick, Hinweis auf Indexanpassungen, Kontakt der Kundenberater. Mit Marketing abstimmen."),
    S("Ideen", "2026-12-06T18:12", "Produktideen Wino 2", "Notizbuch in jedem Modul, Reminder direkt aus der Notiz. Mit dem Team besprechen."),
    S("Termine", "2026-12-03T09:00", "Strategieklausur", "Agenda: Ziele 2027, Digitalisierung Bestand, Weiterbildung IDD."),
    S("Nicht zugewiesen", "2026-11-20T08:45", "Rückruf Herr Steiner", "Wollte wissen, ob die Haushaltsversicherung den Fahrradschaden abdeckt. Polizze prüfen."),
  ],
  hrm: [
    S("Termine", "2026-12-08T10:00", "Jahresgespräche 2027 planen", "Termine mit allen Abteilungsleitungen bis Ende Jänner fixieren. Vorlage Jahresgespräch aktualisieren."),
    S("Ideen", "2026-12-02T14:20", "Onboarding-Mappe neu", "Checkliste Inventar, Wino Zugang und Schlüssel in eine Mappe. Erste Woche mit Buddy."),
    S("Analysen", "2026-11-25T09:30", "Resturlaub Jahresende", "Sechs Mitarbeiter mit mehr als 15 Tagen Resturlaub. Abteilungsleitungen informieren."),
  ],
  organisation: [
    S("Nicht zugewiesen", "2026-12-03T11:15", "Lizenzen Microsoft 365", "Drei Lizenzen frei seit den Abgängen im Herbst. Vor Neukauf zuerst umhängen."),
  ],
  finanzen: [
    S("Analysen", "2026-12-01T15:40", "Offene Forderungen November", "Mahnlauf für 9 Abonnements vorbereiten. Zwei Kunden haben Ratenzahlung angefragt."),
  ],
};

function seedBook(book: string): Note[] {
  return (SEED[book] ?? []).map(([folder, at, title, body, link]) => ({
    id: nid(),
    folder,
    title,
    body,
    at,
    created: at,
    link: link ?? "",
    files: [],
    todos: [],
  }));
}

export function notesOf(book: string): Note[] {
  if (!books.has(book)) books.set(book, seedBook(book));
  return books.get(book)!;
}

const nowIso = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export function addNote(book: string, init: Partial<Note> = {}): Note {
  const at = nowIso();
  const note: Note = { id: nid(), folder: "Nicht zugewiesen", title: "", body: "", at, created: at, link: "", files: [], todos: [], ...init };
  books.set(book, [note, ...notesOf(book)]);
  emit();
  return note;
}

export function updateNote(book: string, id: string, patch: Partial<Note>, touch = true) {
  books.set(
    book,
    notesOf(book).map((n) => (n.id === id ? { ...n, ...patch, ...(touch ? { at: nowIso() } : {}) } : n)),
  );
  emit();
}

/** Removes a note and returns a function that puts it back where it was (Rückgängig). */
export function removeNote(book: string, id: string) {
  const list = notesOf(book);
  const index = list.findIndex((n) => n.id === id);
  const note = list[index];
  books.set(book, list.filter((n) => n.id !== id));
  emit();
  return () => {
    if (!note) return;
    const now = notesOf(book).slice();
    now.splice(Math.min(index, now.length), 0, note);
    books.set(book, now);
    emit();
  };
}

/** "07.08.2026, 13:33" */
export function noteStamp(iso: string) {
  const [d, t] = iso.split("T");
  const [y, m, day] = d.split("-");
  return `${day}.${m}.${y}, ${t?.slice(0, 5) ?? ""}`;
}
