import { TEAM, isEmployee, todayIso, type TeamMember } from "./hrmTeam";
import { WINO_USER } from "./kooperation";

/**
 * HRM → Module → Bewerber: the application behind each Bewerber / Bewerber Potential. Made up for the five seeded
 * Bewerber (hrmTeam.ts); someone created in Mitarbeiter / Bewerber anlegen gets an empty "Neu" application.
 */
export type BStatus = "Neu" | "In Prüfung" | "Gespräch geplant" | "Schnuppertag" | "Angebot gelegt" | "Vorgemerkt";
/** Hot-card stage of a status. */
export type BStage = "neu" | "prozess" | "vorgemerkt";
export const STAGE_OF: Record<BStatus, BStage> = {
  Neu: "neu",
  "In Prüfung": "neu",
  "Gespräch geplant": "prozess",
  Schnuppertag: "prozess",
  "Angebot gelegt": "prozess",
  Vorgemerkt: "vorgemerkt",
};

export type Bewerbung = {
  person: TeamMember;
  position: string;
  abteilung: string;
  eingang: string;
  quelle: string;
  status: BStatus;
  schritt: string;
  schrittAm: string;
  verfuegbar: string;
  gehalt: string;
  /** Latest Bewerbungsgespräch (MA Gespräch), none yet = undefined. */
  gespraech?: { art: string; am: string; status: "offen" | "abgeschlossen" };
  hr: string;
  unterlagen: string[];
};

type Seed = Omit<Bewerbung, "person" | "hr">;
const SEED: Record<string, Seed> = {
  "Benjamin Atkinson": {
    position: "Kundenberater",
    abteilung: "Kundenberater",
    eingang: "2026-11-18",
    quelle: "karriere.at",
    status: "Gespräch geplant",
    schritt: "Zweitgespräch",
    schrittAm: "2026-12-16",
    verfuegbar: "2027-02-01",
    gehalt: "3.400 EUR",
    gespraech: { art: "Zweitgespräch", am: "2026-12-16", status: "offen" },
    unterlagen: ["Lebenslauf_Atkinson.pdf", "Motivationsschreiben_Atkinson.pdf", "Dienstzeugnis_Allianz.pdf"],
  },
  "Lena Hofbauer": {
    position: "Innendienst Betriebsversicherungen",
    abteilung: "Fachabteilung Betriebsversicherungen",
    eingang: "2026-11-05",
    quelle: "Website",
    status: "Angebot gelegt",
    schritt: "Rückmeldung zum Angebot",
    schrittAm: "2026-12-12",
    verfuegbar: "2027-01-07",
    gehalt: "2.900 EUR",
    gespraech: { art: "Zweitgespräch", am: "2026-11-26", status: "abgeschlossen" },
    unterlagen: ["Lebenslauf_Hofbauer.pdf", "Zeugnisse_Hofbauer.pdf"],
  },
  "Maximilian Steiner": {
    position: "Kundenberater Außendienst",
    abteilung: "Kundenberater",
    eingang: "2026-09-22",
    quelle: "Initiativbewerbung",
    status: "Vorgemerkt",
    schritt: "Erneut kontaktieren",
    schrittAm: "2027-01-15",
    verfuegbar: "2027-03-01",
    gehalt: "3.800 EUR",
    gespraech: { art: "Erstgespräch", am: "2026-10-08", status: "abgeschlossen" },
    unterlagen: ["Lebenslauf_Steiner.pdf"],
  },
  "Sophie Gruber": {
    position: "Sachbearbeiterin Schaden",
    abteilung: "Schaden & Leistung",
    eingang: "2026-12-02",
    quelle: "Empfehlung",
    status: "Neu",
    schritt: "Unterlagen prüfen",
    schrittAm: "2026-12-11",
    verfuegbar: "2027-01-07",
    gehalt: "2.700 EUR",
    unterlagen: ["Lebenslauf_Gruber.pdf", "Motivationsschreiben_Gruber.pdf"],
  },
  "Jonas Leitner": {
    position: "Lehrling Versicherungskaufmann",
    abteilung: "Office-Management",
    eingang: "2026-11-27",
    quelle: "AMS",
    status: "Schnuppertag",
    schritt: "Schnuppertag",
    schrittAm: "2026-12-15",
    verfuegbar: "2027-09-01",
    gehalt: "Lehrlingsentschädigung KV",
    gespraech: { art: "Kennenlerngespräch", am: "2026-12-04", status: "abgeschlossen" },
    unterlagen: ["Lebenslauf_Leitner.pdf", "Zeugnis_Polytechnische_Schule.pdf"],
  },
};

