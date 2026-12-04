import { useEffect, useState } from "react";
import * as a from "../assets/index";
import type { Card } from "../person/stammdaten";
import { ABTEILUNGEN, TEAM, type TeamMember } from "./hrmTeam";
import { isoDate, saveZuordnungen, zuordnungenOf } from "./organigramm";

/**
 * Dienstverhältnis auflösen (Profil → Kooperation → Editieren → "Dienstverhältnis auflösen", own dock-tab workflow):
 * how and when the Dienstverhältnis ends. Once "Auflösung abschließen" is saved the person is "Mitarbeiter ehemalig"
 * from the day after the Ende: their Organigramm Zuordnungen end on that day, the contract moves to Abgelaufen and
 * the HRM side nav lists them under "Ehemalige Mitarbeiter". Kept per person in localStorage `wino.aufloesung.v1`.
 */
export const AUFLOESUNG_ARTEN = [
  "Kündigung durch Dienstgeber",
  "Kündigung durch Dienstnehmer",
  "Einvernehmliche Auflösung",
  "Lösung in der Probezeit",
  "Fristablauf (befristet)",
  "Entlassung",
  "Vorzeitiger Austritt",
  "Pensionierung",
] as const;
export type AufloesungArt = (typeof AUFLOESUNG_ARTEN)[number] | "";

export const URLAUB_OPTIONEN = ["Verbrauch bis zum Ende", "Urlaubsersatzleistung (§ 10 UrlG)", "Kein Resturlaub"];

export type Aufloesung = {
  art: AufloesungArt;
  /** Date the Kündigung / Vereinbarung was given or signed. */
  erklaertAm: string;
  /** Last day of the Dienstverhältnis (dd.mm.yyyy). */
  ende: string;
  grund: string;
  urlaub: string;
  inventarBis: string;
  zugangSperren: boolean;
  oegkAbmeldung: boolean;
  dienstzeugnis: boolean;
  notiz: string;
  status: "entwurf" | "abgeschlossen";
  erstelltVon: string;
  erstelltAm: string;
};

export const blankAufloesung = (): Aufloesung => ({
  art: "",
  erklaertAm: "",
  ende: "",
  grund: "",
  urlaub: "",
  inventarBis: "",
  zugangSperren: true,
  oegkAbmeldung: true,
  dienstzeugnis: true,
  notiz: "",
  status: "entwurf",
  erstelltVon: "",
  erstelltAm: "",
});

const KEY = "wino.aufloesung.v1";
let store: Record<string, Aufloesung> = read();
let version = 0;
const listeners = new Set<() => void>();
function read(): Record<string, Aufloesung> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
}
function emit() {
  version += 1;
  listeners.forEach((fn) => fn());
}

export const aufloesungOf = (person: TeamMember): Aufloesung | null => store[person.name] ?? null;

const todayIso = () => new Date().toISOString().slice(0, 10);
export const dayAfter = (date: string) => {
  const iso = isoDate(date);
  if (!iso) return "";
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + 1);
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
};

/** Abgeschlossen with an Ende: the person is Mitarbeiter ehemalig from the day after. */
export function ehemaligAb(person: TeamMember) {
  const r = aufloesungOf(person);
  return r?.status === "abgeschlossen" && isoDate(r.ende) ? dayAfter(r.ende) : "";
}
/** The Ende has passed: Mitarbeiter ehemalig now. */
export function isEhemalig(person: TeamMember) {
  const r = aufloesungOf(person);
  const iso = r?.status === "abgeschlossen" ? isoDate(r.ende) : "";
  return Boolean(iso && iso < todayIso());
}
/** Abgeschlossen, but the Ende is still ahead: Mitarbeiter until then. */
export function endetAm(person: TeamMember) {
  const r = aufloesungOf(person);
  return r?.status === "abgeschlossen" && !isEhemalig(person) ? r.ende : "";
}
/** Partnertyp as shown (Systemdaten, business card chip). */
export function partnertypLabel(person: TeamMember) {
  if (isEhemalig(person)) return "Mitarbeiter ehemalig";
  return person.typ ?? "Mitarbeiter";
}

/** What an abgeschlossen Auflösung does to the rest of Wino (also re-applied on load: those stores live in memory). */
function apply(person: TeamMember, r: Aufloesung) {
  if (r.status !== "abgeschlossen" || !isoDate(r.ende)) return;
  // Every Zuordnung still running past the Ende ends on it.
  const an = person.anstellung;
  const eintritt = an?.eintrittJahr ? `${an.eintrittTag}.${an.eintrittMonat}.${an.eintrittJahr}` : "";
  const zs = zuordnungenOf(person.name, eintritt);
  const cut = zs.map((z) => (!z.bis || (isoDate(z.bis) ?? "") > (isoDate(r.ende) ?? "") ? { ...z, bis: r.ende } : z));
  if (cut.some((z, i) => z.bis !== zs[i].bis)) saveZuordnungen(person.name, cut);
  // Past the Ende: out of the Abteilung, into "Ehemalige Mitarbeiter" in the side nav.
  if (isEhemalig(person)) {
    for (const dept of ABTEILUNGEN) dept.people = dept.people.filter((n) => n !== person.name);
    ABTEILUNGEN.find((d) => d.ehemalig)?.people.push(person.name);
  }
}

export function saveAufloesung(person: TeamMember, next: Aufloesung) {
  store = { ...store, [person.name]: next };
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    /* private mode */
  }
  apply(person, next);
  emit();
}

/** Re-render on changes; returns a number that changes with every save. */
export function useAufloesungVersion() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const fn = () => setTick((n) => n + 1);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return version;
}

// Saved Auflösungen keep their effect after a reload (Organigramm and side nav are rebuilt in memory).
for (const [name, r] of Object.entries(store)) {
  const person = TEAM.find((m) => m.name === name);
  if (person) apply(person, r);
}

/** The Auflösung as a Profil / summary card. */
export function aufloesungCard(r: Aufloesung, person: TeamMember): Card {
  const ab = r.status === "abgeschlossen" ? dayAfter(r.ende) : "";
  return {
    id: "ma-aufloesung",
    icon: a.docMissing,
    title: r.status === "abgeschlossen" ? "Auflösung des Dienstverhältnisses" : "Auflösung (Entwurf)",
    blocks: [
      {
        kind: "rows",
        rows: [
          { label: "Art der Auflösung", value: r.art || "-" },
          { label: "Erklärt / vereinbart am", value: r.erklaertAm || "-" },
          { label: "Ende des Dienstverhältnisses", value: r.ende || "-" },
          { label: "Mitarbeiter ehemalig ab", value: ab || "-" },
          { label: "Resturlaub", value: r.urlaub || "-" },
          { label: "Inventar zurück bis", value: r.inventarBis || r.ende || "-" },
          { label: "Wino Zugang", value: r.zugangSperren ? `gesperrt ab ${ab || "Ende"}` : "bleibt aktiv" },
          { label: "ÖGK Abmeldung", value: r.oegkAbmeldung ? "innerhalb von 7 Tagen nach Ende" : "-" },
          { label: "Dienstzeugnis", value: r.dienstzeugnis ? "wird ausgestellt" : "-" },
          ...(r.erstelltVon ? [{ label: "Erfasst von", value: `${r.erstelltVon}, ${r.erstelltAm}` }] : []),
        ],
      },
      ...(r.grund ? [{ kind: "note" as const, caption: "Grund", text: r.grund }] : []),
      ...(r.notiz ? [{ kind: "note" as const, caption: `Notiz zu ${person.name}`, text: r.notiz }] : []),
    ],
  };
}
