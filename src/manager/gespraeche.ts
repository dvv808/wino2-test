import { ABTEILUNGEN, TEAM, isEmployee, type TeamMember } from "./hrmTeam";

/**
 * HRM Listen → Mitarbeitergespräche (Figma Wino 17729:32697; Mitarbeiter tab 17729:34374, Abteilung 17729:35802,
 * Mein Bereich 17729:36621). Every employee's current Gespräch is the one in the team data (`m.gespraech`, also the
 * "Aktuelles MA-Gespräch" of the Zeitübersicht); before it come 0–2 older, finished ones. Made up, stable per person.
 * Termin-Inhaber = the Abteilungsleitung (for the leads themselves: Philip Winter). Closing a Gespräch persists in
 * localStorage `wino.gespraeche.v1` (all tabs follow).
 */

export type GTyp = "Gespräch" | "Jahresgespräch" | "Probezeitgespräch";
export type GStatus = "offen" | "abgeschlossen";
export type Gespraech = {
  id: string;
  person: string;
  datum: string; // ISO
  von: string;
  bis: string;
  typ: GTyp;
  status: GStatus;
  stichworte: string[];
  inhaber: string;
  bearbeitet: { at: string; by: string };
  dokument: string;
  notiz: string;
};

const WORDS = [
  "Zielvereinbarung",
  "Gehalt",
  "Weiterbildung",
  "Feedbackgespräch",
  "Karriereplanung",
  "Cloud-Migration",
  "Disaster-Recovery Server-Uptime",
  "Leistungsbeurteilung",
  "Feedback",
  "Umstrukturierung",
  "Probezeitende",
  "Kundenservice SLA",
  "Cross-Selling",
  "Teamleitung Zielvereinbarung",
  "Halbjahresgespräch",
  "Probezeitende Einarbeitung",
  "Homeoffice-Regelung",
  "Arbeitszeitmodell",
  "IDD Stunden",
  "Neukunden",
  "Schadenquote",
  "Vertretung",
];
const NOTES: Record<GTyp, string> = {
  Jahresgespräch: "Rückblick auf das Jahr, Ziele für das kommende Jahr vereinbart. Weiterbildungswünsche aufgenommen, Gehaltsgespräch im Frühjahr.",
  Gespräch: "Kurzes Gespräch zur aktuellen Situation im Team. Offene Punkte notiert, Folgetermin bei Bedarf.",
  Probezeitgespräch: "Einarbeitung besprochen, Rückmeldung beider Seiten eingeholt. Übernahme nach der Probezeit empfohlen.",
};
const TIMES: [string, string][] = [
  ["09:00", "10:00"],
  ["10:30", "11:30"],
  ["13:30", "14:30"],
  ["15:00", "16:00"],
];

const hash = (text: string) => [...text].reduce((s, ch) => (Math.imul(s, 31) + ch.charCodeAt(0)) >>> 0, 7);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (day: string, n: number) => {
  const [y, m, d] = day.split("-").map(Number);
  return iso(new Date(y, m - 1, d + n));
};
const workday = (day: string) => {
  let d = day;
  for (let i = 0; i < 3; i++) {
    const wd = new Date(`${d}T12:00:00`).getDay();
    if (wd !== 0 && wd !== 6) break;
    d = addDays(d, 1);
  }
  return d;
};

/** Who holds the Gespräch: the Abteilungsleitung; a lead's own one is with the Geschäftsführung. */
export function inhaberOf(m: TeamMember) {
  const dept = ABTEILUNGEN.find((d) => d.people.includes(m.name));
  const leads = (dept?.lead ?? []).map((l) => l.split(": ")[1]).filter(Boolean);
  const lead = leads.find((l) => l !== m.name);
  if (lead && !leads.includes(m.name)) return lead;
  return m.name === "Philip Winter" ? "Wolfgang Stadlhofer" : "Philip Winter";
}