/** Every Bewerber / Bewerber Potential with their application, newest Eingang first. */
export function bewerbungen(): Bewerbung[] {
  return TEAM.filter((m) => !isEmployee(m))
    .map((person) => {
      const seed = SEED[person.name];
      return seed
        ? { person, hr: WINO_USER, ...seed }
        : {
            person,
            position: "",
            abteilung: "",
            eingang: todayIso(),
            quelle: "In Wino angelegt",
            status: (person.typ === "Bewerber Potential" ? "Vorgemerkt" : "Neu") as BStatus,
            schritt: "Unterlagen anfordern",
            schrittAm: "",
            verfuegbar: "",
            gehalt: "",
            hr: WINO_USER,
            unterlagen: [],
          };
    })
    .sort((x, y) => y.eingang.localeCompare(x.eingang));
}

/** The application of one Bewerber (by name), or undefined for employees. */
export const bewerbungOf = (name: string) => bewerbungen().find((b) => b.person.name === name);

/* ---------- Workflows: Bewerbungsprozess + To-Dos (Mitarbeiter tab → Workflows of a Bewerber) ---------- */

export type BTodo = { title: string; state: "offen" | "abgeschlossen" | "wartet"; due?: string };
/** A Termin of the process (Gespräch, Schnuppertag): day, time, place and who leads it. */
export type BTermin = { id?: string; title: string; am: string; zeit: string; ort: string; mit: string; state: "offen" | "abgeschlossen" };
export type BFlow = { id: string; title: string; step: string; due?: string; status: "offen" | "abgeschlossen"; todos: BTodo[]; termine: BTermin[] };

/** Steps of the Bewerbungsprozess, in order. */
export const PROZESS_STEPS = ["Unterlagen prüfen", "Gespräch", "Schnuppertag", "Angebot", "Zusage & Umwandlung"] as const;

