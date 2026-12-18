import * as a from "../assets/index";
import {
  EMPTY_COMPANY_GISA,
  EMPTY_COMPANY_ORGANE,
  companyShellFirmenbuch,
  companyWirtschaftCards,
} from "./companyWirtschaft";
import { FILE_PARTNERS, partnerKindText, type FileContact, type FilePartner } from "./partners";

/**
 * The Stammdaten page is a long stack of sections, and every section holds one or
 * two cards of the same shape: a title, then blocks of label/value rows. Only the
 * data differs, so the cards are described here and rendered by PersonPage.
 */

/**
 * A value is either plain text or one of the richer cells the design uses.
 * Line breaks in plain text are kept, which is how the multi-line values render.
 */
export type Value =
  | string
  | { kind: "link"; text: string; icon?: string }
  | { kind: "flag"; text: string }
  | ({ kind: "file"; text: string; type?: "pdf" | "jpg" } & DocMeta)
  | { kind: "entity"; tag: string; name: string; sub: string }
  /** A team member with their photo (e.g. "Ausgegeben von", "Erstellt von"). */
  | { kind: "person"; name: string; photo?: string };

/** `icon` sits in front of the label, `action` adds the note button on the right. */
export type Row = { label: string; value: Value; icon?: string; action?: boolean };

export type Block =
  | { kind: "rows"; caption?: string; rows: Row[] }
  /** `note`: a Bemerkung inside the grey box, under the rows (Wino 1 Beschäftigungsdaten). */
  | { kind: "group"; caption: string; rows: Row[]; note?: { caption: string; text: string } }
  | { kind: "note"; caption: string; text: string }
  /** `chips`: a list as bubbles in the grey box (Über mich & Kompetenzen). */
  | { kind: "chips"; caption: string; items: string[] }
  | { kind: "files"; caption: string; rows: Row[] }
  /** `channel`: a Kanal card (e.g. Office); its head shows the partner the channel belongs to. */
  /** `photo`: show the person's photo instead of the blank avatar; `mitarbeiter`: the open icon opens that Mitarbeiter tab (slug). */
  /** `static`: no open icon. `divider`: the faded stroke above it (several profiles under one caption). `icon`: glyph in the disc (e.g. Lieferant truck). */
  | { kind: "person"; caption?: string; tag?: string; name: string; sub: string; party?: "person" | "company"; channel?: boolean; photo?: string; icon?: string; mitarbeiter?: string; static?: boolean; divider?: boolean }
  | { kind: "badge"; icon: string; caption?: string; text: string; open?: boolean; above?: boolean }
  | { kind: "usage"; icon: string; caption: string; text: string; rows: Row[] };

/** Is this person block the head of a Kanal card (old cards: tag "Kanal"; new: `channel`, showing the partner)? */
export const isChannelBlock = (block?: Block) => block?.kind === "person" && (block.channel === true || block.tag === "Kanal");

/** The partner a Kanal belongs to (the file itself), shown at the top of every Kanal card. */
export type ChannelOwner = { name: string; tag?: string; sub: string; company: boolean };

/** A section with nothing in it yet offers a way to link the data up. */
export type Empty = { icon: string; title: string; lead?: string; link: string };

export type Card = {
  id: string;
  icon?: string;
  title?: string;
  blocks?: Block[];
  /** Cards that overflow are cut off with a fade and a link to the full record. */
  clampTo?: number;
  empty?: Empty;
  /** A card added or edited in the workflow that has not been saved to Wino yet. */
  draft?: boolean;
  /** Last published version of this card, used to show before/after on drafts. */
  previous?: Card;
};

/** Drops draft metadata so two cards can be compared by their visible data. */
export function cardPayload(card: Card): Card {
  const { draft: _draft, previous: _previous, ...rest } = card;
  return rest;
}

/** Last published Wino stand, restoring `previous` on draft cards. */
export function publishedSnapshot(sections: Section[]): Section[] {
  return sections.map((section) => ({
    ...section,
    cards: section.cards
      .filter((card) => Boolean(card.previous) || !card.draft)
      .map((card) => cardPayload(card.previous ?? card)),
  }));
}

/** Visible card data only, so draft flags do not count as a change. */
export function sectionData(sections: Section[]) {
  return sections.map((section) => ({
    id: section.id,
    cards: section.cards.map((card) => cardPayload(card)),
  }));
}

export type Section = {
  id: string;
  icon: string;
  title: string;
  cards: Card[];
};

export type StammdatenAreaId =
  | "personendaten"
  | "wirtschaftsdaten"
  | "kontakte"
  | "adressen"
  | "bankverbindungen"
  | "systemdaten"
  | "verknuepfung"
  | "externe";

export const STAMMDATEN_AREAS: { id: StammdatenAreaId; label: string; icon: string }[] = [
  { id: "personendaten", label: "Allgemeine\nPartnerdaten", icon: a.navPerson },
  { id: "wirtschaftsdaten", label: "Wirtschaftsdaten", icon: a.cube },
  { id: "kontakte", label: "Kontakte", icon: a.contacts },
  { id: "adressen", label: "Adressen", icon: a.house },
  { id: "bankverbindungen", label: "Bankverbindung", icon: a.bank },
  { id: "systemdaten", label: "Systemdaten", icon: a.systemRing },
  { id: "verknuepfung", label: "Verknüpfung", icon: a.verknuepfung },
  { id: "externe", label: "Externe\nQuellen", icon: a.gisa },
];

export const BLANK_AREAS: StammdatenAreaId[] = ["systemdaten", "verknuepfung", "externe"];

export const MULTI_CARD_AREAS: StammdatenAreaId[] = [
  "wirtschaftsdaten",
  "kontakte",
  "adressen",
  "bankverbindungen",
];

export function areaForSection(sectionId: string): StammdatenAreaId {
  if (sectionId === "firmenbuch" || sectionId === "gisa") return "externe";
  if (STAMMDATEN_AREAS.some((area) => area.id === sectionId)) return sectionId as StammdatenAreaId;
  return "personendaten";
}

export function areaTitle(area: StammdatenAreaId) {
  return STAMMDATEN_AREAS.find((entry) => entry.id === area)?.label.replace("\n", " ") ?? area;
}

/** Cards still in Entwurf, used as Workflows & To-Dos sub-items. */
export function stammdatenDraftItems(sections: Section[]) {
  const items: { area: StammdatenAreaId; cardId: string; label: string }[] = [];
  for (const section of sections) {
    const area = areaForSection(section.id);
    for (const card of section.cards) {
      if (!card.draft) continue;
      items.push({
        area,
        cardId: card.id,
        label: card.title?.trim() || areaTitle(area),
      });
    }
  }
  return items;
}

export function sectionIdForArea(area: StammdatenAreaId) {
  return area === "externe" ? "firmenbuch" : area;
}

/** An uploaded document; Ausweis-type documents carry their Typ, validity and issuer. */
export type FileEntry = { label: string; name: string; type?: "pdf" | "jpg" } & DocMeta;
export type DocMeta = { docTyp?: string; von?: string; bis?: string; aussteller?: string };
export const DOC_TYPEN = ["Führerschein", "Reisepass", "Personalausweis", "Heiratsurkunde"];

/** "gültig 01.01.2020 – 01.01.2030 · BH Liezen" for a card, or "" when nothing was entered. */
export function docMetaLine(meta: DocMeta) {
  const has = (value?: string) => Boolean(value && /\d|[A-Za-z]/.test(value.replace(/\./g, "")));
  const range = has(meta.von) || has(meta.bis) ? `gültig ${has(meta.von) ? meta.von : "…"} – ${has(meta.bis) ? meta.bis : "…"}` : "";
  return [range, meta.aussteller?.trim()].filter(Boolean).join(" · ");
}

export type PartnerForm = {
  titelVor: string;
  vorname: string;
  nachname: string;
  titelNach: string;
  rufname: string;
  geschlecht: string;
  geburtTag: string;
  geburtMonat: string;
  geburtJahr: string;
  nationalitaet: string;
  notiz: string;
  files: FileEntry[];
};

export type ContactChannel = { value: string; note: string; extra?: string };

export type ContactKind = "person" | "kanal";

export type ContactForm = {
  kind: ContactKind;
  partner: string;
  bezeichnung: string;
  notiz: string;
  phones: ContactChannel[];
  mails: ContactChannel[];
  websites: ContactChannel[];
};

/** System partners that a Person-contact must pick from. */
export const CONTACT_PARTNERS = [
  "Julia Atkinson",
  "Ashley Johnson",
  "Udo Ladraida",
  "Thomas Atkinson",
  "Dave Vice",
  "Maria Gruber",
  "Anna Berger",
  "Lukas Hofer",
  "Sophie Leitner",
  "Maximilian Steiner",
  "Eva Pichler",
];

export type AddressForm = {
  typ: string;
  strasse: string;
  nummer: string;
  zusatz: string;
  plz: string;
  ort: string;
  land: string;
  notiz: string;
};

export type BankForm = {
  person: string;
  iban: string;
  bic: string;
  institut: string;
  notiz: string;
  files: FileEntry[];
};

