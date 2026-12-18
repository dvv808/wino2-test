import { TEAM, isEmployee, type TeamMember } from "./hrmTeam";

/**
 * HRM Listen → Weiterbildung (Figma Wino 18526:294247, logic 23191:151305). Every employee has 1–5 Weiterbildungen in
 * the current year, made up per person (stable). A Weiterbildung counts IDD hours in Modul 1 and / or Modul 2, or is
 * "Bildung ohne IDD" (optionally with a Lernerfolgskontrolle the employee does in Wino).
 *
 * Status: Angemeldet → (employee hands in certificates and hours) Eingereicht → HRM Prüfen → Genehmigen = Abgeschlossen,
 * Ablehnen = back to Angemeldet with "abgelehnt" and the comment (no extra status). Without IDD hours and without a
 * Lernerfolgskontrolle it is Abgeschlossen automatically once its day is over. With a Lernerfolgskontrolle the system
 * shows "Lernerfolgskontrolle" until the employee passed it.
 * HRM decisions persist in localStorage `wino.weiterbildung.v1` (all tabs follow).
 */

export type WbStatus = "angemeldet" | "eingereicht" | "lernerfolg" | "abgeschlossen";
export const WB_STATUS_LABEL: Record<WbStatus, string> = {
  angemeldet: "Angemeldet",
  eingereicht: "Eingereicht",
  lernerfolg: "Lernerfolgskontrolle",
  abgeschlossen: "Abgeschlossen",
};
export type WbArt = "Präsenz" | "Webinar" | "Intern mit Lernerfolg" | "Intern";

/** One Kalendereintrag of a Weiterbildung (a course can run over several days). */
/** Fahrzeug & Reise of a Kalender Termin (Figma Wino 16702:251087): times "HH:MM", Orte as picked or typed. */
export type WbReise = {
  abfahrt: string;
  abfahrtOrt: string;
  ankunft: string;
  ankunftOrt: string;
  stops: { zeit: string; ort: string }[];
  diaeten: boolean;
  fahrzeugtyp: "Firmen PKW" | "Privater PKW" | "Kein PKW (Zug oder mitgefahren)";
  fahrzeug?: string;
};
export type WbTermin = { id: string; day: string; von: string; bis: string; ort: string; ganztags?: boolean; reise?: WbReise };

export type Weiterbildung = {
  id: string;
  person: string;
  titel: string;
  status: WbStatus;
  /** IDD hours this course is worth (what the employee has to hand in). */
  soll1: number;
  soll2: number;
  /** Hours handed in / approved (undefined = not handed in yet). */
  idd1?: number;
  idd2?: number;
  lernerfolg: boolean;
  /** Ended without IDD and without Lernerfolgskontrolle → closed by the system. */
  auto?: boolean;
  zertifikate: string[];
  day: string; // ISO, first day
  /** Last day of the Zeitraum (Bildungsangebot), when it runs over more than one day. */
  bisDay?: string;
  von: string;
  bis: string;
  ort: string;
  art: WbArt;
  reisen: number;
  termine: WbTermin[];
  angebot: string;
  abgelehnt?: { text: string; by: string; at: string };
  genehmigt?: { by: string; at: string; text?: string };
  /** Lernerfolgskontrolle: failed attempts so far. */
  versuche?: number;
  /** Created by the employee in the Kalender (Weiterbildung anlegen). */
  eigen?: boolean;
  /** Entwurf: saved in the Kalender, not yet "Speichern". */
  entwurf?: boolean;
  /** Abgemeldet by the employee: gone from every list. */
  abgemeldet?: boolean;
};

/**
 * Bildungsangebote (Wissen → Weiterbildungen): what can be booked. The Zeitraum is always inside one year; within it the
 * employee enters the Termine (Kalender → Neuer Termin → Weiterbildung).
 */
