import * as a from "../assets/index";
import type { Card } from "../person/stammdaten";
import { type Anstellung, type TeamMember } from "./hrmTeam";
import { firmenMail } from "./infrastruktur";
import { LEVEL_LABEL, ROLE_LABEL, dienstOf, isoDate, zStatus, type OrgGroup, type Zuordnung } from "./organigramm";

/**
 * Mitarbeiter → Profil → Beschäftigung: its own level and its own workflow (three steps). The fields follow what
 * Austrian employment law asks for: the Dienstzettel (§ 2 AVRAG), Angestelltengesetz (Probezeit § 19 AngG,
 * Kündigung § 20 AngG), Arbeitszeitgesetz (Normalarbeitszeit, Gleitzeit § 4b AZG), Urlaubsgesetz (§ 2 UrlG),
 * Homeoffice (§ 2h AVRAG), Sozialversicherung (ÖGK, Beitragsgruppe) and Abfertigung NEU (BMSVG, Vorsorgekasse).
 * Step 3 is the person's place in the Organigramm (organigramm.ts), with dates.
 */

export type BeschAreaId = "dienstverhaeltnis" | "entgelt" | "organigramm";
export const BESCH_AREAS: { id: BeschAreaId; label: string; step: string; icon: string; empty: { title: string; link: string } }[] = [
  { id: "dienstverhaeltnis", label: "Dienstverhältnis", step: "Dienst-\nverhältnis", icon: a.suitcaseWork, empty: { title: "Noch kein Dienstverhältnis angelegt", link: "ein Dienstverhältnis hier anlegen" } },
  { id: "entgelt", label: "Arbeitszeit & Entgelt", step: "Arbeitszeit\n& Entgelt", icon: a.aktClock, empty: { title: "Noch keine Arbeitszeit angelegt", link: "Arbeitszeit und Entgelt hier anlegen" } },
  { id: "organigramm", label: "Organigramm", step: "Organigramm", icon: a.mOvGroup, empty: { title: "Noch keine Abteilung zugeordnet", link: "eine Abteilung hier zuordnen" } },
];

export const DIENSTGEBER = ["Winter Versicherungsmakler Ges.m.b.H."];
export const DIENSTORTE = ["Schladming (Obere Klaus 244)", "Kapfenberg (Wiener Straße 45)"];
export const BESCH_ARTEN = ["Angestellte/r (AngG)", "Arbeiter/in", "Lehrling (BAG)", "Freie/r Dienstnehmer/in", "Geringfügig Beschäftigte/r"];
export const KOLLEKTIVVERTRAEGE = ["KV Angestellte Versicherungsmakler und Berater in Versicherungsangelegenheiten", "KV Angestellte Gewerbe, Handwerk und Dienstleistung", "Kein Kollektivvertrag"];
export const VERWENDUNGSGRUPPEN = ["Verwendungsgruppe 1", "Verwendungsgruppe 2", "Verwendungsgruppe 3", "Verwendungsgruppe 4", "Verwendungsgruppe 5", "Lehrling"];
export const PROBEZEIT = ["Keine", "2 Wochen", "1 Monat"];
export const BEFRISTUNG = ["Unbefristet", "Befristet"];
export const KUENDIGUNGSTERMINE = ["Quartalsende (§ 20 Abs. 2 AngG)", "15. oder Monatsletzter (vereinbart)"];
export const AUSMASS = ["Vollzeit", "Teilzeit", "Geringfügig", "Lehrling", "Karenz"];
export const ZEITMODELLE = ["Gleitzeit mit Kernzeit (§ 4b AZG)", "Gleitzeit ohne Kernzeit (§ 4b AZG)", "Fixe Arbeitszeit"];
export const UEBERSTUNDEN = ["Abgeltung nach Stunden (50 % Zuschlag)", "Überstundenpauschale", "All-in-Vertrag", "Zeitausgleich 1:1,5"];
export const SONDERZAHLUNGEN = ["14 Gehälter (Urlaubszuschuss + Weihnachtsremuneration)", "12 Gehälter (All-in)"];
export const BEITRAGSGRUPPEN = ["D1 – Angestellte", "A1 – Arbeiter", "D1L – Lehrling Angestellte", "N14 – Geringfügig", "Freie DN"];
export const VORSORGEKASSEN = ["VBV – Mitarbeitervorsorgekasse AG", "BONUS Vorsorgekasse AG", "APK Vorsorgekasse AG", "Niederösterreichische Vorsorgekasse AG"];
export const PENDLER = ["Kein Pendlerpauschale", "Kleines Pendlerpauschale", "Großes Pendlerpauschale"];
export const HOMEOFFICE = ["Keine Homeoffice-Vereinbarung", "1 Tag pro Woche", "2 Tage pro Woche", "Nach Absprache"];

