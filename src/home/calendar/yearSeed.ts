/**
 * A full, realistic calendar from 1 September 2026 to the end of 2027 (before / after: only Feiertage), seeded per day so every week looks the same on every load:
 * Termine (Jour fixe, Teambesprechungen, Kundentermine at demo customers, Versicherer, Schulungen), Reisen,
 * Büro Kapfenberg days, Feiertage, Urlaub / Krankenstand / Pflegeurlaub / Dienstverhinderungen, private iCloud
 * entries and the erfasste Arbeitszeit of past days.
 *
 * Julia Atkinson's Abwesenheiten (`OWN_ABWESENHEITEN`) are the one source for the Kalender, Kalender → Beantragungen,
 * Mein Bereich → Beantragungen and HRM Anträge. Her past Homeoffice days (`ownHomeofficeDays`) go into the Homeoffice
 * store as genehmigte requests (homeoffice.ts). A Mitarbeiter's calendar reads that person's Anträge from HRM
 * (`HISTORY` in hrmAntraege.ts), passed in as `PersonAbwesenheit`.
 */
import {
  addDays,
  feiertag,
  isWorkday,
  isoWeek,
  parseIso,
  rand,
  seedWeek,
  weekDays,
  type AllDayItem,
  type CalendarEntry,
  type CalendarId,
  type KalenderOwner,
  type WorkedBlock,
} from "./calendarData";

const h = (hours: number, minutes = 0) => hours * 60 + minutes;
const weekday = (day: string) => parseIso(day).getDay();

/** Every workday (Mo–Fr, no Feiertag) from `von` to `bis`. */
export function workdaysIn(von: string, bis: string) {
  const out: string[] = [];
  for (let d = von; d <= bis; d = addDays(d, 1)) if (isWorkday(d)) out.push(d);
  return out;
}

// ---------------------------------------------------------------- Julia Atkinson: Abwesenheiten

export type AbwArt = "Urlaub" | "Krank" | "Pflegeurlaub" | "DV Arzt" | "DV Sonstiges";
export type AbwStatus = "beantragt" | "genehmigt" | "zurueckgesetzt";
export type Abwesenheit = {
  id: string;
  art: AbwArt;
  von: string;
  bis: string;
  /** Only part of the day (DV Arzt, DV Sonstiges): minutes since midnight. */
  start?: number;
  end?: number;
  status: AbwStatus;
  /** When it was asked for: "YYYY-MM-DDTHH:MM". */
  beantragt: string;
  kommentar?: string;
  /** The approver's note with the decision. */
  statusKommentar?: string;
  anhang?: string[];
};

/** Who decides Julia's requests (same as the Homeoffice Genehmiger). */
export const ABW_GENEHMIGER = "Caleb Alexander Smith";

/** The seeded range (Dave): from 1 September 2026 to the end of 2027. Before and after only the Feiertage. */
export const SEED_FROM = "2026-09-01";
export const SEED_TO = "2027-12-31";
export const inSeedRange = (day: string) => day >= SEED_FROM && day <= SEED_TO;

/**
 * Autumn 2026: Zwickeltage, Christmas; two short Krankenstände; DV Arzt (one zurückgesetzt) and a DV Sonstiges.
 * 2027: Pflegeurlaub and the Semesterferien still open; the rest of the Urlaubsplanung 2027 already genehmigt.
 */