export type Angebot = {
  id: string;
  titel: string;
  soll1: number;
  soll2: number;
  lernerfolg: boolean;
  ort: string;
  art: WbArt;
  file: string;
  anbieter: string;
  website: string;
  qualifiziert: boolean;
  arbeitszeit: boolean;
  beschreibung: string;
  erstellt: { by: string; at: string };
  /** Zeitraum, as MM-DD inside the current year. */
  von: string;
  bis: string;
  /** Fixed day (only one possible Termin): prefilled. */
  fix?: string;
  /* Set by the Weiterbildungs-Manager (HRM → Module → Workflows), see wbStore.ts. */
  /** Intern (Winter's own) vs. Extern; without it the place decides ("Büro …" = intern). */
  intern?: boolean;
  /** Year of the Zeitraum (default: the current year). */
  jahr?: number;
  /** Webinar / online: no location. */
  online?: boolean;
  /** Saved as Entwurf in the wizard: only the WB-Manager lists it. */
  entwurf?: boolean;
};
type Course = Angebot;
const HR = "Julia Heigl";
const C = (c: Omit<Angebot, "anbieter" | "website" | "qualifiziert" | "arbeitszeit" | "beschreibung" | "erstellt" | "von" | "bis"> & Partial<Angebot>): Angebot => ({
  anbieter: c.ort.startsWith("Büro") ? "Winter Versicherungsmakler (intern)" : c.ort.includes("WIFI") || c.ort.includes("Wifi") ? "WIFI Steiermark" : "BFI",
  website: c.ort.startsWith("Büro") ? "" : c.ort.includes("WIFI") || c.ort.includes("Wifi") ? "https://www.wifi.at/" : "https://www.bfi.at/",
  qualifiziert: !c.ort.startsWith("Büro"),
  arbeitszeit: true,
  beschreibung: "",
  erstellt: { by: HR, at: `${new Date().getFullYear()}-01-12` },
  von: "01-10",
  bis: "12-15",
  ...c,
});
export const ANGEBOTE: Angebot[] = [
  C({ id: "recht-ki", titel: "Maklerkurs: Recht und KI", soll1: 2, soll2: 0, lernerfolg: false, ort: "Wifi Gröbming", art: "Präsenz", file: "Maklerkurs_Recht_KI", beschreibung: "Rechtliche Grundlagen beim Einsatz von KI in der Maklerberatung: Haftung, Dokumentation, Datenschutz." }),
  C({ id: "ki-verantwortung", titel: "Verantwortungsvolle KI im Maklerbereich: So nutzt du KI richtig & Verantwortungsvoll.", soll1: 4, soll2: 7, lernerfolg: false, ort: "Wifi Gröbming", art: "Präsenz", file: "IDD-Schulung_KI_Block", beschreibung: "Fortgeschrittene Tools zum Erzeugen von KI-Inhalten anwenden, lernen und verstehen. Außerdem werden KI-Tools selbst erstellt." }),
  C({ id: "dsgvo", titel: "DSGVO Grundlagen", soll1: 1, soll2: 4, lernerfolg: false, ort: "Wifi Gröbming", art: "Präsenz", file: "DSGVO_Grundlagen", beschreibung: "Datenschutz im Maklerbüro: Einwilligungen, Auskunftsrechte, Löschfristen und der Umgang mit Kundendaten." }),
  C({ id: "dsgvo-2", titel: "DSGVO Grundlagen II", soll1: 0, soll2: 0, lernerfolg: true, ort: "Büro Schladming", art: "Intern mit Lernerfolg", file: "DSGVO_Grundlagen_II", beschreibung: "Vertiefung mit Fallbeispielen aus dem Büroalltag, abgeschlossen mit einer Lernerfolgskontrolle in Wino." }),
  C({ id: "vr-kompakt", titel: "Versicherungsrecht kompakt 2026", soll1: 0, soll2: 5, lernerfolg: false, ort: "WIFI Steiermark, Graz", art: "Präsenz", file: "Versicherungsrecht_2026", beschreibung: "VersVG, Obliegenheiten und aktuelle OGH-Entscheidungen in kompakter Form." }),
  C({ id: "kfz-2026", titel: "Kfz-Haftpflicht: Neuerungen 2026", soll1: 3, soll2: 0, lernerfolg: false, ort: "Wifi Gröbming", art: "Webinar", file: "KFZ_Haftpflicht_2026", beschreibung: "Was sich 2026 in der Kfz-Haftpflicht ändert: Deckungssummen, Bonus-Malus, E-Fahrzeuge." }),
  C({ id: "bv", titel: "Betriebliche Vorsorge im Überblick", soll1: 0, soll2: 4, lernerfolg: false, ort: "WIFI Steiermark, Graz", art: "Webinar", file: "BV_Ueberblick", beschreibung: "Pensionskasse, Zukunftssicherung § 3 EStG, Abfertigung neu: die Bausteine für Firmenkunden." }),
  C({ id: "cyber", titel: "Cyberversicherung für KMU", soll1: 3, soll2: 0, lernerfolg: false, ort: "Wifi Gröbming", art: "Webinar", file: "Cyber_KMU", beschreibung: "Risiken, Deckungsbausteine und Beratungsfehler bei der Cyberversicherung für kleine und mittlere Unternehmen." }),
  C({ id: "schaden", titel: "Schadenregulierung in der Praxis", soll1: 0, soll2: 5, lernerfolg: false, ort: "Wifi Gröbming", art: "Präsenz", file: "Schadenregulierung", beschreibung: "Vom Schadenfall bis zur Auszahlung: Abläufe, Fristen und Kommunikation mit Versicherern." }),
  C({ id: "compliance", titel: "Compliance Masterprogramm", soll1: 0, soll2: 0, lernerfolg: true, ort: "Büro Schladming", art: "Intern mit Lernerfolg", file: "Compliance", beschreibung: "Interne Richtlinien, Interessenkonflikte und Geldwäscheprävention, mit Lernerfolgskontrolle." }),
  C({ id: "kommunikation", titel: "Kommunikationstraining", soll1: 0, soll2: 0, lernerfolg: false, ort: "Büro Schladming", art: "Intern", file: "Kommunikation", beschreibung: "Schwierige Kundengespräche führen, aktiv zuhören, klar formulieren." }),
  C({ id: "erste-hilfe", titel: "Erste Hilfe Auffrischung", soll1: 0, soll2: 0, lernerfolg: false, ort: "Büro Kapfenberg", art: "Intern", file: "Erste_Hilfe", beschreibung: "8-stündige Auffrischung für Ersthelfer im Betrieb." }),
  C({ id: "maklerrecht", titel: "Winter Schulung Intern: Maklerrecht", soll1: 0, soll2: 0, lernerfolg: true, ort: "Büro Schladming", art: "Intern mit Lernerfolg", file: "Maklerrecht", beschreibung: "Maklergesetz, Sorgfaltspflichten und Haftung des Versicherungsmaklers, mit Lernerfolgskontrolle." }),
  C({ id: "provision", titel: "Winter Schulung Intern: Provision ABC", soll1: 0, soll2: 0, lernerfolg: true, ort: "Büro Schladming", art: "Intern mit Lernerfolg", file: "Provision_ABC", beschreibung: "Wie Courtagen und Provisionen entstehen, abgerechnet und kontrolliert werden." }),
  C({ id: "ki-tools", titel: "Fortbildung: Digitale Tools & Software für KI Anwendungen", soll1: 2, soll2: 3, lernerfolg: false, ort: "Haslingerweg 33, 1160 Wien", art: "Präsenz", file: "KI_Tools", beschreibung: "Fortgeschrittene Tools zum Erzeugen von KI-Inhalten anwenden, lernen und verstehen. Außerdem werden KI-Tools selbst erstellt.", anbieter: "BFI", website: "https://www.bfi.at/", qualifiziert: false }),
  C({ id: "lebensversicherung", titel: "Lebensversicherung: Beratung nach IDD", soll1: 0, soll2: 6, lernerfolg: false, ort: "WIFI Steiermark, Graz", art: "Präsenz", file: "LV_IDD", beschreibung: "Geeignetheitsprüfung, Kosteninformation und Nachhaltigkeitspräferenzen in der LV-Beratung." }),
  C({ id: "gewerbe", titel: "Gewerbliche Sachversicherung kompakt", soll1: 2, soll2: 2, lernerfolg: false, ort: "Wifi Gröbming", art: "Webinar", file: "Gewerbe_Sach", beschreibung: "Feuer, Betriebsunterbrechung, Einbruch: Deckungslücken erkennen." }),
];
const COURSES: Course[] = ANGEBOTE.slice(0, 12);
/** Every Bildungsangebot ever known (also Entwürfe and deleted ones), so existing bookings keep their details. */
const ANGEBOT_INDEX = new Map(ANGEBOTE.map((c) => [c.id, c]));
export const angebotOf = (id: string) => ANGEBOT_INDEX.get(id) ?? ANGEBOTE.find((x) => x.id === id);
/** The original seed (before the WB-Manager changed anything). */
export const SEED_ANGEBOTE: readonly Angebot[] = ANGEBOTE.map((c) => ({ ...c }));
/**
 * WB-Manager: `visible` becomes the list everyone books from (Wissen, Kalender, Mein Bereich); `all` also holds
 * Entwürfe and deleted ones for lookups. ANGEBOTE keeps its identity (others import it).
 */