export type Beschaeftigung = {
  // 1 Dienstverhältnis (Dienstzettel § 2 AVRAG)
  dienstgeber: string;
  dienstort: string;
  art: string;
  position: string;
  eintritt: string;
  befristung: string;
  befristetBis: string;
  probezeit: string;
  kollektivvertrag: string;
  verwendungsgruppe: string;
  vorrueckungsstichtag: string;
  kuendigungstermin: string;
  dienstzettel: string;
  homeoffice: string;
  karenzVon: string;
  karenzBis: string;
  // 2 Arbeitszeit & Entgelt
  ausmass: string;
  wochenstunden: string;
  zeitmodell: string;
  kernzeit: string;
  arbeitstage: string;
  ueberstunden: string;
  urlaub: string;
  gehalt: string;
  kvMindest: string;
  sonderzahlungen: string;
  sv: string;
  beitragsgruppe: string;
  vorsorgekasse: string;
  pendler: string;
};

const pad = (n: number) => String(n).padStart(2, "0");
const hash = (text: string) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const isoOf = (date: string) => {
  const [d, m, y] = date.split(".");
  return y && m && d ? `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}` : "";
};

/** Dienstjahre from the Eintrittsdatum to today. */
export function dienstjahre(eintritt: string) {
  const iso = isoOf(eintritt);
  if (!iso) return 0;
  return Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / (365.25 * 24 * 3600 * 1000)));
}

/** § 20 AngG: notice the employer has to keep, by completed years of service. */
export function kuendigungsfrist(eintritt: string) {
  const jahre = dienstjahre(eintritt);
  return jahre < 2 ? "6 Wochen" : jahre < 5 ? "2 Monate" : jahre < 15 ? "3 Monate" : jahre < 25 ? "4 Monate" : "5 Monate";
}

/** § 2 UrlG: 30 working days from 25 years of service, else 25. */
export const urlaubsanspruch = (eintritt: string) => (dienstjahre(eintritt) >= 25 ? "30" : "25");

const stored = new Map<string, Beschaeftigung>();

/** The person's Beschäftigungsdaten: as saved in the workflow, else made up from the Anstellung (seeded team). */
export function beschaeftigungOf(person: TeamMember, anstellung: Anstellung): Beschaeftigung {
  const saved = stored.get(person.name);
  if (saved) return saved;
  const h = hash(person.name);
  const eintritt = anstellung.eintrittJahr ? `${anstellung.eintrittTag}.${anstellung.eintrittMonat}.${anstellung.eintrittJahr}` : "";
  const lehrling = anstellung.ausmass === "Lehrling";
  const karenz = anstellung.ausmass === "Karenz";
  const created = Boolean(person.angelegt);
  return {
    dienstgeber: DIENSTGEBER[0],
    dienstort: /Kapfenberg/.test(anstellung.standort) ? DIENSTORTE[1] : DIENSTORTE[0],
    art: lehrling ? BESCH_ARTEN[2] : BESCH_ARTEN[0],
    position: anstellung.position,
    eintritt,
    befristung: "Unbefristet",
    befristetBis: "",
    probezeit: "1 Monat",
    kollektivvertrag: KOLLEKTIVVERTRAEGE[0],
    verwendungsgruppe: created ? "" : lehrling ? "Lehrling" : VERWENDUNGSGRUPPEN[/leit|geschäftsf|prokur/i.test(person.role) ? 4 : 1 + (h % 3)],
    vorrueckungsstichtag: eintritt,
    kuendigungstermin: KUENDIGUNGSTERMINE[0],
    dienstzettel: created ? "" : eintritt,
    homeoffice: created ? HOMEOFFICE[0] : HOMEOFFICE[h % HOMEOFFICE.length],
    karenzVon: karenz ? `01.${pad((h % 12) + 1)}.2026` : "",
    karenzBis: karenz ? `01.${pad((h % 12) + 1)}.2028` : "",
    ausmass: anstellung.ausmass,
    wochenstunden: anstellung.wochenstunden,
    zeitmodell: ZEITMODELLE[0],
    kernzeit: "09:00 – 12:00",
    arbeitstage: "Montag – Freitag",
    ueberstunden: /leit|geschäftsf|prokur/i.test(person.role) ? UEBERSTUNDEN[2] : UEBERSTUNDEN[0],
    urlaub: anstellung.urlaub || urlaubsanspruch(eintritt),
    gehalt: created ? "" : String(2600 + (h % 30) * 100),
    kvMindest: created ? "" : String(2300 + (h % 6) * 50),
    sonderzahlungen: SONDERZAHLUNGEN[0],
    sv: "ÖGK – Österreichische Gesundheitskasse",
    beitragsgruppe: lehrling ? BEITRAGSGRUPPEN[2] : BEITRAGSGRUPPEN[0],
    vorsorgekasse: VORSORGEKASSEN[0],
    pendler: PENDLER[h % 3],
  };
}

export const saveBeschaeftigung = (person: TeamMember, b: Beschaeftigung) => stored.set(person.name, b);

const or = (value: string) => (value && value.trim() ? value : "-");
const euro = (value: string) => (value ? `€ ${Number(value.replace(/\D/g, "")).toLocaleString("de-DE")}` : "-");

