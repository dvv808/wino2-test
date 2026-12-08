import { kundenRows } from "../home/kundenData";
import { seeded, todayIso, type TeamMember } from "./hrmTeam";

/**
 * HRM Listen → Reisen (Figma Wino 17628:35460): every employee's business trips, grouped Jahr → Monat → Reise.
 * Made up per person (stable). Austrian rules: Kilometergeld € 0,50 per km for the own (private) car, at most
 * 30.000 km per year; Firmenauto trips get none. Taggeld (Diäten) € 2,50 per started hour once a trip takes more
 * than 3 hours, at most € 30 a day. The odometer of each month is "abgeglichen" (checked) by HR; last month may still
 * be open.
 */

export const KM_RATE = 0.5;
export const KM_LIMIT = 30000;
export const KM_WARN = 20000;
const TAGGELD_STUNDE = 2.5;
const TAGGELD_MAX = 30;

/** Taggeld (Diäten) for a trip of `min` minutes: € 2,50 per started hour once it takes more than 3 hours, at most € 30. */
export const taggeld = (min: number) => (min > 180 ? Math.min(Math.ceil(min / 60) * TAGGELD_STUNDE, TAGGELD_MAX) : 0);

export const HQ = "Obere Klaus 244, 8970 Schladming";
export const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const WOCHENTAG = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];

export type Brand = "vw" | "skoda" | "audi";
export type Fahrzeug = { kennzeichen: string; modell: string; brand: Brand; privat: boolean };
export type StopKind = "abfahrtHaus" | "abfahrtBuero" | "termin" | "zwischenstopp" | "ankunftHaus" | "ankunftBuero";
export type Stop = { kind: StopKind; text: string };
export type Reise = {
  id: string;
  /** yyyy-mm-dd */
  day: string;
  datum: string;
  von: string;
  bis: string;
  minuten: number;
  fahrzeug: Fahrzeug;
  stops: Stop[];
  kmAn: number;
  kmAb: number;
  km: number;
  /** Business km this year after this trip. */
  kmJahr: number;
  kmGeld: number;
  diaeten: number;
  summe: number;
};
export type ReiseMonat = { year: number; month: number; reisen: Reise[]; abgeglichen: boolean; km: number; summe: number };
export type ReiseJahr = { year: number; months: ReiseMonat[]; reisen: number; km: number; summe: number; offen: number; abgeglichen: number };
export type PersonReisen = { m: TeamMember; years: ReiseJahr[]; jahr: ReiseJahr | undefined };

export const STOP_LABEL: Record<StopKind, string> = {
  abfahrtHaus: "Abfahrt zu Hause",
  abfahrtBuero: "Abfahrt Büro",
  termin: "Termin",
  zwischenstopp: "Zwischenstopp",
  ankunftHaus: "Ankunft zu Hause",
  ankunftBuero: "Ankunft Büro",
};

const hash = (text: string) => [...text].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) >>> 0, 11);
const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
export const dauer = (min: number) => `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ""}`;

/** Made-up home addresses around Schladming (no real people's addresses). */
const STRASSEN = ["Ennsweg", "Talbachgasse", "Rohrmooser Straße", "Planaiweg", "Sonnenhang", "Dachsteinblick", "Wiesenweg", "Am Mühlbach", "Birkenweg", "Hochwurzenweg"];
const ORTE = ["8970 Schladming", "8971 Rohrmoos", "8972 Ramsau am Dachstein", "8967 Haus im Ennstal", "8962 Gröbming", "8973 Pichl"];
const STOPS = ["Raststation Ennstal, 8952 Irdning", "Tankstelle Liezen, 8940 Liezen", "Post Partner, 8962 Gröbming", "Bahnhof Stainach, 8950 Stainach"];
const AUTOS: { modell: string; brand: Brand }[] = [
  { modell: "VW Passat", brand: "vw" },
  { modell: "VW Golf", brand: "vw" },
  { modell: "Skoda Octavia", brand: "skoda" },
  { modell: "Skoda Superb", brand: "skoda" },
  { modell: "Audi A4", brand: "audi" },
  { modell: "Audi Q4", brand: "audi" },
];

/** How much someone travels: Kundenberater are on the road, the Fachabteilungen sometimes, the rest rarely. */
function tripsPerMonth(m: TeamMember, random: () => number) {
  const between = (min: number, max: number) => Math.round(min + random() * (max - min));
  if (m.abteilung === "Kundenberater") return () => between(14, 24);
  if (m.abteilung.startsWith("Fachabteilung")) return () => between(2, 8);
  if (m.abteilung === "Unternehmensführung") return () => between(3, 7);
  return () => (random() < 0.5 ? 0 : between(1, 2));
}

let kunden: { name: string; address: string }[] | null = null;
const ziele = () =>
  (kunden ??= kundenRows(false)
    .filter((k) => k.street && k.city)
    .map((k) => ({ name: k.name, address: `${k.street}, ${k.city.replace(/^A /, "")}` })));