const FLOWS: Record<string, BFlow[]> = {
  "Benjamin Atkinson": [
    {
      id: "bw-atkinson",
      title: "Bewerbungsprozess",
      step: "Gespräch offen",
      due: "2026-12-16",
      status: "offen",
      termine: [{ title: "Erstgespräch", am: "2026-11-27", zeit: "10:00", ort: "Büro Schladming", mit: "Julia Heigl", state: "abgeschlossen" }, { title: "Zweitgespräch", am: "2026-12-16", zeit: "10:00", ort: "Büro Schladming", mit: "Philip Winter", state: "offen" }],
      todos: [
        { title: "Unterlagen prüfen", state: "abgeschlossen", due: "2026-11-20" },
        { title: "Termin ausmachen zum Erstgespräch", state: "abgeschlossen", due: "2026-11-24" },
        { title: "Termin ausmachen zum Zweitgespräch", state: "abgeschlossen", due: "2026-12-05" },
        { title: "Zweitgespräch mit Philip Winter führen", state: "offen", due: "2026-12-16" },
        { title: "Referenzen einholen (Allianz)", state: "offen", due: "2026-12-18" },
      ],
    },
  ],
  "Lena Hofbauer": [
    {
      id: "bw-hofbauer",
      title: "Bewerbungsprozess",
      step: "Angebot offen",
      due: "2026-12-12",
      status: "offen",
      termine: [{ title: "Erstgespräch", am: "2026-11-12", zeit: "09:30", ort: "Büro Schladming", mit: "Julia Heigl", state: "abgeschlossen" }, { title: "Zweitgespräch", am: "2026-11-26", zeit: "10:00", ort: "Büro Schladming", mit: "Philip Winter", state: "abgeschlossen" }],
      todos: [
        { title: "Unterlagen prüfen", state: "abgeschlossen", due: "2026-11-07" },
        { title: "Termin ausmachen zum Gespräch", state: "abgeschlossen", due: "2026-11-12" },
        { title: "Angebot schicken", state: "abgeschlossen", due: "2026-12-01" },
        { title: "Rückmeldung zum Angebot einholen", state: "offen", due: "2026-12-12" },
      ],
    },
    {
      id: "bw-hofbauer-dv",
      title: "Dienstvertrag vorbereiten",
      step: "Wartet auf Zusage",
      due: "2026-12-19",
      status: "offen",
      termine: [],
      todos: [{ title: "Dienstvertrag entwerfen", state: "wartet", due: "2026-12-19" }],
    },
  ],
  "Maximilian Steiner": [
    {
      id: "bw-steiner",
      title: "Bewerbungsprozess",
      step: "Vorgemerkt",
      due: "2027-01-15",
      status: "offen",
      termine: [{ title: "Erstgespräch", am: "2026-10-08", zeit: "10:00", ort: "Büro Schladming", mit: "Julia Heigl", state: "abgeschlossen" }],
      todos: [
        { title: "Unterlagen prüfen", state: "abgeschlossen", due: "2026-09-25" },
        { title: "Termin ausmachen zum Gespräch", state: "abgeschlossen", due: "2026-10-01" },
        { title: "Erneut kontaktieren (Stelle Außendienst)", state: "offen", due: "2027-01-15" },
      ],
    },
  ],
  "Sophie Gruber": [
    {
      id: "bw-gruber",
      title: "Bewerbungsprozess",
      step: "Unterlagen prüfen",
      due: "2026-12-11",
      status: "offen",
      termine: [],
      todos: [
        { title: "Unterlagen prüfen", state: "offen", due: "2026-12-11" },
        { title: "Termin ausmachen zum Gespräch", state: "offen", due: "2026-12-15" },
      ],
    },
  ],
  "Jonas Leitner": [
    {
      id: "bw-leitner",
      title: "Bewerbungsprozess",
      step: "Schnuppertag offen",
      due: "2026-12-15",
      status: "offen",
      termine: [{ title: "Kennenlerngespräch", am: "2026-12-04", zeit: "10:00", ort: "Büro Schladming", mit: "Julia Heigl", state: "abgeschlossen" }, { title: "Schnuppertag (Office-Management)", am: "2026-12-15", zeit: "08:00", ort: "Büro Schladming", mit: "Julia Heigl", state: "offen" }],
      todos: [
        { title: "Unterlagen prüfen", state: "abgeschlossen", due: "2026-11-30" },
        { title: "Termin ausmachen zum Kennenlerngespräch", state: "abgeschlossen", due: "2026-12-02" },
        { title: "Schnuppertag organisieren (Office-Management)", state: "abgeschlossen", due: "2026-12-08" },
        { title: "Feedback vom Schnuppertag einholen", state: "offen", due: "2026-12-16" },
      ],
    },
  ],
};

/** Workflows about a Bewerber, run by HR. Someone created in Wino starts with an empty Bewerbungsprozess. */
export function flowsOf(name: string): BFlow[] {
  const ts = todayIso();
  return baseFlows(name).map((f) => ({
    ...f,
    termine: f.termine.map((t, i) => {
      const id = `${f.id}-t${i}`;
      const o = terminStore[id];
      return { ...t, id, state: o?.done ? "abgeschlossen" : t.state };
    }),
    todos: [...f.todos, ...(addedTodos[f.id] ?? []).map((t) => ({ ...t, due: t.due ?? ts }))],
    status: f.status,
  }));
}

