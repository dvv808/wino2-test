import { useEffect, useState } from "react";
import { MAIL_DOMAIN, PHONE_BASE, TEAM, WEB, fakeMail, fakePhone, isEmployee, type TeamMember } from "./hrmTeam";
import { blankItem, hrmOf, inventarOf, isM365, saveInventar } from "./inventar";

/**
 * Management → Infrastruktur: Mail, Telefonie, Tokens & Schlüssel, Hardware & Software for every Mitarbeiter.
 * Mail and Telefonie are set up here (Postfach, Durchwahl); Tokens / Schlüssel and Hardware / Software are the
 * Inventar of each Mitarbeiter (inventar.ts), listed for the whole company.
 *
 * This is the one source of a Mitarbeiter's Firmen-Mail and Durchwahl (`firmenMail` / `firmenPhone`): the business
 * card, Mitarbeiter card, Profil Kontakte, Wino Zugang, Dienstverhältnis, chat / mail suggestions and the call widget
 * read it, so an edit here shows everywhere. The Lizenz is the person's Microsoft 365 item in the Inventar.
 */

export const DOMAIN = MAIL_DOMAIN;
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


/** Made-up address on the fake domain (see fakeMail). */
export const suggestMail = (name: string) => fakeMail(name);

const SHARED: Postfach[] = [
  { person: "", adresse: `office@${DOMAIN}`, anzeigename: "Winter Versicherungsmakler – Office", typ: "Gemeinsam", lizenz: "Exchange Online (Plan 1)", aliase: `info@${DOMAIN}`, weiterleitung: "", status: "Aktiv" },
  { person: "", adresse: `schaden@${DOMAIN}`, anzeigename: "Schaden & Leistung", typ: "Gemeinsam", lizenz: "Exchange Online (Plan 1)", aliase: "", weiterleitung: "", status: "Aktiv" },
  { person: "", adresse: `bewerbung@${DOMAIN}`, anzeigename: "Karriere / Bewerbungen", typ: "Gemeinsam", lizenz: "Exchange Online (Plan 1)", aliase: `karriere@${DOMAIN}`, weiterleitung: WEB["Julia Heigl"]?.mail ?? "", status: "Aktiv" },
];

type Store = { mail: Record<string, Postfach>; shared: Postfach[]; tel: Record<string, Durchwahl>; listeners: Set<() => void> };
const S: Store = ((globalThis as { __winoInfra?: Store }).__winoInfra ??= { mail: {}, shared: SHARED, tel: {}, listeners: new Set() });
const notify = () => S.listeners.forEach((l) => l());

/** Re-render on Organisation edits (Postfach, Durchwahl, Lizenz). */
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
  const base = basePostfach(person);
  return { ...base, lizenz: lizenzOf(person, base.lizenz) };
}

/** The Lizenz follows the Inventar: the active Microsoft 365 item, else none (an Exchange-only Postfach keeps its plan). */
function lizenzOf(person: TeamMember, saved: string) {
  const m365 = inventarOf(person).find((item) => isM365(item) && item.status === "Aktiv");
  if (m365) return LIZENZEN.includes(m365.name) ? m365.name : /365/.test(saved) ? saved : LIZENZEN[0];
  return /365/.test(saved) ? KEINE_LIZENZ : saved;
}
export const KEINE_LIZENZ = "Keine Lizenz";

function basePostfach(person: TeamMember): Postfach {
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
  if (p.person) {
    S.mail = { ...S.mail, [p.person]: p };
    const person = TEAM.find((m) => m.name === p.person);
    if (person) syncLizenz(person, p.lizenz);
  }
  else S.shared = [...S.shared.filter((x) => x.adresse !== p.adresse), p];
  notify();
}

/** Writes the Lizenz into the person's Inventar: renames / adds the Microsoft 365 item, or returns it. */
function syncLizenz(person: TeamMember, lizenz: string) {
  const items = inventarOf(person);
  const active = items.find((item) => isM365(item) && item.status === "Aktiv");
  const heute = new Date().toLocaleDateString("de-AT", { day: "2-digit", month: "2-digit", year: "numeric" });
  if (/365/.test(lizenz)) {
    if (active) {
      if (active.name !== lizenz) saveInventar(person, items.map((item) => (item === active ? { ...item, name: lizenz } : item)));
    } else saveInventar(person, [...items, { ...blankItem("asset"), name: lizenz, kategorie: "Software", datum: heute, ausgabe: hrmOf(person) }]);
  } else if (active) {
    saveInventar(person, items.map((item) => (isM365(item) && item.status === "Aktiv" ? { ...item, status: "Zurückgegeben" as const, rueckgabe: heute } : item)));
  }
}

/** Firmen-Mail as set up in Organisation → Mail ("" without an active Postfach). */
export function firmenMail(person: TeamMember) {
  const p = postfachOf(person);
  return p.status === "Aktiv" ? p.adresse : "";
}
/** Durchwahl as set up in Organisation → Telefonie ("" without one). */
export function firmenPhone(person: TeamMember) {
  const d = durchwahlOf(person);
  return d.status === "Aktiv" ? d.nummer : "";
}

const BASE = PHONE_BASE;
/** Durchwahl: the website's, else none yet (created people). */
export function durchwahlOf(person: TeamMember): Durchwahl {
  const saved = S.tel[person.name];
  if (saved) return saved;
  // Seeded team: the website's (scrambled) number, else a made-up one; created people have none yet.
  const nummer = WEB[person.name]?.phone || (person.angelegt ? "" : fakePhone(person.name));
  const kapfenberg = /Kapfenberg/.test(person.anstellung?.standort ?? "");
  return { person: person.name, nummer, standort: kapfenberg ? "Kapfenberg" : "Schladming", geraet: GERAETE[2], status: nummer ? "Aktiv" : "Nicht vergeben" };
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