export type WirtschaftForm = {
  eigentuemerUnternehmen: string;
  eigentuemerArt: string;
  anteile: string;
  eingetragenTag: string;
  eingetragenMonat: string;
  eingetragenJahr: string;
  vertreterUnternehmen: string;
  funktion: string;
  funktionsbeschreibung: string;
  vertretungsArt: string;
  vertretungsbefugnis: string;
};

export type GewerbeEntry = {
  unternehmen: string;
  funktion: string;
  strasse: string;
  nummer: string;
  zusatz: string;
  plz: string;
  ort: string;
  land: string;
  wortlaut: string;
  gisa: string;
  tag: string;
  monat: string;
  jahr: string;
};

export type VereinEntry = {
  verein: string;
  funktion: string;
  tag: string;
  monat: string;
  jahr: string;
};

const WORTLAUT =
  "Versicherungsvermittlung in der Form Versicherungsmakler und Berater in Versicherungsangelegenheiten";

export const EMPTY_GEWERBE: GewerbeEntry = {
  unternehmen: "",
  funktion: "Gewerberechtlicher Geschäftsführer",
  strasse: "",
  nummer: "",
  zusatz: "",
  plz: "",
  ort: "",
  land: "Österreich",
  wortlaut: "",
  gisa: "",
  tag: "",
  monat: "",
  jahr: "",
};

export const INITIAL_GEWERBE: GewerbeEntry[] = [
  {
    unternehmen: "Lunixo AG",
    funktion: "Gewerberechtlicher Geschäftsführer",
    strasse: "Mondseestrasse",
    nummer: "32",
    zusatz: "-",
    plz: "5310",
    ort: "Mondsee",
    land: "Österreich",
    wortlaut: WORTLAUT,
    gisa: "20203202",
    tag: "03",
    monat: "02",
    jahr: "1993",
  },
  {
    unternehmen: "Lunixo AG",
    funktion: "Gewerberechtlicher Geschäftsführer",
    strasse: "Mondseestrasse",
    nummer: "32",
    zusatz: "-",
    plz: "5310",
    ort: "Mondsee",
    land: "Österreich",
    wortlaut: WORTLAUT,
    gisa: "5125125",
    tag: "03",
    monat: "02",
    jahr: "2014",
  },
  {
    unternehmen: "Lunixo AG",
    funktion: "Gewerberechtlicher Geschäftsführer",
    strasse: "Salzburgerstrasse",
    nummer: "304",
    zusatz: "-",
    plz: "8970",
    ort: "Schladming",
    land: "Österreich",
    wortlaut: WORTLAUT,
    gisa: "6546456",
    tag: "03",
    monat: "02",
    jahr: "2022",
  },
  {
    unternehmen: "Winter Habocha KG",
    funktion: "Gewerberechtlicher Geschäftsführer",
    strasse: "Hauptstrasse",
    nummer: "44",
    zusatz: "-",
    plz: "8940",
    ort: "Unterschwenningen",
    land: "Österreich",
    wortlaut: WORTLAUT,
    gisa: "98984554",
    tag: "03",
    monat: "02",
    jahr: "1993",
  },
];

export const EMPTY_VEREIN: VereinEntry = {
  verein: "",
  funktion: "",
  tag: "",
  monat: "",
  jahr: "",
};

export const INITIAL_VEREIN: VereinEntry[] = [
  {
    verein: "Alpenverein Schladming",
    funktion: "Vorsitzender",
    tag: "03",
    monat: "02",
    jahr: "1993",
  },
];

export const INITIAL_WIRTSCHAFT_FILES: FileEntry[] = [
  { label: "GISA Auszug", name: "GISA-Auszug_2026.pdf", type: "pdf" },
];

const PARTNERDATEN: Card = {
  id: "partner-julia",
  icon: a.navPerson,
  title: "Allgemeine Partnerdaten",
  blocks: [
    {
      kind: "rows",
      rows: [
        { label: "Titel vor", value: "-" },
        { label: "Vorname", value: "Julia" },
        { label: "Nachname", value: "Atkinson" },
        { label: "Titel nach", value: "-" },
        { label: "Rufname", value: "-" },
        { label: "Geschlecht", value: "Weiblich" },
        { label: "Geburtsdatum", value: "12.08.1993" },
        { label: "Nationalität", value: { kind: "flag", text: "Österreich" } },
      ],
    },
    {
      kind: "note",
      caption: "Allgemeine Notiz zum Partner",
      text: "Geschäftsführerin von Atkinson Consulting OG",
    },
    {
      kind: "files",
      caption: "Anhänge",
      rows: [
        { label: "Heiratsurkunde", value: { kind: "file", text: "Heiratsurkunde.pdf" } },
        { label: "Reisepass", value: { kind: "file", text: "Reisepass.pdf" } },
      ],
    },
  ],
};

const FIRMENBUCH: Card = {
  id: "wirtschaft-firmenbuch",
  icon: a.firmenbuch,
  title: "Firmenbuch",
  clampTo: 551,
  blocks: [
    {
      kind: "group",
      caption: "Eigentümer bei",
      rows: [
        {
          label: "Unternehmen",
          value: { kind: "entity", tag: "Interessent", name: "Lunixo AG", sub: "FN 232312" },
        },
        { label: "Eigentümerart", value: "Gesellschafter" },
        { label: "Anteile", value: "70%" },
        { label: "Eingetragen am", value: "03.02.1993" },
      ],
    },
    {
      kind: "group",
      caption: "Gesetzlicher Vertreter bei",
      rows: [
        {
          label: "Unternehmen",
          value: { kind: "entity", tag: "Interessent", name: "Lunixo Holding", sub: "FN 63241" },
        },
        { label: "Funktion", value: "Geschäftsführer" },
        {
          label: "Funktionsbeschreibung",
          value: "Risk Management, Betriebsorganisation, Datenschutz, Informationstechnologie",
        },
      ],
    },
  ],
};

const GEWERBEINHABER: Card = {
  id: "wirtschaft-gewerbe",
  icon: a.gisa,
  title: "Gewerbeinhaber",
  clampTo: 551,
  blocks: gewerbeBlocks(INITIAL_GEWERBE),
};

const VEREINSFUNKTION: Card = {
  id: "wirtschaft-verein",
  icon: a.abteilung,
  title: "Vereinsfunktion",
  blocks: vereinBlocks(INITIAL_VEREIN),
};

const WIRTSCHAFT_ANHAENGE: Card = {
  id: "wirtschaft-anhaenge",
  icon: a.paperclip,
  title: "Anhänge",
  blocks: anhaengeBlocks(INITIAL_WIRTSCHAFT_FILES),
};

const KONTAKT_JULIA: Card = {
  id: "kontakt-julia",
  title: "Kontaktdaten von Julia",
  blocks: [
    { kind: "person", tag: "Interessent", name: "Julia Atkinson", sub: "12.09.1988" },
    {
      kind: "note",
      caption: "Allgemeine Kontaktnotiz",
      text: "Julia ist am besten auf ihrer mobilen Privatnummer zu erreichen.",
    },
    {
      kind: "rows",
      rows: [
        { label: "Telefon", value: "+43 3699 222 22 15 2", icon: a.phone, action: true },
        { label: "Telefon", value: "+43 3810 393 112 3", icon: a.phone, action: true },
        { label: "Mail", value: "julia.atkinson@mail-beispiel.demo", icon: a.mail, action: true },
        { label: "Mail", value: "ja@post-beispiel.demo", icon: a.mail, action: true },
        {
          label: "Webseite",
          value: { kind: "link", text: "www.lunixo.demo" },
          icon: a.globe,
        },
      ],
    },
  ],
};

const KONTAKT_EHEMANN: Card = {
  id: "kontakt-ehemann",
  title: "Ehemann",
  blocks: [
    { kind: "person", tag: "Einfache Person", name: "Udo Ladraida", sub: "12.09.1988" },
    {
      kind: "note",
      caption: "Allgemeine Kontaktnotiz",
      text: "Darf kontaktiert werden wenn Julia nicht erreichbar ist.",
    },
    {
      kind: "rows",
      rows: [
        { label: "Telefon", value: "+43 3810 393 112 3", icon: a.phone },
        { label: "Mail", value: "udo ladreiter@mail-beispiel.demo", icon: a.mail },
      ],
    },
  ],
};

const HAUPTWOHNSITZ: Card = {
  id: "adresse-haupt",
  icon: a.flag,
  title: "Hauptwohnsitz",
  blocks: [
    {
      kind: "rows",
      rows: [
        {
          label: "Adresse",
          value: { kind: "link", text: "Mondseestrasse 32\nA-5310 Mondseet" },
        },
      ],
    },
    {
      kind: "note",
      caption: "Notiz zur Adresse",
      text:
        "Die Hauptadresse wird sich mit Ende 2027 ändern. Julia wird umziehen. Sie gibt uns bald bescheid.",
    },
    {
      kind: "badge",
      icon: a.house,
      caption: "Postadresse",
      text: "Diese Adresse ist die Postadresse",
    },
    {
      kind: "badge",
      icon: a.riskTarget,
      caption: "Risikoadresse",
      text: "Diese Adresse ist eine Risikoadresse",
      open: true,
    },
  ],
};