export const OWN_ABWESENHEITEN: Abwesenheit[] = [
  { id: "abw-a-0916", art: "DV Arzt", von: "2026-09-16", bis: "2026-09-16", start: h(14), end: h(16), status: "genehmigt", beantragt: "2026-09-09T13:40", anhang: ["terminbestaetigung.pdf"] },
  { id: "abw-k-0929", art: "Krank", von: "2026-09-29", bis: "2026-09-29", status: "genehmigt", beantragt: "2026-09-29T07:12" },
  { id: "abw-u-1030", art: "Urlaub", von: "2026-10-30", bis: "2026-10-30", status: "genehmigt", beantragt: "2026-09-21T10:02" },
  { id: "abw-k-1117", art: "Krank", von: "2026-11-17", bis: "2026-11-17", status: "genehmigt", beantragt: "2026-11-17T07:05" },
  { id: "abw-u-1207", art: "Urlaub", von: "2026-12-07", bis: "2026-12-07", status: "genehmigt", beantragt: "2026-11-02T09:12" },
  {
    id: "abw-a-1209",
    art: "DV Arzt",
    von: "2026-12-09",
    bis: "2026-12-09",
    start: h(8),
    end: h(10),
    status: "zurueckgesetzt",
    beantragt: "2026-12-04T15:22",
    statusKommentar: "Der Bericht des DV-Arztes ist nicht aktuell und entspricht nicht dem angegebenen Datum. Bitte aktuellen Bericht nachreichen.",
    anhang: ["bestaetigung.pdf"],
  },
  { id: "abw-s-1221", art: "DV Sonstiges", von: "2026-12-21", bis: "2026-12-21", start: h(8), end: h(12), status: "beantragt", beantragt: "2026-12-11T08:31", kommentar: "Behördenweg." },
  { id: "abw-u-1228", art: "Urlaub", von: "2026-12-28", bis: "2026-12-31", status: "genehmigt", beantragt: "2026-10-05T11:48", statusKommentar: "Frohe Weihnachten!" },
  { id: "abw-p-0107", art: "Pflegeurlaub", von: "2027-01-07", bis: "2027-01-08", status: "beantragt", beantragt: "2026-12-13T19:02", kommentar: "Betreuung meines Sohnes nach der OP." },
  { id: "abw-u-0215", art: "Urlaub", von: "2027-02-15", bis: "2027-02-19", status: "beantragt", beantragt: "2026-12-12T10:26" },
  { id: "abw-u-0507", art: "Urlaub", von: "2027-05-07", bis: "2027-05-07", status: "genehmigt", beantragt: "2026-12-01T09:05", statusKommentar: "Urlaubsplanung 2027 freigegeben." },
  { id: "abw-u-0528", art: "Urlaub", von: "2027-05-28", bis: "2027-05-28", status: "genehmigt", beantragt: "2026-12-01T09:05", statusKommentar: "Urlaubsplanung 2027 freigegeben." },
  { id: "abw-u-0726", art: "Urlaub", von: "2027-07-26", bis: "2027-08-06", status: "genehmigt", beantragt: "2026-12-01T09:05", statusKommentar: "Urlaubsplanung 2027 freigegeben." },
  { id: "abw-u-1025", art: "Urlaub", von: "2027-10-25", bis: "2027-10-25", status: "genehmigt", beantragt: "2026-12-01T09:05", statusKommentar: "Urlaubsplanung 2027 freigegeben." },
  { id: "abw-u-1224", art: "Urlaub", von: "2027-12-24", bis: "2027-12-31", status: "genehmigt", beantragt: "2026-12-01T09:05", statusKommentar: "Urlaubsplanung 2027 freigegeben." },
];

const FULL_DAY: AbwArt[] = ["Urlaub", "Krank", "Pflegeurlaub"];

/** Workdays an Abwesenheit takes. */
export const abwTage = (x: { von: string; bis: string }) => workdaysIn(x.von, x.bis).length;

const pad = (n: number) => String(n).padStart(2, "0");
const hm = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
/** "08:00 - 10:00 (2h)" or "5 Tage". */
export function abwZeit(x: Abwesenheit) {
  if (x.start !== undefined && x.end !== undefined) {
    const d = x.end - x.start;
    return `${hm(x.start)} - ${hm(x.end)} (${Math.floor(d / 60)}h${d % 60 ? ` ${d % 60}m` : ""})`;
  }
  const n = abwTage(x);
  return `${n} ${n === 1 ? "Tag" : "Tage"}`;
}

/** Julia's whole-day Abwesenheit on `day` (not zurückgesetzt), if any. */
export function ownAbwesenheit(day: string) {
  return OWN_ABWESENHEITEN.find((x) => FULL_DAY.includes(x.art) && x.status !== "zurueckgesetzt" && x.von <= day && day <= x.bis && isWorkday(day));
}

// ---------------------------------------------------------------- Julia Atkinson: Homeoffice and Kapfenberg

/** Every third week Julia spends the Thursday in the Kapfenberg office. */
const isKapfenberg = (day: string) => weekday(day) === 4 && isoWeek(day) % 3 === 1 && isWorkday(day) && !ownAbwesenheit(day);