function baseFlows(name: string): BFlow[] {
  return (
    FLOWS[name] ?? [
      {
        id: `bw-${name}`,
        title: "Bewerbungsprozess",
        step: "Unterlagen prüfen",
        due: todayIso(),
        status: "offen",
        termine: [],
        todos: [
          { title: "Unterlagen anfordern", state: "offen", due: todayIso() },
          { title: "Termin ausmachen zum Gespräch", state: "offen" },
        ],
      },
    ]
  );
}

/* ---------- Termin tab: notes, linked workflows, Abschluss with generated To-Dos (in memory) ---------- */

export type TNote = { id: string; text: string; by: string; at: string };
export type TErgebnis = "Positiv: weiter im Prozess" | "Offen: Bedenkzeit" | "Absage";
export const ERGEBNISSE: TErgebnis[] = ["Positiv: weiter im Prozess", "Offen: Bedenkzeit", "Absage"];
export type TState = { notes: TNote[]; workflows: string[]; done?: { at: string; by: string; ergebnis: TErgebnis; protokoll: string; todos: string[] } };
/** Workflows that can be linked to a Termin. */
export const TERMIN_WORKFLOWS = ["Referenzen einholen", "Schnuppertag organisieren", "Angebot vorbereiten", "Dienstvertrag vorbereiten", "Onboarding vorbereiten", "Absage versenden"];

const terminStore: Record<string, TState> = {};
const addedTodos: Record<string, BTodo[]> = {};
let version = 0;
const termListeners = new Set<() => void>();
const emit = () => {
  version += 1;
  termListeners.forEach((fn) => fn());
};
export const onTermine = (fn: () => void) => (termListeners.add(fn), () => void termListeners.delete(fn));
export const termineVersion = () => version;

/** One Termin by id with its workflow and the Bewerber's name. */
export function terminById(name: string, id: string) {
  for (const flow of flowsOf(name)) {
    const termin = flow.termine.find((t) => t.id === id);
    if (termin) return { flow, termin };
  }
  return undefined;
}

export const terminState = (id: string): TState => terminStore[id] ?? { notes: [], workflows: [] };
const patch = (id: string, next: Partial<TState>) => {
  terminStore[id] = { ...terminState(id), ...next };
  emit();
};
export const addTerminNote = (id: string, text: string, by: string) =>
  patch(id, { notes: [{ id: `n-${Date.now().toString(36)}`, text, by, at: new Date().toISOString() }, ...terminState(id).notes] });
export const removeTerminNote = (id: string, noteId: string) => patch(id, { notes: terminState(id).notes.filter((n) => n.id !== noteId) });
export const linkTerminWorkflow = (id: string, wf: string) => patch(id, { workflows: [...terminState(id).workflows.filter((w) => w !== wf), wf] });
export const unlinkTerminWorkflow = (id: string, wf: string) => patch(id, { workflows: terminState(id).workflows.filter((w) => w !== wf) });

/** Suggested To-Dos after a Termin, by Ergebnis. */
export function suggestTodos(title: string, ergebnis: TErgebnis | ""): string[] {
  const base = [`Gesprächsprotokoll ${title} ablegen`];
  if (ergebnis === "Positiv: weiter im Prozess")
    return [...base, /erst|kennenlern/i.test(title) ? "Termin ausmachen zum Zweitgespräch" : "Angebot vorbereiten", "Rückmeldung an Bewerber senden"];
  if (ergebnis === "Offen: Bedenkzeit") return [...base, "Nachfassen in einer Woche"];
  if (ergebnis === "Absage") return [...base, "Absage versenden"];
  return base;
}

/** Abschluss: the Termin is abgeschlossen, the picked To-Dos join its workflow (due in 3 days). */
export function finishTermin(id: string, flowId: string, done: NonNullable<TState["done"]>) {
  const due = new Date();
  due.setDate(due.getDate() + 3);
  addedTodos[flowId] = [...(addedTodos[flowId] ?? []), ...done.todos.map((title): BTodo => ({ title, state: "offen", due: due.toISOString().slice(0, 10) }))];
  terminStore[id] = { ...terminState(id), done };
  emit();
}

