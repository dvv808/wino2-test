import { useState } from "react";
import { notifyTeamChange } from "../photos";
import { StepFade, WaveStepper } from "../stepperOverflow";
import * as a from "../assets/index";
import { BESCH_AREAS, beschaeftigungOf, saveBeschaeftigung, dienstCard, dienstDone, entgeltCard, entgeltDone, organigrammCard, type BeschAreaId } from "./beschaeftigung";
import { useOrganigramm, zStatus, zuordnungenOf } from "./organigramm";
import { ContextMenu, DateField, Icon, Notice, Snackbar } from "../ui";
import { DataCard, EmptyGlyph, ThinIcon, focusForm } from "../person/cards";
import { DmsUpload } from "../dms/upload";
import { BankFields, ContactFields, Drop, Field, Select, Text } from "../person/forms";
import type { BankForm } from "../person/stammdaten";
import { ProfileShelfProvider, ShelfBody, ShelfTitle } from "../person/ProfileShelf";
import type { Card } from "../person/stammdaten";
import { contactOf } from "./MitarbeiterCard";
import { useInfra } from "./infrastruktur";
import { Halo } from "../person/MaklermandatPage";
import { INV_AREAS, hasM365, hasOfficeKey, invAreaDone, invCards, inventarOf, type InvAreaId } from "./inventar";
import { useWino1Version, wino1Cards, wino1Of, type W1CardId, type Wino1Input } from "./wino1";
import { Wino1Editor } from "./Wino1Editor";
import { W1_BLOCKS, Wino1Blocks, w1bAnchor } from "./W1LegacyBlocks";
import { saveWino1Blocks, wino1BlocksOf, type W1BlocksInput, type W1System } from "./wino1Legacy";
import { KompetenzenEditor } from "./KompetenzenEditor";
import { bioOf, defaultBio, isFemaleRole, kompetenzenOf, useKompetenzenVersion } from "./kompetenzen";
import { OrganigrammFor } from "./HrmSettings";
import { AUFLOESUNG_ARTEN, OFFBOARDING_CHECKS, aufloesungCard, aufloesungOf, endetAm, ehemaligAb, isEhemalig, offboard, partnertypLabel, useAufloesungVersion, type AufloesungArt } from "./aufloesung";
import { KooperationCreate } from "./KooperationCreate";
import { KOOP_AREAS, WINO_USER, koopAreaDone, koopCards, vertragOf, vertragSigned, zugangAktiv, zugangOf, type KoopAreaId } from "./kooperation";
import {
  ABTEILUNGEN,
  WEB,
  abteilungNamen,
  TEAM,
  isEmployee,
  nameParts,
  slugOf,
  type Anstellung,
  type MaStamm,
  type MitarbeiterTyp,
  type TeamMember,
  deptFor,
} from "./hrmTeam";

/**
 * Mitarbeiter tab → Profil (Wino - Concepts 21745:76795) and its Stammdaten Workflow (21745:72464): the partner
 * Stammdaten for an employee or applicant. One Stammdaten record per person (`MaStamm`): Partner anlegen fills it,
 * Profil shows it, the workflow edits it. Seeded team members get a made-up record per name.
 *
 * Bewerber and Mitarbeiter differ: a Bewerber has only private phone / mail (no Firmen-Telefon, no Chat), no
 * Beschäftigungsdaten and usually no Bankverbindung yet; a Mitarbeiter has all of it.
 */

const POSITIONEN = ["Berater/in Versicherungen", "Innendienst", "KFZ Innendienst", "Schadenreferent/in", "Abteilungsleitung", "Lehrling", "Assistenz"];
const hash = (text: string) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const pick = <T,>(list: T[], seed: number) => list[Math.abs(seed) % list.length];
const pad = (n: number) => String(n).padStart(2, "0");
const FEMALE = /^(Anna|Sophie|Lena|Katharina|Julia|Elena|Sarah|Theresa|Therese|Laura|Verena|Nina|Lisa|Hannah|Hanna|Hana|Magdalena|Johanna|Eva|Marie|Maria|Carina|Sabine|Melanie|Christine|Christina|Tamara|Lucy|Jasmin|Sonja|Lily|Edith|Ines|Birgit|Gabriele|Lara|Sandra|Janine|Gertrud|Ramona|Renate|Lisbeth|Bettina|Pia|Marianne|Olivia|Lucia|Natalie|Martina|Margret|Silvia|Elfriede|Larissa|Alexandra|Nelly|Elisabeth)$/;
const ascii = (text: string) => text.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "");

export const HRM_NAMES = () => TEAM.filter((m) => m.abteilung === "HR-Management").map((m) => m.name);

/** The head of the person's Abteilung (from the side nav's lead line), or Philip Winter for the heads themselves. */
function vorgesetztOf(person: TeamMember) {
  const dept = ABTEILUNGEN.find((d) => d.name === person.abteilung);
  const lead = dept?.lead.map((line) => line.split(": ")[1]).find((name) => name && name !== person.name && TEAM.some((m) => m.name === name));
  return lead ?? (person.name === "Philip Winter" ? "" : "Philip Winter");
}

const EMPTY_ANSTELLUNG: Anstellung = { position: "", vorgesetzt: "", eintrittTag: "", eintrittMonat: "", eintrittJahr: "", ausmass: "", wochenstunden: "", standort: "", urlaub: "" };

/** Are there Beschäftigungsdaten at all (Position or Eintrittsdatum)? */
export const hasAnstellung = (anstellung: Anstellung) => Boolean(anstellung.position.trim() || anstellung.eintrittJahr.trim());

/** The Anstellung as edited in Profil, or its seeded default. */
export function anstellungOf(person: TeamMember): Anstellung {
  // Someone created in "Mitarbeiter anlegen" has only what was entered there: no made-up Anstellung.
  if (!person.anstellung && person.angelegt) return { ...EMPTY_ANSTELLUNG };
  return (
    person.anstellung ?? {
      position: person.role,
      vorgesetzt: vorgesetztOf(person),
      eintrittTag: "01",
      eintrittMonat: pad((hash(person.name) % 12) + 1),
      eintrittJahr: String(2008 + (hash(person.name) % 18)),
      // "In Ausbildung" on makler-winter.at = Lehrling; "in Karenz" = Karenz.
      ausmass: /Ausbildung/.test(person.role) ? "Lehrling" : /Karenz/.test(person.role) ? "Karenz" : "Vollzeit",
      wochenstunden: /Karenz/.test(person.role) ? "0" : "38,5",
      standort: "Schladming",
      urlaub: String(person.urlaubAnspruch || 25),
    }
  );
}

const STRASSEN = ["Hauptplatz", "Coburgstraße", "Ramsauer Straße", "Salzburger Straße", "Erzherzog-Johann-Straße", "Martin-Luther-Straße", "Siedlungsstraße", "Ennsweg"];
const ORTE: [string, string][] = [
  ["8970", "Schladming"],
  ["8967", "Haus im Ennstal"],
  ["8972", "Ramsau am Dachstein"],
  ["8960", "Öblarn"],
  ["8940", "Liezen"],
  ["8605", "Kapfenberg"],
];
const BANKEN: [string, string, string][] = [
  ["Raiffeisenbank Schladming", "RZSTAT2G", "AT38 3818 0000 00"],
  ["Steiermärkische Sparkasse", "STSPAT2G", "AT61 2081 5000 00"],
  ["Bank Austria", "BKAUATWW", "AT21 1200 0100 00"],
  ["Volksbank Steiermark", "VBOEATWW", "AT45 4477 0000 00"],
];
const dmy = (seed: number, fromYear: number, span: number) => `${pad((seed % 28) + 1)}.${pad(((seed >>> 3) % 12) + 1)}.${fromYear + ((seed >>> 7) % span)}`;

/** The person's Stammdaten: as entered / edited, or made up per name for the seeded team. */
export function stammOf(person: TeamMember): MaStamm {
  if (person.stamm) return person.stamm;
  const h = hash(person.name);
  const { vorname, nachname } = nameParts(person);
  const [plz, ort] = pick(ORTE, h >>> 2);
  const [bank, bic, iban] = pick(BANKEN, h >>> 4);
  const local = ascii(person.name);
  const employee = isEmployee(person);
  return {
    mandant: "Makler Winter",
    personentyp: employee ? "Mitarbeiter" : "Privatperson",
    hrm: "Julia Heigl",
    titelVor: WEB[person.name]?.titelVor ?? "",
    vorname,
    nachname,
    titelNach: WEB[person.name]?.titelNach ?? "",
    rufname: "",
    geschlecht: FEMALE.test(vorname.split(" ")[0]) ? "Weiblich" : "Männlich",
    geburt: dmy(h, 1968, 36),
    nationalitaet: "Österreich",
    svNummer: employee ? `${1000 + (h % 8999)} ${dmy(h, 1968, 36).replace(/\./g, "").slice(0, 4)}${dmy(h, 1968, 36).slice(-2)}` : "",
    notiz: "",
    addressTyp: "Hauptwohnsitz",
    strasse: pick(STRASSEN, h >>> 5),
    nummer: String((h % 48) + 1),
    zusatz: "",
    plz,
    ort,
    land: "Österreich",
    addressNotiz: h % 3 === 0 ? "Zieht Ende des Jahres um. Neue Adresse folgt, sobald der Mietvertrag unterschrieben ist." : "",
    contactNotiz: "",
    // Made up on purpose (public prototype): fake domain and a fake range, apart from the PHONE_BASE Durchwahlen.
    phones: [{ value: `+43 3699 2${String(h % 100).padStart(2, "0")} ${1000 + ((h >>> 9) % 9000)}`, note: "", extra: "Mobil" }],
    mails: [{ value: `${local}@privat-mail.demo`, note: "" }],
    websites: [],
    bank: employee
      ? { inhaber: `${vorname} ${nachname}`.trim(), iban: `${iban}${String(100000 + (h % 899999))}`.replace(/\s+/g, "").replace(/(.{4})(?=.)/g, "$1 "), bic, institut: bank }
      : null,
  };
}

const filled = (value?: string) => Boolean(value && value.trim() && value.trim() !== "-");
const addressLines = (s: MaStamm) => [[s.strasse, s.nummer].filter(filled).join(" "), [s.plz && `A-${s.plz}`, s.ort].filter(filled).join(" ")].filter(filled);

export type AreaId = "personendaten" | "kontakte" | "adressen" | "bank" | "beschaeftigung" | "systemdaten";
type Area = { id: AreaId; label: string; nav: string; icon: string; cards: Card[] };

/** The person's Wino 1 record input (Stammdaten → Systemdaten keeps Kostenstelle, Kostenträger and Homeoffice from it). */
export function w1BlocksInputOf(person: TeamMember): W1BlocksInput {
  const besch = beschaeftigungOf(person, anstellungOf(person));
  const legacy = wino1Of({ name: person.name, eintritt: besch.eintritt, abteilung: person.abteilung, wochenstunden: besch.wochenstunden, urlaub: besch.urlaub, lead: false });
  const { mail, phone } = contactOf(person);
  return { name: person.name, personalnummer: legacy.personalnummer.nummer, firmaMail: mail, firmaPhone: phone, legacy, eintritt: besch.eintritt };
}