/** Every other week one Homeoffice day: Wednesday, every fourth week Friday. */
function isOwnHomeofficeDay(day: string) {
  const kw = isoWeek(day);
  if (kw % 2 !== 0) return false;
  const target = kw % 4 === 0 ? 5 : 3;
  return weekday(day) === target && isWorkday(day) && !ownAbwesenheit(day) && !isKapfenberg(day);
}

/** Past Homeoffice days (from 1 September 2026 until yesterday): genehmigt in the Homeoffice store. */
export function ownHomeofficeDays(today: string) {
  const out: string[] = [];
  for (let d = SEED_FROM; d < today; d = addDays(d, 1)) if (isOwnHomeofficeDay(d)) out.push(d);
  return out;
}

// ---------------------------------------------------------------- pools

/** Demo customers (Home → Bestand → Kunden) with the town only and the drive from Schladming in minutes. */
const KUNDEN: { name: string; ort: string; fahrt: number }[] = [
  { name: "Jakob Leitner", ort: "Schladming", fahrt: 0 },
  { name: "Sebastian Fuchs", ort: "Schladming", fahrt: 0 },
  { name: "Claudio Winmakler", ort: "Schladming", fahrt: 0 },
  { name: "Maximilian Egger", ort: "Liezen", fahrt: 0 },
  { name: "Isabella Rose Brunner", ort: "Mondsee", fahrt: 90 },
  { name: "Theresa Mayr", ort: "Salzburg", fahrt: 75 },
  { name: "Charlotte Elizabeth Taylor", ort: "Salzburg", fahrt: 75 },
  { name: "Bella Marie Johnson", ort: "Graz", fahrt: 120 },
  { name: "Kaiser Bau GmbH", ort: "Linz", fahrt: 120 },
  { name: "Nordlicht Logistik AG", ort: "Wien", fahrt: 0 },
  { name: "Quantum Software GmbH", ort: "Innsbruck", fahrt: 0 },
  { name: "Brown & Brown AG", ort: "Klagenfurt", fahrt: 0 },
  { name: "Gartner & Gartner AG", ort: "Bregenz", fahrt: 0 },
];

const VERSICHERER = [
  "Generali: Produktneuheiten Gewerbe",
  "UNIQA Maklerbetreuung",
  "Allianz Jahresgespräch",
  "Wiener Städtische: Update Betriebshaftpflicht",
  "Donau Versicherung: Konditionen 2027",
  "Grazer Wechselseitige: Kooperationsgespräch",
  "Helvetia: Cyber-Versicherung",
  "Merkur Versicherung: Krankenzusatz",
];

/** Julia's internal Termine (CPO): title, minutes, MS Teams or Besprechungsraum. */
const INTERN: { title: string; dauer: number; teams?: boolean; ort?: string; monate?: number[] }[] = [
  { title: "Abstimmung Marketing", dauer: 45, teams: true },
  { title: "Bewerbungsgespräch Kundenberater/in", dauer: 60, ort: "Besprechungsraum Schladming" },
  { title: "Review Maklervereinbarung-Workflow", dauer: 60, teams: true },
  { title: "Wino 2 Sprint Review", dauer: 90, teams: true },
  { title: "Budgetplanung 2027", dauer: 120, ort: "Besprechungsraum Schladming", monate: [8, 9, 10, 11] },
  { title: "Datenschutz-Abstimmung (DSGVO)", dauer: 45, teams: true },
  { title: "IT-Abstimmung mit Thomas Haidler", dauer: 30, teams: true },
  { title: "Feedbackgespräch", dauer: 45, ort: "Büro Julia Atkinson" },
  { title: "Vorbereitung Präsentation", dauer: 90 },
  { title: "Abstimmung Schaden & Leistung", dauer: 45, ort: "Besprechungsraum Schladming" },
  { title: "Angebot prüfen Gewerbekunde", dauer: 60 },
  { title: "Mitarbeitergespräch", dauer: 60, ort: "Büro Julia Atkinson" },
  { title: "Prozess-Workshop Kundenservice", dauer: 120, ort: "Schulungsraum Schladming" },
];