export function reopenTermin(id: string, flowId: string) {
  const done = terminState(id).done;
  if (done) addedTodos[flowId] = (addedTodos[flowId] ?? []).filter((t) => !done.todos.includes(t.title));
  terminStore[id] = { ...terminState(id), done: undefined };
  emit();
}

/* ---------- Dokumente: the Bewerber's own folder tree (Mitarbeiter tab → Dokumente of a Bewerber) ---------- */

export type BDoc = { id: string; folder: string[]; name: string; at: string; by: string; kommentar?: string };
export type BFolder = { key: string; name: string; path: string[]; children: BFolder[]; files: BDoc[] };

/** Subfolders of every Bewerber file. */
export const BW_FOLDERS = ["Bewerbungsunterlagen", "Zeugnisse & Nachweise", "Gesprächsprotokolle", "Korrespondenz", "Angebot & Vertrag"] as const;

/** Where a seeded file belongs, by its name. */
function folderFor(file: string): (typeof BW_FOLDERS)[number] {
  if (/zeugnis/i.test(file)) return "Zeugnisse & Nachweise";
  return "Bewerbungsunterlagen";
}

/** Made-up extra files that follow the application's progress. */
function extraDocs(b: Bewerbung): Omit<BDoc, "id">[] {
  const last = b.person.name.split(" ").pop() ?? b.person.name;
  const out: Omit<BDoc, "id">[] = [];
  // A Zweitgespräch means the Erstgespräch already took place.
  if (b.gespraech?.art === "Zweitgespräch")
    out.push({ folder: ["Gesprächsprotokolle"], name: `Protokoll_Erstgespräch_${last}.pdf`, at: b.gespraech.status === "offen" ? "2026-11-27" : "2026-11-12", by: b.hr, kommentar: "Erstgespräch" });
  if (b.gespraech?.status === "abgeschlossen")
    out.push({ folder: ["Gesprächsprotokolle"], name: `Protokoll_${b.gespraech.art}_${last}.pdf`, at: b.gespraech.am, by: b.hr, kommentar: b.gespraech.art });
  if (b.status !== "Neu") out.push({ folder: ["Korrespondenz"], name: `Eingangsbestaetigung_${last}.pdf`, at: b.eingang, by: b.hr });
  if (b.status === "Angebot gelegt") out.push({ folder: ["Angebot & Vertrag"], name: `Angebot_${last}.pdf`, at: "2026-12-01", by: b.hr, kommentar: "Wartet auf Rückmeldung" });
  if (b.status === "Schnuppertag") out.push({ folder: ["Korrespondenz"], name: `Einladung_Schnuppertag_${last}.pdf`, at: "2026-12-04", by: b.hr });
  return out;
}

let added: Record<string, BDoc[]> = {};
const listeners = new Set<() => void>();
export const onBewerberDocs = (fn: () => void) => (listeners.add(fn), () => void listeners.delete(fn));

export function bewerberFolders(b: Bewerbung): BFolder {
  const seeded: BDoc[] = [
    ...b.unterlagen.map((name, i) => ({ id: `bs-${i}`, folder: [folderFor(name)], name, at: b.eingang, by: b.hr, kommentar: i === 0 ? "Mit der Bewerbung" : undefined })),
    ...extraDocs(b).map((d, i) => ({ ...d, id: `bx-${i}` })),
  ];
  const all = [...seeded, ...(added[b.person.name] ?? [])];
  const root = `Bewerbung ${b.person.name}`;
  return {
    key: root,
    name: root,
    path: [root],
    files: [],
    children: BW_FOLDERS.map((name) => ({ key: `${root}/${name}`, name, path: [root, name], children: [], files: all.filter((d) => d.folder[0] === name) })),
  };
}

export function addBewerberDocs(person: string, folder: string, names: string[], by: string) {
  const now = new Date().toISOString();
  const docs = names.map((name, i): BDoc => ({ id: `bu-${Date.now().toString(36)}-${i}`, folder: [folder], name, at: now, by }));
  added = { ...added, [person]: [...(added[person] ?? []), ...docs] };
  listeners.forEach((fn) => fn());
}