const BANK_NEON: Card = {
  id: "bank-neon",
  title: "Neon Bank - Julia Atkinson",
  blocks: [
    {
      kind: "rows",
      rows: [
        { label: "Kontoinhaber", value: "Julia Atkinson" },
        { label: "Kreditinstitut", value: "Neon Bank" },
        { label: "IBAN", value: "AT 2303 2000 1231 2232 22" },
      ],
    },
    {
      kind: "files",
      caption: "Anhänge",
      rows: [{ label: "Bankomatkarte", value: { kind: "file", text: "Foto_bankomat.jpg", type: "jpg" } }],
    },
    { kind: "note", caption: "Notiz zur Bankverbindung", text: "-" },
    {
      kind: "usage",
      icon: a.bank,
      caption: "Bankonto Verwendung",
      text: "Diese Bankkonto wird wie folgt verwendet:",
      rows: [
        {
          label: "Maklervereinbarung",
          value: { kind: "link", text: "Privatkunden", icon: a.personSmall },
        },
        {
          label: "Haftpflicht",
          value: { kind: "link", text: "K4.1123.123-4", icon: a.allianz },
        },
        {
          label: "Rechtschutz",
          value: { kind: "link", text: "X9.8745.678-2", icon: a.donau },
        },
      ],
    },
  ],
};

const BANK_SPARKASSE: Card = {
  id: "bank-sparkasse",
  title: "Sparkasse Mondsee - Thomas Atkinson",
  blocks: [
    {
      kind: "rows",
      rows: [
        { label: "Kontoinhaber", value: "Thomas Atkinson" },
        { label: "Kreditinstitut", value: "Sparkasse Mondsee" },
        { label: "IBAN", value: "AT 2332 2222 1331 1112 22" },
      ],
    },
    {
      kind: "files",
      caption: "Anhänge",
      rows: [{ label: "Bankomatkarte", value: { kind: "file", text: "Foto_IBAN.jpg", type: "jpg" } }],
    },
    {
      kind: "note",
      caption: "Notiz zur Bankverbindung",
      text: "Thomas zahlt für die Haftpflicht. SEPA beigelegt.",
    },
    { kind: "badge", icon: a.bank, caption: "Verwendung", text: "Konto nicht in Verwendung", above: true },
  ],
};

const SYSTEMDATEN: Card = {
  id: "system-daten",
  title: "Systemdaten",
  blocks: [
    {
      kind: "rows",
      caption: "Allgemein",
      rows: [
        { label: "Personentyp", value: "Privatperson" },
        { label: "Partnertyp", value: "Interessent" },
      ],
    },
    {
      kind: "rows",
      caption: "Interne Zuordnung",
      rows: [
        { label: "Mandat", value: "Makler Winter" },
        { label: "Vermittler", value: "Winter" },
        { label: "Kundenberater", value: "Julia Atkinson" },
        { label: "Fachabteilung KFZ", value: "kfz@makler-w1nter.demo" },
        { label: "Fachabteilung SACH", value: "Herbert Miller" },
        { label: "Fachabteilung HAFT", value: "Marianne Mittag" },
        { label: "Fachabteilung PERS", value: "person@makler-w1nter.demo" },
        { label: "Fachabteilung Schaden", value: "schaden@makler-w1nter.demo" },
      ],
    },
    {
      kind: "rows",
      caption: "Vertraulichkeit",
      rows: [
        { label: "Rollen die Zugriff haben", value: "Alle" },
        {
          label: "Personen die Zugriff haben",
          value: "Michael Sunderland\nOmar Suttner\nJulia Atkinson\nCaroline Jackson",
        },
      ],
    },
  ],
};

export const SECTIONS: Section[] = [
  {
    id: "personendaten",
    icon: a.navPerson,
    title: "Allgemeine Personendaten",
    cards: [PARTNERDATEN],
  },
  {
    id: "wirtschaftsdaten",
    icon: a.cube,
    title: "Wirtschaftsdaten",
    cards: [FIRMENBUCH, GEWERBEINHABER, VEREINSFUNKTION, WIRTSCHAFT_ANHAENGE],
  },
  {
    id: "kontakte",
    icon: a.contacts,
    title: "Kontakte (2)",
    cards: [KONTAKT_JULIA, KONTAKT_EHEMANN],
  },
  {
    id: "adressen",
    icon: a.house,
    title: "Adressen (1)",
    cards: [HAUPTWOHNSITZ],
  },
  {
    id: "bankverbindungen",
    icon: a.bank,
    title: "Bankverbindungen (2)",
    cards: [BANK_NEON, BANK_SPARKASSE],
  },
  {
    id: "systemdaten",
    icon: a.systemRing,
    title: "Systemdaten",
    cards: [SYSTEMDATEN],
  },
  {
    id: "verknuepfung",
    icon: a.verknuepfung,
    title: "Verknüpfung",
    cards: [
      {
        id: "verknuepfung-empty",
        empty: {
          icon: a.verknuepfung,
          title: "Noch keine Verknüpfung angelegt",
          lead: "Du kannst",
          link: "neue Verknüpfungen hier anlegen",
        },
      },
    ],
  },
  {
    id: "firmenbuch",
    icon: a.firmenbuch,
    title: "Firmenbuch",
    cards: [
      {
        id: "externe-firmenbuch",
        empty: {
          icon: a.firmenbuch,
          title: "Noch keine Firmenbuchdaten verknüpft",
          link: "Firmenbuchdaten verknüpfen",
        },
      },
    ],
  },
  {
    id: "gisa",
    icon: a.gisa,
    title: "GISA",
    cards: [
      {
        id: "externe-gisa",
        empty: {
          icon: a.gisa,
          title: "Noch keine Gisa-Daten verknüpft",
          link: "GISA-Daten verknüpfen",
        },
      },
    ],
  },
];

export function cloneSections(): Section[] {
  return structuredClone(SECTIONS);
}

export function countedTitle(section: Section) {
  const n = section.cards.filter((card) => !card.empty).length;
  if (section.id === "kontakte") return `Kontakte (${n})`;
  if (section.id === "adressen") return `Adressen (${n})`;
  if (section.id === "bankverbindungen") return `Bankverbindungen (${n})`;
  return section.title;
}

function filled(value: string | undefined) {
  const text = value?.trim() ?? "";
  return text && text !== "-" ? text : "";
}

function liveCards(sections: Section[], sectionId: string) {
  return sections.find((section) => section.id === sectionId)?.cards.filter((card) => !card.empty) ?? [];
}

/** Kommunikationsdaten of the Maklervereinbarung: what can be picked, read from the live Stammdaten. */
export type CommsType = "phone" | "mail" | "post";
export type CommsOption = { value: string; second?: string; tags: string[] };
/** One Stammdaten card (a contact or an address) with the values of one type it holds. */
export type CommsGroup = { id: string; title: string; person?: { name: string; tag?: string; sub: string }; note?: string; options: CommsOption[] };

const COMMS_LABEL: Record<Exclude<CommsType, "post">, string> = { phone: "Telefon", mail: "Mail" };

/** Unternehmen files carry "Personentyp: Unternehmen" in their Systemdaten. */
export function isCompanyFile(sections: Section[]) {
  return liveCards(sections, "systemdaten").some((card) => rowValue(card, "Personentyp") === "Unternehmen");
}

export function commsOptions(sections: Section[], type: CommsType): CommsGroup[] {
  const partner = liveCards(sections, "personendaten")[0];
  const form = partner ? partnerForm(partner) : null;
  const owner = form ? [form.vorname, form.nachname].filter(filled).join(" ") : "";
  if (type === "post") {
    return liveCards(sections, "adressen")
      .map((card) => {
        const rows = card.blocks?.flatMap((block) => ("rows" in block ? block.rows : [])) ?? [];
        const tags = (card.blocks ?? []).flatMap((block) => (block.kind === "badge" && !block.open && block.caption ? [block.caption] : []));
        const options = rows
          .filter((row) => row.label.trim() === "Adresse")
          .map((row) => {
            const [value, ...rest] = valueText(row.value).split("\n");
            return { value, second: rest.join(" ") || undefined, tags };
          })
          .filter((option) => filled(option.value));
        // An address belongs to the partner: shown under it like the contact's name (Figma 21698:125830).
        return { id: card.id, title: card.title ?? "Adresse", person: owner ? { name: owner, sub: "" } : undefined, options };
      })
      .filter((group) => group.options.length > 0);
  }
  const norm = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");
  const company = isCompanyFile(sections);
  // Privatperson: only the partner's own contacts and channels – a relative's phone or mail (e.g. the husband)
  // is not offered. Unternehmen: every contact counts, including people like the Geschäftsführung with their
  // own company numbers.
  const ownContact = (card: Card) => {
    if (company) return true;
    const person = card.blocks?.find((block) => block.kind === "person");
    if (person?.kind !== "person" || isChannelBlock(person)) return true;
    return !owner || norm(person.name) === norm(owner);
  };
  return liveCards(sections, "kontakte")
    .filter(ownContact)
    .map((card) => {
      const person = card.blocks?.find((block) => block.kind === "person");
      const note = card.blocks?.find((block) => block.kind === "note");
      const rows = card.blocks?.flatMap((block) => ("rows" in block ? block.rows : [])) ?? [];
      const values = rows.filter((row) => row.label.trim() === COMMS_LABEL[type]).map((row) => valueText(row.value)).filter(filled);
      return {
        id: card.id,
        title: card.title ?? "Kontakt",
        // A Kanal group keeps tag "Kanal" and its Bezeichnung as name (its card head shows the partner instead).
        person:
          person?.kind === "person"
            ? isChannelBlock(person)
              ? { name: card.title ?? person.name, tag: "Kanal", sub: person.sub }
              : { name: person.name, tag: person.tag, sub: person.sub }
            : undefined,
        note: note?.kind === "note" ? note.text : undefined,
        options: values.map((value) => ({ value, tags: [] })),
      };
    })
    .filter((group) => group.options.length > 0);
}