export function setAngebote(visible: Angebot[], all: Angebot[]) {
  ANGEBOTE.splice(0, ANGEBOTE.length, ...visible);
  all.forEach((c) => ANGEBOT_INDEX.set(c.id, c));
  listeners.forEach((fn) => fn());
}
const TIMES: [string, string][] = [
  ["08:30", "12:00"],
  ["10:15", "12:45"],
  ["13:00", "17:00"],
  ["09:00", "16:30"],
];

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayIso = () => iso(new Date());
const addDays = (day: string, n: number) => {
  const [y, m, d] = day.split("-").map(Number);
  return iso(new Date(y, m - 1, d + n));
};
const weekday = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).getDay();
};
/** Next working day on or after `day`. */
const workday = (day: string) => {
  let d = day;
  while (weekday(d) === 0 || weekday(d) === 6) d = addDays(d, 1);
  return d;
};

function seedFor(m: TeamMember): Weiterbildung[] {
  if (m.name === DEMO_USER) return demoUser(m);
  const h = hash(`wb:${m.name}`);
  const advisor = /Kundenberat|KFZ|Betriebs|Personen|Vorsorge/i.test(m.abteilung ?? "");
  const count = 1 + (h % (advisor ? 5 : 4));
  const year = new Date().getFullYear();
  const today = todayIso();
  const out: Weiterbildung[] = [];
  const used = new Set<number>();
  for (let i = 0; i < count; i++) {
    let ci = (h >>> (i * 3)) % COURSES.length;
    while (used.has(ci)) ci = (ci + 1) % COURSES.length;
    used.add(ci);
    const c = COURSES[ci];
    const r = hash(`${m.name}:${i}`);
    // Spread over the year; most lie in the past, the last ones may still come.
    const month = Math.min(11, Math.floor(((i + 1) / (count + 0.6)) * 12) + (r % 2));
    const date = new Date(year, month, 1 + (r % 27));
    while (date.getDay() === 0 || date.getDay() === 6) date.setDate(date.getDate() + 1);
    const day = iso(date);
    const [von, bis] = TIMES[r % TIMES.length];
    const past = day < today;
    const hasIdd = c.soll1 + c.soll2 > 0;
    let status: WbStatus = "angemeldet";
    let auto = false;
    if (past) {
      if (hasIdd) status = r % 7 < 4 ? "abgeschlossen" : r % 7 < 6 ? "eingereicht" : "angemeldet";
      else if (c.lernerfolg) status = r % 5 < 3 ? "abgeschlossen" : "lernerfolg";
      else {
        status = "abgeschlossen";
        auto = true;
      }
    }
    const handedIn = status === "eingereicht" || (status === "abgeschlossen" && hasIdd);
    const files = hasIdd && handedIn ? 1 + (r % 3) : 0;
    const id = `${hash(m.name).toString(36)}-${i}`;
    out.push({
      id,
      person: m.name,
      titel: c.titel,
      status,
      soll1: c.soll1,
      soll2: c.soll2,
      idd1: handedIn && c.soll1 ? c.soll1 : undefined,
      idd2: handedIn && c.soll2 ? c.soll2 : undefined,
      lernerfolg: c.lernerfolg,
      auto,
      zertifikate: Array.from({ length: files }, (_, k) => `${c.file}-${String(k + 1).padStart(2, "0")}.pdf`),
      day,
      von,
      bis,
      ort: c.ort,
      art: c.art,
      reisen: c.art === "Präsenz" ? 1 + (r % 4) : 0,
      termine: [{ id: `${id}-t0`, day, von, bis, ort: c.ort }],
      angebot: c.id,
      genehmigt: status === "abgeschlossen" && !auto ? { by: HR, at: `${addDays(day, 6)}T09:12:00`, text: "Alles in Ordnung." } : undefined,
    });
  }
  if (m.name === "Philip Winter") fullModul2(m, out, year);
  return out.sort((x, y) => x.day.localeCompare(y.day));
}