/** Generic Termine of colleagues (shared calendars, Mitarbeiter tab). */
const TEAM_TERMINE: { title: string; dauer: number; teams?: boolean; ort?: string }[] = [
  { title: "Kundentermin Beratung", dauer: 60, ort: "Büro Schladming" },
  { title: "Innendienst Weekly Meeting", dauer: 45, teams: true },
  { title: "Rückruf Schadensmeldung", dauer: 30 },
  { title: "Vertragsprüfung KFZ", dauer: 60 },
  { title: "Beratung Haushaltsversicherung", dauer: 90, ort: "Kunde vor Ort" },
  { title: "Team-Abstimmung", dauer: 30, teams: true },
  { title: "Angebot erstellen", dauer: 90 },
  { title: "Schadensbesichtigung", dauer: 90, ort: "Kunde vor Ort" },
  { title: "Polizzen-Check Gewerbekunde", dauer: 60 },
  { title: "Jahresgespräch Kunde", dauer: 60, ort: "Büro Schladming" },
  { title: "Versicherer-Webinar", dauer: 60, teams: true },
  { title: "Unterlagen nachfassen", dauer: 30 },
];

const ICLOUD_ABEND = [
  { title: "Yoga", start: h(18, 30), end: h(19, 45) },
  { title: "Laufrunde", start: h(18), end: h(19) },
  { title: "Elternabend Volksschule", start: h(19), end: h(20, 30) },
  { title: "Chorprobe", start: h(19, 30), end: h(21) },
  { title: "Abendessen mit Freunden", start: h(19), end: h(21, 30) },
  { title: "Fußballtraining Sohn abholen", start: h(17, 45), end: h(18, 15) },
];
const ICLOUD_WOCHENENDE = [
  { title: "Wandern Planai", start: h(9), end: h(14), sommer: true },
  { title: "Familienbrunch", start: h(10), end: h(12, 30) },
  { title: "Skitag Reiteralm", start: h(8, 30), end: h(15, 30), winter: true },
  { title: "Bauernmarkt Schladming", start: h(9), end: h(10, 30) },
  { title: "Geburtstagsfeier", start: h(15), end: h(18) },
];

// ---------------------------------------------------------------- helpers

type Span = { start: number; end: number };
const overlaps = (x: Span, y: Span) => x.start < y.end && y.start < x.end;

function dayBuilder(calendar: CalendarId, day: string) {
  const entries: CalendarEntry[] = [];
  const taken: Span[] = [];
  let n = 0;
  const free = (s: Span) => !taken.some((t) => overlaps(t, s));
  const add = (e: Omit<CalendarEntry, "id" | "calendar" | "day">, block?: Span) => {
    entries.push({ id: `y-${calendar}-${day}-${n++}`, calendar, day, ...e });
    taken.push(block ?? { start: e.start, end: e.end });
  };
  return { entries, taken, free, add };
}

/** A free start between `from` and `latest - dauer` on the half hour, or null. */
function freeSlot(r: () => number, free: (s: Span) => boolean, dauer: number, from: number, latest: number) {
  const slots: number[] = [];
  for (let s = from; s + dauer <= latest; s += 30) if (free({ start: s, end: s + dauer })) slots.push(s);
  return slots.length ? slots[Math.floor(r() * slots.length)] : null;
}

/** Erfasste Arbeitszeit of a normal day: morning and afternoon around a 30–60 minute break. */
function workedDay(r: () => number, calendar: CalendarId, day: string, lastEnd: number): WorkedBlock[] {
  const start = [h(7, 45), h(8), h(8), h(8, 15)][Math.floor(r() * 4)];
  if (weekday(day) === 5) return [{ calendar, day, start, end: Math.max(h(12, 30), Math.min(lastEnd, h(13, 30))) }];
  const pause = r() < 0.5 ? h(12) : h(12, 30);
  const back = pause + (r() < 0.6 ? 30 : 60);
  const end = Math.max([h(16, 30), h(17), h(17), h(17, 30)][Math.floor(r() * 4)], Math.min(lastEnd, h(19)));
  return [
    { calendar, day, start, end: pause },
    { calendar, day, start: back, end },
  ];
}

const lastEndOf = (taken: Span[]) => Math.max(0, ...taken.map((t) => t.end));