/** Offene Aufgaben of the Maklervereinbarung that are still missing in the Stammdaten. */
export type OpenTask = "id" | "bank" | "contact";

/**
 * Checks the live Stammdaten: Ausweis/Reisepass as an attachment of the Partnerdaten, at least one Bankverbindung,
 * and a contact with a phone number or e-mail. What is there drops off the task list.
 */
export function openTasks(sections: Section[]): OpenTask[] {
  const attachments = liveCards(sections, "personendaten").flatMap(
    (card) => card.blocks?.flatMap((block) => (block.kind === "files" ? block.rows : [])) ?? [],
  );
  const hasId = attachments.some((row) => /ausweis|reisepass|pass\b/i.test(`${row.label} ${valueText(row.value)}`));
  const hasBank = liveCards(sections, "bankverbindungen").length > 0;
  const hasContact = liveCards(sections, "kontakte").some((card) => {
    const form = contactForm(card);
    return form.phones.some((phone) => filled(phone.value)) || form.mails.some((mail) => filled(mail.value));
  });
  return [hasId ? null : "id", hasBank ? null : "bank", hasContact ? null : "contact"].filter((x): x is OpenTask => x !== null);
}

/** Header identity: live Stammdaten first, so a new contact or address shows on the file card. */
export function liveFileIdentity(sections: Section[]) {
  const partner = liveCards(sections, "personendaten")[0];
  const form = partner ? partnerForm(partner) : null;
  const born = form ? joinDate(form.geburtTag, form.geburtMonat, form.geburtJahr) : "";

  // File card: the first Telefon, the first Mail and the first Webseite across the Kontakte (in card order).
  // A Zentraler Kontakt picked in the Maklervereinbarung replaces Telefon and Mail (see useFilePerson).
  const company = isCompanyFile(sections);
  const forms = liveCards(sections, "kontakte").map(contactForm);
  const phones = forms.flatMap((form) => form.phones).filter((phone) => filled(phone.value));
  const mails = forms.flatMap((form) => form.mails).filter((mail) => filled(mail.value));
  const websites = forms.flatMap((form) => form.websites).filter((site) => filled(site.value));
  const contacts: FileContact[] = [];
  if (phones[0]) {
    const festnetz = phones[0].extra === "Festnetz";
    contacts.push({ kind: "phone", caption: festnetz ? "Festnetz" : company ? "Mobil" : "Mobil Privat", value: phones[0].value });
  }
  if (mails[0]) contacts.push({ kind: "mail", caption: company ? "Mail" : "Mail Privat", value: mails[0].value });
  if (websites[0]) contacts.push({ kind: "web", caption: "Webseite", value: websites[0].value });
  /** All channels, for "+N weitere Kontakte". */
  const contactTotal = phones.length + mails.length + websites.length;

  const addresses = liveCards(sections, "adressen");
  const preferred = addresses.find((card) => card.title === "Hauptwohnsitz") ?? addresses[0];
  const addressFormValues = preferred ? addressForm(preferred) : null;
  const street = addressFormValues
    ? [addressFormValues.strasse, addressFormValues.nummer].filter(Boolean).join(" ")
    : "";
  const city = addressFormValues
    ? [addressFormValues.plz && `A-${addressFormValues.plz}`, addressFormValues.ort].filter(Boolean).join(" ")
    : "";

  return {
    born: filled(born) || undefined,
    address: street || city ? ([street, city] as [string, string]) : undefined,
    contacts,
    contactTotal,
  };
}

/**
 * What the partner Dashboard shows from the live Stammdaten: the name with titles, the Rufname, and the first
 * contact card (Kontaktdaten von … / Zentraler Kontakt) with its note. Empty values stay empty.
 */
export function liveDashboardData(sections: Section[]) {
  const partner = liveCards(sections, "personendaten")[0];
  const form = partner ? partnerForm(partner) : null;
  const contactCards = liveCards(sections, "kontakte");
  const primary = contactCards[0];
  const contact = primary ? contactForm(primary) : null;
  return {
    titelVor: form?.titelVor.trim() ?? "",
    titelNach: form?.titelNach.trim() ?? "",
    rufname: form?.rufname.trim() ?? "",
    contact: contact
      ? {
          name: contact.partner,
          role: contact.bezeichnung,
          note: contact.notiz.trim(),
          phones: contact.phones.map((phone) => phone.value).filter((value) => value.trim()),
          mails: contact.mails.map((mail) => mail.value).filter((value) => value.trim()),
        }
      : null,
    moreContacts: Math.max(contactCards.length - 1, 0),
    /** Every contact card (Dashboard Kontaktinfos shows the first two). */
    contacts: contactCards.map((card) => {
      const c = contactForm(card);
      return {
        id: card.id,
        kanal: c.kind === "kanal",
        name: c.partner,
        role: c.bezeichnung,
        title: card.title,
        phones: c.phones.map((phone) => phone.value).filter((value) => value.trim()),
        mails: c.mails.map((mail) => mail.value).filter((value) => value.trim()),
      };
    }),
  };
}

export function navLabel(item: { label: string; target?: string }, sections: Section[]) {
  if (item.target === "kontakte" || item.target === "adressen" || item.target === "bankverbindungen") {
    const section = sections.find((entry) => entry.id === item.target);
    return section ? countedTitle(section) : item.label;
  }
  return item.label;
}

function dash(value: string) {
  return value.trim() || "-";
}

function companySub(name: string) {
  if (name === "Winter Habocha KG") return "FN 98984";
  if (name === "Alpenverein Schladming") return "FN 232312";
  if (name === "Lunixo Holding") return "FN 63241";
  return "FN 232312";
}

function standortLine(entry: GewerbeEntry) {
  const street = [entry.strasse, entry.nummer].filter(Boolean).join(" ");
  const city = [entry.plz && `A-${entry.plz}`, entry.ort].filter(Boolean).join(" ");
  return [city, street].filter(Boolean).join(", ");
}

function gewerbeRows(entry: GewerbeEntry): Row[] {
  return [
    {
      label: "Unternehmen",
      value: {
        kind: "entity",
        tag: "Interessent",
        name: entry.unternehmen || "-",
        sub: companySub(entry.unternehmen),
      },
    },
    { label: "Funktion", value: dash(entry.funktion) },
    {
      label: "Standort",
      value: standortLine(entry) ? { kind: "link", text: standortLine(entry) } : "-",
    },
    { label: "Berechtigungswortlaut", value: dash(entry.wortlaut) },
    { label: "GISA-Zahl", value: entry.gisa ? { kind: "link", text: entry.gisa } : "-" },
    { label: "Eingetragen am", value: joinDate(entry.tag, entry.monat, entry.jahr) },
  ];
}

function gewerbeBlocks(entries: GewerbeEntry[]): Block[] {
  return entries.map((entry, index) => ({
    kind: "group" as const,
    caption: index === 0 ? `Aktive Gewerbe (${entries.length})` : "",
    rows: gewerbeRows(entry),
  }));
}

function vereinBlocks(entries: VereinEntry[]): Block[] {
  return entries.map((entry, index) => ({
    kind: "group" as const,
    caption: index === 0 ? `Aktive Vereinsfunktionen (${entries.length})` : "",
    rows: [
      {
        label: "Verein",
        value: {
          kind: "entity" as const,
          tag: "Interessent",
          name: entry.verein || "-",
          sub: companySub(entry.verein),
        },
      },
      { label: "Funktion", value: dash(entry.funktion) },
      { label: "Eingetragen am", value: joinDate(entry.tag, entry.monat, entry.jahr) },
    ],
  }));
}

function anhaengeBlocks(files: FileEntry[]): Block[] {
  return [
    {
      kind: "rows",
      rows: files.map((file) => ({
        label: file.label,
        value: { kind: "file" as const, text: file.name, type: file.type },
      })),
    },
  ];
}