/**
 * Demo: Philip Winter has IDD Modul 2 fully achieved this year (≥ 10 h abgeschlossen, genehmigt by HR). Adds finished
 * Modul-2 courses he does not have yet until the 10 h are reached; nobody else's seed changes.
 */
function fullModul2(m: TeamMember, out: Weiterbildung[], year: number) {
  const done = () => out.filter((w) => w.status === "abgeschlossen" && w.day.startsWith(String(year))).reduce((n, w) => n + (w.idd2 ?? 0), 0);
  const picks = ["lebensversicherung", "vr-kompakt", "schaden", "bv"];
  const days = ["03-11", "05-20", "06-17", "09-23"];
  picks.forEach((angebot, k) => {
    if (done() >= 10 || out.some((w) => w.angebot === angebot)) return;
    const c = angebotOf(angebot)!;
    const day = workday(`${year}-${days[k]}`);
    const id = `${hash(m.name).toString(36)}-m2-${k}`;
    out.push({
      id,
      person: m.name,
      titel: c.titel,
      status: "abgeschlossen",
      soll1: c.soll1,
      soll2: c.soll2,
      idd1: c.soll1 || undefined,
      idd2: c.soll2,
      lernerfolg: c.lernerfolg,
      zertifikate: [`${c.file}-01.pdf`],
      day,
      von: "09:00",
      bis: "16:30",
      ort: c.ort,
      art: c.art,
      reisen: c.art === "Präsenz" ? 1 : 0,
      termine: [{ id: `${id}-t0`, day, von: "09:00", bis: "16:30", ort: c.ort }],
      angebot: c.id,
      genehmigt: { by: HR, at: `${addDays(day, 5)}T10:20:00`, text: "Alles in Ordnung." },
    });
  });
}

/**
 * The prototype user (Julia Atkinson) has a fixed, telling set (Figma "Mein Bereich: Weiterbildungen"): one In Prüfung,
 * one Ausstehend with missing certificates, one waiting for its Lernerfolgskontrolle, two Abgeschlossen (one through
 * the Lernerfolgskontrolle), one handed in and rejected by HR, and one still to come this week.
 */