export function areasOf(person: TeamMember): Area[] {
  const h = hash(person.name);
  const s = stammOf(person);
  const employee = isEmployee(person);
  const typ = person.typ ?? "Mitarbeiter";
  const anstellung = anstellungOf(person);
  const { phone, mail } = contactOf(person);

  const personendaten: Card = {
    id: "ma-person",
    icon: a.navPerson,
    title: "Allgemeine Partnerdaten",
    blocks: [
      {
        kind: "rows",
        rows: [
          ...(filled(s.titelVor) ? [{ label: "Titel vor", value: s.titelVor }] : []),
          { label: "Vorname", value: s.vorname || "-" },
          { label: "Nachname", value: s.nachname || "-" },
          ...(filled(s.titelNach) ? [{ label: "Titel nach", value: s.titelNach }] : []),
          ...(filled(s.rufname) ? [{ label: "Rufname", value: s.rufname }] : []),
          { label: "Geschlecht", value: s.geschlecht || "-" },
          { label: "Geburtsdatum", value: s.geburt || "-" },
          { label: "Nationalität", value: { kind: "flag", text: s.nationalitaet || "Österreich" } },
          ...(filled(s.svNummer) ? [{ label: "SV-Nummer", value: s.svNummer }] : []),
        ],
      },
      ...(employee
        ? [
            {
              kind: "group" as const,
              caption: "Personalnummer",
              rows: [
                { label: "Nummer", value: `MW-${String(1000 + (h % 9000))}` },
                { label: "Gültig ab", value: `${anstellung.eintrittTag}.${anstellung.eintrittMonat}.${anstellung.eintrittJahr}` },
              ],
            },
          ]
        : []),
      ...(filled(s.notiz) ? [{ kind: "note" as const, caption: "Allgemeine Notiz zum Partner", text: s.notiz }] : []),
      ...(s.dokumente?.length
        ? [
            {
              kind: "files" as const,
              caption: "Dokumente",
              rows: s.dokumente.map((file) => ({
                label: file.docTyp || file.label,
                value: { kind: "file" as const, text: file.name, type: file.type, docTyp: file.docTyp, von: file.von, bis: file.bis, aussteller: file.aussteller },
              })),
            },
          ]
        : []),
    ],
  };

  // Kontakte: the person's own (private) contact card; a Mitarbeiter also has the Firma card (Bewerber: none).
  const privat: Card = {
    id: "ma-kontakt",
    title: `Kontaktdaten von ${s.vorname || person.name}`,
    blocks: [
      { kind: "person", tag: typ, name: [s.vorname, s.nachname].filter(Boolean).join(" ") || person.name, sub: s.geburt },
      ...(filled(s.contactNotiz) ? [{ kind: "note" as const, caption: "Allgemeine Kontaktnotiz", text: s.contactNotiz }] : []),
      {
        kind: "rows",
        rows: [
          ...s.phones.filter((c) => filled(c.value)).map((c) => ({ label: c.extra || "Mobil", value: c.value, icon: a.phone, action: true })),
          ...s.mails.filter((c) => filled(c.value)).map((c) => ({ label: "Mail", value: c.value, icon: a.mail, action: true })),
          ...s.websites.filter((c) => filled(c.value)).map((c) => ({ label: "Website & Social Media", value: { kind: "link" as const, text: c.value }, icon: a.globe, action: true })),
        ],
      },
    ],
  };
  const firma: Card = {
    id: "ma-kontakt-firma",
    title: "Firma",
    blocks: [
      {
        kind: "rows",
        rows: [
          { label: "Telefon Firma", value: phone || "-", icon: a.phone, action: Boolean(phone) },
          { label: "Mail Firma", value: mail || "-", icon: a.mail, action: Boolean(mail) },
          { label: "Chat", value: mail ? `@${mail.split("@")[0]}` : "-", icon: a.comment },
        ],
      },
    ],
  };

  const lines = addressLines(s);
  const adresse: Card | null = lines.length
    ? {
        id: "ma-adresse",
        icon: a.flag,
        title: s.addressTyp || "Hauptwohnsitz",
        blocks: [
          { kind: "rows", rows: [{ label: "Adresse", value: { kind: "link", text: lines.join("\n") } }] },
          ...(filled(s.addressNotiz) ? [{ kind: "note" as const, caption: "Notiz zur Adresse", text: s.addressNotiz }] : []),
        ],
      }
    : null;

  const bank: Card | null = s.bank
    ? {
        id: "ma-bank-konto",
        title: `${s.bank.institut || "Bank"} - ${s.bank.inhaber}`,
        blocks: [
          {
            kind: "rows",
            rows: [
              { label: "Kontoinhaber", value: s.bank.inhaber || "-" },
              { label: "Kreditinstitut", value: s.bank.institut || "-" },
              { label: "IBAN", value: s.bank.iban || "-" },
              { label: "BIC", value: s.bank.bic || "-" },
            ],
          },
          ...(s.bank.notiz ? [{ kind: "note" as const, caption: "Notiz zur Bankverbindung", text: s.bank.notiz }] : []),
          ...(employee
            ? [
                {
                  kind: "usage" as const,
                  icon: a.bank,
                  caption: "Bankonto Verwendung",
                  text: "Diese Bankkonto wird wie folgt verwendet:",
                  rows: [
                    { label: "Gehalt", value: "Monatlich, Makler Winter" },
                    { label: "Reisekosten", value: "Nach Abrechnung" },
                  ],
                },
              ]
            : []),
        ],
      }
    : null;

  // Mitarbeiter: Kostenstelle, Kostenträger and Homeoffice (formerly Wino 1 Systemdaten in the Beschäftigungsdaten).
  const w1 = employee ? wino1BlocksOf(w1BlocksInputOf(person)).system : null;
  const system: Card = {
    id: "ma-system-daten",
    title: "Systemdaten",
    blocks: [
      {
        kind: "rows",
        caption: "Allgemein",
        rows: [
          { label: "Personentyp", value: s.personentyp || "Mitarbeiter" },
          {
            label: "Partnertyp",
            value: isEhemalig(person) ? `${partnertypLabel(person)} (seit ${ehemaligAb(person)})` : endetAm(person) ? `${typ} (bis ${endetAm(person)})` : typ,
          },
        ],
      },
      {
        kind: "rows",
        caption: "Interne Zuordnung",
        rows: [
          { label: "HRM Zuständigkeit", value: s.hrm || "-" },
          { label: "Mandat", value: s.mandant || "Makler Winter" },
          ...(employee && person.abteilung ? [{ label: "Abteilung", value: person.abteilung }] : []),
        ],
      },
      ...(w1
        ? [
            {
              kind: "rows" as const,
              caption: "Kostenrechnung & Homeoffice",
              rows: [
                { label: "Kostenstelle", value: w1.kostenstelle || "-" },
                { label: "Kostenträger", value: w1.kostentraeger || "-" },
                { label: "Homeoffice", value: w1.homeoffice ? "Ja" : "Nein" },
              ],
            },
          ]
        : []),
    ],
  };

  const empty = (id: string, icon: string, title: string, link: string): Card => ({ id, empty: { icon, title, lead: "Du kannst", link } });
  // No private phone, mail, website or note yet: the private card is the empty state (Figma 21755:28744 pattern).
  const privatEmpty = ![...s.phones, ...s.mails, ...s.websites].some((c) => filled(c.value)) && !filled(s.contactNotiz);
  const privatCard: Card = privatEmpty ? { id: "ma-kontakt-leer", empty: { icon: a.contacts, title: "Noch keine Kontakte angelegt", lead: "Du kannst", link: "neue Kontakte hier anlegen" } } : privat;
  const kontaktCards = employee ? (privatEmpty ? [firma] : [privat, firma]) : [privatCard];
  const kontaktCount = kontaktCards.filter((card) => !card.empty).length;
  return [
    { id: "personendaten", label: "Allgemeine Personendaten", nav: "Allg. Personendaten", icon: a.navPerson, cards: [personendaten] },
    { id: "kontakte", label: `Kontakte (${kontaktCount})`, nav: `Kontakte (${kontaktCount})`, icon: a.contacts, cards: kontaktCards },
    { id: "adressen", label: `Adressen (${adresse ? 1 : 0})`, nav: `Adressen (${adresse ? 1 : 0})`, icon: a.house, cards: adresse ? [adresse] : [empty("ma-adresse-leer", a.house, "Noch keine Adresse angelegt", "neue Adressen hier anlegen")] },
    { id: "bank", label: "Bankverbindungen", nav: "Bankverbindung", icon: a.bank, cards: bank ? [bank] : [empty("ma-bank-leer", a.bank, "Noch keine Bankverbindung angelegt", "neue Bankverbindungen hier anlegen")] },
    { id: "systemdaten", label: "Systemdaten", nav: "Systemdaten", icon: a.systemRing, cards: [system] },
  ];
}

/** What Editieren opens: a Stammdaten, Inventar or Kooperation area (each in its own workflow). */
/** `aufloesung`: the Dienstverhältnis auflösen workflow (Kooperation → Editieren). */
/** `ueber`: Über mich & Kompetenzen (Organigramm workflow, next to the Organigramm). */
export type EditTarget = AreaId | InvAreaId | KoopAreaId | BeschAreaId | "aufloesung" | "ueber";
export const isBeschArea = (target: EditTarget): target is BeschAreaId => BESCH_AREAS.some((area) => area.id === target);
export const isInvArea = (target: EditTarget): target is InvAreaId => INV_AREAS.some((area) => area.id === target);
export const isKoopArea = (target: EditTarget): target is KoopAreaId => KOOP_AREAS.some((area) => area.id === target);

/** The Profil's main levels: each is its own page (side nav group → page with its sections). */
export type ProfilLevel = "stammdaten" | "beschaeftigung" | "organigramm" | "inventar" | "berechtigungen";
/**
 * Profil levels (side nav, in this order): Stammdaten (Wino Daten), Beschäftigungsdaten (for now the Wino 1 blocks,
 * one side nav item each; later Gültig / Entwürfe / Abgelaufen: Dienstverhältnis, Arbeitszeit & Entgelt, Dienstvertrag), Organigramm,
 * Inventar & Infrastruktur, Wino Berechtigungen (Wino Zugang).
 */
export const levelOf = (target: EditTarget): ProfilLevel =>
  target === "organigramm" || target === "ueber"
    ? "organigramm"
    : isBeschArea(target) || target === "beschaeftigung" || target === "dienstvertrag" || target === "aufloesung"
      ? "beschaeftigung"
      : isInvArea(target)
        ? "inventar"
        : target === "zugang"
          ? "berechtigungen"
          : "stammdaten";

const kuerzelOf = (s: MaStamm) => `${s.nachname.replace(/[^A-Za-zÄÖÜäöü]/g, "").slice(0, 2)}${s.vorname.slice(0, 2)}`.toUpperCase();