export function valueText(value: Value) {
  if (typeof value === "string") return value === "-" ? "" : value;
  if (value.kind === "link" || value.kind === "flag" || value.kind === "file") return value.text;
  return value.name;
}

export function rowValue(card: Card, label: string) {
  const entry = card.blocks?.flatMap((block) => ("rows" in block ? block.rows : [])).find((row) => row.label === label);
  return entry ? valueText(entry.value) : "";
}

function noteText(card: Card) {
  const note = card.blocks?.find((block) => block.kind === "note");
  return note?.kind === "note" && note.text !== "-" ? note.text : "";
}

function fileEntries(card: Card): FileEntry[] {
  const files = card.blocks?.find((block) => block.kind === "files");
  if (files?.kind !== "files") return [];
  return files.rows.map((row) => {
    const file = typeof row.value === "object" && row.value.kind === "file" ? row.value : null;
    return {
      label: row.label,
      name: valueText(row.value),
      type: file?.type ?? "pdf",
      docTyp: file?.docTyp,
      von: file?.von,
      bis: file?.bis,
      aussteller: file?.aussteller,
    };
  });
}

function splitDate(value: string) {
  const [tag = "", monat = "", jahr = ""] = value.split(".");
  return { tag, monat, jahr };
}

function joinDate(tag: string, monat: string, jahr: string) {
  return [tag, monat, jahr].filter(Boolean).join(".") || "-";
}

export const EMPTY_PARTNER: PartnerForm = {
  titelVor: "",
  vorname: "",
  nachname: "",
  titelNach: "",
  rufname: "",
  geschlecht: "",
  geburtTag: "",
  geburtMonat: "",
  geburtJahr: "",
  nationalitaet: "Österreich",
  notiz: "",
  files: [],
};

export const EMPTY_CONTACT: ContactForm = {
  kind: "person",
  partner: "",
  bezeichnung: "",
  notiz: "",
  phones: [{ value: "", note: "", extra: "Mobil" }],
  mails: [{ value: "", note: "" }],
  websites: [{ value: "", extra: "Webseite", note: "" }],
};

export const EMPTY_ADDRESS: AddressForm = {
  typ: "Hauptwohnsitz",
  strasse: "",
  nummer: "",
  zusatz: "",
  plz: "",
  ort: "",
  land: "Österreich",
  notiz: "",
};

export const EMPTY_BANK: BankForm = {
  person: "",
  iban: "",
  bic: "",
  institut: "",
  notiz: "",
  files: [],
};

export const INITIAL_WIRTSCHAFT: WirtschaftForm = {
  eigentuemerUnternehmen: "Lunixo AG",
  eigentuemerArt: "Gesellschafter",
  anteile: "70%",
  eingetragenTag: "03",
  eingetragenMonat: "02",
  eingetragenJahr: "1993",
  vertreterUnternehmen: "Lunixo Holding",
  funktion: "Geschäftsführer",
  funktionsbeschreibung: "Risk Management, Betriebsorganisation, Datenschutz, Informationstechnologie",
  vertretungsArt: "gemeinsam",
  vertretungsbefugnis: "vertritt seit 01.03.2025 gemeinsam mit einem/einer weiteren Geschäftsführer/in",
};

export const INITIAL_PERSON_WICO_ID = "2813";

export type PersonWicoRecord = {
  id: string;
  name: string;
  wirtschaft: WirtschaftForm;
  gewerbe: GewerbeEntry[];
  verein: VereinEntry[];
};

const PERSON_WICO_ALT_ID = "3041";

const PERSON_WICO_ALT: PersonWicoRecord = {
  id: PERSON_WICO_ALT_ID,
  name: "Ashley Johnson",
  wirtschaft: {
    eigentuemerUnternehmen: "Atkinson Consulting OG",
    eigentuemerArt: "Gesellschafter",
    anteile: "50%",
    eingetragenTag: "12",
    eingetragenMonat: "08",
    eingetragenJahr: "2010",
    vertreterUnternehmen: "Atkinson Consulting OG",
    funktion: "Geschäftsführer",
    funktionsbeschreibung: "Gesamtverantwortung",
    vertretungsArt: "einzeln",
    vertretungsbefugnis: "vertritt selbstständig",
  },
  gewerbe: [
    {
      unternehmen: "Atkinson Consulting OG",
      funktion: "Gewerbeinhaber",
      strasse: "Getreidegasse",
      nummer: "8",
      zusatz: "-",
      plz: "5020",
      ort: "Salzburg",
      land: "Österreich",
      wortlaut: WORTLAUT,
      gisa: "33445566",
      tag: "12",
      monat: "08",
      jahr: "2010",
    },
  ],
  verein: [
    {
      verein: "Rotary Club Salzburg",
      funktion: "Mitglied",
      tag: "01",
      monat: "06",
      jahr: "2015",
    },
  ],
};

function copyWico<T>(value: T): T {
  return structuredClone(value);
}

function fabricatePersonWico(id: string): PersonWicoRecord {
  const digits = id.replace(/\D/g, "") || "10000001";
  return {
    id,
    name: `Person ${id}`,
    wirtschaft: {
      eigentuemerUnternehmen: `Betrieb ${id}`,
      eigentuemerArt: "Gesellschafter",
      anteile: "100%",
      eingetragenTag: "01",
      eingetragenMonat: "01",
      eingetragenJahr: "2015",
      vertreterUnternehmen: `Betrieb ${id}`,
      funktion: "Geschäftsführer",
      funktionsbeschreibung: "Gesamtverantwortung",
      vertretungsArt: "einzeln",
      vertretungsbefugnis: "vertritt selbstständig",
    },
    gewerbe: [
      {
        ...EMPTY_GEWERBE,
        unternehmen: `Betrieb ${id}`,
        funktion: "Gewerbeinhaber",
        strasse: "Hauptstrasse",
        nummer: "1",
        zusatz: "-",
        plz: "1010",
        ort: "Wien",
        wortlaut: WORTLAUT,
        gisa: digits.slice(0, 8),
        tag: "01",
        monat: "01",
        jahr: "2015",
      },
    ],
    verein: [
      {
        verein: `Verein ${id}`,
        funktion: "Mitglied",
        tag: "01",
        monat: "01",
        jahr: "2016",
      },
    ],
  };
}

export function lookupPersonWico(id: string): PersonWicoRecord {
  const key = id.trim();
  if (key === INITIAL_PERSON_WICO_ID) {
    return copyWico({
      id: INITIAL_PERSON_WICO_ID,
      name: "Julia Atkinson",
      wirtschaft: INITIAL_WIRTSCHAFT,
      gewerbe: INITIAL_GEWERBE,
      verein: INITIAL_VEREIN,
    });
  }
  if (key === PERSON_WICO_ALT_ID) return copyWico(PERSON_WICO_ALT);
  return copyWico(fabricatePersonWico(key || "neu"));
}

export function partnerForm(card: Card): PartnerForm {
  const born = splitDate(rowValue(card, "Geburtsdatum"));
  return {
    titelVor: rowValue(card, "Titel vor"),
    vorname: rowValue(card, "Vorname"),
    nachname: rowValue(card, "Nachname"),
    titelNach: rowValue(card, "Titel nach"),
    rufname: rowValue(card, "Rufname"),
    geschlecht: rowValue(card, "Geschlecht"),
    geburtTag: born.tag,
    geburtMonat: born.monat,
    geburtJahr: born.jahr,
    nationalitaet: rowValue(card, "Nationalität") || "Österreich",
    notiz: noteText(card),
    files: fileEntries(card),
  };
}

export function contactForm(card: Card): ContactForm {
  const person = card.blocks?.find((block) => block.kind === "person");
  const rows = card.blocks?.flatMap((block) => ("rows" in block ? block.rows : [])) ?? [];
  const kanal = isChannelBlock(person);
  const named = person?.kind === "person" && person.name !== "Partner" && !kanal ? person.name : "";
  return {
    kind: kanal ? "kanal" : "person",
    partner: named,
    bezeichnung: card.title === "Nicht definiert" ? "" : card.title ?? "",
    notiz: noteText(card),
    phones: rows
      .filter((row) => row.label.trim() === "Telefon")
      .map((row) => ({ value: valueText(row.value), note: "" })),
    mails: rows
      .filter((row) => row.label.trim() === "Mail")
      .map((row) => {
        const value = valueText(row.value);
        return {
          value,
          note:
            value === "julia.atkinson@mail-beispiel.demo"
              ? "Julia wird eventuell ihre Mail bald ändern."
              : value === "ja@post-beispiel.demo"
                ? "Bitte nur für Werbematerial benutzen"
                : "",
        };
      }),
    websites: rows
      .filter((row) => row.label === "Webseite")
      .map((row) => ({ value: valueText(row.value), extra: "Webseite", note: "" })),
  };
}