export type DaySeed = { entries: CalendarEntry[]; allDay: AllDayItem[]; worked: WorkedBlock[]; credited: boolean };
const EMPTY = (): DaySeed => ({ entries: [], allDay: [], worked: [], credited: false });

/** Heiliger Abend and Silvester: no Feiertage, but shown above the day. */
function besondereTage(calendar: CalendarId, day: string): AllDayItem[] {
  const md = day.slice(5);
  if (md === "12-24") return [{ id: `hl-${calendar}-${day}`, calendar, day, title: "Heiliger Abend" }];
  if (md === "12-31") return [{ id: `sil-${calendar}-${day}`, calendar, day, title: "Silvester" }];
  return [];
}

// ---------------------------------------------------------------- Julia Atkinson's day

function ownDay(day: string, today: string): DaySeed {
  const out = EMPTY();
  const cal = "lucy";
  out.allDay.push(...besondereTage(cal, day));
  if (!isWorkday(day)) return out;
  const wd = weekday(day);
  const kw = isoWeek(day);
  const abw = ownAbwesenheit(day);
  if (abw) {
    const label = abw.art === "Krank" ? "Krankenstand" : abw.art;
    out.allDay.push({ id: `abw-${day}`, calendar: cal, day, title: abw.status === "beantragt" ? `${label} (beantragt)` : label });
    if (abw.art !== "Krank") {
      out.entries.push({
        id: `abw-e-${day}`,
        calendar: cal,
        day,
        start: h(8),
        end: wd === 5 ? h(12, 30) : h(17),
        kind: "urlaub",
        title: label,
        status: abw.status === "beantragt" ? "offen" : undefined,
      });
    }
    out.credited = true;
    return out;
  }
  const r = rand(`lucy:${day}`);
  const b = dayBuilder(cal, day);
  const ho = isOwnHomeofficeDay(day);
  const latest = wd === 5 ? h(12, 30) : h(17, 30);

  // Dienstverhinderung for part of the day (DV Arzt, DV Sonstiges): a private card, no Termine at that time.
  for (const x of OWN_ABWESENHEITEN) {
    if (x.von !== day || x.start === undefined || x.end === undefined || x.status === "zurueckgesetzt") continue;
    b.add({ start: x.start, end: x.end, kind: "privat", title: x.art === "DV Arzt" ? "Arzttermin" : "Behördenweg" });
  }

  if (isKapfenberg(day)) {
    out.allDay.push({ id: `kap-${day}`, calendar: cal, day, title: "Büro Kapfenberg", office: true });
    b.add({ start: h(6, 45), end: h(8, 45), kind: "reise", title: "Reise nach Kapfenberg", abfahrt: "Abfahrt zu Hause", ankunft: "Ankunft Büro Kapfenberg" });
    b.add({ start: h(9), end: h(10, 30), kind: "termin", title: "Abstimmung Team Kapfenberg", ort: "Büro Kapfenberg" });
    if (r() < 0.5) b.add({ start: h(11), end: h(12), kind: "termin", title: "Kundentermin Rosa Steiner", ort: "Kapfenberg" });
    b.add({ start: h(13, 30), end: h(15), kind: "termin", title: r() < 0.5 ? "Standortmeeting Kapfenberg" : "Kundenberatung Kapfenberg: Fallbesprechungen", ort: "Büro Kapfenberg" });
    b.add({ start: h(15, 30), end: h(17, 30), kind: "reise", title: "Reise nach Hause", abfahrt: "Abfahrt Büro Kapfenberg", ankunft: "Ankunft zu Hause" });
  } else {
    // Fixed series.
    const room = ho ? undefined : "Besprechungsraum Schladming";
    if (wd === 1) b.add({ start: h(9), end: h(10), kind: "termin", title: "Jour fixe Geschäftsführung", ort: room, teams: ho || undefined });
    if (wd === 2 && kw % 2 === 1) b.add({ start: h(10), end: h(11), kind: "termin", title: "Produkt-Weekly Wino 2", teams: true });
    if (wd === 3 && kw % 2 === 1 && b.free({ start: h(14), end: h(15) })) b.add({ start: h(14), end: h(15), kind: "termin", title: "Teambesprechung Unternehmensführung", ort: room, teams: ho || undefined });
    if (wd === 4 && kw % 2 === 0) b.add({ start: h(13, 30), end: h(14), kind: "termin", title: "Abstimmung HR mit Julia Heigl", teams: true });
    // First workday of the month: Monatsreporting.
    const first = workdaysIn(`${day.slice(0, 8)}01`, day)[0] === day;
    if (first && b.free({ start: h(13), end: h(14, 30) }) && wd !== 5) b.add({ start: h(13), end: h(14, 30), kind: "termin", title: "Monatsreporting Vertrieb", ort: room, teams: ho || undefined });
    // Last Thursday of a quarter: Quartalsreview.
    const month = parseIso(day).getMonth();
    if (wd === 4 && [2, 5, 8, 11].includes(month) && parseIso(addDays(day, 7)).getMonth() !== month && b.free({ start: h(9), end: h(12) })) {
      b.add({ start: h(9), end: h(12), kind: "termin", title: `Quartalsreview Q${Math.floor(month / 3) + 1}`, ort: room, teams: ho || undefined });
    }

    // 0–3 more: internal, Versicherer, Kundentermine (sometimes with a drive), now and then a Schulung.
    const roll = r();
    let count = wd === 5 ? (roll < 0.4 ? 0 : 1) : roll < 0.12 ? 0 : roll < 0.42 ? 1 : roll < 0.8 ? 2 : 3;
    let drove = false;
    while (count-- > 0) {
      const kind = r();
      if (kind < 0.07 && !ho && wd !== 5 && b.free({ start: h(13), end: h(16) })) {
        b.add({ start: h(13), end: h(16), kind: "termin", title: r() < 0.5 ? "Schulung Wino 2 für Kundenberater" : "Inhouse-Schulung Maklervereinbarung", ort: "Schulungsraum Schladming" });
      } else if (kind < 0.42) {
        const k = KUNDEN[Math.floor(r() * KUNDEN.length)];
        const dauer = r() < 0.5 ? 60 : 90;
        const fahrt = ho ? 0 : k.fahrt;
        if (fahrt && (drove || wd === 5)) continue;
        const start = freeSlot(r, (s) => b.free({ start: s.start - fahrt, end: s.end + fahrt }), dauer, h(8) + fahrt, latest - fahrt);
        if (start === null) continue;
        const online = ho || (!k.fahrt && !["Schladming", "Liezen"].includes(k.ort));
        b.add(
          { start, end: start + dauer, kind: "termin", title: `Kundentermin ${k.name}`, ort: online ? undefined : k.ort, teams: online || undefined },
          { start: start - fahrt, end: start + dauer + fahrt },
        );
        if (fahrt) {
          drove = true;
          out.entries.push({
            id: `y-trip-${day}`,
            calendar: cal,
            day,
            start: start - fahrt,
            end: start + dauer + fahrt,
            kind: "reise",
            title: `Reise nach ${k.ort}`,
            abfahrt: "Abfahrt Büro Schladming",
            ankunft: "Ankunft Büro Schladming",
          });
        }
      } else if (kind < 0.62) {
        const start = freeSlot(r, b.free, 60, h(9), latest);
        const online = ho || r() < 0.6;
        if (start !== null) b.add({ start, end: start + 60, kind: "termin", title: VERSICHERER[Math.floor(r() * VERSICHERER.length)], teams: online || undefined, ort: online ? undefined : "Büro Schladming" });
      } else {
        const pool = INTERN.filter((x) => !x.monate || x.monate.includes(parseIso(day).getMonth()));
        const t = pool[Math.floor(r() * pool.length)];
        const start = freeSlot(r, b.free, t.dauer, h(8), latest);
        if (start !== null) b.add({ start, end: start + t.dauer, kind: "termin", title: t.title, teams: ho || t.teams || undefined, ort: ho ? undefined : t.ort });
      }
    }
    if (wd !== 5 && r() < 0.12 && b.free({ start: h(12), end: h(13) })) b.add({ start: h(12), end: h(13), kind: "termin", title: "Mittagessen mit Philip Winter", ort: "Gasthof Schladming" });
  }
  out.entries.push(...b.entries);
  // Past days: erfasste Arbeitszeit (on Homeoffice days the request is the time; Kapfenberg days include the drive).
  if (day < today && !ho) {
    const r2 = rand(`lucy-worked:${day}`);
    const worked = isKapfenberg(day)
      ? [
          { calendar: cal, day, start: h(6, 45), end: h(12, 30) },
          { calendar: cal, day, start: h(13), end: h(17, 30) },
        ]
      : workedDay(r2, cal, day, lastEndOf(b.taken));
    // A Dienstverhinderung is no work time.
    const dv = OWN_ABWESENHEITEN.filter((x) => x.von === day && x.start !== undefined && x.status !== "zurueckgesetzt").map((x) => ({ start: x.start!, end: x.end! }));
    out.worked = worked.flatMap((w) => cut(w, dv).map((p) => ({ ...w, ...p })));
  }
  return out;
}

