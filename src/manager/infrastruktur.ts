import { useEffect, useState } from "react";
import { TEAM, WEB, isEmployee, type TeamMember } from "./hrmTeam";

/**
 * Management → Infrastruktur: Mail, Telefonie, Tokens & Schlüssel, Hardware & Software for every Mitarbeiter.
 * Mail and Telefonie are set up here (Postfach, Durchwahl); Tokens / Schlüssel and Hardware / Software are the
 * Inventar of each Mitarbeiter (inventar.ts), listed for the whole company.
 */

export const DOMAIN = "makler-winter.at";
export const LIZENZEN = ["Microsoft 365 Business Standard", "Microsoft 365 Business Basic", "Exchange Online (Plan 1)"];
export const GERAETE = ["Softphone (Teams)", "Tischtelefon", "Softphone + Tischtelefon"];

export type Postfach = {
  /** Mitarbeiter name, or empty for a shared mailbox. */
  person: string;
  adresse: string;
  anzeigename: string;
  typ: "Persönlich" | "Gemeinsam";
  lizenz: string;
  aliase: string;
  weiterleitung: string;
  status: "Aktiv" | "Nicht eingerichtet";
};

export type Durchwahl = { person: string; nummer: string; standort: string; geraet: string; status: "Aktiv" | "Nicht vergeben" };

const ascii = (text: string) =>
  text
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z]+/g, "");

/** vorname.nachname@makler-winter.at */
export const suggestMail = (name: string) => `${name.split(" ").map(ascii).filter(Boolean).join(".")}@${DOMAIN}`;

const SHARED: Postfach[] = [
  { person: "", adresse: `office@${DOMAIN}`, anzeigename: "Winter Versicherungsmakler – Office", typ: "Gemeinsam", lizenz: "Exchange Online (Plan 1)", aliase: `info@${DOMAIN}`, weiterleitung: "", status: "Aktiv" },
  { person: "", adresse: `schaden@${DOMAIN}`, anzeigename: "Schaden & Leistung", typ: "Gemeinsam", lizenz: "Exchange Online (Plan 1)", aliase: "", weiterleitung: "", status: "Aktiv" },
  { person: "", adresse: `bewerbung@${DOMAIN}`, anzeigename: "Karriere / Bewerbungen", typ: "Gemeinsam", lizenz: "Exchange Online (Plan 1)", aliase: `karriere@${DOMAIN}`, weiterleitung: "julia.heigl@makler-winter.at", status: "Aktiv" },
];

type Store = { mail: Record<string, Postfach>; shared: Postfach[]; tel: Record<string, Durchwahl>; listeners: Set<() => void> };
const S: Store = ((globalThis as { __winoInfra?: Store }).__winoInfra ??= { mail: {}, shared: SHARED, tel: {}, listeners: new Set() });
const notify = () => S.listeners.forEach((l) => l());

export function useInfra() {
  const [, tick] = useState(0);
  useEffect(() => {
    const l = () => tick((n) => n + 1);
    S.listeners.add(l);
    return () => {
      S.listeners.delete(l);
    };
  }, []);
}

/** Someone created in Mitarbeiter anlegen has no Postfach / Durchwahl yet; the seeded team has the website's. */
export function postfachOf(person: TeamMember): Postfach {
  const saved = S.mail[person.name];
  if (saved) return saved;
  const web = WEB[person.name]?.mail;
  const created = Boolean(person.angelegt);
  return {
    person: person.name,
    adresse: web || (created ? "" : suggestMail(person.name)),
    anzeigename: person.name,
    typ: "Persönlich",
    lizenz: LIZENZEN[0],
    aliase: "",
    weiterleitung: "",
    status: web || !created ? "Aktiv" : "Nicht eingerichtet",
  };
}

export const sharedMailboxes = () => S.shared;
export function savePostfach(p: Postfach) {
  if (p.person) S.mail = { ...S.mail, [p.person]: p };
  else S.shared = [...S.shared.filter((x) => x.adresse !== p.adresse), p];
  notify();
}

const BASE = "+43 3687 23753";
/** Durchwahl: the website's, else none yet (created people). */
export function durchwahlOf(person: TeamMember): Durchwahl {
  const saved = S.tel[person.name];
  if (saved) return saved;
  const web = WEB[person.name]?.phone;
  const kapfenberg = /Kapfenberg/.test(person.anstellung?.standort ?? "");
  return { person: person.name, nummer: web || "", standort: kapfenberg ? "Kapfenberg" : "Schladming", geraet: GERAETE[2], status: web ? "Aktiv" : "Nicht vergeben" };
}

/** The next free three-digit Durchwahl. */
export function nextDurchwahl() {
  const used = new Set(TEAM.filter(isEmployee).map((m) => durchwahlOf(m).nummer.split(" ").pop()));
  for (let n = 100; n < 600; n += 1) if (!used.has(String(n))) return `${BASE} ${n}`;
  return `${BASE} 600`;
}

export function saveDurchwahl(d: Durchwahl) {
  S.tel = { ...S.tel, [d.person]: d };
  notify();
}