export function addressForm(card: Card): AddressForm {
  const raw = rowValue(card, "Adresse") || "";
  const [streetLine = "", cityLine = ""] = raw.split("\n");
  const streetParts = streetLine.trim().split(" ");
  const nummer = streetParts.find((part) => /\d/.test(part)) ?? "";
  const strasse = streetParts.filter((part) => part !== nummer).join(" ");
  const [plz = "", ...ortParts] = cityLine.replace(/^A-/, "").trim().split(" ");
  return {
    typ: card.title === "Nicht definiert" ? "Hauptwohnsitz" : card.title ?? "Hauptwohnsitz",
    strasse,
    nummer,
    zusatz: "",
    plz,
    ort: ortParts.join(" "),
    land: "Österreich",
    notiz: noteText(card),
  };
}

/** Who owns a bank account: the Kontoinhaber row, or the linked partner shown above the Kontodetails. */
export function bankOwner(card: Card) {
  const person = card.blocks?.find((block) => block.kind === "person" && block.caption === "Kontoinhaber");
  return person?.kind === "person" ? person.name : rowValue(card, "Kontoinhaber");
}

export function bankForm(card: Card): BankForm {
  return {
    person: bankOwner(card),
    iban: rowValue(card, "IBAN"),
    bic: rowValue(card, "BIC"),
    institut: rowValue(card, "Kreditinstitut"),
    notiz: noteText(card),
    files: fileEntries(card),
  };
}

export function applyPartner(card: Card, form: PartnerForm, draft = false): Card {
  return {
    ...card,
    draft,
    title: "Allgemeine Partnerdaten",
    icon: a.navPerson,
    blocks: [
      {
        kind: "rows",
        rows: [
          { label: "Titel vor", value: dash(form.titelVor) },
          { label: "Vorname", value: dash(form.vorname) },
          { label: "Nachname", value: dash(form.nachname) },
          { label: "Titel nach", value: dash(form.titelNach) },
          { label: "Rufname", value: dash(form.rufname) },
          { label: "Geschlecht", value: dash(form.geschlecht) },
          { label: "Geburtsdatum", value: joinDate(form.geburtTag, form.geburtMonat, form.geburtJahr) },
          { label: "Nationalität", value: { kind: "flag", text: dash(form.nationalitaet) } },
        ],
      },
      { kind: "note", caption: "Allgemeine Notiz zum Partner", text: form.notiz || "-" },
      {
        kind: "files",
        caption: "Anhänge",
        // Typ (Reisepass …) as the label when picked; validity and issuer stay on the file value.
        rows: form.files.map((file) => ({
          label: file.docTyp || file.label,
          value: { kind: "file", text: file.name, type: file.type, docTyp: file.docTyp, von: file.von, bis: file.bis, aussteller: file.aussteller },
        })),
      },
    ],
  };
}

