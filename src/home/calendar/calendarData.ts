/**
 * Mein Kalender (Figma 16702:185207): mock data and the pure layout logic of the week view.
 * Times are minutes since midnight; days are ISO dates "YYYY-MM-DD".
 */

/** Kalender-Art: decides the colour of the Arbeitszeit bar and the card (Figma "Aufbau Kalendereinträge"). */
export type EntryKind = "termin" | "urlaub" | "reise" | "privat" | "weiterbildung";

/** Status icon on a card: a request (Antrag) that is open, approved or rejected. */
export type EntryStatus = "offen" | "genehmigt" | "abgelehnt";

export type CalendarId = string;

export type CalendarEntry = {
  id: string;
  calendar: CalendarId;
  day: string;
  start: number;
  end: number;
  kind: EntryKind;
  title: string;
  teams?: boolean;
  ort?: string;
  status?: EntryStatus;
  /** Reise: Abfahrt (start) and Ankunft (end) are shown as small chips, the trip as a dashed bar between them. */
  abfahrt?: string;
  ankunft?: string;
  /** Weiterbildung: the course and its Termin (weiterbildung.ts). */
  wbId?: string;
  terminId?: string;
};

/** Whole-day items above the grid. Green = working at another office (e.g. Kapfenberg), otherwise grey-blue. */
export type AllDayItem = { id: string; calendar: CalendarId; day: string; title: string; office?: boolean };

/** Time actually worked (Zeiterfassung): the green bar on the left of a day. */
export type WorkedBlock = { calendar: CalendarId; day: string; start: number; end: number };

export type DayTimes = { soll: number; ist: number; from: number; to: number };

export type KalenderDef = { id: CalendarId; name: string; owner: "ich" | "geteilt"; parent?: CalendarId; photo?: string };

export const HOUR_PX = 46;
export const DEFAULT_RANGE = { from: 6 * 60, to: 22 * 60 };
export const FULL_RANGE = { from: 0, to: 24 * 60 };

// ---------------------------------------------------------------- dates