function cut(span: Span, cuts: Span[]): Span[] {
  let pieces = [span];
  for (const c of cuts) {
    pieces = pieces.flatMap((p) => {
      if (!overlaps(p, c)) return [p];
      return [
        ...(p.start < c.start ? [{ start: p.start, end: c.start }] : []),
        ...(c.end < p.end ? [{ start: c.end, end: p.end }] : []),
      ];
    });
  }
  return pieces.filter((p) => p.end > p.start);
}

/** Private iCloud entries: some evenings and weekends. */
function icloudDay(day: string): CalendarEntry[] {
  const r = rand(`icloud:${day}`);
  const wd = weekday(day);
  const month = parseIso(day).getMonth();
  const winter = month <= 2 || month === 11;
  if (wd === 0 || wd === 6) {
    if (r() > (wd === 6 ? 0.3 : 0.15)) return [];
    const pool = ICLOUD_WOCHENENDE.filter((x) => !(x.sommer && winter) && !(x.winter && !winter));
    const t = pool[Math.floor(r() * pool.length)];
    return [{ id: `icl-${day}`, calendar: "icloud", day, start: t.start, end: t.end, kind: "privat", title: t.title }];
  }
  if (r() > 0.18 || ownAbwesenheit(day)?.art === "Krank") return [];
  const t = ICLOUD_ABEND[Math.floor(r() * ICLOUD_ABEND.length)];
  return [{ id: `icl-${day}`, calendar: "icloud", day, start: t.start, end: t.end, kind: "privat", title: t.title }];
}