export function applyContact(card: Card, form: ContactForm, draft = false, owner?: ChannelOwner): Card {
  const kanal = form.kind === "kanal";
  const defined = kanal ? Boolean(form.bezeichnung) : Boolean(form.partner || form.bezeichnung);
  const person = card.blocks?.find((block) => block.kind === "person");
  return {
    ...card,
    draft,
    title: defined ? form.bezeichnung || (kanal ? "Kanal" : "Kontaktperson") : "Nicht definiert",
    blocks: [
      // Kanal: linked automatically to the partner of the file, which shows at the top of the card.
      // Person: the chosen person.
      kanal
        ? owner
          ? { kind: "person" as const, channel: true, tag: owner.tag, name: owner.name, sub: owner.sub || "-", party: owner.company ? ("company" as const) : ("person" as const) }
          : person?.kind === "person" && person.channel
            ? { ...person, channel: true }
            : { kind: "person" as const, tag: "Kanal", name: form.bezeichnung || "Kanal", sub: "-" }
        : {
            kind: "person" as const,
            tag:
              person?.kind === "person" && person.tag && !isChannelBlock(person)
                ? person.tag
                : form.partner === FILE_PARTNERS.julia.name
                  ? "Interessent"
                  : undefined,
            name: form.partner || "Partner",
            sub:
              filled(person?.kind === "person" && !isChannelBlock(person) ? person.sub : "") ||
              Object.values(FILE_PARTNERS).find((entry) => entry.name === form.partner)?.born ||
              "-",
          },
      { kind: "note", caption: "Allgemeine Notiz zur Kontaktperson", text: form.notiz || "-" },
      {
        kind: "rows",
        rows: [
          ...form.phones.map((phone) => ({
            label: "Telefon",
            value: phone.value ? phone.value : "-",
            icon: a.phone,
            action: true,
          })),
          ...form.mails.map((mail) => ({
            label: "Mail",
            value: mail.value ? mail.value : "-",
            icon: a.mail,
            action: true,
          })),
          ...form.websites
            .filter((site) => site.value)
            .map((site) => ({
              label: site.extra || "Webseite",
              value: { kind: "link" as const, text: site.value.replace(/^https?:\/\//, "") },
              icon: a.globe,
            })),
        ],
      },
    ],
  };
}

export function applyAddress(card: Card, form: AddressForm, draft = false): Card {
  const line = [form.strasse, form.nummer].filter(Boolean).join(" ");
  const city = [form.plz && `A-${form.plz}`, form.ort].filter(Boolean).join(" ");
  const defined = Boolean(line || city);
  const extras = (card.blocks ?? []).filter((block) => block.kind === "badge");
  return {
    ...card,
    draft,
    icon: a.flag,
    title: defined ? form.typ || "Adresse" : "Nicht definiert",
    blocks: [
      {
        kind: "rows",
        rows: [
          {
            label: "Adresse",
            value: defined
              ? { kind: "link", text: [line, city].filter(Boolean).join("\n") }
              : "-",
          },
        ],
      },
      { kind: "note", caption: "Notiz zur Adresse", text: form.notiz || "-" },
      ...extras,
    ],
  };
}

/**
 * `linked`: the account belongs to another Wino partner (Figma 22828:442698). The card then shows that
 * partner as Kontoinhaber and the account under Kontodetails; the account itself lives in their profile.
 */
export function applyBank(card: Card, form: BankForm, draft = false, linked?: FilePartner): Card {
  const defined = Boolean(form.person || form.iban || form.institut);
  const extras = (card.blocks ?? []).filter((block) => block.kind === "usage" || block.kind === "badge");
  const details: Card["blocks"] = linked
    ? [
        {
          kind: "person",
          caption: "Kontoinhaber",
          tag: partnerKindText(linked.kind),
          name: linked.name,
          sub: linked.born ?? "-",
          party: linked.fileKind === "company" ? "company" : "person",
        },
        {
          kind: "rows",
          caption: "Kontodetails",
          rows: [
            { label: "Kreditinstitut", value: dash(form.institut) },
            { label: "IBAN", value: dash(form.iban) },
          ],
        },
      ]
    : [
        {
          kind: "rows",
          rows: [
            { label: "Kontoinhaber", value: dash(form.person) },
            { label: "Kreditinstitut", value: dash(form.institut) },
            { label: "IBAN", value: dash(form.iban) },
          ],
        },
      ];
  return {
    ...card,
    draft,
    title: defined
      ? [form.institut, form.person].filter(Boolean).join(" - ") || "Bankverbindung"
      : "Nicht definiert",
    blocks: [
      ...(details ?? []),
      {
        kind: "files",
        caption: "Anhänge",
        rows: form.files.map((file) => ({
          label: file.label,
          value: { kind: "file", text: file.name, type: file.type },
        })),
      },
      { kind: "note", caption: "Notiz zur Bankverbindung", text: form.notiz || "-" },
      ...extras,
    ],
  };
}

export function applyWirtschaft(card: Card, form: WirtschaftForm, draft = false): Card {
  if (card.id !== "wirtschaft-firmenbuch") return card;
  return {
    ...card,
    draft,
    blocks: [
      {
        kind: "group",
        caption: "Eigentümer bei",
        rows: [
          {
            label: "Unternehmen",
            value: { kind: "entity", tag: "Interessent", name: form.eigentuemerUnternehmen || "-", sub: "FN 232312" },
          },
          { label: "Eigentümerart", value: dash(form.eigentuemerArt) },
          { label: "Anteile", value: dash(form.anteile) },
          {
            label: "Eingetragen am",
            value: joinDate(form.eingetragenTag, form.eingetragenMonat, form.eingetragenJahr),
          },
        ],
      },
      {
        kind: "group",
        caption: "Gesetzlicher Vertreter bei",
        rows: [
          {
            label: "Unternehmen",
            value: {
              kind: "entity",
              tag: "Interessent",
              name: form.vertreterUnternehmen || "-",
              sub: "FN 63241",
            },
          },
          { label: "Funktion", value: dash(form.funktion) },
          { label: "Funktionsbeschreibung", value: dash(form.funktionsbeschreibung) },
        ],
      },
    ],
  };
}

export function applyGewerbe(card: Card, entries: GewerbeEntry[], draft = false): Card {
  return { ...card, draft, blocks: gewerbeBlocks(entries) };
}

export function applyVerein(card: Card, entries: VereinEntry[], draft = false): Card {
  return { ...card, draft, blocks: vereinBlocks(entries) };
}

export function applyWirtschaftFiles(card: Card, files: FileEntry[], draft = false): Card {
  return { ...card, draft, blocks: anhaengeBlocks(files) };
}

export function emptyContactCard(id: string): Card {
  return applyContact({ id, title: "Nicht definiert" }, EMPTY_CONTACT, true);
}

export function emptyAddressCard(id: string): Card {
  return applyAddress({ id, title: "Nicht definiert", icon: a.flag }, EMPTY_ADDRESS, true);
}

export function emptyBankCard(id: string): Card {
  return applyBank({ id, title: "Nicht definiert" }, EMPTY_BANK, true);
}

export function emptyWirtschaftCard(id: string): Card {
  return {
    id,
    icon: a.firmenbuch,
    title: "Nicht definiert",
    draft: true,
    blocks: [
      {
        kind: "group",
        caption: "Eigentümer bei",
        rows: [
          { label: "Unternehmen", value: "-" },
          { label: "Eigentümerart", value: "-" },
          { label: "Anteile", value: "-" },
          { label: "Eingetragen am", value: "-" },
        ],
      },
    ],
  };
}

export function plusLabel(area: StammdatenAreaId) {
  if (area === "kontakte") return "+ Kontakt";
  if (area === "adressen") return "+ Adresse";
  if (area === "bankverbindungen") return "+ Bankverbindung";
  if (area === "wirtschaftsdaten") return "+ Eintrag";
  return "+ Eintrag";
}

/** The left sidebar. `soon` marks the areas that are not built yet. */
export const NAV_GROUPS = [
  {
    label: "Wino Daten",
    items: [
      { label: "Allg. Personendaten", icon: a.navPerson, target: "personendaten" },
      { label: "Wirtschaftsdaten", icon: a.cube, target: "wirtschaftsdaten" },
      { label: "Kontakte (2)", icon: a.contacts, target: "kontakte" },
      { label: "Adressen", icon: a.house, target: "adressen" },
      { label: "Bankverbindung (2)", icon: a.bank, target: "bankverbindungen" },
      { label: "Systemdaten", icon: a.systemRing, target: "systemdaten" },
      { label: "Verknüpfung", icon: a.verknuepfung, target: "verknuepfung" },
    ],
  },
  {
    label: "Externe Quellen",
    items: [
      { label: "Firmenbuch", icon: a.firmenbuch, target: "firmenbuch" },
      { label: "GISA", icon: a.gisa, target: "gisa" },
      { label: "Winmakler", icon: a.winmakler, soon: true },
    ],
  },
];

/** The Plausibilitäts-Check panel in the page header. */
function emptyLinkCard(id: string, icon: string, title: string, link: string): Card {
  return {
    id,
    empty: { icon, title, lead: "Du kannst", link },
  };
}

/** A new file: name + system data only. Everything else is still empty. */
export function cloneAshleySections(
  vorname = "Ashley",
  nachname = "Johnson",
  cardId = "partner-ashley",
  personTyp = "Privatperson",
): Section[] {
  return structuredClone([
    {
      id: "personendaten",
      icon: a.navPerson,
      title: "Allgemeine Personendaten",
      cards: [
        applyPartner(
          { id: cardId },
          {
            ...EMPTY_PARTNER,
            vorname,
            nachname,
          },
        ),
      ],
    },
    {
      id: "wirtschaftsdaten",
      icon: a.cube,
      title: "Wirtschaftsdaten",
      cards: [
        emptyLinkCard(
          "wirtschaft-empty",
          a.cube,
          "Noch keine Wirtschaftsdaten hinterlegt",
          "Wirtschaftsdaten hier anlegen",
        ),
      ],
    },
    {
      id: "kontakte",
      icon: a.contacts,
      title: "Kontakte (0)",
      cards: [
        emptyLinkCard("kontakt-empty", a.contacts, "Noch keine Kontakte hinterlegt", "Kontakte hier anlegen"),
      ],
    },
    {
      id: "adressen",
      icon: a.house,
      title: "Adressen (0)",
      cards: [
        emptyLinkCard("adresse-empty", a.house, "Noch keine Adressen hinterlegt", "Adressen hier anlegen"),
      ],
    },
    {
      id: "bankverbindungen",
      icon: a.bank,
      title: "Bankverbindungen (0)",
      cards: [
        emptyLinkCard(
          "bank-empty",
          a.bank,
          "Noch keine Bankverbindung hinterlegt",
          "Bankverbindung hier anlegen",
        ),
      ],
    },
    {
      id: "systemdaten",
      icon: a.systemRing,
      title: "Systemdaten",
      cards: [
        {
          id: "system-daten",
          title: "Systemdaten",
          blocks: [
            {
              kind: "rows",
              caption: "Allgemein",
              rows: [
                { label: "Personentyp", value: personTyp },
                { label: "Partnertyp", value: "-" },
              ],
            },
            {
              kind: "rows",
              caption: "Interne Zuordnung",
              rows: [
                { label: "Mandat", value: "Makler Winter" },
                { label: "Vermittler", value: "Winter" },
                { label: "Kundenberater", value: "Julia Atkinson" },
              ],
            },
            {
              kind: "rows",
              caption: "Vertraulichkeit",
              rows: [
                { label: "Rollen die Zugriff haben", value: "Alle" },
                { label: "Personen die Zugriff haben", value: "Julia Atkinson" },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "verknuepfung",
      icon: a.verknuepfung,
      title: "Verknüpfung",
      cards: [
        emptyLinkCard(
          "verknuepfung-empty",
          a.verknuepfung,
          "Noch keine Verknüpfung angelegt",
          "neue Verknüpfungen hier anlegen",
        ),
      ],
    },
    {
      id: "firmenbuch",
      icon: a.firmenbuch,
      title: "Firmenbuch",
      cards: [
        {
          id: "externe-firmenbuch",
          empty: {
            icon: a.firmenbuch,
            title: "Noch keine Firmenbuchdaten verknüpft",
            link: "Firmenbuchdaten verknüpfen",
          },
        },
      ],
    },
    {
      id: "gisa",
      icon: a.gisa,
      title: "GISA",
      cards: [
        {
          id: "externe-gisa",
          empty: {
            icon: a.gisa,
            title: "Noch keine Gisa-Daten verknüpft",
            link: "GISA-Daten verknüpfen",
          },
        },
      ],
    },
  ]);
}

/**
 * Lunixo AG's own Kontakte: the Office channel, and Julia Atkinson as Geschäftsführerin. In an Unternehmen a
 * person contact keeps its own company numbers – they differ from Julia's private ones on purpose.
 */
function lunixoKontakte(): Card[] {
  return [
    applyContact(
      { id: "kontakt-lunixo-office" },
      {
        kind: "kanal",
        partner: "",
        bezeichnung: "Office",
        notiz: "Zentrale – Mo bis Fr 08:00 bis 17:00 erreichbar.",
        phones: [
          { value: "+43 3699 121 33 40", note: "", extra: "Festnetz" },
          { value: "+43 3699 221 33 40 1", note: "", extra: "Mobil" },
        ],
        mails: [
          { value: "office@lunixo.demo", note: "" },
          { value: "buchhaltung@lunixo.demo", note: "" },
        ],
        websites: [{ value: "www.lunixo.demo", extra: "Webseite", note: "" }],
      },
    ),
    applyContact(
      { id: "kontakt-lunixo-julia" },
      {
        kind: "person",
        partner: "Julia Atkinson",
        bezeichnung: "Geschäftsführung",
        notiz: "Geschäftsführerin der Lunixo AG – bitte nur geschäftlich über diese Nummern kontaktieren.",
        phones: [{ value: "+43 3699 280 12 34 5", note: "", extra: "Mobil" }],
        mails: [{ value: "julia.atkinson@lunixo.demo", note: "" }],
        websites: [],
      },
    ),
  ];
}

/** Udo Ladraida's own file: his Kontaktdaten live here; Julia's Ehemann contact takes them from this profile. */
export function cloneUdoSections(): Section[] {
  return cloneAshleySections("Udo", "Ladraida", "partner-udo").map((section) =>
    section.id === "kontakte"
      ? {
          ...section,
          title: "Kontakte (1)",
          cards: [
            applyContact(
              { id: "kontakt-udo" },
              {
                kind: "person",
                partner: "Udo Ladraida",
                bezeichnung: "Kontaktdaten von Udo",
                notiz: "",
                phones: [{ value: "+43 3810 393 112 3", note: "", extra: "Mobil" }],
                mails: [{ value: "udo ladreiter@mail-beispiel.demo", note: "" }],
                websites: [],
              },
            ),
          ],
        }
      : section,
  );
}

/**
 * Thomas Debrezina: a Kunde whose Stammdaten are complete in every area (Prüfmodus demo). Built from the same
 * cards as Julia's file, with his own values.
 */
export function cloneThomasSections(): Section[] {
  const base = cloneSections();
  const partner = applyPartner(
    { id: "partner-thomas" },
    {
      ...EMPTY_PARTNER,
      titelVor: "Mag.",
      vorname: "Thomas",
      nachname: "Debrezina",
      rufname: "Tom",
      geschlecht: "Männlich",
      geburtTag: "07",
      geburtMonat: "04",
      geburtJahr: "1979",
      nationalitaet: "Österreich",
      notiz: "Langjähriger Kunde, bevorzugt Termine am Vormittag.",
      files: [{ label: "Reisepass", name: "Reisepass_Debrezina.pdf", type: "pdf" }],
    },
  );
  const kontakte = [
    applyContact(
      { id: "kontakt-thomas" },
      {
        kind: "person",
        partner: "Thomas Debrezina",
        bezeichnung: "Kontaktdaten von Thomas",
        notiz: "Am besten mobil erreichbar, Mails werden abends gelesen.",
        phones: [
          { value: "+43 3699 231 07 47", note: "", extra: "Mobil" },
          { value: "+43 3699 187 12 40", note: "", extra: "Festnetz" },
        ],
        mails: [{ value: "thomas.debrezina@mail-beispiel.demo", note: "" }],
        websites: [],
      },
    ),
    applyContact(
      { id: "kontakt-thomas-buero" },
      {
        kind: "kanal",
        partner: "",
        bezeichnung: "Büro Debrezina Steuerberatung",
        notiz: "Kanzlei – Mo bis Do 08:00 bis 16:00.",
        phones: [{ value: "+43 3699 187 12 41 0", note: "", extra: "Festnetz" }],
        mails: [{ value: "office@debrezina-stb.demo", note: "" }],
        websites: [{ value: "www.debrezina-stb.demo", extra: "Webseite", note: "" }],
      },
    ),
  ];
  const adressen = [
    applyAddress(
      { id: "adresse-thomas-haupt" },
      { ...EMPTY_ADDRESS, typ: "Hauptwohnsitz", strasse: "Linzer Gasse", nummer: "21", plz: "5020", ort: "Salzburg" },
    ),
    applyAddress(
      { id: "adresse-thomas-neben" },
      { ...EMPTY_ADDRESS, typ: "Nebenwohnsitz", strasse: "Seestraße", nummer: "4", plz: "5350", ort: "Strobl", notiz: "Ferienhaus am Wolfgangsee." },
    ),
  ];
  const bank = [
    applyBank(
      { id: "bank-thomas-raiffeisen" },
      { person: "Thomas Debrezina", institut: "Raiffeisenverband Salzburg", iban: "AT 3535 00000 0123 4567 8901", bic: "RVSAAT2S", notiz: "", files: [] },
    ),
  ];
  return base.map((section) => {
    if (section.id === "personendaten") return { ...section, cards: [partner] };
    if (section.id === "kontakte") return { ...section, title: "Kontakte (2)", cards: kontakte };
    if (section.id === "adressen") return { ...section, title: "Adressen (2)", cards: adressen };
    if (section.id === "bankverbindungen") return { ...section, title: "Bankverbindungen (1)", cards: bank };
    // Wirtschaftsdaten: his Gewerbe, Verein and Anhänge (no Firmenbuch entry of Julia's companies).
    if (section.id === "wirtschaftsdaten") return { ...section, cards: section.cards.filter((card) => card.id !== "wirtschaft-firmenbuch") };
    if (section.id === "systemdaten") {
      return {
        ...section,
        cards: section.cards.map((card) => ({
          ...card,
          blocks: card.blocks?.map((block) =>
            "rows" in block
              ? { ...block, rows: block.rows.map((row) => (row.label === "Partnertyp" ? { ...row, value: "Kunde" } : row)) }
              : block,
          ),
        })),
      };
    }
    return section;
  });
}

/** Lunixo AG starts with the company Wirtschaftsdaten cards from the Figma screens, its Kontakte and Firmensitz. */
export function cloneLunixoSections(): Section[] {
  const sections = cloneAshleySections("Lunixo", "AG", "partner-lunixo", "Unternehmen");
  return sections.map((section) => {
    if (section.id === "wirtschaftsdaten") return { ...section, cards: structuredClone(companyWirtschaftCards()) };
    if (section.id === "kontakte") return { ...section, title: "Kontakte (2)", cards: lunixoKontakte() };
    // Firmenkonto for the Abbuchung of the Honorar (Figma 21165:30327).
    if (section.id === "bankverbindungen") {
      return {
        ...section,
        title: "Bankverbindungen (1)",
        cards: [
          applyBank(
            { id: "bank-lunixo-neon" },
            { person: "Lunixo AG", institut: "Neon Bank", iban: "AT 2303 20002 0000 0002 0012", bic: "", notiz: "", files: [] },
          ),
        ],
      };
    }
    if (section.id === "adressen") {
      return {
        ...section,
        title: "Adressen (1)",
        cards: [
          applyAddress(
            { id: "adresse-lunixo" },
            { ...EMPTY_ADDRESS, typ: "Firmenadresse", strasse: "Getreidegasse", nummer: "12", plz: "5020", ort: "Salzburg" },
          ),
        ],
      };
    }
    return section;
  });
}

/** Other company files: same Stammdaten shell, Wirtschaftsdaten only named (fill later). */
export function cloneCompanySections(
  vorname: string,
  nachname: string,
  cardId: string,
  identity: { name: string; city?: string; fn?: string },
): Section[] {
  const sections = cloneAshleySections(vorname, nachname, cardId, "Unternehmen");
  const firmenbuch = companyShellFirmenbuch(identity.name, identity.city, identity.fn);
  return sections.map((section) =>
    section.id === "wirtschaftsdaten"
      ? {
          ...section,
          cards: structuredClone(
            companyWirtschaftCards({
              firmenbuch,
              organe: EMPTY_COMPANY_ORGANE,
              gisa: EMPTY_COMPANY_GISA,
              files: [],
            }),
          ),
        }
      : section,
  );
}

/** Normalised IBAN, to tell whether two cards describe the same account. */
export function ibanKey(iban: string) {
  return iban.replace(/\s+/g, "").toUpperCase();
}

/** The accounts a partner owns, from their own Bankverbindungen (accounts linked from others are left out). */
export function ownBankAccounts(sections: Section[], owner: string): BankForm[] {
  const bank = sections.find((section) => section.id === "bankverbindungen");
  return (bank?.cards ?? [])
    .filter((card) => !card.empty && bankOwner(card) === owner && rowValue(card, "IBAN"))
    .map((card) => bankForm(card));
}

/**
 * A Bankverbindung can only use another person's account when that person is a Wino partner and the account
 * is in their own profile. This pass links every such card to its owner and makes sure the owner has it.
 */
export function linkBankOwners<F extends { sections: Section[] }>(
  files: Record<string, F>,
  partners: FilePartner[],
): Record<string, F> {
  const next: Record<string, F> = { ...files };
  const byName = new Map(partners.map((partner) => [partner.name, partner]));
  for (const holder of partners) {
    const file = next[holder.id];
    const bank = file?.sections.find((section) => section.id === "bankverbindungen");
    if (!file || !bank) continue;
    for (const card of bank.cards) {
      if (card.empty) continue;
      const owner = byName.get(bankOwner(card));
      if (!owner || owner.id === holder.id) continue;
      const form = bankForm(card);
      // The holder's card shows the owner as a linked partner.
      next[holder.id] = {
        ...next[holder.id],
        sections: next[holder.id].sections.map((section) =>
          section.id === "bankverbindungen"
            ? { ...section, cards: section.cards.map((entry) => (entry.id === card.id ? applyBank(entry, form, entry.draft, owner) : entry)) }
            : section,
        ),
      };
      // The owner has the account in their own profile.
      const ownerFile = next[owner.id];
      if (!ownerFile) continue;
      const ownerBank = ownerFile.sections.find((section) => section.id === "bankverbindungen");
      if (!ownerBank || ownerBank.cards.some((entry) => !entry.empty && ibanKey(rowValue(entry, "IBAN")) === ibanKey(form.iban))) continue;
      const own = applyBank({ id: `bank-own-${ibanKey(form.iban).toLowerCase()}` }, form);
      const used: Card = {
        ...own,
        blocks: [
          ...(own.blocks ?? []),
          { kind: "badge", icon: a.bank, caption: "Verwendung", text: `Verknüpft bei ${holder.name}`, above: true },
        ],
      };
      next[owner.id] = {
        ...ownerFile,
        sections: ownerFile.sections.map((section) =>
          section.id === "bankverbindungen" ? { ...section, cards: [...section.cards.filter((entry) => !entry.empty), used] } : section,
        ),
      };
    }
  }
  return next;
}

/** Puts a partner's own account into their Bankverbindungen (replacing the empty placeholder). */
export function withOwnBank(sections: Section[], id: string, form: BankForm): Section[] {
  return sections.map((section) =>
    section.id === "bankverbindungen"
      ? {
          ...section,
          cards: [
            ...section.cards.filter((card) => !card.empty),
            {
              ...applyBank({ id }, form),
              blocks: [
                ...(applyBank({ id }, form).blocks ?? []),
                { kind: "badge", icon: a.bank, caption: "Verwendung", text: "Konto nicht in Verwendung", above: true },
              ],
            },
          ],
        }
      : section,
  );
}