const pad = (n: number) => String(n).padStart(2, "0");
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseIso = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (s: string, n: number) => {
  const d = parseIso(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};

/** Monday of the week a day lies in. */
export function weekStart(day: string) {
  const d = parseIso(day);
  const offset = (d.getDay() + 6) % 7;
  return addDays(day, -offset);
}

export const weekDays = (day: string) => Array.from({ length: 7 }, (_, i) => addDays(weekStart(day), i));

/** ISO 8601 calendar week (KW). */
export function isoWeek(day: string) {
  const d = parseIso(day);
  const thursday = new Date(d);
  thursday.setDate(d.getDate() - ((d.getDay() + 6) % 7) + 3);
  const firstThursday = new Date(thursday.getFullYear(), 0, 4);
  firstThursday.setDate(firstThursday.getDate() - ((firstThursday.getDay() + 6) % 7) + 3);
  return 1 + Math.round((thursday.getTime() - firstThursday.getTime()) / (7 * 24 * 3600 * 1000));
}

const MONTHS_SHORT = ["Jän.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sep.", "Okt.", "Nov.", "Dez."];
export const MONTHS = ["Jänner", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
export const WEEKDAYS_SHORT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

/** "09. Nov. 2026" */
export function headerDate(day: string) {
  const d = parseIso(day);
  return `${pad(d.getDate())}. ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

/** Rows of the mini month: each row is [KW, 7 days]; days outside the month are marked. */
export function monthGrid(year: number, month: number) {
  const first = iso(new Date(year, month, 1));
  let cursor = weekStart(first);
  const rows: { kw: number; days: { day: string; inMonth: boolean }[] }[] = [];
  for (let r = 0; r < 6; r += 1) {
    const days = Array.from({ length: 7 }, (_, i) => {
      const day = addDays(cursor, i);
      return { day, inMonth: parseIso(day).getMonth() === month };
    });
    rows.push({ kw: isoWeek(days[0].day), days });
    cursor = addDays(cursor, 7);
  }
  return rows;
}

export const hhmm = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
/** Sollzeit / Istzeit "8:30" */
export const duration = (min: number) => `${Math.floor(min / 60)}:${pad(min % 60)}`;

// ---------------------------------------------------------------- layout

export type Placed<T> = T & { lane: number; lanes: number };

/**
 * Overlapping entries of one day sit side by side (as "Vorbereiten Präsentation" and "Innendienst Weekly
 * Meeting" on Mi in Figma). Each cluster of overlapping entries shares its number of lanes.
 */
export function placeInLanes<T extends { start: number; end: number }>(items: T[]): Placed<T>[] {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const out: Placed<T>[] = [];
  let cluster: Placed<T>[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -1;
  const close = () => {
    cluster.forEach((item) => (item.lanes = laneEnds.length));
    out.push(...cluster);
    cluster = [];
    laneEnds = [];
  };
  for (const item of sorted) {
    if (item.start >= clusterEnd && cluster.length) close();
    let lane = laneEnds.findIndex((end) => end <= item.start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(item.end);
    } else laneEnds[lane] = item.end;
    cluster.push({ ...item, lane, lanes: 1 });
    clusterEnd = Math.max(clusterEnd, item.end);
  }
  if (cluster.length) close();
  return out;
}

/** A placed entry with its box in the day column (CSS lengths) and how deep it is nested. */
export type Boxed<T> = Placed<T> & { left: string; width: string; depth: number };

/** Box of lane `lane` of `lanes` across the full column (the week view and the first level of the day view). */
const laneBox = (lane: number, lanes: number) => ({
  left: `calc(${(lane / lanes) * 100}% + ${lane === 0 ? 8 : 2}px)`,
  width: `calc(${100 / lanes}% - ${lane === 0 ? 10 : 4}px)`,
});

/** Week view: the lanes of `placeInLanes` as boxes. */
export function placeBoxes<T extends { start: number; end: number }>(items: T[]): Boxed<T>[] {
  return placeInLanes(items).map((p) => ({ ...p, ...laneBox(p.lane, p.lanes), depth: 0 }));
}

/** An entry that starts this much later than one it overlaps nests inside it instead of taking a new lane. */
const NEST_AFTER = 30;

/**
 * Day view (Figma Wino 16702:192465 / 16702:192660): Termine that start together share the width in equal lanes; a
 * Termin that starts later during another one nests inside that one's lane, indented and narrower, drawn on top.
 * Nested ones that overlap each other split their room again.
 */
export function placeDay<T extends { id: string; start: number; end: number }>(items: T[]): Boxed<T>[] {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const parentOf = new Map<string, string>();
  const depth = new Map<string, number>();
  const seen: T[] = [];
  for (const item of sorted) {
    const hosts = seen.filter((p) => p.start < item.end && item.start < p.end && p.start <= item.start - NEST_AFTER);
    if (hosts.length) {
      // The deepest, latest-starting host (a Termin inside a nested Termin nests one level further); among equal
      // hosts the one with the fewest nested Termine, so several of them spread over the lanes (Figma 16702:192660).
      const kids = (id: string) => [...parentOf.values()].filter((p) => p === id).length;
      const host = hosts.sort((x, y) => (depth.get(y.id) ?? 0) - (depth.get(x.id) ?? 0) || y.start - x.start || kids(x.id) - kids(y.id))[0];
      parentOf.set(item.id, host.id);
      depth.set(item.id, (depth.get(host.id) ?? 0) + 1);
    } else depth.set(item.id, 0);
    seen.push(item);
  }
  const out = new Map<string, Boxed<T>>();
  for (const p of placeInLanes(sorted.filter((x) => !parentOf.has(x.id)))) out.set(p.id, { ...p, ...laneBox(p.lane, p.lanes), depth: 0 });
  // Children in order of depth, so a parent's box is known before its children are placed.
  const maxDepth = Math.max(0, ...depth.values());
  for (let d = 1; d <= maxDepth; d++) {
    const byParent = new Map<string, T[]>();
    for (const x of sorted) if (depth.get(x.id) === d) byParent.set(parentOf.get(x.id)!, [...(byParent.get(parentOf.get(x.id)!) ?? []), x]);
    for (const [pid, kids] of byParent) {
      const parent = out.get(pid)!;
      for (const k of placeInLanes(kids)) {
        const room = `(${parent.width} - 14px) * 0.72`;
        out.set(k.id, {
          ...k,
          left: `calc(${parent.left} + 14px + ${room} * ${k.lane / k.lanes})`,
          width: `calc(${room} / ${k.lanes} - ${k.lanes > 1 ? 2 : 0}px)`,
          depth: d,
        });
      }
    }
  }
  return sorted.map((x) => out.get(x.id)!);
}

/** Pixels from the top of the visible range. */
export const topOf = (min: number, from: number) => ((min - from) / 60) * HOUR_PX;

// ---------------------------------------------------------------- seed

/** Calendars in the side nav: "Mein Kalender" (with iCloud below) and the ones shared with me. */
export const KALENDER: KalenderDef[] = [
  { id: "lucy", name: "Julia Atkinson (Ich)", owner: "ich" },
  { id: "icloud", name: "iCloud Cal Julia", owner: "ich", parent: "lucy" },
  { id: "caleb", name: "Caleb Alexander Smith", owner: "geteilt" },
  { id: "lucymaria", name: "Lucy Maria", owner: "geteilt" },
  { id: "andrea", name: "Andrea Sullivan", owner: "geteilt" },
];

// ---------------------------------------------------------------- Feiertage (Österreich)

/** Easter Sunday (anonymous Gregorian computus). */
function easter(year: number) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const hh = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - hh - k) % 7;
  const m = Math.floor((a + 11 * hh + 22 * l) / 451);
  const month = Math.floor((hh + l - 7 * m + 114) / 31);
  const day = ((hh + l - 7 * m + 114) % 31) + 1;
  return iso(new Date(year, month - 1, day));
}

/** The 13 gesetzliche Feiertage in Austria for one year: day → name. */
export function feiertage(year: number): Record<string, string> {
  const e = easter(year);
  const fix = (m: number, d: number) => `${year}-${pad(m)}-${pad(d)}`;
  return {
    [fix(1, 1)]: "Neujahr",
    [fix(1, 6)]: "Heilige Drei Könige",
    [addDays(e, 1)]: "Ostermontag",
    [fix(5, 1)]: "Staatsfeiertag",
    [addDays(e, 39)]: "Christi Himmelfahrt",
    [addDays(e, 50)]: "Pfingstmontag",
    [addDays(e, 60)]: "Fronleichnam",
    [fix(8, 15)]: "Mariä Himmelfahrt",
    [fix(10, 26)]: "Nationalfeiertag",
    [fix(11, 1)]: "Allerheiligen",
    [fix(12, 8)]: "Mariä Empfängnis",
    [fix(12, 25)]: "Christtag",
    [fix(12, 26)]: "Stefanitag",
  };
}

const FEIERTAGE_CACHE: Record<number, Record<string, string>> = {};
/** Name of the Feiertag on `day`, or undefined. */
export function feiertag(day: string) {
  const year = Number(day.slice(0, 4));
  FEIERTAGE_CACHE[year] ??= feiertage(year);
  return FEIERTAGE_CACHE[year][day];
}

/** Every Feiertag from 2024 to 2030 (Sollzeit 0, no Homeoffice, shaded column). */
export const HOLIDAYS: Set<string> = new Set(
  Array.from({ length: 7 }, (_, i) => Object.keys(feiertage(2024 + i))).flat(),
);

/** Mo–Fr and no Feiertag. */
export const isWorkday = (day: string) => {
  const wd = parseIso(day).getDay();
  return wd !== 0 && wd !== 6 && !HOLIDAYS.has(day);
};

/**
 * The base of the week around `day`: only the Feiertage (as all-day items). Termine, Urlaub, Reisen and erfasste
 * Arbeitszeit come from yearSeed.ts. `holidays` holds every Feiertag (2024–2030), so the Homeoffice / Arbeitszeit
 * modals and the Sollzeit know them in any week.
 */
export function seedWeek(day: string, calendar: CalendarId = "lucy") {
  const entries: CalendarEntry[] = [];
  const allDay: AllDayItem[] = weekDays(day)
    .filter((d) => feiertag(d))
    .map((d) => ({ id: `ft-${calendar}-${d}`, calendar, day: d, title: feiertag(d)! }));
  const worked: WorkedBlock[] = [];
  return { entries, allDay, worked, holidays: HOLIDAYS };
}

// ---------------------------------------------------------------- someone else's calendar (Mitarbeiter tab → Planner)

/** Whose calendar the Kalender shows: Lucy's own by default, or a Mitarbeiter's (read only, own seeded year). */
export type KalenderOwner = { id: string; name: string; photo?: string };

/** Small seeded random, so every person and day stays the same on every load. */
export function rand(seed: string) {
  // FNV-1a hash of the seed, then mulberry32: neighbouring seeds ("…-2026-03-02", "…-2026-03-03") stay unrelated.
  let s = 2166136261;
  for (const ch of seed) s = Math.imul(s ^ ch.charCodeAt(0), 16777619) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let r = Math.imul(s ^ (s >>> 15), 1 | s);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