/** Calendars shared with Julia: 0–2 Termine per workday, now and then Urlaub. */
function sharedDay(calendar: CalendarId, day: string): DaySeed {
  const out = EMPTY();
  if (!isWorkday(day)) return out;
  const r = rand(`${calendar}:${day}`);
  // About two Urlaub weeks a year per colleague.
  if (rand(`${calendar}:urlaub:${isoWeek(day)}:${day.slice(0, 4)}`)() < 0.05) {
    out.allDay.push({ id: `u-${calendar}-${day}`, calendar, day, title: "Urlaub" });
    return out;
  }
  const b = dayBuilder(calendar, day);
  const count = Math.floor(r() * 3);
  for (let i = 0; i < count; i += 1) {
    const t = TEAM_TERMINE[Math.floor(r() * TEAM_TERMINE.length)];
    const start = freeSlot(r, b.free, t.dauer, h(8), weekday(day) === 5 ? h(12, 30) : h(17));
    if (start !== null) b.add({ start, end: start + t.dauer, kind: "termin", title: t.title, teams: t.teams, ort: t.ort });
  }
  out.entries = b.entries;
  return out;
}

// ---------------------------------------------------------------- a Mitarbeiter's day (Mitarbeiter tab → Planner)

/** One of the person's HRM Anträge (hrmAntraege.ts HISTORY), as the calendar needs it. */
export type PersonAbwesenheit = { art: string; von: string; bis: string; status: string };