export const DEMO_USER = "Julia Atkinson";
function demoUser(m: TeamMember): Weiterbildung[] {
  const year = new Date().getFullYear();
  const today = todayIso();
  const y = (md: string) => `${year}-${md}`;
  const base = (id: string, angebot: string, extra: Partial<Weiterbildung>): Weiterbildung => {
    const c = angebotOf(angebot)!;
    const day = extra.day ?? y("03-15");
    return {
      id: `ja-${id}`,
      person: m.name,
      titel: c.titel,
      status: "angemeldet",
      soll1: c.soll1,
      soll2: c.soll2,
      lernerfolg: c.lernerfolg,
      zertifikate: [],
      day,
      von: "08:30",
      bis: "12:00",
      ort: c.ort,
      art: c.art,
      reisen: c.art === "Präsenz" && !c.ort.startsWith("Büro") ? 1 : 0,
      termine: [],
      angebot,
      ...extra,
    };
  };
  const t = (id: string, day: string, von = "08:30", bis = "12:00", ort = "Wifi Gröbming"): WbTermin => ({ id, day: workday(day), von, bis, ort });
  // "This week": the coming Friday (or the next working day) gets a Termin, so the yellow card shows in the Kalender.
  const soon = workday(addDays(today, (5 - weekday(today) + 7) % 7 || 1));
  return [
    base("provision", "provision", {
      day: y("01-12"),
      status: "abgeschlossen",
      termine: [t("ja-p1", y("01-12"), "09:00", "12:00", "Büro Schladming"), t("ja-p2", y("01-13"), "09:00", "12:00", "Büro Schladming"), t("ja-p3", y("01-14"), "09:00", "11:00", "Büro Schladming")],
      ort: "Büro Schladming",
      genehmigt: { by: HR, at: y("01-15T10:02:00"), text: "Alles in Ordnung." },
    }),
    base("dsgvo", "dsgvo", {
      day: y("01-05"),
      status: "abgeschlossen",
      idd1: 1,
      idd2: 4,
      zertifikate: ["DSGVO_Grundlagen-01.pdf", "DSGVO_Grundlagen-02.pdf"],
      termine: [t("ja-d1", y("01-05")), t("ja-d2", y("01-06")), t("ja-d3", y("01-07")), t("ja-d4", y("01-08"))],
      genehmigt: { by: HR, at: y("01-19T14:40:00"), text: "IDD Stunden habe ich angepasst: Modul 1 zählt 1 Stunde." },
    }),
    base("recht-ki", "recht-ki", {
      day: y("02-04"),
      bisDay: y("12-12"),
      status: "eingereicht",
      idd1: 4,
      zertifikate: ["Maklerkurs_Recht_KI-01.pdf", "Maklerkurs_Recht_KI-02.pdf"],
      termine: [t("ja-r1", y("02-04"), "13:00", "17:00")],
      reisen: 1,
    }),
    base("ki", "ki-verantwortung", {
      day: y("03-16"),
      bisDay: y("11-08"),
      termine: [t("ja-k1", y("03-16")), t("ja-k2", y("06-10"), "09:00", "16:30"), t("ja-k3", y("11-06"), "09:00", "16:30")],
      reisen: 3,
    }),
    base("maklerrecht", "maklerrecht", {
      day: y("03-16"),
      status: "lernerfolg",
      ort: "Büro Schladming",
      termine: [t("ja-m1", y("03-16"), "13:00", "15:00", "Büro Schladming"), t("ja-m2", y("03-17"), "13:00", "15:00", "Büro Schladming"), t("ja-m3", y("03-18"), "13:00", "15:00", "Büro Schladming")],
    }),
    base("cyber", "cyber", {
      day: y("09-22"),
      termine: [t("ja-c1", y("09-22"), "10:15", "12:45")],
      zertifikate: ["Cyber_KMU-Teilnahme.pdf"],
      abgelehnt: { text: "Auf der Teilnahmebestätigung fehlen die IDD-Stunden. Bitte das Zertifikat mit Stundenangabe nachreichen.", by: HR, at: y("10-02T11:20:00") },
    }),
    base("ki-tools", "ki-tools", {
      day: soon,
      bisDay: y("12-18"),
      von: "08:00",
      bis: "10:30",
      ort: "Haslingerweg 33, 1160 Wien",
      termine: [t("ja-t1", soon, "08:00", "10:30", "Besprechungszimmer 01, BFI Wien, Haslingerweg 33, 1160 Wien")],
      reisen: 1,
    }),
  ].sort((x, z) => x.day.localeCompare(z.day));
}

/* ---------- store: seed + decisions + own entries (localStorage) ---------- */

const KEY = "wino.weiterbildung.v2";
type Patch = Partial<Pick<Weiterbildung, "status" | "idd1" | "idd2" | "zertifikate" | "abgelehnt" | "genehmigt" | "termine" | "versuche" | "abgemeldet" | "entwurf" | "day" | "bisDay" | "von" | "bis" | "ort" | "titel" | "soll1" | "soll2" | "lernerfolg" | "art">>;

/** Unique ids even for several entries made in the same millisecond (e.g. booking many Teilnehmer at once). */
let idSeq = 0;
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(idSeq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** What reaches the employee in the widget (and the Kalender Weiterbildung panel). */
export type WbNotice = {
  id: string;
  person: string;
  wbId: string;
  titel: string;
  kind: "akzeptiert" | "abgelehnt" | "eingereicht" | "lernerfolg";
  by?: string;
  at: string;
  read?: boolean;
};
type Store = { patches: Record<string, Patch>; created: Weiterbildung[]; notices: WbNotice[] };
let store: Store = load();
const listeners = new Set<() => void>();

function load(): Store {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "{}");
    return { patches: raw.patches ?? {}, created: raw.created ?? [], notices: raw.notices ?? [] };
  } catch {
    return { patches: {}, created: [], notices: [] };
  }
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    /* private mode */
  }
  listeners.forEach((fn) => fn());
}
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== KEY) return;
    store = load();
    listeners.forEach((fn) => fn());
  });
}