/**
 * The dark business card (Figma 20379:190350). Mitarbeiter: Telefon Firma, Mail Firma, Chat and a status line.
 * Bewerber: only Telefon Privat and Mail Privat (no company phone yet), no status.
 */
export function MaBizCard({ person, stamm }: { person: TeamMember; stamm?: MaStamm }) {
  useInfra();
  const s = stamm ?? stammOf(person);
  const employee = isEmployee(person);
  const { phone, mail } = contactOf(person);
  const contacts = employee
    ? [
        { caption: "Telefon Firma", value: phone, icon: a.phone },
        { caption: "Mail Firma", value: mail, icon: a.mail },
        { caption: "Chat", value: mail ? `@${mail.split("@")[0]}` : "", icon: a.comment },
      ].filter((c) => c.value)
    : [
        { caption: "Telefon Privat", value: s.phones.find((c) => filled(c.value))?.value ?? "", icon: a.phone },
        { caption: "Mail Privat", value: s.mails.find((c) => filled(c.value))?.value ?? "", icon: a.mail },
      ].filter((c) => c.value);
  const weiblich = s.geschlecht === "Weiblich";
  const name = [s.vorname, s.nachname].filter(Boolean).join(" ") || person.name;
  return (
    // Bewerber / Bewerber Potential (Figma 21745:77159): lighter card, no "W" and no Winter mark – not (yet) Makler Winter.
    // Bewerber card states (Wino - Comps 1086:2264): Base (chip + name), Base + (with birth date) as a short card when
    // there are no private contacts yet; Max with Telefon / Mail Privat.
    <div className={employee ? "ma-bizcard" : `ma-bizcard bewerber${contacts.length ? "" : " compact"}`}>
      <img className="ma-bizcard-bg" src={employee ? a.maCardBg : a.maCardBgBewerber} alt="" />
      <img className="ma-bizcard-deco" src={a.maCardDeco} alt="" />
      {employee ? <img className="ma-bizcard-w" src={a.maCardW} alt="" /> : null}
      <span className="ma-bizcard-code">{kuerzelOf(s)}</span>
      <div className="ma-bizcard-head">
        {/* No uploaded Profilfoto: the partner avatar (light disc with the person glyph), not an empty white circle. */}
        <span className={person.photo ? "ma-bizcard-photo" : "ma-bizcard-photo none"}>
          {person.photo ? (
            <img src={person.photo} alt="" />
          ) : !employee ? (
            // Bewerber without Profilfoto (Wino - Comps Avatars "Type=Bewerber"): light disc with the applicant glyph.
            <img src={a.bewerberAvatar} alt="" />
          ) : (
            <>
              <img src={a.avatarBg} alt="" />
              <img className="glyph" src={a.clientBlank} alt="" />
            </>
          )}
          {employee ? <img className="ma-bizcard-dot" src={a.statusDot} alt="Online" /> : null}
        </span>
        <div className="ma-bizcard-who">
          <span className={employee && (isEhemalig(person) || endetAm(person)) ? "chip ending" : employee ? "chip kunde" : "chip einfach"}>
            {employee ? `${weiblich ? "Mitarbeiterin" : "Mitarbeiter"}${isEhemalig(person) ? " ehemalig" : ""}` : person.typ}
            {employee && endetAm(person) ? <em className="chip-until"> bis {endetAm(person)}</em> : null}
          </span>
          <span className="ma-bizcard-name">
            {employee ? (
              <span className="ma-bizcard-mark">
                <img src={a.maCardWinterBg} alt="" />
                <img className="glyph" src={a.maCardWinter} alt="" />
              </span>
            ) : null}
            {name}
          </span>
          {employee ? <span className="ma-bizcard-status">Verfügbar</span> : s.geburt ? <span className="ma-bizcard-born">{s.geburt}</span> : null}
        </div>
      </div>
      {contacts.length ? (
      <div className="ma-bizcard-contacts">
        {contacts.map((contact) => (
          <div className="ma-bizcard-contact" key={contact.caption}>
            <span className="ma-bizcard-icon">
              <img src={a.maCardCircle} alt="" />
              <Icon src={contact.icon} size={18} />
            </span>
            <span>
              <small>{contact.caption}</small>
              <strong>{contact.value}</strong>
            </span>
          </div>
        ))}
      </div>
      ) : null}
    </div>
  );
}

/** One section of a Profil level (and its side-nav item). */
/** `keep`: still shown while its level is an empty state (EMPTY_LEVELS). */
type ProfilArea = { id: string; label: string; nav: string; icon: string; cards: Card[]; done?: boolean; edit?: EditTarget; edits?: EditTarget[]; readonly?: boolean; keep?: boolean };