export function dienstCard(b: Beschaeftigung, person: TeamMember): Card {
  return {
    id: "ma-dienstverhaeltnis",
    icon: a.suitcaseWork,
    title: "Dienstverhältnis",
    blocks: [
      {
        kind: "rows",
        rows: [
          { label: "Dienstgeber", value: or(b.dienstgeber) },
          { label: "Dienstort", value: or(b.dienstort) },
          { label: "Beschäftigungsart", value: or(b.art) },
          { label: "Position / Verwendung", value: or(b.position) },
          { label: "Eintrittsdatum", value: or(b.eintritt) },
          { label: "Dienstjahre", value: b.eintritt ? String(dienstjahre(b.eintritt)) : "-" },
          { label: "Befristung", value: b.befristung === "Befristet" ? `Befristet bis ${or(b.befristetBis)}` : "Unbefristet" },
          { label: "Probezeit (§ 19 AngG)", value: or(b.probezeit) },
          { label: "Kollektivvertrag", value: or(b.kollektivvertrag) },
          { label: "Einstufung", value: or(b.verwendungsgruppe) },
          { label: "Vorrückungsstichtag", value: or(b.vorrueckungsstichtag) },
          { label: "Kündigungsfrist DG (§ 20 AngG)", value: b.eintritt ? kuendigungsfrist(b.eintritt) : "-" },
          { label: "Kündigungstermin", value: or(b.kuendigungstermin) },
          { label: "Dienstzettel (§ 2 AVRAG)", value: b.dienstzettel ? `Ausgestellt am ${b.dienstzettel}` : "Noch nicht ausgestellt" },
          { label: "Homeoffice (§ 2h AVRAG)", value: or(b.homeoffice) },
          ...(b.karenzVon ? [{ label: "Karenz", value: `${b.karenzVon} – ${or(b.karenzBis)}` }] : []),
          { label: "Firmen-Mail", value: firmenMail(person) || "-" },
        ],
      },
    ],
  };
}

export function entgeltCard(b: Beschaeftigung): Card {
  return {
    id: "ma-entgelt",
    icon: a.aktClock,
    title: "Arbeitszeit & Entgelt",
    blocks: [
      {
        kind: "rows",
        rows: [
          { label: "Beschäftigungsausmaß", value: `${or(b.ausmass)}${b.wochenstunden ? `, ${b.wochenstunden} h / Woche` : ""}` },
          { label: "Arbeitszeitmodell", value: or(b.zeitmodell) },
          { label: "Kernzeit", value: /Kernzeit \(/.test(b.zeitmodell) ? or(b.kernzeit) : "-" },
          { label: "Arbeitstage", value: or(b.arbeitstage) },
          { label: "Überstunden", value: or(b.ueberstunden) },
          { label: "Urlaubsanspruch (§ 2 UrlG)", value: b.urlaub ? `${b.urlaub} Arbeitstage / Jahr` : "-" },
          { label: "Bruttomonatsgehalt", value: euro(b.gehalt) },
          { label: "KV-Mindestgehalt", value: euro(b.kvMindest) },
          { label: "Sonderzahlungen", value: or(b.sonderzahlungen) },
          { label: "Sozialversicherung", value: or(b.sv) },
          { label: "Beitragsgruppe", value: or(b.beitragsgruppe) },
          { label: "Mitarbeitervorsorgekasse (1,53 %)", value: or(b.vorsorgekasse) },
          { label: "Pendlerpauschale", value: or(b.pendler) },
        ],
      },
    ],
  };
}

/** Required for a complete Beschäftigung (Plausi): Eintritt, Position, Einstufung, Gehalt, Dienstzettel. */
export const dienstDone = (b: Beschaeftigung) => Boolean(b.eintritt && b.position && b.verwendungsgruppe && b.dienstzettel);
export const entgeltDone = (b: Beschaeftigung) => Boolean(b.ausmass && b.wochenstunden && b.gehalt);

export const STATUS_TEXT = { aktiv: "Aktiv", geplant: "Geplant", beendet: "Beendet" } as const;

/** Zuordnungen of a person as one Organigramm card (Profil and "Aktuell in Wino"). */
export function organigrammCard(list: Zuordnung[], groups: OrgGroup[]): Card {
  const sorted = [...list].sort((x, y) => (isoDate(y.von) || "").localeCompare(isoDate(x.von) || ""));
  return {
    id: "ma-organigramm",
    icon: a.mOvGroup,
    title: "Organigramm",
    blocks: [
      {
        kind: "rows",
        rows: sorted.map((z) => {
          const g = groups.find((x) => x.id === z.gruppe);
          const what = [z.member ? "Mitglied" : "", ...z.fns.map((fn) => ROLE_LABEL[fn])].filter(Boolean).join(", ") || "-";
          const when = z.bis ? `${z.von || "?"} – ${z.bis}` : `seit ${z.von || "?"}`;
          return {
            label: `${g ? `${LEVEL_LABEL[g.level]} ${g.name}` : "Gruppe gelöscht"}${g && dienstOf(g) ? ` · ${dienstOf(g)}` : ""}`,
            value: `${what} · ${when} · ${STATUS_TEXT[zStatus(z)]}`,
          };
        }),
      },
    ],
  };
}