function personDay(owner: KalenderOwner, day: string, today: string, abw: PersonAbwesenheit[]): DaySeed {
  const out = EMPTY();
  const cal = owner.id;
  out.allDay.push(...besondereTage(cal, day));
  if (!isWorkday(day)) return out;
  const hits = abw.filter((x) => x.status !== "zurueckgesetzt" && x.von <= day && day <= x.bis);
  const full = hits.find((x) => x.art === "Urlaub" || x.art === "Krank" || x.art === "DV Sonstiges");
  const wd = weekday(day);
  if (full) {
    const label = full.art === "Krank" ? "Krankenstand" : full.art === "DV Sonstiges" ? "Dienstverhinderung" : "Urlaub";
    out.allDay.push({ id: `abw-${cal}-${day}`, calendar: cal, day, title: full.status === "beantragt" ? `${label} (beantragt)` : label });
    if (full.art === "Urlaub") {
      out.entries.push({ id: `abw-e-${cal}-${day}`, calendar: cal, day, start: h(8), end: wd === 5 ? h(12, 30) : h(17), kind: "urlaub", title: "Urlaub", status: full.status === "beantragt" ? "offen" : undefined });
    }
    out.credited = true;
    return out;
  }
  const r = rand(`${cal}:${day}`);
  const b = dayBuilder(cal, day);
  const ho = hits.some((x) => x.art === "Homeoffice");
  if (ho) out.allDay.push({ id: `ho-${cal}-${day}`, calendar: cal, day, title: "Homeoffice" });
  const arzt = hits.find((x) => x.art === "DV Arzt");
  if (arzt) b.add({ start: h(8), end: h(10, 30), kind: "privat", title: "Arzttermin" });
  const office = !ho && rand(`${cal}:kap:${isoWeek(day)}`)() < 0.12 && wd === 3;
  if (office) out.allDay.push({ id: `kap-${cal}-${day}`, calendar: cal, day, title: "Büro Kapfenberg", office: true });
  if (wd === 1 && b.free({ start: h(9), end: h(9, 45) })) b.add({ start: h(9), end: h(9, 45), kind: "termin", title: "Abteilungsbesprechung", teams: ho || undefined, ort: ho ? undefined : office ? "Büro Kapfenberg" : "Büro Schladming" });
  const latest = wd === 5 ? h(12, 30) : h(17);
  const roll = r();
  const count = wd === 5 ? (roll < 0.5 ? 0 : 1) : roll < 0.1 ? 1 : roll < 0.6 ? 2 : 3;
  for (let i = 0; i < count; i += 1) {
    const t = TEAM_TERMINE[Math.floor(r() * TEAM_TERMINE.length)];
    const start = freeSlot(r, b.free, t.dauer, h(8), latest);
    if (start !== null) b.add({ start, end: start + t.dauer, kind: "termin", title: t.title, teams: ho || t.teams || undefined, ort: ho ? undefined : t.ort });
  }
  out.entries = b.entries;
  if (day < today) out.worked = workedDay(rand(`${cal}-worked:${day}`), cal, day, lastEndOf(b.taken)).flatMap((w) => (arzt ? cut(w, [{ start: h(8), end: h(10, 30) }]).map((p) => ({ ...w, ...p })) : [w]));
  return out;
}

// ---------------------------------------------------------------- the week

/**
 * Everything the week grid shows for the week of `day`: Feiertage, seeded entries of every calendar, erfasste
 * Arbeitszeit of past days and the days whose Sollzeit counts as done (Urlaub, Krankenstand, Pflegeurlaub).
 */
export function seedKalenderWeek(day: string, today: string, owner: KalenderOwner | null, personAbw: PersonAbwesenheit[] = []) {
  const base = seedWeek(day, owner?.id ?? "lucy");
  const entries: CalendarEntry[] = [];
  const allDay: AllDayItem[] = [...base.allDay];
  const worked: WorkedBlock[] = [];
  const credited = new Set<string>();
  for (const d of weekDays(day)) {
    if (!inSeedRange(d)) continue;
    const parts: DaySeed[] = owner ? [personDay(owner, d, today, personAbw)] : [ownDay(d, today), ...["caleb", "lucymaria", "andrea"].map((c) => sharedDay(c, d))];
    if (!owner) entries.push(...icloudDay(d));
    parts.forEach((p, i) => {
      entries.push(...p.entries);
      allDay.push(...p.allDay);
      worked.push(...p.worked);
      if (i === 0 && p.credited) credited.add(d);
    });
  }
  return { entries, allDay, worked, holidays: base.holidays, credited };
}

/** Julia's seeded erfasste Arbeitszeit of one day (Arbeitszeit overlay start values). */
export const ownWorked = (day: string, today: string) => ownDay(day, today).worked;

/** Feiertag name, re-exported for lists. */
export { feiertag };