export function MitarbeiterProfil({
  person,
  onEdit: onEditTarget,
  level: startLevel = "stammdaten",
  own = false,
}: {
  person: TeamMember;
  onEdit: (area: EditTarget) => void;
  level?: ProfilLevel;
  /** Mein Bereich → Profil (the user's own): no Wino Berechtigungen level, no Systemdaten, no Wino Zugang in the Plausi. */
  own?: boolean;
}) {
  const employee = isEmployee(person);
  useInfra();
  const [level, setLevel] = useState<ProfilLevel>(startLevel);
  // Bewerber → Mitarbeiter (as Einfache Person → Interessent in the Maklermandat): card, then a confirm dialog.
  const [converting, setConverting] = useState(false);
  // Header ⋮ → Mitarbeiter entfernen: the Offboarding dialog (date, checklist → HRM workflow).
  const [removing, setRemoving] = useState(false);
  const [removedSnack, setRemovedSnack] = useState<string | null>(null);
  const [, rerender] = useState(0);
  const [w1Edit, setW1Edit] = useState<W1CardId | null>(null);
  useWino1Version();
  // "Über mich & Kompetenzen" (Organigramm level): the Organigramm workflow; in Mein Bereich (own) its own dialog.
  const [kompEdit, setKompEdit] = useState(false);
  useKompetenzenVersion();
  useAufloesungVersion();
  // Kooperation → Gültig → Editieren: the "Kooperation bearbeiten" overlay (Neues Dienstverhältnis / auflösen), as in the Maklermandat.
  const [koopCreate, setKoopCreate] = useState(false);
  const onEdit = (target: EditTarget) => (target === "ueber" && own ? setKompEdit(true) : (target as string) === "gueltig" ? setKoopCreate(true) : onEditTarget(target));
  const [open, setOpen] = useState<Record<ProfilLevel, boolean>>({ stammdaten: true, beschaeftigung: true, organigramm: true, inventar: true, berechtigungen: true });
  // Beschäftigung (own level and workflow): Dienstverhältnis, Arbeitszeit & Entgelt, Organigramm.
  const orgGroups = useOrganigramm();
  const besch = beschaeftigungOf(person, anstellungOf(person));
  const zs = zuordnungenOf(person.name, besch.eintritt);
  // Mitarbeiter in no Abteilung of the Organigramm yet (e.g. right after Bewerber → Mitarbeiter): highlighted below.
  const noAbteilung = employee && !orgGroups.some((g) => g.level !== 3 && g.people.some((p) => p.name === person.name));
  const beschAreas = employee
    ? BESCH_AREAS.map((area) => {
        const card = area.id === "dienstverhaeltnis" ? dienstCard(besch, person) : area.id === "entgelt" ? entgeltCard(besch) : zs.length ? organigrammCard(zs, orgGroups) : null;
        const done = area.id === "dienstverhaeltnis" ? dienstDone(besch) : area.id === "entgelt" ? entgeltDone(besch) : zs.some((z) => z.member);
        return {
          id: area.id as EditTarget,
          label: area.label,
          nav: area.label,
          icon: area.icon,
          cards: card ? [card] : [{ id: `ma-${area.id}-leer`, empty: { icon: area.icon, title: area.empty.title, lead: "Du kannst", link: area.empty.link } }],
          done,
        };
      })
    : [];
  const fallbackBio = defaultBio(person.name, person.role, person.abteilung, besch.eintritt.slice(-4), isFemaleRole(person.role));
  const bio = bioOf(person.name, fallbackBio);
  const kompetenzen = kompetenzenOf(person.name, person.abteilung, person.role);
  const ueberLeer = !bio.trim() && !kompetenzen.length;
  const ueber: ProfilArea = { id: "ueber", label: "Über mich & Kompetenzen", nav: "Über mich & Kompetenzen", icon: a.moduleProfile, done: !ueberLeer,
    cards: ueberLeer
      ? [{ id: "ma-ueber-leer", empty: { icon: a.moduleProfile, title: "Noch kein Über mich und keine Kompetenzen angelegt", lead: "Du kannst", link: "Über mich und Kompetenzen hier anlegen" } }]
      : [{ id: "ma-ueber", icon: a.moduleProfile, title: "Über mich & Kompetenzen", blocks: [{ kind: "note", caption: "Über mich", text: bio || "-" }, { kind: "chips", caption: "Kompetenzen", items: kompetenzen }] }] };
  // Über mich & Kompetenzen sits in the Organigramm level (with the Organigramm), not in Stammdaten.
  const areas = areasOf(person).filter((x) => !own || x.id !== "systemdaten");
  const s = stammOf(person);
  // Inventar and Kooperation: Mitarbeiter only (a Bewerber gets equipment, access and contract once hired).
  const items = inventarOf(person);
  const zugang = zugangOf(person);
  const vertrag = vertragOf(person, anstellungOf(person));
  const invAreas = employee
    ? INV_AREAS.map((area) => ({ id: area.id as EditTarget, label: area.label, nav: area.label, icon: area.icon, cards: invCards(items, area), done: invAreaDone(area.id, items) }))
    : [];
  const koopAreas = employee
    ? KOOP_AREAS.map((area) => ({ id: area.id as EditTarget, label: area.label, nav: area.label, icon: area.icon, cards: koopCards(area.id, zugang, vertrag), done: koopAreaDone(area.id, zugang, vertrag) }))
    : [];
  // Beschäftigungsverhältnis (as in the Maklermandat): Gültig / Entwürfe / Abgelaufen.
  const area = (list: ProfilArea[], id: string) => list.find((x) => x.id === id);
  const dienst = area(beschAreas, "dienstverhaeltnis");
  const entgelt = area(beschAreas, "entgelt");
  const vertragArea = area(koopAreas, "dienstvertrag");
  const signed = vertragSigned(vertrag);
  const liveCards = (x?: ProfilArea) => (x ? x.cards.filter((c) => !c.empty) : []);
  const contractCards: { card: Card; edit: EditTarget }[] = [
    ...liveCards(dienst).map((card) => ({ card, edit: "dienstverhaeltnis" as EditTarget })),
    ...liveCards(entgelt).map((card) => ({ card, edit: "entgelt" as EditTarget })),
    ...(signed ? liveCards(vertragArea).map((card) => ({ card, edit: "dienstvertrag" as EditTarget })) : []),
  ];
  // Dienstverhältnis auflösen: a draft sits in Entwürfe; abgeschlossen it heads Gültig until the Ende, after that the
  // whole Dienstverhältnis (with the Auflösung) is Abgelaufen and the person is Mitarbeiter ehemalig.
  const aufl = employee ? aufloesungOf(person) : null;
  const ehemalig = employee && isEhemalig(person);
  const auflEntry = aufl ? [{ card: aufloesungCard(aufl, person), edit: "aufloesung" as EditTarget }] : [];
  const gueltigCards = ehemalig ? [] : [...(aufl?.status === "abgeschlossen" ? auflEntry : []), ...contractCards];
  const abgelaufenCards = ehemalig ? [...auflEntry, ...contractCards] : [];
  const entwurfCards: { card: Card; edit: EditTarget }[] = [
    ...(aufl?.status === "entwurf" ? auflEntry : []),
    ...(signed ? [] : liveCards(vertragArea).map((card) => ({ card, edit: "dienstvertrag" as EditTarget }))),
  ];
  const emptyCard = (id: string, title: string, link: string, icon: string): Card => ({ id, empty: { icon, title, lead: "Du kannst", link } }) as Card;
  const verhaeltnis: ProfilArea[] = employee
    ? [
        {
          id: "gueltig",
          label: `Gültig (${gueltigCards.length})`,
          nav: "Gültig",
          icon: a.confirmOutline,
          // Editieren opens the "Kooperation bearbeiten" overlay (see onEdit).
          edit: "gueltig" as EditTarget,
          cards: gueltigCards.length ? gueltigCards.map((x) => x.card) : [emptyCard("ma-gueltig-leer", ehemalig ? "Kein gültiges Beschäftigungsverhältnis mehr" : "Noch kein gültiges Beschäftigungsverhältnis", "ein Dienstverhältnis hier anlegen", a.suitcaseWork)],
          edits: gueltigCards.map((x) => x.edit),
          done: ehemalig || Boolean(dienst?.done && entgelt?.done && signed),
        },
        {
          id: "entwuerfe",
          label: `Entwürfe (${entwurfCards.length})`,
          nav: "Entwürfe",
          icon: a.drafts,
          edit: "dienstvertrag",
          cards: entwurfCards.length ? entwurfCards.map((x) => x.card) : [emptyCard("ma-entwurf-leer", "Keine Entwürfe", "einen Dienstvertrag hier erstellen", a.drafts)],
          edits: entwurfCards.map((x) => x.edit),
        },
        {
          id: "abgelaufen",
          label: `Abgelaufen (${abgelaufenCards.length})`,
          nav: "Abgelaufen",
          icon: a.docMissing,
          readonly: true,
          cards: abgelaufenCards.length ? abgelaufenCards.map((x) => x.card) : [emptyCard("ma-abgelaufen-leer", "Keine abgelaufenen Beschäftigungsverhältnisse", "", a.docMissing)],
        },
      ]
    : [];
  // Beschäftigungsdaten: what came over from Wino 1, its blocks as the side nav items (edited in place).
  const w1Input: Wino1Input = {
    name: person.name,
    eintritt: besch.eintritt,
    abteilung: person.abteilung,
    wochenstunden: besch.wochenstunden,
    urlaub: besch.urlaub,
    lead: orgGroups.some((g) => g.people.some((p) => p.name === person.name && p.fns.length > 0)),
  };
  const wino1: ProfilArea = {
    id: "wino1",
    label: "Beschäftigungsdaten",
    nav: "Beschäftigungsdaten",
    icon: a.winoIconLogo,
    readonly: true,
    keep: true,
    cards: employee ? wino1Cards(w1Input) : [emptyCard("ma-wino1-leer", "Keine Daten aus Wino 1", "", a.winoIconLogo)],
  };
  // Side nav only: each Wino 1 block, scrolling to its card (no section of its own).
  const w1Nav: ProfilArea[] = W1_BLOCKS.map((b) => ({ id: w1bAnchor(b.title), label: b.title, nav: b.title, icon: b.icon, cards: [], readonly: true, keep: true }));
  // Bewerber / Bewerber Potential (Wino - Concepts 21965:52385 / 21973:680205): Stammdaten with Allg. Personendaten,
  // Kontakte, Adressen and Systemdaten (no Über mich, no Bankverbindung, no Externe Quellen), then Kooperation as a
  // "nicht verfügbar" page with the "Bewerber zu Mitarbeiter umwandeln" card. No Inventar.
  const BEWERBER_AREAS = ["personendaten", "kontakte", "adressen", "systemdaten"];
  // `sections`: the page's sections when they differ from the side nav items (Beschäftigungsdaten: one Wino 1 section).
  const groups: { id: ProfilLevel; label: string; icon: string; flat?: boolean; tree: { label?: string; items: ProfilArea[] }[]; sections?: ProfilArea[] }[] = !employee ? [
    { id: "stammdaten", label: "Stammdaten", icon: a.stammdaten, tree: [{ items: areas.filter((x) => BEWERBER_AREAS.includes(x.id)) }] },
    { id: "beschaeftigung", label: "Beschäftigungsdaten", icon: a.cooperation, tree: [{ items: [] }] },
  ] : [
    {
      id: "stammdaten",
      label: "Stammdaten",
      icon: a.stammdaten,
      tree: [{ label: "Wino Daten", items: areas }],
    },
    {
      id: "beschaeftigung",
      label: "Beschäftigungsdaten",
      icon: a.cooperation,
      tree: [{ items: [...verhaeltnis, ...w1Nav] }],
      sections: [...verhaeltnis, wino1],
    },
    // Organigramm (the groups of this person) and Über mich & Kompetenzen, both edited in the Organigramm workflow.
    { id: "organigramm", label: "Organigramm", icon: a.mOvGroup, tree: [{ items: [...beschAreas.filter((x) => x.id === "organigramm"), ueber] }] },
    { id: "inventar", label: "Inventar & Infrastruktur", icon: a.inventory, tree: [{ items: invAreas }] },
    ...(own ? [] : [{ id: "berechtigungen" as ProfilLevel, label: "Wino Berechtigungen", icon: a.winoIconLogo, tree: [{ items: koopAreas.filter((x) => x.id === "zugang") }] }]),
  ];
  const group = groups.find((entry) => entry.id === level) ?? groups[0];
  // For now (Dave, Dec 2026) these levels are empty states: no second level, no cards, no Plausibilitäts Check.
  // The data and workflows behind them stay in the code; remove a level here to show it again. Areas marked `keep`
  // (Beschäftigungsdaten from Wino 1) still show in such a level.
  const placeholder = EMPTY_LEVELS.includes(group.id);
  for (const entry of groups) {
    if (!EMPTY_LEVELS.includes(entry.id)) continue;
    entry.tree = entry.tree.map((t) => ({ ...t, items: t.items.filter((x) => x.keep) })).filter((t) => t.items.length);
    entry.sections = entry.sections?.filter((x) => x.keep);
    if (!entry.tree.length) entry.flat = true;
  }
  const sections = group.sections ?? group.tree.flatMap((t) => t.items);
  const go = (target: ProfilLevel, id?: string) => {
    setLevel(target);
    setOpen((current) => ({ ...current, [target]: true }));
    if (id) window.setTimeout(() => document.getElementById(`ma-area-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  };
  const done = (id: AreaId) => !areas.find((area) => area.id === id)?.cards.some((card) => card.empty);
  // The Plausibilitäts Check covers only the level you are on (Stammdaten → its data, Beschäftigungsverhältnis → the
  // contract data, …), never the whole Profil. Every entry opens its own workflow tab on that area.
  type PlausiEntry = { label: string; target: EditTarget; icon: string; done: boolean };
  const areaIcon = (id: AreaId) => areas.find((area) => area.id === id)?.icon ?? a.navPerson;
  const activeMember = zs.some((z) => z.member && z.gruppe && zStatus(z) === "aktiv");
  const beschIcon = (id: string) => BESCH_AREAS.find((area) => area.id === id)?.icon ?? a.suitcaseWork;
  const plausiByLevel: Record<ProfilLevel, PlausiEntry[]> = {
    stammdaten: [
      { label: "Allg. Personendaten", target: "personendaten", icon: areaIcon("personendaten"), done: done("personendaten") },
      { label: "Kontakte", target: "kontakte", icon: a.contacts, done: s.phones.some((c) => filled(c.value)) || s.mails.some((c) => filled(c.value)) },
      { label: "Adressen", target: "adressen", icon: a.house, done: done("adressen") },
      { label: "Bankverbindung", target: "bank", icon: a.bank, done: done("bank") },
    ],
    beschaeftigung: employee
      ? [
          { label: "Dienstverhältnis", target: "dienstverhaeltnis", icon: beschIcon("dienstverhaeltnis"), done: dienstDone(besch) },
          { label: "Arbeitszeit & Entgelt", target: "entgelt", icon: beschIcon("entgelt"), done: entgeltDone(besch) },
          { label: "Dienstvertrag", target: "dienstvertrag", icon: a.docList, done: vertragSigned(vertrag) },
        ]
      : [],
    organigramm: employee ? [{ label: "Abteilung (Mitglied)", target: "organigramm", icon: a.mOvGroup, done: activeMember }] : [],
    // Mandatory for a Mitarbeiter: Microsoft 365 and an office key or badge.
    inventar: employee
      ? [
          { label: "Inventar", target: "inventar", icon: a.inventory, done: hasM365(items) },
          { label: "Schlüssel & Badges", target: "schluessel", icon: a.key, done: hasOfficeKey(items) },
        ]
      : [],
    berechtigungen: employee ? [{ label: "Wino Zugang", target: "zugang", icon: a.winoIconLogo, done: zugangAktiv(zugang) }] : [],
  };
  // Mein Bereich → Profil is read only (except Über mich & Kompetenzen) and has no Plausibilitäts Check.
  const plausi = own || placeholder ? [] : plausiByLevel[level];
  const locked = (id: string) => own && id !== "ueber";

  return (
    <ProfileShelfProvider>
      <ShelfBody>
        <aside className="pp-side">
          <header className="pp-side-head og-side-head">
            <span className="og-side-avatar">
              <Icon src={a.moduleProfile} size={24} />
            </span>
            <span className="pp-side-title">
              <strong>Profil</strong>
              <small>{person.name}</small>
            </span>
          </header>
          <div className="pp-side-search">
            <Icon src={a.searchDark} size={18} />
            Suchen...
          </div>

          {groups.map((entry) => {
            const active = entry.id === level;
            const expanded = active && !entry.flat && open[entry.id] && entry.tree.some((t) => t.items.length > 0);
            return (
              <div key={entry.id}>
                <button
                  type="button"
                  className={active ? "pp-area open" : "pp-area"}
                  aria-expanded={expanded}
                  onClick={() => (active ? setOpen((current) => ({ ...current, [entry.id]: !current[entry.id] })) : go(entry.id))}
                >
                  <span className="pp-area-label">
                    <Icon src={entry.icon} size={18} />
                    {entry.label}
                    {entry.id === "organigramm" && noAbteilung ? <Icon src={a.onhold} size={16} className="ma-tree-open" /> : null}
                  </span>
                  <Icon src={expanded ? a.chevronDown : a.chevronDark} size={18} className={expanded ? undefined : "caret-side"} />
                </button>
                {expanded ? (
                  <div className="pp-tree">
                    {entry.tree.map((part, partIndex) => (
                    <div className="pp-tree-group" key={part.label ?? partIndex}>
                      {part.label ? <span className="pp-tree-label">{part.label}</span> : null}
                      {part.items.map((area) => (
                        <div className={area.nav.length > 22 ? "pp-tree-item long" : "pp-tree-item"} key={area.id} title={area.nav.length > 22 ? area.nav : undefined}>
                          <button type="button" className="pp-tree-main" onClick={() => go(entry.id, area.id)}>
                            <span className="pp-tree-name">
                              <Icon src={area.icon} size={18} />
                              {area.nav}
                            </span>
                            {/* Mandatory item missing: the yellow Offen clock (not in Stammdaten: the Plausibilitäts Check says it). */}
                            {area.done === false && entry.id !== "stammdaten" ? <Icon src={a.onhold} size={16} className="ma-tree-open" /> : null}
                          </button>
                          {/* Second level (as in the partner Stammdaten): no arrow; ⋮ Editieren shows on hover. */}
                          {area.readonly || locked(area.id) ? null : (
                            <span className="pp-tree-trail">
                              <span className="pp-tree-menu">
                                <ContextMenu
                                  items={[{ label: "Editieren", icon: a.menuEdit, onSelect: () => onEdit((area.edit ?? area.id) as EditTarget) }]}
                                  label={`${area.label} bearbeiten`}
                                />
                              </span>
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </aside>

        <main className="pp-main">
          <header className="fg-head pp-main-head">
            <ShelfTitle icon={group.icon}>{group.label}</ShelfTitle>
            <span className="fg-head-actions">
              <button type="button" className="fg-head-search" aria-label="Suche">
                <Icon src={a.searchDark} size={18} />
              </button>
              {employee && !own && !isEhemalig(person) && !endetAm(person) ? (
                <span className="fg-head-more">
                  <ContextMenu label="Weitere Aktionen" items={[{ label: "Mitarbeiter entfernen", icon: a.trash, danger: true, onSelect: () => setRemoving(true) }]} />
                </span>
              ) : null}
            </span>
          </header>
          {removing ? (
            <OffboardDialog
              person={person}
              onCancel={() => setRemoving(false)}
              onConfirm={(ende, art, checks) => {
                offboard(person, ende, art, checks, WINO_USER);
                setRemoving(false);
                setRemovedSnack(`${person.name} wird am ${ende} offboardet. ${checks.length} Aufgaben wurden an HRM übergeben.`);
              }}
            />
          ) : null}
          {removedSnack ? <Snackbar key={removedSnack} message={removedSnack} onClose={() => setRemovedSnack(null)} /> : null}

          <div className="pp-strip">
            <div className="pp-strip-main">
              <MaBizCard person={person} />
              <div className="pp-info">
                <small>Info</small>
                <p>{s.notiz || (employee ? `${person.role} in ${person.abteilung || "Makler Winter"}${anstellungOf(person).standort ? `, Büro ${anstellungOf(person).standort}` : ""}.` : `${person.typ} bei Makler Winter.`)}</p>
              </div>
            </div>

            {!employee && level === "beschaeftigung" ? (
              <div className="mm-overview mm-convert ma-convert">
                <header>
                  <Icon src={a.cooperation} size={22} />
                  Beschäftigungsdaten Übersicht
                </header>
                <Halo />
                <strong>
                  Bewerber zu Mitarbeiter
                  <br />
                  umwandeln
                </strong>
                <p>Als Mitarbeiter stehen weitere Funktionen und Möglichkeiten zur Verfügung.</p>
                <button type="button" className="btn-secondary mm-start" onClick={() => setConverting(true)}>
                  Umwandlung starten
                </button>
              </div>
            ) : plausi.length ? (
            <div className="pp-plausi">
              <header>
                <Icon src={a.plausiCheck} size={22} />
                Plausibilitäts Check
              </header>
              <ul>
                {plausi.map((entry) => (
                  <li key={entry.label}>
                    {/* Every entry opens its own workflow tab on that area. */}
                    <button type="button" className="pp-plausi-link" onClick={() => onEdit(entry.target)} aria-label={`${entry.label} im Workflow öffnen`}>
                      <span className="pp-plausi-icon">
                        <Icon src={entry.icon} size={18} />
                      </span>
                      <span className="pp-plausi-copy">
                        <strong>{entry.label}</strong>
                        <small>{entry.done ? "Abgeschlossen" : "Offen"}</small>
                      </span>
                      <Icon src={entry.done ? a.checkGreen : a.onhold} size={18} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            ) : null}
          </div>
          {koopCreate ? (
            <KooperationCreate
              name={person.name}
              gueltig={contractCards.length > 0 && !ehemalig}
              aufloesung={aufl}
              onClose={() => setKoopCreate(false)}
              onNeu={() => {
                setKoopCreate(false);
                onEditTarget("dienstverhaeltnis");
              }}
              onAufloesen={() => {
                setKoopCreate(false);
                onEditTarget("aufloesung");
              }}
            />
          ) : null}
          {kompEdit ? <KompetenzenEditor name={person.name} bio={bio} fallback={fallbackBio} kompetenzen={kompetenzen} onClose={() => setKompEdit(false)} /> : null}
          {w1Edit ? <Wino1Editor name={person.name} card={w1Edit} data={wino1Of(w1Input)} onClose={() => setW1Edit(null)} /> : null}
          {converting ? (
            <ConvertDialog
              person={person}
              onCancel={() => setConverting(false)}
              onConfirm={(eintritt, probezeit) => {
                // The new Mitarbeiter lands on the Profil's Stammdaten page (Beschäftigungsdaten still to fill).
                convertToMitarbeiter(person, "");
                // Eintrittsdatum and Probezeit from the dialog go into the Anstellung / Beschäftigungsdaten.
                const [tag, monat, jahr] = eintritt.split(".");
                person.anstellung = { ...anstellungOf(person), eintrittTag: tag, eintrittMonat: monat, eintrittJahr: jahr };
                saveBeschaeftigung(person, { ...beschaeftigungOf(person, person.anstellung), eintritt, vorrueckungsstichtag: eintritt, probezeit });
                setConverting(false);
                rerender((v) => v + 1);
                go("stammdaten");
                window.scrollTo({ top: 0 });
              }}
            />
          ) : null}

          {sections.length === 0 ? (
            // Bewerber: Inventar and Kooperation start once the person is a Mitarbeiter.
            <section className="pp-section">
              <div className="pp-cards center">
                <article className="pp-card empty">
                  <div className="pp-empty-art">
                    <span className="plate p3" />
                    <span className="plate p2" />
                    <span className="plate p1" />
                    <span className="orb">
                      <EmptyGlyph src={group.icon} />
                    </span>
                  </div>
                  {employee ? (
                    <>
                      <strong>Noch keine Daten unter {group.label}</strong>
                      <p>{placeholder ? `${group.label}: hier gibt es vorerst noch keine Einträge.` : `${group.label} gibt es ab dem Partnertyp Mitarbeiter (Systemdaten).`}</p>
                    </>
                  ) : (
                    // Bewerber (Wino - Concepts 21973:680205): "<Level> nicht verfügbar" + link to the Umwandlung.
                    <>
                      <strong>{group.label} nicht verfügbar</strong>
                      <p>
                        Beschäftigungsdaten gibt es nur für Mitarbeiter.
                        <br />
                        <button type="button" className="pp-empty-link" onClick={() => setConverting(true)}>
                          Wandle diese Person zuerst in einen Mitarbeiter um.
                        </button>
                      </p>
                    </>
                  )}
                </article>
              </div>
            </section>
          ) : null}

          {sections.map((area) => {
            const isEmpty = area.cards.every((card) => card.empty);
            const target = (area.edit ?? area.id) as EditTarget;
            return (
              <section className="pp-section" id={`ma-area-${area.id}`} key={area.id}>
                <header className="pp-section-head">
                  <span className="pp-section-title">
                    {/* One line width for every section icon (sources differ in viewBox and stroke). */}
                    <ThinIcon src={area.icon} size={32} stroke={1.5} glyph={24} />
                    {area.label}
                  </span>
                  {area.readonly || locked(area.id) ? (
                    area.id === "wino1" ? <span className="ma-source-chip">Quelle: Wino 1</span> : null
                  ) : (
                    <button type="button" className="btn-primary pp-edit" onClick={() => onEdit(target)}>
                      Editieren
                    </button>
                  )}
                </header>
                {area.id === "wino1" ? (
                  // Beschäftigungsdaten (Wino 1): the blocks of the former software in the new look
                  // (Allgemeine Daten, Bankverbindung, Fahrzeuge, Kontaktdaten, Token und Schlüssel, …).
                  <>
                    {employee ? (
                      <Wino1Blocks
                        input={{
                          name: person.name,
                          personalnummer: wino1Of(w1Input).personalnummer.nummer,
                          firmaMail: contactOf(person).mail,
                          firmaPhone: contactOf(person).phone,
                          legacy: wino1Of(w1Input),
                          eintritt: w1Input.eintritt,
                        }}
                      />
                    ) : null}
                  </>
                ) : area.id === "organigramm" && employee && noAbteilung ? (
                  // Not in any Abteilung yet: Offen notice + empty card whose link opens the Organigramm workflow.
                  <div className="ma-org-missing">
                    <Notice tone="pending" title="Noch keiner Abteilung zugeordnet">
                      {person.name} erscheint erst im Organigramm, wenn eine Abteilung mit Rolle und Zeitraum gesetzt ist.
                    </Notice>
                    <div className="pp-cards center">
                      <DataCard
                        card={{
                          id: "ma-org-leer",
                          empty: locked("organigramm")
                            ? { icon: a.mOvGroup, title: "Noch keine Abteilung", lead: "", link: "" }
                            : { icon: a.mOvGroup, title: "Noch keine Abteilung", lead: "Du kannst", link: "eine Abteilung hier zuordnen" },
                        } as Card}
                        onAdd={locked("organigramm") ? undefined : () => onEdit("organigramm")}
                      />
                    </div>
                  </div>
                ) : area.id === "organigramm" && employee ? (
                  // The settings Organigramm (small cards), only the groups this person is in (their card marked).
                  <OrganigrammFor person={person.name} mine />
                ) : (
                <div className={isEmpty ? "pp-cards center" : "pp-cards"}>
                  {area.cards.map((card, i) => (
                    <div id={card.id} key={card.id} className="ma-card-anchor">
                      <DataCard
                        card={card}
                        onEdit={
                          area.id === "wino1" && employee && !card.empty
                            ? () => setW1Edit(card.id.replace(/^w1-/, "") as W1CardId)
                            : card.empty || area.readonly || locked(area.id)
                              ? undefined
                              : () => onEdit(area.edits?.[i] ?? target)
                        }
                        onAdd={area.readonly || locked(area.id) ? undefined : () => onEdit(target)}
                      />
                    </div>
                  ))}
                </div>
                )}
              </section>
            );
          })}
        </main>
      </ShelfBody>
    </ProfileShelfProvider>
  );
}

/** Profil levels shown as an empty state for now (Dave, Dec 2026). */
const EMPTY_LEVELS: ProfilLevel[] = ["beschaeftigung", "inventar", "berechtigungen"];

/** Bewerber → Mitarbeiter: the person moves from the Bewerber group into the chosen Abteilung. */
export function convertToMitarbeiter(person: TeamMember, abteilung: string) {
  for (const dept of ABTEILUNGEN) dept.people = dept.people.filter((name) => name !== person.name);
  deptFor(abteilung)?.people.push(person.name);
  person.typ = "Mitarbeiter";
  person.abteilung = abteilung;
  person.role = person.anstellung?.position || "Mitarbeiter/in";
  if (person.stamm) person.stamm = { ...person.stamm, personentyp: "Mitarbeiter" };
  notifyTeamChange();
}

const MA_FEATURES = ["Beschäftigungsdaten", "Inventar, Schlüssel & Badges, Benefits", "Wino Zugang", "Dienstvertrag", "und mehr"];

/** The confirm dialog of the Umwandlung (same as "Umwandlung zu Interessenten" in the Maklermandat). */
/**
 * Umwandlung: Bewerber zu Mitarbeiter (Wino - Concepts 21760:103411), the Mitarbeiter version of "Umwandlung zu
 * Interessenten": the compact dark card with Bewerber → Mitarbeiter, what the person gets, Abbrechen / Bestätigen.
 * The Abteilung is set right after, in the Beschäftigungsdaten of the Stammdaten Workflow.
 */
const PROBEZEIT_OPTIONEN = ["1 Monat (§ 19 AngG)", "2 Wochen", "Keine Probezeit", "Eigenes Datum"];
const PROBEZEIT_WERT: Record<string, string> = { "1 Monat (§ 19 AngG)": "1 Monat", "2 Wochen": "2 Wochen", "Keine Probezeit": "Keine" };
const validDate = (d: string, m: string, y: string) =>
  /^\d{1,2}$/.test(d) && /^\d{1,2}$/.test(m) && /^\d{4}$/.test(y) && +d >= 1 && +d <= 31 && +m >= 1 && +m <= 12;
const dmyOf = (d: string, m: string, y: string) => `${d.padStart(2, "0")}.${m.padStart(2, "0")}.${y}`;

function ConvertDialog({ person, onCancel, onConfirm }: { person: TeamMember; onCancel: () => void; onConfirm: (eintritt: string, probezeit: string) => void }) {
  const s = stammOf(person);
  // Start date and Probezeit (predefined or own end date).
  const [start, setStart] = useState({ d: "", m: "", y: "" });
  const [probe, setProbe] = useState(PROBEZEIT_OPTIONEN[0]);
  const [probeBis, setProbeBis] = useState({ d: "", m: "", y: "" });
  const [tried, setTried] = useState(false);
  const startOk = validDate(start.d, start.m, start.y);
  const own = probe === "Eigenes Datum";
  const probeOk = !own || validDate(probeBis.d, probeBis.m, probeBis.y);
  const confirm = () => {
    if (!startOk || !probeOk) return setTried(true);
    onConfirm(dmyOf(start.d, start.m, start.y), own ? `bis ${dmyOf(probeBis.d, probeBis.m, probeBis.y)}` : PROBEZEIT_WERT[probe]);
  };
  const name = [s.vorname, s.nachname].filter(Boolean).join(" ") || person.name;
  // Only what was entered: Telefon / Mail Privat (Bewerber have no Firma contacts).
  const contacts = [
    { caption: "Telefon Privat", value: s.phones.find((c) => filled(c.value))?.value, icon: a.phone },
    { caption: "Mail Privat", value: s.mails.find((c) => filled(c.value))?.value, icon: a.mail },
  ].filter((contact): contact is { caption: string; value: string; icon: string } => Boolean(contact.value));
  return (
    <div className="umw-modal" role="dialog" aria-label="Umwandlung: Bewerber zu Mitarbeiter">
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onCancel} />
      <div className="umw-body">
        <header className="review-titlebar">
          <span className="review-titlebar-label">Umwandlung: Bewerber zu Mitarbeiter</span>
          <button type="button" className="review-titlebar-close" aria-label="Schließen" onClick={onCancel}>
            <Icon src={a.iconCloseDark} size={12} />
          </button>
        </header>
        <div className="umw-content">
          <Halo size={96} icon={40} />
          <h2 className="ma-umw-title">
            <span>Umwandlung:</span>
            <strong>Bewerber zu Mitarbeiter</strong>
          </h2>
          <div className="umw-panel ma-umw-panel">
            <span className="pp-card-shape" aria-hidden="true" />
            {/* Figma 21760:103433: photo, Bewerber → Mitarbeiter, name, birth date, then Telefon / Mail Privat as entered. */}
            <div className="ma-bizcard ma-umw-card">
              <img className="ma-bizcard-bg" src={a.maCardBg} alt="" />
              <img className="ma-bizcard-deco" src={a.maCardDeco} alt="" />
              <img className="ma-bizcard-w" src={a.maCardW} alt="" />
              <span className="ma-umw-id">ID: {String(1000 + (hash(person.name) % 9000))}</span>
              <div className="ma-umw-head">
                <span className={person.photo ? "ma-bizcard-photo" : "ma-bizcard-photo none"}>
                  {person.photo ? <img src={person.photo} alt="" /> : <img src={a.bewerberAvatar} alt="" />}
                </span>
                <span className="ma-umw-copy">
                  <span className="ma-umw-chips">
                    <span className="chip einfach faded">{person.typ ?? "Bewerber"}</span>
                    <Icon src={a.arrowRight} size={17} className="ma-umw-arrow" />
                    <span className="chip kunde">Mitarbeiter</span>
                  </span>
                  <strong>{name}</strong>
                  {filled(s.geburt) ? <span>{s.geburt}</span> : null}
                </span>
              </div>
              {contacts.length ? (
                <div className="ma-bizcard-contacts ma-umw-contacts">
                  {contacts.map((contact) => (
                    <div className="ma-bizcard-contact" key={contact.caption}>
                      <span className="ma-bizcard-icon">
                        <img src={a.maCardCircle} alt="" />
                        <Icon src={contact.icon} size={18} />
                      </span>
                      <span>
                        <small>{contact.caption}</small>
                        <strong>{contact.value}</strong>
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
            <p>Als Mitarbeiter bekommt diese Person Zugang zu weiteren Funktionen:</p>
            <ul className="umw-features">
              {MA_FEATURES.map((feature) => (
                <li key={feature}>
                  <Icon src={a.tick} size={14} />
                  {feature}
                </li>
              ))}
            </ul>
          </div>
          <div className="umw-fields">
            <Field label="Eintrittsdatum (Start)" required>
              <DateField day={start.d} month={start.m} year={start.y} onDay={(d) => setStart({ ...start, d })} onMonth={(m) => setStart({ ...start, m })} onYear={(y) => setStart({ ...start, y })} />
            </Field>
            {tried && !startOk ? <span className="off-error">Bitte ein gültiges Eintrittsdatum angeben.</span> : null}
            <Field label="Probezeit Dauer">
              <Select value={probe} onChange={setProbe} options={PROBEZEIT_OPTIONEN} />
            </Field>
            {own ? (
              <Field label="Probezeit bis" required>
                <DateField day={probeBis.d} month={probeBis.m} year={probeBis.y} onDay={(d) => setProbeBis({ ...probeBis, d })} onMonth={(m) => setProbeBis({ ...probeBis, m })} onYear={(y) => setProbeBis({ ...probeBis, y })} />
              </Field>
            ) : null}
            {tried && !probeOk ? <span className="off-error">Bitte ein gültiges Datum für das Ende der Probezeit angeben.</span> : null}
          </div>
        </div>
        <footer className="umw-foot">
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Abbrechen
          </button>
          <button type="button" className="btn-primary" onClick={confirm}>
            Umwandlung bestätigen
          </button>
        </footer>
      </div>
    </div>
  );
}

/**
 * Mitarbeiter entfernen (Profil header ⋮): built like the Umwandlung dialog. Offboarding-Datum (last day), Art der
 * Auflösung, and the HRM checklist: every ticked item becomes a To-Do of the "Offboarding" workflow.
 */
function OffboardDialog({ person, onCancel, onConfirm }: { person: TeamMember; onCancel: () => void; onConfirm: (ende: string, art: AufloesungArt, checks: string[]) => void }) {
  const s = stammOf(person);
  const name = [s.vorname, s.nachname].filter(Boolean).join(" ") || person.name;
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const [art, setArt] = useState<AufloesungArt>("Einvernehmliche Auflösung");
  const [checks, setChecks] = useState<string[]>(OFFBOARDING_CHECKS.map((c) => c.id));
  const [tried, setTried] = useState(false);
  const ende = `${day.padStart(2, "0")}.${month.padStart(2, "0")}.${year}`;
  const valid = /^\d{1,2}$/.test(day) && /^\d{1,2}$/.test(month) && /^\d{4}$/.test(year) && !Number.isNaN(new Date(`${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}T12:00:00`).getTime());
  const toggle = (id: string) => setChecks((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  return (
    <div className="umw-modal" role="dialog" aria-label="Mitarbeiter entfernen">
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onCancel} />
      <div className="umw-body off-body">
        <header className="review-titlebar">
          <span className="review-titlebar-label">Mitarbeiter entfernen</span>
          <button type="button" className="review-titlebar-close" aria-label="Schließen" onClick={onCancel}>
            <Icon src={a.iconCloseDark} size={12} />
          </button>
        </header>
        <div className="umw-content">
          <Halo size={96} icon={40} />
          <h2 className="ma-umw-title">
            <span>Offboarding:</span>
            <strong>{name}</strong>
          </h2>
          <div className="umw-panel ma-umw-panel">
            <span className="pp-card-shape" aria-hidden="true" />
            <div className="ma-bizcard ma-umw-card">
              <img className="ma-bizcard-bg" src={a.maCardBg} alt="" />
              <img className="ma-bizcard-deco" src={a.maCardDeco} alt="" />
              <img className="ma-bizcard-w" src={a.maCardW} alt="" />
              <div className="ma-umw-head">
                <span className={person.photo ? "ma-bizcard-photo" : "ma-bizcard-photo none"}>
                  {person.photo ? <img src={person.photo} alt="" /> : <img src={a.bewerberAvatar} alt="" />}
                </span>
                <span className="ma-umw-copy">
                  <span className="ma-umw-chips">
                    <span className="chip kunde">Mitarbeiter</span>
                    <Icon src={a.arrowRight} size={17} className="ma-umw-arrow" />
                    <span className="chip ending">
                      Mitarbeiter{valid ? <em className="chip-until"> bis {ende}</em> : " ehemalig"}
                    </span>
                  </span>
                  <strong>{name}</strong>
                  <span>{person.role}{person.abteilung ? ` · ${person.abteilung}` : ""}</span>
                </span>
              </div>
            </div>
            <div className="off-fields">
              <Field label="Offboarding-Datum (letzter Arbeitstag)" required>
                <DateField day={day} month={month} year={year} onDay={setDay} onMonth={setMonth} onYear={setYear} />
              </Field>
              {tried && !valid ? <span className="off-error">Bitte ein gültiges Datum angeben (TT MM JJJJ).</span> : null}
              <Field label="Art der Auflösung">
                <Select value={art} onChange={(v) => setArt(v as AufloesungArt)} options={[...AUFLOESUNG_ARTEN]} />
              </Field>
            </div>
            <p>Checkliste für HRM – jeder Punkt wird als To-Do im Workflow „Offboarding: {name}“ angelegt:</p>
            <ul className="off-checks">
              {OFFBOARDING_CHECKS.map((c) => (
                <li key={c.id}>
                  <label>
                    <input type="checkbox" checked={checks.includes(c.id)} onChange={() => toggle(c.id)} />
                    <span>
                      <strong>{c.title}</strong>
                      <small>
                        {c.detail} · {c.days === 0 ? "am Offboarding-Tag" : c.days < 0 ? `${-c.days} Tage davor` : `${c.days} Tage danach`}
                      </small>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <p className="off-note">Bis zum Offboarding-Datum bleibt die Person Mitarbeiter, danach „Mitarbeiter ehemalig“. Die Organigramm-Zuordnungen enden an diesem Tag.</p>
          </div>
        </div>
        <footer className="umw-foot">
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Abbrechen
          </button>
          <button type="button" className="btn-primary" onClick={() => (valid ? onConfirm(ende, art, checks) : setTried(true))}>
            Prozess starten...
          </button>
        </footer>
      </div>
    </div>
  );
}

/** Where a just-created person's tab opens (Profil, or straight into the Stammdaten Workflow). Read once. */
const nextViews = new Map<string, { page: "Profil" | "Dashboard"; edit?: EditTarget }>();
export function setNextView(slug: string, view: { page: "Profil" | "Dashboard"; edit?: EditTarget }) {
  nextViews.set(slug, view);
}
export function takeNextView(slug: string) {
  const view = nextViews.get(slug);
  nextViews.delete(slug);
  return view;
}

const WORKFLOW_STEPS: { id: AreaId; label: string; icon: string }[] = [
  { id: "personendaten", label: "Allgemeine\nPartnerdaten", icon: a.navPerson },
  { id: "kontakte", label: "Kontakte", icon: a.contacts },
  { id: "adressen", label: "Adressen", icon: a.house },
  { id: "bank", label: "Bankverbindung", icon: a.bank },
  { id: "systemdaten", label: "Systemdaten", icon: a.systemRing },
];

/** "+" pill of an empty area (Figma: "+ Bankverb."). */
const PLUS: Partial<Record<AreaId, string>> = { kontakte: "+ Kontakt", adressen: "+ Adresse", bank: "+ Bankverb." };

type WorkDraft = { stamm: MaStamm; anstellung: Anstellung; abteilung: string; typ: MitarbeiterTyp; photo: string };

/** Puts a saved draft onto the person (and moves them between Abteilung / Bewerber group when that changed). */
function applyDraft(person: TeamMember, draft: WorkDraft) {
  person.stamm = draft.stamm;
  person.photo = draft.photo;
  const name = [draft.stamm.vorname, draft.stamm.nachname].filter(Boolean).join(" ");
  const nowEmployee = draft.typ === "Mitarbeiter";
  const wasEmployee = (person.typ ?? "Mitarbeiter") === "Mitarbeiter";
  // Only a Partnertyp change (Bewerber ↔ Mitarbeiter) or a picked Abteilung moves the person between groups; an
  // ehemaliger Mitarbeiter stays in "Ehemalige Mitarbeiter", a plain Stammdaten edit leaves "Ohne Abteilung" alone.
  const move = !isEhemalig(person) && (nowEmployee !== wasEmployee || (nowEmployee && draft.abteilung !== (person.abteilung ?? "")));
  if (move) for (const dept of ABTEILUNGEN) dept.people = dept.people.filter((p) => p !== person.name);
  if (nowEmployee) {
    person.anstellung = draft.anstellung;
    if (move) {
      person.abteilung = draft.abteilung;
      deptFor(draft.abteilung)?.people.push(person.name);
    }
    if (!wasEmployee) person.role = draft.anstellung.position || "Mitarbeiter/in";
  } else if (move) {
    person.abteilung = "";
    ABTEILUNGEN.find((d) => d.bewerber)?.people.push(person.name);
  }
  person.typ = draft.typ;
  notifyTeamChange();
  // The tab and lists keep the person's id (their name as created); the Stammdaten carry any spelling change.
  void name;
}

/**
 * Profil → Editieren (Wino - Concepts 21745:72464): the partner Stammdaten workflow for one person. Wave steps per
 * area, the business card on top, the form on the left and "Aktuell in Wino" on the right. Speichern writes the
 * Stammdaten; Abbrechen leaves them as they were.
 */
export function MitarbeiterStammdatenWorkflow({
  person,
  area,
  onArea,
  onClose,
  own = false,
}: {
  person: TeamMember;
  area: AreaId;
  onArea: (area: AreaId) => void;
  onClose: () => void;
  /** Mein Bereich → Profil: without the Systemdaten step. */
  own?: boolean;
}) {
  const steps = own ? WORKFLOW_STEPS.filter((step) => step.id !== "systemdaten") : WORKFLOW_STEPS;
  const [draft, setDraft] = useState<WorkDraft>(() => ({
    stamm: structuredClone(stammOf(person)),
    anstellung: { ...anstellungOf(person) },
    abteilung: person.abteilung ?? "",
    typ: person.typ ?? "Mitarbeiter",
    photo: person.photo,
  }));
  const [saved, setSaved] = useState<string | null>(null);
  // Systemdaten: Kostenstelle, Kostenträger, Homeoffice (Mitarbeiter only; stored with the Wino 1 record).
  const employeeNow = isEmployee(person);
  const [w1sys, setW1sys] = useState<W1System | null>(() => (employeeNow ? { ...wino1BlocksOf(w1BlocksInputOf(person)).system } : null));
  const patchW1 = (partial: Partial<W1System>) => setW1sys((x) => (x ? { ...x, ...partial } : x));
  const s = draft.stamm;
  const patch = (partial: Partial<MaStamm>) => setDraft((d) => ({ ...d, stamm: { ...d.stamm, ...partial } }));
  const [bankFiles, setBankFiles] = useState<BankForm["files"]>([]);
  const patchA = (partial: Partial<Anstellung>) => setDraft((d) => ({ ...d, anstellung: { ...d.anstellung, ...partial } }));
  const [gebTag = "", gebMonat = "", gebJahr = ""] = s.geburt.split(".");
  const setGeb = (t: string, m: string, y: string) => patch({ geburt: [t, m, y].join(".") });
  const current = areasOf(person).find((entry) => entry.id === area);
  const isEmptyArea = Boolean(current?.cards.length) && Boolean(current?.cards.every((card) => card.empty));
  const bank = s.bank ?? { inhaber: [s.vorname, s.nachname].filter(Boolean).join(" "), iban: "", bic: "", institut: "" };
  const [snack, setSnack] = useState<{ id: number; message: string } | null>(null);
  // As in the partner Stammdaten Workflow: Speichern stays in the workflow, shows a snackbar and the
  // "Aktuell in Wino" cards on the right show the saved data right away.
  const save = (publish: boolean) => {
    applyDraft(person, draft);
    if (w1sys) saveWino1Blocks(person.name, { system: w1sys });
    if (publish) {
      setSaved(null);
      setSnack({ id: Date.now(), message: "Änderungen gespeichert." });
    } else setSaved("Entwurf gespeichert.");
  };

  return (
    <div className="content-shell ma-wf">
      <WaveStepper active={area} className="sw-stepper">
        {(overflow) =>
          steps.map((step, index) => (
            <button key={step.id} type="button" className={`step${area === step.id ? " active" : ""}`} onClick={() => onArea(step.id)}>
              <span className={`step-num${area === step.id ? " active" : ""}`}>
                <img src={area === step.id ? a.stepActive : a.stepDone} alt="" />
                <span className="sw-step-icon">
                  <Icon src={step.icon} size={16} />
                </span>
              </span>
              {overflow && index === steps.length - 1 ? <StepFade /> : null}
              <span className="step-label">
                {step.label.split("\n").map((line) => (
                  <span key={line} style={{ display: "block" }}>
                    {line}
                  </span>
                ))}
              </span>
            </button>
          ))
        }
      </WaveStepper>

      <div className="sw-body">
        <div className="sw-strip">
          <MaBizCard person={{ ...person, photo: draft.photo, typ: draft.typ }} stamm={s} />
          <button type="button" className="sw-version">
            <Icon src={a.history} size={16} />
            Version 1
          </button>
        </div>

        <main className="sw-main">
          <div className="sw-forms">
            <form className="sw-form pa-card" onSubmit={(event) => event.preventDefault()}>
              {area === "personendaten" ? (
                <>
                  <h2>Allgemeine Partnerdaten</h2>
                  <Field label="Titel vor">
                    <Select value={s.titelVor} onChange={(v) => patch({ titelVor: v })} options={["Mag.", "Dr.", "Ing."]} />
                  </Field>
                  <Field label="Vorname">
                    <Text value={s.vorname} onChange={(v) => patch({ vorname: v })} />
                  </Field>
                  <Field label="Nachname">
                    <Text value={s.nachname} onChange={(v) => patch({ nachname: v })} />
                  </Field>
                  <Field label="Titel nach">
                    <Select value={s.titelNach} onChange={(v) => patch({ titelNach: v })} options={["BA", "MA", "MSc"]} />
                  </Field>
                  <Field label="Rufname">
                    <Text value={s.rufname} onChange={(v) => patch({ rufname: v })} />
                  </Field>
                  <Field label="Geschlecht">
                    <Select value={s.geschlecht} onChange={(v) => patch({ geschlecht: v })} options={["Weiblich", "Männlich", "Divers"]} />
                  </Field>
                  <Field label="Geburtsdatum">
                    <DateField prefix="Am" day={gebTag} month={gebMonat} year={gebJahr} onDay={(v) => setGeb(v, gebMonat, gebJahr)} onMonth={(v) => setGeb(gebTag, v, gebJahr)} onYear={(v) => setGeb(gebTag, gebMonat, v)} />
                  </Field>
                  <Field label="Nationalität">
                    <Select value={s.nationalitaet} onChange={(v) => patch({ nationalitaet: v })} options={["Österreich", "Deutschland", "Schweiz", "Andere"]} />
                  </Field>
                  <Field label="Sozialversicherungsnummer">
                    <Text value={s.svNummer} onChange={(v) => patch({ svNummer: v })} />
                  </Field>
                  <Field label="Allgemeine Notiz zum Partner">
                    <textarea className="textarea" value={s.notiz} onChange={(event) => patch({ notiz: event.target.value })} />
                  </Field>
                  {/* Profilfoto: Mitarbeiter only (the partner Stammdaten have none). */}
                  <PhotoUpload photo={draft.photo} onPhoto={(photo) => setDraft((d) => ({ ...d, photo }))} />
                  <div className="sw-group">
                    <h3>Dokumente hochladen</h3>
                    <Drop
                      documents
                      files={s.dokumente ?? []}
                      onFiles={(dokumente) => patch({ dokumente })}
                      context={{ source: "partner.stammdaten.anhang", entityType: null, entityId: null, slot: "dokument", knownMetadata: {} }}
                    />
                  </div>
                </>
              ) : area === "kontakte" ? (
                <>
                  {/* Wino - Concepts 21745:72955: the partner contact form for the person's own card. */}
                  <ContactFields
                    own={{ photo: draft.photo }}
                    form={{
                      kind: "person",
                      partner: [s.vorname, s.nachname].filter(Boolean).join(" ") || person.name,
                      bezeichnung: `Kontaktdaten von ${s.vorname || person.name}`,
                      notiz: s.contactNotiz,
                      phones: s.phones,
                      mails: s.mails,
                      websites: s.websites,
                    }}
                    onChange={(form) => patch({ contactNotiz: form.notiz, phones: form.phones, mails: form.mails, websites: form.websites })}
                  />
                </>
              ) : area === "adressen" ? (
                <>
                  <h2>Adressdaten</h2>
                  <Field label="Adressart">
                    <Select value={s.addressTyp} onChange={(v) => patch({ addressTyp: v })} options={["Hauptwohnsitz", "Nebenwohnsitz", "Postadresse"]} />
                  </Field>
                  <Field label="Strasse">
                    <Text value={s.strasse} onChange={(v) => patch({ strasse: v })} />
                  </Field>
                  <Field label="Nummer">
                    <Text value={s.nummer} onChange={(v) => patch({ nummer: v })} />
                  </Field>
                  <Field label="Adresszusatz">
                    <Text value={s.zusatz} onChange={(v) => patch({ zusatz: v })} />
                  </Field>
                  <Field label="PLZ">
                    <Text value={s.plz} onChange={(v) => patch({ plz: v })} />
                  </Field>
                  <Field label="Ort">
                    <Text value={s.ort} onChange={(v) => patch({ ort: v })} />
                  </Field>
                  <Field label="Land">
                    <Select value={s.land} onChange={(v) => patch({ land: v })} options={["Österreich", "Deutschland", "Schweiz"]} />
                  </Field>
                  <Field label="Notiz zur Adresse">
                    <textarea className="textarea" value={s.addressNotiz} onChange={(event) => patch({ addressNotiz: event.target.value })} />
                  </Field>
                </>
              ) : area === "bank" ? (
                // Figma 21755:28744: the partner "Konto Details" form (Person auswählen, IBAN, BIC, Kreditinstitut,
                // Notiz, Dokumente hochladen); the person is the Kontoinhaber.
                <BankFields
                  form={{ person: bank.inhaber, iban: bank.iban, bic: bank.bic, institut: bank.institut, notiz: bank.notiz ?? "", files: bankFiles }}
                  onChange={(form: BankForm) => {
                    setBankFiles(form.files);
                    patch({ bank: { inhaber: form.person || person.name, iban: form.iban, bic: form.bic, institut: form.institut, notiz: form.notiz } });
                  }}
                  partnerId={slugOf(person.name)}
                  holder={person.name}
                  people={[]}
                  lookup={() => null}
                  onOpenOwner={() => undefined}
                />
              ) : area === "beschaeftigung" ? (
                <>
                  <h2>Beschäftigungsdaten</h2>
                  {draft.typ !== "Mitarbeiter" ? (
                    <p className="ma-wf-hint">Beschäftigungsdaten gibt es ab dem Partnertyp Mitarbeiter (Systemdaten).</p>
                  ) : null}
                  <fieldset className="sw-fieldset" disabled={draft.typ !== "Mitarbeiter"}>
                    <Field label="Abteilung">
                      <Select value={draft.abteilung} onChange={(v) => setDraft((d) => ({ ...d, abteilung: v }))} options={abteilungNamen()} />
                    </Field>
                    <Field label="Position">
                      <Select
                        value={draft.anstellung.position}
                        onChange={(v) => patchA({ position: v })}
                        options={POSITIONEN.includes(draft.anstellung.position) || !draft.anstellung.position ? POSITIONEN : [draft.anstellung.position, ...POSITIONEN]}
                      />
                    </Field>
                    <Field label="Vorgesetzte/r">
                      <Select value={draft.anstellung.vorgesetzt} onChange={(v) => patchA({ vorgesetzt: v })} options={TEAM.filter((m) => isEmployee(m) && m.name !== person.name).map((m) => m.name)} />
                    </Field>
                    <Field label="Eintrittsdatum">
                      <DateField
                        prefix="Am"
                        day={draft.anstellung.eintrittTag}
                        month={draft.anstellung.eintrittMonat}
                        year={draft.anstellung.eintrittJahr}
                        onDay={(v) => patchA({ eintrittTag: v })}
                        onMonth={(v) => patchA({ eintrittMonat: v })}
                        onYear={(v) => patchA({ eintrittJahr: v })}
                      />
                    </Field>
                    <Field label="Beschäftigungsausmaß">
                      <Select value={draft.anstellung.ausmass} onChange={(v) => patchA({ ausmass: v, wochenstunden: v === "Vollzeit" || v === "Lehrling" ? "38,5" : v === "Karenz" ? "0" : "20" })} options={["Vollzeit", "Teilzeit", "Geringfügig", "Lehrling", "Karenz"]} />
                    </Field>
                    <Field label="Wochenstunden">
                      <Text value={draft.anstellung.wochenstunden} onChange={(v) => patchA({ wochenstunden: v })} />
                    </Field>
                    <Field label="Standort">
                      <Select value={draft.anstellung.standort} onChange={(v) => patchA({ standort: v })} options={["Schladming", "Kapfenberg", "Homeoffice"]} />
                    </Field>
                    <Field label="Urlaubsanspruch (Tage/Jahr)">
                      <Text value={draft.anstellung.urlaub} onChange={(v) => patchA({ urlaub: v })} />
                    </Field>
                  </fieldset>
                </>
              ) : (
                <>
                  <h2>Systemdaten</h2>
                  <Field label="Mandant">
                    <Select value={s.mandant} onChange={(v) => patch({ mandant: v })} options={["Makler Winter", "Brombauer & Partner"]} />
                  </Field>
                  <Field label="Partnertyp">
                    <Select
                      value={draft.typ}
                      onChange={(v) => setDraft((d) => ({ ...d, typ: v as MitarbeiterTyp, stamm: { ...d.stamm, personentyp: v === "Mitarbeiter" ? "Mitarbeiter" : d.stamm.personentyp } }))}
                      options={["Bewerber Potential", "Bewerber", "Mitarbeiter"]}
                    />
                  </Field>
                  <Field label="Personentyp">
                    <Select value={s.personentyp} onChange={(v) => patch({ personentyp: v })} options={["Privatperson", "Unternehmen (Firmenb.)", "Öffentl. Einrichtung", "Vereine (ZVR-Nr.)", "Mitarbeiter"]} />
                  </Field>
                  <Field label="HRM Zuständigkeit">
                    <Select value={s.hrm} onChange={(v) => patch({ hrm: v })} options={HRM_NAMES().length ? HRM_NAMES() : ["Julia Heigl"]} />
                  </Field>
                  {w1sys ? (
                    <>
                      <Field label="Kostenstelle">
                        <Text value={w1sys.kostenstelle} onChange={(v) => patchW1({ kostenstelle: v })} />
                      </Field>
                      <Field label="Kostenträger">
                        <Text value={w1sys.kostentraeger} onChange={(v) => patchW1({ kostentraeger: v })} />
                      </Field>
                      <Field label="Homeoffice">
                        <Select value={w1sys.homeoffice ? "Ja" : "Nein"} onChange={(v) => patchW1({ homeoffice: v === "Ja" })} options={["Ja", "Nein"]} />
                      </Field>
                    </>
                  ) : null}
                </>
              )}
            </form>
          </div>

          {/* Empty area (Figma 21755:28744, the empty-state pattern): the form is open on the left; the right panel
              only reports that Wino has nothing yet, its link and "+" pill lead into the form. */}
          <aside className={isEmptyArea ? "sw-preview empty" : "sw-preview"}>
            <header className="sw-preview-head">
              <span>
                <Icon src={current?.icon ?? a.stammdaten} size={22} />
                {area === "bank" ? "Bankverbindung" : (current?.label ?? "Stammdaten")}
              </span>
              {isEmptyArea && PLUS[area] ? (
                <button type="button" className="btn-primary sw-plus" onClick={focusForm}>
                  <Icon src={current?.icon ?? a.stammdaten} size={16} className="sw-plus-icon" />
                  {PLUS[area]}
                </button>
              ) : null}
            </header>
            {isEmptyArea ? null : <p className="sw-now">Aktuell in Wino</p>}
            <div className="sw-cards">
              {(current?.cards ?? []).map((card) => (
                <DataCard key={card.id} card={card} full onAdd={focusForm} />
              ))}
            </div>
          </aside>
        </main>
      </div>

      <footer className="footer sw-footer">
        <div className="sw-footer-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Abbrechen
          </button>
          {saved ? <span className="ma-wf-saved">{saved}</span> : null}
          <button type="button" className="btn-secondary" onClick={() => save(false)}>
            Entwurf speichern
          </button>
          <button type="button" className="btn-primary" onClick={() => save(true)}>
            <Icon src={a.save} size={24} />
            Speichern
          </button>
        </div>
      </footer>
      {snack ? <Snackbar key={snack.id} message={snack.message} onClose={() => setSnack(null)} /> : null}
    </div>
  );
}

/** "Profilfoto hochladen" (Figma): drop or pick an image; it becomes the person's photo. */
export function PhotoUpload({ photo, onPhoto }: { photo: string; onPhoto: (photo: string) => void }) {
  const read = (file?: File | null) => {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" && onPhoto(reader.result);
    reader.readAsDataURL(file);
  };
  return (
    <div className="block ma-photo">
      <span className="field-label">Profilfoto hochladen</span>
      {/* Every upload goes through DmsUpload; the picture also lands in the person's DMS (Stammdaten-Anhang). */}
      <DmsUpload
        className="dropzone ma-photo-drop"
        context={{ source: "partner.stammdaten.anhang", entityType: null, entityId: null, slot: "profilfoto", knownMetadata: {} }}
        accept="image/*"
        multiple={false}
        note={false}
        onFiles={(files) => read(files[0])}
      >
        {photo ? <img className="ma-photo-preview" src={photo} alt="Profilfoto" /> : <img src={a.upload} alt="" width={36} height={34} />}
        <span>Dateien hier hinziehen</span>
        <span>oder</span>
        <span className="dropzone-btn">Datei auswählen</span>
      </DmsUpload>
    </div>
  );
}