function seedFor(m: TeamMember, today: string): Gespraech[] {
  const g = m.gespraech;
  if (!g) return [];
  const h = hash(`mg:${m.name}`);
  const inhaber = inhaberOf(m);
  const words = (k: number) => {
    const n = 2 + ((h >>> (k * 3)) % 4);
    const out: string[] = [];
    for (let i = 0; out.length < n && i < 40; i++) {
      const pick = WORDS[hash(`${m.name}:${k}:${i}`) % WORDS.length];
      if (!out.includes(pick)) out.push(pick);
    }
    return out;
  };
  const older = (h % 3);
  const list: Gespraech[] = [];
  const at = (day: string, i: number) => `${addDays(day, i % 2 ? 0 : 2)}T${["08:45", "10:03", "12:33", "15:55"][(h + i) % 4]}`;
  for (let i = older; i >= 1; i--) {
    const datum = workday(addDays(today, -g.vorTagen - i * (150 + (h % 60))));
    const typ: GTyp = i === older && g.art === "Probezeitgespräch" ? "Probezeitgespräch" : (h + i) % 2 ? "Jahresgespräch" : "Gespräch";
    const [von, bis] = TIMES[(h + i) % TIMES.length];
    list.push({
      id: `${h.toString(36)}-${i}`,
      person: m.name,
      datum,
      von,
      bis,
      typ: typ === "Probezeitgespräch" && i !== older ? "Gespräch" : typ,
      status: "abgeschlossen",
      stichworte: words(i),
      inhaber,
      bearbeitet: { at: at(datum, i), by: inhaber },
      dokument: `MA-Gespraech_${m.name.replace(/\s+/g, "_")}_${datum}.pdf`,
      notiz: NOTES[typ],
    });
  }
  const datum = workday(addDays(today, -g.vorTagen));
  const [von, bis] = TIMES[h % TIMES.length];
  list.push({
    id: `${h.toString(36)}-0`,
    person: m.name,
    datum,
    von,
    bis,
    typ: g.art,
    status: g.status,
    stichworte: words(0),
    inhaber,
    bearbeitet: { at: g.status === "offen" ? `${addDays(today, -(h % 20))}T${["08:45", "11:12", "12:33", "15:55"][h % 4]}` : at(datum, 0), by: g.status === "offen" && h % 3 === 0 ? "Julia Heigl" : inhaber },
    dokument: `MA-Gespraech_${m.name.replace(/\s+/g, "_")}_${datum}.pdf`,
    notiz: g.status === "offen" ? "Termin vereinbart. Vorbereitung: Selbsteinschätzung und Zielerreichung des letzten Jahres." : NOTES[g.art],
  });
  return list;
}

/* ---------- store ---------- */

const KEY = "wino.gespraeche.v1";
type Patch = { status: GStatus; bearbeitet: { at: string; by: string } };
let patches: Record<string, Patch> = load();
const listeners = new Set<() => void>();
function load(): Record<string, Patch> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(patches));
  } catch {
    /* private mode */
  }
  listeners.forEach((fn) => fn());
}
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== KEY) return;
    patches = load();
    listeners.forEach((fn) => fn());
  });
}
export function onGespraecheChange(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

const cache = new Map<string, Gespraech[]>();
export function gespraecheOf(m: TeamMember): Gespraech[] {
  const today = iso(new Date());
  let seed = cache.get(m.name);
  if (!seed) {
    seed = seedFor(m, today);
    cache.set(m.name, seed);
  }
  return seed.map((g) => (patches[g.id] ? { ...g, ...patches[g.id] } : g)).sort((x, y) => y.datum.localeCompare(x.datum));
}
export const allGespraeche = () => TEAM.filter(isEmployee).flatMap(gespraecheOf);
/** The latest Gespräch (Zeitübersicht "Aktuelles MA-Gespräch"). */
export const currentGespraech = (m: TeamMember) => gespraecheOf(m)[0];

export function setGespraechStatus(g: Gespraech, status: GStatus, by: string) {
  const d = new Date();
  const at = `${iso(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  patches = { ...patches, [g.id]: { status, bearbeitet: { at, by } } };
  save();
}
export function restoreGespraech(id: string, patch: Patch | undefined) {
  const next = { ...patches };
  if (patch) next[id] = patch;
  else delete next[id];
  patches = next;
  save();
}
export const gespraechPatch = (id: string) => (patches[id] ? { ...patches[id] } : undefined);