export function onWeiterbildungChange(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

const seedCache = new Map<string, Weiterbildung[]>();
/** Every Weiterbildung of a person, Entwürfe and abgemeldete included (see `weiterbildungenOf` for the lists). */
function allOf(m: TeamMember): Weiterbildung[] {
  let seed = seedCache.get(m.name);
  if (!seed) {
    seed = seedFor(m);
    seedCache.set(m.name, seed);
  }
  const own = store.created.filter((w) => w.person === m.name);
  return [...seed, ...own].map((w) => {
    const p = store.patches[w.id];
    if (!p) return w;
    const next = { ...w, ...p };
    // A rejection only lives while the course is back on Angemeldet.
    if (next.status !== "angemeldet") delete next.abgelehnt;
    return next;
  });
}
export function weiterbildungenOf(m: TeamMember): Weiterbildung[] {
  return allOf(m)
    .filter((w) => !w.abgemeldet && !w.entwurf)
    .sort((x, y) => x.day.localeCompare(y.day));
}
/** Including Entwürfe (Kalender shows them, hatched). */
export const kalenderWeiterbildungen = (m: TeamMember) => allOf(m).filter((w) => !w.abgemeldet);

export const allWeiterbildungen = () => TEAM.filter(isEmployee).flatMap(weiterbildungenOf);
export const findWeiterbildung = (id: string) => {
  for (const m of TEAM) {
    const hit = allOf(m).find((w) => w.id === id);
    if (hit) return hit;
  }
  return undefined;
};

/** Current patch of one course (for Rückgängig). */
export const patchOf = (id: string): Patch | undefined => (store.patches[id] ? { ...store.patches[id] } : undefined);
export function restorePatch(id: string, patch: Patch | undefined) {
  const patches = { ...store.patches };
  if (patch) patches[id] = patch;
  else delete patches[id];
  store = { ...store, patches };
  save();
}
export function patchWeiterbildung(id: string, patch: Patch) {
  store = { ...store, patches: { ...store.patches, [id]: { ...store.patches[id], ...patch } } };
  save();
}
/** Undo of a notice: removes the last one for that course. */
export function dropNotice(wbId: string) {
  const i = store.notices.map((n) => n.wbId).lastIndexOf(wbId);
  if (i < 0) return;
  store = { ...store, notices: store.notices.filter((_, k) => k !== i) };
  save();
}
function notify(w: Weiterbildung, kind: WbNotice["kind"], by?: string) {
  const n: WbNotice = { id: uid("wbn"), person: w.person, wbId: w.id, titel: w.titel, kind, by, at: new Date().toISOString() };
  store = { ...store, notices: [...store.notices, n] };
}

export function genehmigen(w: Weiterbildung, by: string, hours: { idd1?: number; idd2?: number }, zertifikate: string[]) {
  notify(w, "akzeptiert", by);
  patchWeiterbildung(w.id, {
    status: w.lernerfolg ? "lernerfolg" : "abgeschlossen",
    ...hours,
    zertifikate,
    genehmigt: { by, at: new Date().toISOString(), text: "Alles in Ordnung." },
    abgelehnt: undefined,
  });
}
export function ablehnen(w: Weiterbildung, by: string, text: string) {
  notify(w, "abgelehnt", by);
  patchWeiterbildung(w.id, { status: "angemeldet", abgelehnt: { text, by, at: new Date().toISOString() } });
}

/* ---------- employee side ---------- */

/** Speichern in the Einreichen overlay: hours and certificates stay, nothing is handed in yet. */
export function speichernEinreichung(w: Weiterbildung, hours: { idd1?: number; idd2?: number }, zertifikate: string[]) {
  patchWeiterbildung(w.id, { ...hours, zertifikate });
}
export function einreichen(w: Weiterbildung, hours: { idd1?: number; idd2?: number }, zertifikate: string[]) {
  notify(w, "eingereicht");
  patchWeiterbildung(w.id, { ...hours, zertifikate, status: "eingereicht", abgelehnt: undefined });
}
/** Lernerfolgskontrolle: passed → Abgeschlossen (HR gets it as done); failed → one more attempt counted. */
export function lernerfolgErgebnis(w: Weiterbildung, ok: boolean) {
  if (ok) {
    notify(w, "lernerfolg");
    patchWeiterbildung(w.id, { status: "abgeschlossen", genehmigt: { by: "Wino", at: new Date().toISOString(), text: "Lernerfolgskontrolle bestanden." } });
  } else patchWeiterbildung(w.id, { versuche: (w.versuche ?? 0) + 1 });
}
export function abmelden(w: Weiterbildung) {
  patchWeiterbildung(w.id, { abgemeldet: true });
}

/**
 * Kalender → Neuer Termin → Weiterbildung: the Termin joins the person's Weiterbildung of that Bildungsangebot (this
 * year) or starts a new one (Angemeldet). `entwurf`: Als Entwurf speichern.
 */
export function terminEintragen(person: string, angebotId: string, termin: Omit<WbTermin, "id">, entwurf: boolean): Weiterbildung {
  const m = TEAM.find((x) => x.name === person)!;
  const c = angebotOf(angebotId)!;
  const tid = uid("wbt");
  const existing = allOf(m).find((w) => w.angebot === angebotId && !w.abgemeldet && w.day.slice(0, 4) === termin.day.slice(0, 4));
  if (existing) {
    const termine = [...existing.termine, { ...termin, id: tid }].sort((x, y) => x.day.localeCompare(y.day));
    patchWeiterbildung(existing.id, { termine, day: termine[0].day, entwurf: entwurf && existing.entwurf ? true : undefined });
    return { ...existing, termine };
  }
  const w: Weiterbildung = {
    id: uid("wb"),
    person,
    titel: c.titel,
    status: "angemeldet",
    soll1: c.soll1,
    soll2: c.soll2,
    lernerfolg: c.lernerfolg,
    zertifikate: [],
    day: termin.day,
    bisDay: `${termin.day.slice(0, 4)}-${c.bis}`,
    von: termin.von,
    bis: termin.bis,
    ort: termin.ort,
    art: c.art,
    reisen: 0,
    termine: [{ ...termin, id: tid }],
    angebot: c.id,
    eigen: true,
    entwurf: entwurf || undefined,
  };
  store = { ...store, created: [...store.created, w] };
  save();
  return w;
}
export function terminLoeschen(w: Weiterbildung, terminId: string) {
  const termine = w.termine.filter((t) => t.id !== terminId);
  if (!termine.length) {
    abmelden(w);
    return;
  }
  patchWeiterbildung(w.id, { termine, day: termine[0].day });
}
export function terminAendern(w: Weiterbildung, termin: WbTermin, entwurf: boolean) {
  const termine = w.termine.map((t) => (t.id === termin.id ? termin : t)).sort((x, y) => x.day.localeCompare(y.day));
  patchWeiterbildung(w.id, { termine, day: termine[0].day, entwurf: entwurf || undefined });
}

/** The person's Weiterbildung of a Bildungsangebot this year (abgemeldete left out). */
export function buchungOf(person: string, angebotId: string, year = angebotOf(angebotId)?.jahr ?? new Date().getFullYear()) {
  const m = TEAM.find((x) => x.name === person);
  return m ? weiterbildungenOf(m).find((w) => w.angebot === angebotId && w.day.startsWith(String(year))) : undefined;
}
/**
 * Wissen → Weiterbildungen → "Zu dieser Weiterbildung anmelden" (Figma Wino 18526:296985): the course lands in Mein
 * Bereich → Weiterbildung as Ausstehend, without Termine yet (those come from the Kalender). An abgemeldete one of the
 * same year comes back.
 */
export function anmelden(person: string, angebotId: string): Weiterbildung {
  const m = TEAM.find((x) => x.name === person)!;
  const c = angebotOf(angebotId)!;
  // WB-Manager courses carry their own year; the seeded Bildungsangebote run this year.
  const year = c.jahr ?? new Date().getFullYear();
  const gone = allOf(m).find((w) => w.angebot === angebotId && w.abgemeldet && w.day.startsWith(String(year)));
  if (gone) {
    patchWeiterbildung(gone.id, { abgemeldet: undefined });
    return { ...gone, abgemeldet: undefined };
  }
  const day = `${year}-${c.fix ?? c.von}`;
  const w: Weiterbildung = {
    id: uid("wb"),
    person,
    titel: c.titel,
    status: "angemeldet",
    soll1: c.soll1,
    soll2: c.soll2,
    lernerfolg: c.lernerfolg,
    zertifikate: [],
    day,
    bisDay: c.fix ? undefined : `${year}-${c.bis}`,
    von: "08:30",
    bis: "12:00",
    ort: c.ort,
    art: c.art,
    reisen: 0,
    termine: [],
    angebot: c.id,
    eigen: true,
  };
  store = { ...store, created: [...store.created, w] };
  save();
  return w;
}
/**
 * WB-Manager Speichern on an existing Angebot: every booking of it in `oldYear` (abgemeldete too, so a re-anmelden
 * finds them) follows the Angebot – moved to its new year / dates and with the copied fields (Titel, IDD, Art, Ort,
 * Lernerfolg) updated, so Mein Bereich and HRM Listen show the edit. No re-booking.
 */
export function syncBookings(angebotId: string, oldYear: number) {
  const c = angebotOf(angebotId);
  if (!c) return;
  const year = c.jahr ?? new Date().getFullYear();
  const patches = { ...store.patches };
  TEAM.forEach((m) => {
    allOf(m)
      .filter((w) => w.angebot === angebotId && w.day.startsWith(String(oldYear)))
      .forEach((w) => {
        const p: Patch = { titel: c.titel, soll1: c.soll1, soll2: c.soll2, lernerfolg: c.lernerfolg, art: c.art, ort: c.ort };
        if (!w.termine.length) {
          p.day = `${year}-${c.fix ?? c.von}`;
          p.bisDay = c.fix ? undefined : `${year}-${c.bis}`;
        } else if (year !== oldYear) {
          const shift = (d: string) => `${year}${d.slice(4)}`;
          p.termine = w.termine.map((t) => ({ ...t, day: shift(t.day) }));
          p.day = shift(w.day);
          p.bisDay = w.bisDay ? shift(w.bisDay) : undefined;
        }
        patches[w.id] = { ...patches[w.id], ...p };
      });
  });
  store = { ...store, patches };
  save();
}
/** Wissen → Teilnehmer: every employee booked on the Bildungsangebot this year. */
export function teilnehmerOf(angebotId: string, year = angebotOf(angebotId)?.jahr ?? new Date().getFullYear()) {
  return TEAM.filter((m) => isEmployee(m) && weiterbildungenOf(m).some((w) => w.angebot === angebotId && w.day.startsWith(String(year))));
}

export const noticesOf = (person: string) => store.notices.filter((n) => n.person === person);
export function markWbNoticesRead(ids?: string[]) {
  store = { ...store, notices: store.notices.map((n) => (!ids || ids.includes(n.id) ? { ...n, read: true } : n)) };
  save();
}

/** Bildungsangebote the person has not booked this year ("N mögliche Weiterbildungen im Angebot"). */
export function offeneAngebote(m: TeamMember, year = new Date().getFullYear()) {
  const booked = new Set(weiterbildungenOf(m).filter((w) => w.day.startsWith(String(year))).map((w) => w.angebot));
  return ANGEBOTE.filter((x) => !booked.has(x.id));
}

/** Employee wording (Figma): HR Angemeldet = Ausstehend (einreichen), Eingereicht = In Prüfung, Abgeschlossen. */
export type MaStatus = "ausstehend" | "pruefung" | "abgeschlossen";
export const maStatus = (w: Weiterbildung): MaStatus => (w.status === "eingereicht" ? "pruefung" : w.status === "abgeschlossen" ? "abgeschlossen" : "ausstehend");
export const MA_STATUS_LABEL: Record<MaStatus, string> = { ausstehend: "Ausstehend", pruefung: "In Prüfung", abgeschlossen: "Abgeschlossen" };

/* ---------- figures ---------- */

/** IDD hours that count (approved = Abgeschlossen / Lernerfolgskontrolle after approval). */
export const iddOf = (w: Weiterbildung) => (w.status === "abgeschlossen" || (w.status === "lernerfolg" && w.genehmigt) ? (w.idd1 ?? 0) + (w.idd2 ?? 0) : 0);
/** Hours handed in (Eingereicht or approved). */
export const handedIn = (w: Weiterbildung) => (w.status === "angemeldet" ? 0 : (w.idd1 ?? 0) + (w.idd2 ?? 0));
export const hasIdd = (w: Weiterbildung) => w.soll1 + w.soll2 > 0;
/** Over: the course day is over, but the IDD hours / certificates were not handed in. */
export const missing = (w: Weiterbildung) => w.status === "angemeldet" && hasIdd(w) && w.day < todayIso();
/** IDD: 15 hours per year (§ 137b GewO). Red under 5 h, yellow under 15 h. */
export const IDD_SOLL = 15;
/** Mandatory IDD hours per year per Modul (Modul 1 = 5 h, Modul 2 = 10 h). */
export const IDD_M1 = 5;
export const IDD_M2 = 10;
/** Counted IDD hours of a set of courses; `erfuellt` = both Module reached (the yearly IDD duty is done). */
export function iddStand(items: Weiterbildung[]) {
  const m1 = items.reduce((n, w) => n + (iddOf(w) ? w.idd1 ?? 0 : 0), 0);
  const m2 = items.reduce((n, w) => n + (iddOf(w) ? w.idd2 ?? 0 : 0), 0);
  return { m1, m2, total: m1 + m2, erfuellt: m1 >= IDD_M1 && m2 >= IDD_M2 };
}
export const iddTone = (h: number) => (h < 5 ? "red" : h < IDD_SOLL ? "yellow" : null);

export const WOCHENTAG = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
export function dateText(day: string) {
  const [y, m, d] = day.split("-");
  return `${d}.${m}.${y}, ${WOCHENTAG[new Date(+y, +m - 1, +d).getDay()]}`;
}
export function dauerText(von: string, bis: string) {
  const [h1, m1] = von.split(":").map(Number);
  const [h2, m2] = bis.split(":").map(Number);
  const min = h2 * 60 + m2 - (h1 * 60 + m1);
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}
export const hoursText = (h: number) => `${String(h).replace(".", ",")} ${h === 1 ? "Stunde" : "Stunden"}`;