const cache = new Map<string, PersonReisen>();

export function reisenOf(m: TeamMember): PersonReisen {
  const hit = cache.get(m.name);
  if (hit) return hit;
  const random = seeded(hash(m.name));
  const between = (min: number, max: number) => Math.round(min + random() * (max - min));
  const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)];
  const auto = pick(AUTOS);
  const privat = m.abteilung === "Kundenberater" ? random() < 0.7 : random() < 0.5;
  const fahrzeug: Fahrzeug = { kennzeichen: `GB ${between(10000, 99999)}${pick(["A", "B", "C"])}`, modell: auto.modell, brand: auto.brand, privat };
  const home = `${pick(STRASSEN)} ${between(2, 60)}, ${pick(ORTE)}`;
  const count = tripsPerMonth(m, random);
  const far = m.abteilung === "Kundenberater" ? 1 : 0.6;
  const today = todayIso();
  const [ty, tm] = today.split("-").map(Number);
  let odo = between(20000, 140000);
  const years: ReiseJahr[] = [];
  for (const year of [ty - 1, ty]) {
    let kmJahr = 0;
    const months: ReiseMonat[] = [];
    const last = year === ty ? tm - 1 : 12;
    for (let month = 1; month <= last; month++) {
      const n = count();
      const daysIn = new Date(year, month, 0).getDate();
      const workdays = Array.from({ length: daysIn }, (_, i) => i + 1).filter((d) => {
        const w = new Date(year, month - 1, d).getDay();
        return w > 0 && w < 6;
      });
      const days = Array.from({ length: n }, () => pick(workdays)).sort((x, y) => x - y);
      const reisen: Reise[] = days.map((d, i) => {
        const fromHome = random() < 0.6;
        const termine = between(1, 3);
        const stops: Stop[] = [{ kind: fromHome ? "abfahrtHaus" : "abfahrtBuero", text: fromHome ? home : HQ }];
        for (let t = 0; t < termine; t++) {
          const z = pick(ziele());
          stops.push({ kind: "termin", text: `${z.name}, ${z.address}` });
          if (random() < 0.12) stops.push({ kind: "zwischenstopp", text: pick(STOPS) });
        }
        const toHome = random() < 0.45;
        stops.push({ kind: toHome ? "ankunftHaus" : "ankunftBuero", text: toHome ? home : HQ });
        const km = Math.round(between(18, 120) * termine * far + between(0, 15));
        const minuten = Math.round((km / 70) * 60 / 15) * 15 + termine * between(45, 90);
        // Starts between 07:30 and 13:30, back by 18:30 at the latest.
        const start = Math.max(28, between(30, Math.min(54, 74 - Math.ceil(minuten / 15)))) * 15;
        const kmAn = odo;
        odo += km + between(0, 40); // private km between trips
        const before = kmJahr;
        kmJahr += km;
        const kmGeld = fahrzeug.privat ? Math.max(0, Math.min(kmJahr, KM_LIMIT) - Math.min(before, KM_LIMIT)) * KM_RATE : 0;
        const hours = minuten / 60;
        const diaeten = hours > 3 ? Math.min(TAGGELD_MAX, Math.ceil(hours) * TAGGELD_STUNDE) : 0;
        const day = `${year}-${pad(month)}-${pad(d)}`;
        return {
          id: `${m.name}-${day}-${i}`,
          day,
          datum: `${pad(d)}.${pad(month)}.${year}, ${WOCHENTAG[new Date(year, month - 1, d).getDay()]}`,
          von: hhmm(start),
          bis: hhmm(start + minuten),
          minuten,
          fahrzeug,
          stops,
          kmAn,
          kmAb: kmAn + km,
          km,
          kmJahr,
          kmGeld,
          diaeten,
          summe: kmGeld + diaeten,
        };
      });
      // Last month is often not checked yet; older months rarely.
      const abgeglichen = !reisen.length || (year === ty && month === last ? random() < 0.8 : random() > 0.01);
      months.push({ year, month, reisen, abgeglichen, km: reisen.reduce((s, r) => s + r.km, 0), summe: reisen.reduce((s, r) => s + r.summe, 0) });
    }
    const withTrips = months.filter((x) => x.reisen.length);
    years.push({
      year,
      months: months.filter((x) => x.reisen.length),
      reisen: months.reduce((s, x) => s + x.reisen.length, 0),
      km: kmJahr,
      summe: months.reduce((s, x) => s + x.summe, 0),
      offen: withTrips.filter((x) => !x.abgeglichen).length,
      abgeglichen: withTrips.filter((x) => x.abgeglichen).length,
    });
  }
  years.reverse();
  const result = { m, years, jahr: years.find((y) => y.year === ty) };
  cache.set(m.name, result);
  return result;
}

export const kmText = (n: number) => n.toLocaleString("de-DE");
export const euro = (n: number) => `€ ${n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
