import { isMobileNumber } from "./lib/phone";
import { recordOpen } from "./home/kundenOpened";
import { parkVertragTab } from "./home/vertragTabs";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { getKept } from "./lib/keptState";
import { hashToRoute, routeToHash, type ManagerNav, type PersonArea, type PersonModule } from "./routing";
import type { FinanzenPage, HonorarStepKey, Partner as HonorarPartner } from "./types/honorar";
import { buildHonorarPartner } from "./person/createDraft";
import { demoKundenFiles } from "./home/kundenData";
import * as a from "./assets/index";
import { FILE_PARTNERS, getPartner, markInteressent, markKunde, partnerKind, partnerKindText, registerPartner, type FilePartner, type PartnerId } from "./person/partners";
import { verknuepfungSave } from "./person/verknuepfungSave";
import {
  MULTI_CARD_AREAS,
  STAMMDATEN_AREAS,
  areaTitle,
  cardPayload,
  cloneAshleySections,
  cloneCompanySections,
  cloneLunixoSections,
  cloneThomasSections,
  cloneUdoSections,
  cloneSections,
  publishedSnapshot,
  sectionData,
  emptyAddressCard,
  emptyBankCard,
  emptyContactCard,
  emptyWirtschaftCard,
  partnerForm,
  sectionIdForArea,
  type Card,
  type Section,
  type StammdatenAreaId,
  applyContact,
  bankForm,
  contactForm,
  linkBankOwners,
  type ChannelOwner,
  ownBankAccounts,
  withOwnBank,
  type BankForm,
  type ContactForm,
  commsOptions,
} from "./person/stammdaten";
import {
  INITIAL_VERSIONS,
  ASHLEY_VERSIONS,
  blankFileVersions,
  ashVersions,
  EDITOR_ADVISOR,
  currentVersion,
  historyFromStammdatenSave,
  createdFileVersions,
  partnerMail,
  lunixoVersions,
  thomasVersions,
  wicoDeviationHistoryEntry,
  isMarriageCertificate,
  latestLegalNumber,
  namesDiffer,
  isOlderStand,
  dateKey,
  latestEntry,
  personNameFromVersion,
  standSections,
  type PersonVersion,
} from "./person/versions";


export type Model = "privat" | "partner" | "custom";
/** Zahlweise of the Honorar for Unternehmen (Figma 21232:21124); only below EUR 1.000,00 it stays Jährlich. */
export type Frequency = "yearly" | "half" | "quarter";
export type OpenMenu = "partner" | "bank" | "textblock" | "docSigner" | "signer" | null;
/** The picked Telefon, Mail and Postadresse; the value plus the Stammdaten card it comes from. */
export type CommsPick = { value: string; second?: string; cardId: string; cardTitle: string; tags: string[]; owner?: string };
/**
 * Unternehmen (Figma 20978:54563) also pick the Vertretungsbefugte Person ("rep": value = name) whose phone and
 * mail form the Zentraler Kontakt der Firma, and a separate Versand mail ("versandMail", e.g. Office).
 */
export type CommsChoice = Partial<Record<"phone" | "mail" | "post" | "rep" | "versandMail", CommsPick>>;

export type StepId = "tasks" | "comms" | "fee" | "terms" | "scope" | "docs" | "sign";
export type Approval = "idle" | "requested" | "granted" | "rejected";
export type SignMode = "upload" | "digital";
/**
 * The workflow and the Bestandsmanager are two separate workspaces. From the
 * Bestandsmanager's list, a single request opens as its own page: "freigabe".
 */
/** "rechnung" is the workflow of one invoice (Gutschrift, Zahlungsziel, ...), opened from Info zur Rechnung. */
/** "pruefung": Prüfmodus – the advisor checks the Stammdaten with the client and sends Änderungswünsche. */
export type View = "workflow" | "manager" | "freigabe" | "person" | "stammdaten" | "pruefung" | "finanzen" | "meinBereich" | "konzernHub" | "rechnung" | "home" | "admin" | "mitarbeiter" | "abteilung";
export type WorkflowPane = "workflow" | "notizen" | "email" | "dateien" | "verlauf";
/** Views that belong to the Management tab. */
export const MANAGEMENT_VIEWS: View[] = ["manager", "freigabe", "finanzen", "rechnung"];
/** Only these two steps need a Freigabe from the Bestandsmanager. */
export type ApprovalStep = Extract<StepId, "docs" | "sign">;
export type RequestStamp = { date: string; time: string };

/**
 * A comment typed into the Kommentare thread. Held here rather than in the tab
 * so the advisor and the Bestandsmanager read the same thread.
 */
export type PostedComment = {
  person: { name: string; photo: string };
  text: string;
  at: RequestStamp;
};

function stamp(): RequestStamp {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return {
    date: `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()}`,
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
  };
}

export type Partner = {
  id: string;
  name: string;
  tariff: string;
  ok: boolean;
  /** Where the link comes from in the Stammdaten Verknüpfung, e.g. Familie · Mutter or Konzern. */
  group: "Familie" | "Konzern";
  relation: string;
  /** Partner file the "anpassen" / row can open. */
  fileId?: PartnerId;
};

export type Bank = {
  id: string;
  name: string;
  bank: string;
  iban: string;
  hint?: string;
};

/**
 * Julia's Stammdaten Verknüpfungen that already pay a Maklervereinbarung (Figma 21165:29767, 21107:76293,
 * 21107:76360): her mother Johanna (Kundin, Honorar Privat), her father Karl (Privat Individuell – does not
 * cover others), and in the Konzern Lunixo AG (Business) and Lunixo Holding (Business Individuell).
 */
export const PARTNERS: Partner[] = [
  { id: "johanna", name: "Johanna Atkinson", tariff: "Privat", ok: true, group: "Familie", relation: "Mutter", fileId: "johanna" },
  { id: "karl", name: "Karl Atkinson", tariff: "Privat Individuell", ok: false, group: "Familie", relation: "Vater", fileId: "karl" },
  { id: "lunixo", name: "Lunixo AG", tariff: "Business", ok: true, group: "Konzern", relation: "Konzern", fileId: "lunixo" },
  { id: "lunixo-holding", name: "Lunixo Holding", tariff: "Business Individuell", ok: true, group: "Konzern", relation: "Konzern", fileId: "lunixo-holding" },
];

export const BANKS: Bank[] = [
  {
    id: "julia",
    name: "Julia Atkinson",
    bank: "Neon Bank",
    iban: "AT 2303 20002 0000 0002 0012",
  },
  {
    id: "lunixo-neon",
    name: "Lunixo AG",
    bank: "Neon Bank",
    iban: "AT 2303 20002 0000 0002 0012",
    hint: "Kein SEPA",
  },
  {
    id: "lunixo-astelo",
    name: "Lunixo AG,",
    bank: "Astelo Bank,",
    iban: "AT 5523 20002 0000 0002 0012",
  },
  {
    id: "john",
    name: "John Reed",
    bank: "Neon Bank",
    iban: "AT 2303 20002 0000 0002 0012",
  },
];

export const DOCUMENTS = [
  "Maklervereinbarung",
  "SEPA",
  "Vollmacht: Versicherungs.",
  "Vollmacht: Verhandl. m. Ver.",
];

/**
 * Textbausteine for Individuelle Vereinbarungen (Figma 21698:125831): a title and the clause. The texts end where
 * the Figma preview ends ("…"); the advisor completes them in the editor.
 */
/** Line between two Textbausteine in the agreement (and drawn as a rule in the summary). */
export const CLAUSE_SEPARATOR = "\n\n────────────────────\n\n";

/** Splits the agreement text into its clauses (the parts between separators). */
export const clausesOf = (text: string) => text.split(CLAUSE_SEPARATOR.trim()).map((part) => part.trim()).filter(Boolean);

export const TEXT_BLOCKS: { title: string; text: string }[] = [
  {
    title: "Alleinvermittlung",
    text: "Es wird vereinbart, dass für die Dauer dieser Maklervereinbarung sämtliche Dienstleistungen zu diesen Versicherungssparten ausschließlich über …",
  },
  {
    title: "Kündigungsverzicht der Maklervereinbarung",
    text: "Abweichend zu den in dieser Maklervereinbarung festgelegten Kündigungsbestimmungen wird vereinbart, dass der Kunde bis zum 31.12.2029 auf das Recht …",
  },
  {
    title: "Begrenzung der Maklervereinbarung auf bestimmte Sparten / Risiken",
    text: "Auf ausdrücklichen Wunsch des Kunden betreffen die Leistungen des Maklers ausschließlich die folgenden Versicherungssparten …",
  },
  {
    title: "Erhöhte Haftungssumme des Maklers",
    text: "Abweichend von den allgemeinen Haftungsbestimmungen dieser Maklervereinbarung wird vereinbart, dass die Haftung des Maklers für …",
  },
];

export const STEPS: { id: StepId; label: string; n?: string }[] = [
  { id: "tasks", label: "Offene Aufgaben" },
  { id: "comms", label: "Kommunikations-\ndaten", n: "1" },
  { id: "fee", label: "Honorar", n: "2" },
  { id: "terms", label: "Individuelle\nVereinbarungen", n: "3" },
  { id: "scope", label: "Leistungsumfang", n: "4" },
  { id: "docs", label: "Dokumentenfreigabe", n: "5" },
  { id: "sign", label: "Signaturen", n: "6" },
];

const STEP_IDS = STEPS.map((step) => step.id);
const WIDGET_KEY = "wino.widget.v1";

export const APPROVAL_STEPS: ApprovalStep[] = ["docs", "sign"];

export const APPROVAL_LABELS: Record<ApprovalStep, string> = {
  docs: "Dokumentenfreigabe",
  sign: "Signaturfreigabe",
};

type PartnerFile = {
  sections: Section[];
  versions: PersonVersion[];
  viewingVersionId: string;
  stammdatenBaseline: Section[] | null;
  stammdatenPublished: Section[] | null;
  /** A Maklervereinbarung was created for this partner — stays after the tab closes. */
  maklerCreated?: boolean;
  /** Its Signaturen step was approved: the four agreements move from Entwürfe to Gültig. */
  maklerFinished?: boolean;
};

const FAMILY_FILES: [PartnerId, string, string][] = [
  ["karl", "Karl", "Atkinson"],
  ["johanna", "Johanna", "Atkinson"],
  ["ash", "Ash", "Atkinson"],
  ["marcus", "Marcus", "Atkinson-Sullivan"],
  ["sophie", "Sophie", "Lang"],
  ["udo", "Udo", "Ladraida"],
  ["thomas-atkinson", "Thomas", "Atkinson"],
];

/** Every Atkinson (and Ashley) has an account of their own; Julia and Thomas already have theirs in the seed. */
const FAMILY_BANKS: Partial<Record<PartnerId, { institut: string; iban: string; bic: string }>> = {
  karl: { institut: "Raiffeisenbank Mondseeland", iban: "AT 3234 5000 0412 7788 01", bic: "RZOOAT2L345" },
  johanna: { institut: "Oberbank", iban: "AT 8115 0000 0721 0456 12", bic: "OBKLAT2L" },
  ash: { institut: "Sparkasse Mondsee", iban: "AT 2120 2050 0000 3311 45", bic: "SPMOAT21XXX" },
  marcus: { institut: "Bank Austria", iban: "AT 6112 0000 1043 5566 70", bic: "BKAUATWW" },
  ashley: { institut: "Salzburger Sparkasse", iban: "AT 4820 4040 0000 5871 23", bic: "SBGSAT2SXXX" },
};

/** Home → Bestand → Kunden: every demo customer is a Wino file from the start (opens, survives a reload, searchable). */
const DEMO_KUNDEN = demoKundenFiles();
DEMO_KUNDEN.forEach((entry) => registerPartner(entry.file));

const mailName = (text: string) =>
  text.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "");

/**
 * Every partner file can run a Maklervereinbarung: it needs a phone, a mail and a Postadresse in the Stammdaten,
 * and a company a contact person (Vertretungsbefugte Person). Seed files that lack them get them here.
 */
function withContactData(file: FilePartner, sections: Section[]): Section[] {
  const company = file.fileKind === "company";
  const seed = [...file.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const phone = file.phone ?? `+43 3699 2${String(100000 + (seed % 899999))}`;
  const host = mailName(file.name).split(".")[0];
  const mail = file.email ?? (company ? `office@${host}.demo` : `${mailName(file.name)}@mail-beispiel.demo`);
  const add: { area: string; card: Card }[] = [];
  const phones = commsOptions(sections, "phone");
  const mails = commsOptions(sections, "mail");
  const hasPerson = [...phones, ...mails].some((group) => group.person && group.person.tag !== "Kanal");
  if (!phones.length || !mails.length || (company && !hasPerson)) {
    const person = company ? `Mag. ${["Stefan Gruber", "Andrea Leitner", "Markus Hofer"][seed % 3]}` : file.name;
    add.push({
      area: "kontakte",
      card: {
        id: `kontakt-auto-${file.id}`,
        title: company ? "Geschäftsführung" : `Kontaktdaten von ${file.name.split(" ")[0]}`,
        blocks: [
          { kind: "person", tag: company ? "Kontaktperson" : partnerKindText(file.kind ?? "einfach"), name: person, sub: company ? "Geschäftsführung" : file.born ?? "" },
          {
            kind: "rows",
            rows: [
              { label: "Telefon", value: phone, icon: a.phone, action: true },
              { label: "Mail", value: company ? `${mailName(person.replace(/^Mag\.\s*/, ""))}@${host}.at` : mail, icon: a.mail, action: true },
            ],
          },
        ],
      },
    });
  }
  if (!commsOptions(sections, "post").length && file.address) {
    add.push({
      area: "adressen",
      card: {
        id: `adresse-auto-${file.id}`,
        icon: a.flag,
        title: company ? "Firmensitz" : "Hauptwohnsitz",
        blocks: [
          { kind: "rows", rows: [{ label: "Adresse", value: { kind: "link", text: file.address.join("\n") } }] },
          { kind: "badge", icon: a.house, caption: "Postadresse", text: "Diese Adresse ist die Postadresse" },
        ],
      },
    });
  }
  if (!add.length) return sections;
  return sections.map((section) => {
    const extra = add.filter((entry) => sectionIdForArea(entry.area as StammdatenAreaId) === section.id).map((entry) => entry.card);
    if (!extra.length) return section;
    const cards = [...section.cards.filter((card) => !card.empty), ...extra];
    return { ...section, cards };
  });
}

/** The partner a Kanal of this file belongs to: shown at the top of every Kanal card. */
const TEST_PERSON = "dave-vice";

export function channelOwner(file: FilePartner): ChannelOwner {
  const company = file.fileKind === "company";
  return { name: file.name, tag: partnerKindText(partnerKind(file)), sub: company ? (file.fn ? `FN ${file.fn}` : "-") : file.born ?? "-", company };
}

/**
 * Every Unternehmen has an Office Kanal card, always first and mandatory (it cannot be deleted; its head is locked).
 * A missing one is added (company phone + office mail); an "Office" card stored as a person becomes the Kanal; every
 * Kanal card shows the company at its top.
 */
export function withOfficeCard(file: FilePartner, sections: Section[]): Section[] {
  if (file.fileKind !== "company") return sections;
  const owner = channelOwner(file);
  return sections.map((section) => {
    if (section.id !== sectionIdForArea("kontakte")) return section;
    const live = section.cards.filter((card) => !card.empty);
    const asChannel = (card: Card) => {
      const form = contactForm(card);
      const office = /office/i.test(form.bezeichnung) && (form.kind === "kanal" || !form.partner || form.partner === file.name);
      return form.kind === "kanal" || office ? applyContact(card, { ...form, kind: "kanal", partner: "" }, card.draft, owner) : card;
    };
    const cards = live.map(asChannel);
    const officeAt = cards.findIndex((card) => /office/i.test(card.title ?? "") && contactForm(card).kind === "kanal");
    if (officeAt > 0) cards.unshift(...cards.splice(officeAt, 1));
    if (officeAt < 0) {
      const host = mailName(file.name).split(".")[0];
      const seed = [...file.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
      cards.unshift(
        applyContact(
          { id: `kontakt-office-${file.id}` },
          {
            kind: "kanal",
            partner: "",
            bezeichnung: "Office",
            notiz: "Für alle Fragen rundum die Firma.",
            phones: [{ value: file.phone && !isMobileNumber(file.phone) ? file.phone : `+43 3699 1${String(100000 + (seed % 899999))}`, note: "", extra: "Festnetz" }],
            mails: [{ value: `office@${host}.demo`, note: "" }],
            websites: [],
          },
          false,
          owner,
        ),
      );
    }
    return { ...section, cards };
  });
}

function initialPartnerFiles(): Record<PartnerId, PartnerFile> {
  // Accounts linked from another partner (e.g. Thomas Atkinson's Sparkasse in Julia's file) also sit in the owner's profile.
  const kunden = Object.fromEntries(
    DEMO_KUNDEN.map((entry) => [
      entry.file.id,
      { sections: withOfficeCard(entry.file, entry.sections), versions: entry.versions, viewingVersionId: entry.viewingVersionId, stammdatenBaseline: null, stammdatenPublished: null },
    ]),
  );
  const seeded = linkBankOwners(seedPartnerFiles(), Object.values(FILE_PARTNERS)) as Record<PartnerId, PartnerFile>;
  const completed = Object.fromEntries(
    Object.entries(seeded).map(([id, entry]) => [id, { ...entry, sections: withOfficeCard(getPartner(id), withContactData(getPartner(id), entry.sections)) }]),
  ) as Record<PartnerId, PartnerFile>;
  return { ...completed, ...kunden };
}

function withFamilyBank(id: PartnerId, name: string, sections: Section[]): Section[] {
  const bank = FAMILY_BANKS[id];
  if (!bank) return sections;
  return withOwnBank(sections, `bank-${id}`, { person: name, ...bank, notiz: "", files: [] });
}

function seedPartnerFiles(): Record<PartnerId, PartnerFile> {
  return {
    julia: {
      sections: cloneSections(),
      versions: INITIAL_VERSIONS,
      viewingVersionId: INITIAL_VERSIONS[INITIAL_VERSIONS.length - 1]?.id ?? INITIAL_VERSIONS[0].id,
      stammdatenBaseline: null,
      stammdatenPublished: null,
    },
    ashley: {
      sections: withFamilyBank("ashley", "Ashley Johnson", cloneAshleySections()),
      versions: ASHLEY_VERSIONS,
      viewingVersionId: ASHLEY_VERSIONS[0].id,
      stammdatenBaseline: null,
      stammdatenPublished: null,
    },
    lunixo: {
      sections: cloneLunixoSections(),
      versions: lunixoVersions(),
      viewingVersionId: "lunixo-v1",
      stammdatenBaseline: null,
      stammdatenPublished: null,
    },
    "lunixo-holding": {
      sections: cloneCompanySections("Lunixo", "Holding", "partner-lunixo-holding", {
        name: "Lunixo Holding",
        city: "Salzburg",
        fn: "63241",
      }),
      versions: blankFileVersions("Lunixo", "Holding", "partner-lunixo-holding", "lunixo-holding-v1"),
      viewingVersionId: "lunixo-holding-v1",
      stammdatenBaseline: null,
      stammdatenPublished: null,
    },
    // Kunde with a signed Maklervereinbarung and complete Stammdaten (Prüfmodus demo).
    thomas: {
      sections: cloneThomasSections(),
      versions: thomasVersions(),
      viewingVersionId: "t08",
      stammdatenBaseline: null,
      stammdatenPublished: null,
      maklerCreated: true,
    },
    "lunixo-immobilien": {
      sections: cloneCompanySections("Lunixo Immobilien", "GmbH", "partner-lunixo-immobilien", {
        name: "Lunixo Immobilien GmbH",
        city: "Linz",
      }),
      versions: blankFileVersions("Lunixo Immobilien", "GmbH", "partner-lunixo-immobilien", "lunixo-immobilien-v1"),
      viewingVersionId: "lunixo-immobilien-v1",
      stammdatenBaseline: null,
      stammdatenPublished: null,
    },
    ...Object.fromEntries(
      FAMILY_FILES.map(([id, vorname, nachname]) => [
        id,
        {
          sections: withFamilyBank(
            id,
            `${vorname} ${nachname}`,
            id === "udo" ? cloneUdoSections() : cloneAshleySections(vorname, nachname, `partner-${id}`),
          ),
          versions: id === "ash" ? ashVersions() : blankFileVersions(vorname, nachname, `partner-${id}`, `${id}-v1`),
          viewingVersionId: id === "ash" ? "ash-v7" : `${id}-v1`,
          stammdatenBaseline: null,
          stammdatenPublished: null,
        },
      ]),
    ),
  } as Record<PartnerId, PartnerFile>;
}

function useWorkflowState() {
  // A fresh start (no route) lands on Management: Winter Versicherung → HRM.
  const [initialRoute] = useState(() => hashToRoute(window.location.hash.replace(/^#\/?/, "") ? window.location.hash : "#/management/hrm/dashboard"));
  const [activeStep, setActiveStep] = useState<StepId>(initialRoute.activeStep ?? "tasks");
  const [done, setDone] = useState<Partial<Record<StepId, boolean>>>({});

  const [model, setModel] = useState<Model>("privat");
  const [billing, setBilling] = useState<"next" | "custom">("custom");
  const [payment, setPayment] = useState<"debit" | "invoice">("debit");
  const [delivery, setDelivery] = useState<"email" | "post">("email");
  const [amount] = useState("EUR 120,00");
  // Unternehmen: own Honorarbetrag (Business, min. EUR 300,00) and Zahlweise (Figma 21095:72749, 21232:21124).
  const [businessAmount, setBusinessAmount] = useState("EUR 1.200,00");
  const [frequency, setFrequency] = useState<Frequency>("yearly");
  const [day, setDay] = useState("01");
  // Erstmalige Verrechnung: next 1st of a month by default (only future dates are allowed).
  const [month, setMonth] = useState(() => String(((new Date().getMonth() + 1) % 12) + 1).padStart(2, "0"));
  const [year, setYear] = useState(() => String(new Date().getFullYear() + (new Date().getMonth() === 11 ? 1 : 0)));
  const [dueDay, setDueDay] = useState("01");
  const [dueMonth, setDueMonth] = useState("01");
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  // An open dropdown closes on a click outside of it (any .dropdown) or on Escape.
  useEffect(() => {
    if (!openMenu) return;
    const onDown = (event: MouseEvent) => {
      if (!(event.target as Element).closest?.(".dropdown")) setOpenMenu(null);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpenMenu(null);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [openMenu]);
  // Julia has Verknüpfungen (Familie, Konzern); other files start without and show the empty state.
  // A Lunixo company file sees its Konzern links (without itself).
  const [partners, setPartners] = useState<Partner[]>(() => {
    const id = initialRoute.partnerId ?? "julia";
    if (id === "julia") return PARTNERS;
    if (id.startsWith("lunixo")) return PARTNERS.filter((partner) => partner.group === "Konzern" && partner.fileId !== id);
    return [];
  });
  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [bankId, setBankId] = useState("julia");
  const [paymentTerm, setPaymentTerm] = useState("14");
  const [invoiceNote, setInvoiceNote] = useState("");
  const [customNote, setCustomNote] = useState(
    "Wurde Aufgrund der privaten Lebensverhältnisse genehmigt, dass kein Honorar fällig ist.",
  );
  const [wicoDeviationOn, setWicoDeviationOnState] = useState(false);
  const [wicoDeviationNote, setWicoDeviationNoteState] = useState("");
  const wicoNoteRef = useRef("");
  wicoNoteRef.current = wicoDeviationNote;
  const wicoCommitted = useRef({ on: false, note: "" });

  const [textBlock, setTextBlock] = useState<string | null>(null);
  const [termsText, setTermsText] = useState("");
  /** "Individuelle Vereinbarung erstellen": on by default; off means the step needs nothing. */
  const [termsOn, setTermsOn] = useState(true);

  const [activeDoc, setActiveDoc] = useState(0);
  const [docsApproval, setDocsApproval] = useState<Approval>("idle");
  /** Who signs the documents: the open partner unless someone else was picked. */
  const [docSignerPick, setDocSigner] = useState<string | null>(null);

  const [signMode, setSignMode] = useState<SignMode>("upload");
  const [signFile, setSignFile] = useState<string | null>(null);
  const [signature, setSignature] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [signDay, setSignDay] = useState("24");
  const [signMonth, setSignMonth] = useState("11");
  const [signYear, setSignYear] = useState("2027");
  /** Gegenzeichnung durch Makler Winter. The agreement is valid from the later of both signatures. */
  const [winterSignDay, setWinterSignDay] = useState("");
  const [winterSignMonth, setWinterSignMonth] = useState("");
  const [winterSignYear, setWinterSignYear] = useState("");
  const [signApproval, setSignApproval] = useState<Approval>("idle");
  const [previewTab, setPreviewTab] = useState<"original" | "signed">("signed");

  const [pdfOpen, setPdfOpen] = useState(false);

  const [view, setView] = useState<View>(initialRoute.view);
  /** Fee whose invoice workflow is open beside its partner tab. */
  const [rechnungFeeId, setRechnungFeeId] = useState<string | null>(initialRoute.rechnungFeeId ?? null);
  /** The view that was open before "Mein Bereich"; its tab stays open next to it. */
  /** Whose Forderungen the Inkasso area lists: the Honorar partner the user came from ("" = the first open one). */
  const [inkassoPartnerId, setInkassoPartnerId] = useState("");
  const [meinBereichFrom, setMeinBereichFrom] = useState<View | null>(null);
  /** "Mein Bereich" is a tab of its own that stays open next to the others until it is closed. */
  const [meinBereichOpen, setMeinBereichOpen] = useState(initialRoute.view === "meinBereich");
  /** "Admin" (profile menu) is a tab of its own too, like "Mein Bereich". */
  const [adminOpen, setAdminOpen] = useState(initialRoute.view === "admin");
  const [adminFrom, setAdminFrom] = useState<View | null>(null);
  /** Employee tabs (opened from the Mitarbeiter side nav): the open ones, the shown one, and where it was opened from. */
  // The test Bewerber Dave Vice (fresh, only Vor- / Nachname; seeded in MitarbeiterCreate.tsx) is open on every start.
  const [mitarbeiterTabs, setMitarbeiterTabs] = useState<string[]>(() => [...new Set([...(initialRoute.mitarbeiterId ? [initialRoute.mitarbeiterId] : []), TEST_PERSON])]);
  const [mitarbeiterId, setMitarbeiterId] = useState<string | null>(initialRoute.mitarbeiterId ?? null);
  const [mitarbeiterFrom, setMitarbeiterFrom] = useState<View | null>(null);
  /** Department tabs (open icon on a department in the Mitarbeiter side nav): slugs of the Abteilungen. */
  const [abteilungTabs, setAbteilungTabs] = useState<string[]>(initialRoute.abteilungId ? [initialRoute.abteilungId] : []);
  const [abteilungId, setAbteilungId] = useState<string | null>(initialRoute.abteilungId ?? null);
  const [abteilungFrom, setAbteilungFrom] = useState<View | null>(null);
  const [meinBereichNav, setMeinBereichNav] = useState(initialRoute.view === "meinBereich" && initialRoute.nav ? initialRoute.nav : { area: "Mein Bereich", page: "Dashboard" });
  /** Management: Bestand (Freigaben …) or HRM (Anträge …), and the list tab. In the URL. */
  /** Kommunikationsdaten of the Maklervereinbarung per partner: picked from the Stammdaten, empty ("Auswahl") at first. */
  const [commsChoices, setCommsChoices] = useState<Record<string, CommsChoice>>({});
  const [managerNav, setManagerNav] = useState<ManagerNav>(initialRoute.managerNav ?? { area: "hrm", tab: "dashboard" });
  /** The home area behind the logo: Planner, Kommunikation, Bestand, Wissen. */
  const [homeFrom, setHomeFrom] = useState<View | null>(null);
  /** Management (Bestandsmanager, Finanzen) is a tab like the partner files: it stays in the header until it is closed. */
  // Open from the start (on HRM), also when the app starts on another page.
  const [managementOpen, setManagementOpen] = useState(true);
  const [lastManagementView, setLastManagementView] = useState<View>(
    MANAGEMENT_VIEWS.includes(initialRoute.view ?? "person") ? (initialRoute.view as View) : "manager",
  );
  const [homeNav, setHomeNav] = useState(initialRoute.view === "home" && initialRoute.nav ? initialRoute.nav : { area: "Planner", page: "Kalender" });
  /** The right-hand widget bar, switched on from the profile menu. */
  const [widgetOn, setWidgetOn] = useState(() => localStorage.getItem(WIDGET_KEY) === "1");
  useEffect(() => {
    localStorage.setItem(WIDGET_KEY, widgetOn ? "1" : "0");
  }, [widgetOn]);
  /** A partner profile opened from the Forderungen tables stays as a second tab next to the Management tab. */
  const [finanzenProfileOpen, setFinanzenProfileOpen] = useState(false);
  const [finanzenPage, setFinanzenPage] = useState<FinanzenPage>(initialRoute.finanzenPage ?? "month");
  const [finanzenMonth, setFinanzenMonth] = useState(initialRoute.finanzenMonth ?? "2027-04");
  const [finanzenStep, setFinanzenStep] = useState<HonorarStepKey>(initialRoute.finanzenStep ?? "status");
  const [finanzenPartnerId, setFinanzenPartnerId] = useState(initialRoute.finanzenPartnerId ?? "");
  const [finanzenYear, setFinanzenYear] = useState(initialRoute.finanzenYear ?? "");
  const [personModule, setPersonModule] = useState<PersonModule>(
    () => initialRoute.personModule ?? "dashboard",
  );
  const [personArea, setPersonArea] = useState<PersonArea>(
    () =>
      initialRoute.personArea ??
      (initialRoute.partnerId === "ashley" ? "maklermandat" : "stammdaten"),
  );
  const [filePartnerId, setFilePartnerId] = useState<PartnerId>(() => initialRoute.partnerId ?? "julia");
  const [openFileIds, setOpenFileIds] = useState<PartnerId[]>(() => [initialRoute.partnerId ?? "julia"]);
  const [konzernHubId, setKonzernHubId] = useState<string | null>(null);
  const [konzernHubFrom, setKonzernHubFrom] = useState<View | null>(null);
  const [fileAreas, setFileAreas] = useState<Partial<Record<PartnerId, StammdatenAreaId>>>({});
  const [ashleyConverted, setAshleyConverted] = useState(false);
  // Bumped by every Umwandlung so everything reading partnerKind re-renders.
  const [, setConversions] = useState(0);
  const [partnerFiles, setPartnerFiles] = useState<Record<string, PartnerFile>>(initialPartnerFiles);
  const [partnerCreateOpen, setPartnerCreateOpen] = useState(false);
  const [extraPartners, setExtraPartners] = useState<FilePartner[]>(() => DEMO_KUNDEN.map((entry) => entry.file));
  const file = partnerFiles[filePartnerId] ?? partnerFiles.julia;
  // A finished Maklervereinbarung makes the partner a Kunde everywhere (chip, lists, search, dashboard).
  for (const [id, state] of Object.entries(partnerFiles)) if (state.maklerFinished) markKunde(id);
  const { sections, versions, viewingVersionId, stammdatenBaseline, stammdatenPublished } = file;
  const sectionsRef = useRef(sections);
  sectionsRef.current = sections;
  const [stammdatenArea, setStammdatenArea] = useState<StammdatenAreaId>(
    initialRoute.stammdatenArea ?? "personendaten",
  );
  const [stammdatenCardId, setStammdatenCardId] = useState<string | null>(
    initialRoute.stammdatenCardId ?? null,
  );
  const [leavePrompt, setLeavePrompt] = useState(false);
  const [leaveDest, setLeaveDest] = useState<"person" | "workflow" | "stay">("person");
  const [versionHistoryOpen, setVersionHistoryOpen] = useState(false);
  /** Verlauf → Zeitraum "Als Ansicht öffnen": the file as of the range end, areas marked by changes inside it. */
  const [standRange, setStandRange] = useState<{ from: string; to: string } | null>(null);
  const [versionSaveError, setVersionSaveError] = useState<string | null>(null);
  /** Who granted a step: yourself via the shortcut, or the Bestandsmanager. */
  const [grantedBy, setGrantedBy] = useState<Partial<Record<ApprovalStep, "self" | "manager">>>({});
  /** When each request was sent, shown in the Bestandsmanager's list. */
  const [requestedAt, setRequestedAt] = useState<Partial<Record<ApprovalStep, RequestStamp>>>({});
  /** The advisor's note to the Bestandsmanager, captured when requesting. */
  const [requestNote, setRequestNote] = useState<Partial<Record<ApprovalStep, string>>>({});
  /** The Bestandsmanager's note back to the advisor, captured when deciding. */
  const [decisionNote, setDecisionNote] = useState<Partial<Record<ApprovalStep, string>>>({});
  /** When each request was decided, shown alongside the Bestandsmanager's note. */
  const [decidedAt, setDecidedAt] = useState<Partial<Record<ApprovalStep, RequestStamp>>>({});
  /** Comments typed into the Kommentare thread, per step. */
  const [comments, setComments] = useState<Partial<Record<ApprovalStep, PostedComment[]>>>({});
  /** The step to return to once the Bestandsmanager is done. */
  const [returnStep, setReturnStep] = useState<ApprovalStep | null>(null);
  /** The request currently open in the Bestandsmanager's review modal. */
  const [reviewStep, setReviewStep] = useState<ApprovalStep | null>(null);
  /** The id of the request opened as a full Freigabe page. */
  const [freigabeId, setFreigabeId] = useState<string | null>(initialRoute.freigabeId ?? null);
  /** Partner shown on the Freigabe tab while it is parked behind another tab. */
  const [freigabeName, setFreigabeName] = useState<string | null>(null);
  const [workflowPane, setWorkflowPane] = useState<WorkflowPane>(
    initialRoute.workflowPane ?? "workflow",
  );
  /** Parked Maklervereinbarung tab: stays visible on Person until the tab is closed. */
  const [maklerOpen, setMaklerOpen] = useState(
    () =>
      initialRoute.view === "workflow" ||
      initialRoute.view === "manager" ||
      initialRoute.view === "freigabe",
  );

  function setSections(update: Section[] | ((current: Section[]) => Section[])) {
    setPartnerFiles((all) => {
      const current = all[filePartnerId];
      return {
        ...all,
        [filePartnerId]: {
          ...current,
          sections: typeof update === "function" ? update(current.sections) : update,
        },
      };
    });
  }

  function setVersions(update: PersonVersion[] | ((current: PersonVersion[]) => PersonVersion[])) {
    setPartnerFiles((all) => {
      const current = all[filePartnerId];
      return {
        ...all,
        [filePartnerId]: {
          ...current,
          versions: typeof update === "function" ? update(current.versions) : update,
        },
      };
    });
  }

  function setViewingVersionId(update: string | ((current: string) => string)) {
    setPartnerFiles((all) => {
      const current = all[filePartnerId];
      return {
        ...all,
        [filePartnerId]: {
          ...current,
          viewingVersionId: typeof update === "function" ? update(current.viewingVersionId) : update,
        },
      };
    });
  }

  function setStammdatenBaseline(
    update: Section[] | null | ((current: Section[] | null) => Section[] | null),
  ) {
    setPartnerFiles((all) => {
      const current = all[filePartnerId];
      return {
        ...all,
        [filePartnerId]: {
          ...current,
          stammdatenBaseline:
            typeof update === "function" ? update(current.stammdatenBaseline) : update,
        },
      };
    });
  }

  function setStammdatenPublished(
    update: Section[] | null | ((current: Section[] | null) => Section[] | null),
  ) {
    setPartnerFiles((all) => {
      const current = all[filePartnerId];
      return {
        ...all,
        [filePartnerId]: {
          ...current,
          stammdatenPublished:
            typeof update === "function" ? update(current.stammdatenPublished) : update,
        },
      };
    });
  }

  /** The first write replaces the entry so the back button does not land on a bare URL. */
  const hashWritten = useRef(false);
  useEffect(() => {
    const next = routeToHash({
      view,
      activeStep,
      freigabeId: freigabeId ?? undefined,
      stammdatenArea,
      stammdatenCardId: stammdatenCardId ?? undefined,
      workflowPane,
      personModule,
      personArea,
      partnerId: filePartnerId,
      konzernHubId: konzernHubId ?? undefined,
      finanzenPage,
      finanzenMonth,
      finanzenStep,
      finanzenPartnerId,
      finanzenYear,
      rechnungFeeId: rechnungFeeId ?? undefined,
      nav: view === "home" ? homeNav : view === "meinBereich" ? meinBereichNav : undefined,
      managerNav,
      mitarbeiterId: mitarbeiterId ?? undefined,
      abteilungId: abteilungId ?? undefined,
    });
    if (window.location.hash === next) {
      hashWritten.current = true;
      return;
    }
    if (hashWritten.current) window.location.hash = next;
    else window.history.replaceState(null, "", next);
    hashWritten.current = true;
  }, [
    view,
    activeStep,
    freigabeId,
    stammdatenArea,
    stammdatenCardId,
    workflowPane,
    personModule,
    personArea,
    filePartnerId,
    konzernHubId,
    finanzenPage,
    finanzenMonth,
    finanzenStep,
    finanzenPartnerId,
    finanzenYear,
    rechnungFeeId,
    homeNav,
    meinBereichNav,
    managerNav,
    mitarbeiterId,
    abteilungId,
  ]);

  useEffect(() => {
    function applyHash() {
      const route = hashToRoute(window.location.hash);
      setView(route.view);
      if (route.activeStep) setActiveStep(route.activeStep);
      // A Freigabe left for another page stays parked; only a link to one opens it.
      if (route.freigabeId) setFreigabeId(route.freigabeId);
      if (route.stammdatenArea) setStammdatenArea(route.stammdatenArea);
      setStammdatenCardId(route.stammdatenCardId ?? null);
      setWorkflowPane(route.workflowPane ?? "workflow");
      if (route.view === "person") setPersonModule(route.personModule ?? "profil");
      if (route.personArea) setPersonArea(route.personArea);
      if (route.partnerId) setFilePartnerId(route.partnerId);
      setKonzernHubId(route.konzernHubId ?? null);
      if (route.view === "workflow") setMaklerOpen(true);
      if (route.view === "rechnung" && route.rechnungFeeId) setRechnungFeeId(route.rechnungFeeId);
      if (route.view === "home" && route.nav) setHomeNav(route.nav);
      if (route.view === "meinBereich" && route.nav) {
        setMeinBereichNav(route.nav);
        setMeinBereichOpen(true);
      }
      if (route.managerNav) setManagerNav(route.managerNav);
      if (route.view === "abteilung" && route.abteilungId) {
        const id = route.abteilungId;
        setAbteilungId(id);
        setAbteilungTabs((tabs) => (tabs.includes(id) ? tabs : [...tabs, id]));
      }
      if (route.view === "mitarbeiter" && route.mitarbeiterId) {
        const id = route.mitarbeiterId;
        setMitarbeiterId(id);
        setMitarbeiterTabs((tabs) => (tabs.includes(id) ? tabs : [...tabs, id]));
      }
      if (route.view === "finanzen") {
        setFinanzenPage(route.finanzenPage ?? "month");
        if (route.finanzenMonth) setFinanzenMonth(route.finanzenMonth);
        if (route.finanzenStep) setFinanzenStep(route.finanzenStep);
        setFinanzenPartnerId(route.finanzenPartnerId ?? "");
        setFinanzenYear(route.finanzenYear ?? "");
      }
    }
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, []);

  useEffect(() => {
    setOpenFileIds((ids) => (ids.includes(filePartnerId) ? ids : [...ids, filePartnerId]));
  }, [filePartnerId]);

  useEffect(() => {
    if (view !== "stammdaten") return;
    setFileAreas((current) => (current[filePartnerId] === stammdatenArea ? current : { ...current, [filePartnerId]: stammdatenArea }));
  }, [view, filePartnerId, stammdatenArea]);

  useEffect(() => {
    if (view !== "stammdaten") return;
    const snapshot = sectionsRef.current;
    setStammdatenBaseline((current) => current ?? structuredClone(snapshot));
    setStammdatenPublished((current) => current ?? publishedSnapshot(snapshot));
    verknuepfungSave().snapshot();
  }, [view, filePartnerId]);

  const selectedPartner = partners.find((partner) => partner.id === partnerId) ?? null;
  // Julia keeps the Figma test banks; every other partner offers its own Stammdaten Bankverbindungen.
  const banks: Bank[] =
    filePartnerId === "julia"
      ? BANKS
      : (sections.find((section) => section.id === "bankverbindungen")?.cards ?? [])
          .filter((card) => !card.empty)
          .map((card) => {
            const form = bankForm(card);
            return { id: card.id, name: form.person || card.title || "Bankverbindung", bank: form.institut, iban: form.iban };
          });
  const selectedBank: Bank | null = banks.find((bank) => bank.id === bankId) ?? banks[0] ?? null;

  const modelLabel = useMemo(() => {
    if (model === "partner") return "bei anderem Partner mit umfasst";
    if (model === "custom") return "Individuell";
    return getPartner(filePartnerId).fileKind === "company" ? "Business" : "Privat";
  }, [model, filePartnerId]);

  function markDone(step: StepId) {
    setDone((current) => ({ ...current, [step]: true }));
  }

  function goTo(step: StepId) {
    setActiveStep(step);
    setOpenMenu(null);
  }

  function goNext() {
    markDone(activeStep);
    const index = STEP_IDS.indexOf(activeStep);
    const next = STEP_IDS[index + 1];
    if (next) goTo(next);
  }

  function goBack() {
    const index = STEP_IDS.indexOf(activeStep);
    const previous = STEP_IDS[index - 1];
    if (previous) goTo(previous);
  }

  function toggleMenu(menu: OpenMenu) {
    setOpenMenu((current) => (current === menu ? null : menu));
  }

  function chooseModel(next: Model) {
    setModel(next);
    setOpenMenu(null);
    if (next !== "partner") setPartnerId(null);
  }

  /**
   * The signed artefact only exists once a file is uploaded or a signature is drawn.
   * Missing consent does not block the Freigabe — it only triggers a warning first.
   */
  const hasSignature = signMode === "upload" ? Boolean(signFile) : Boolean(signature);
  /** Signaturen can only be released once steps 1–4 are done and the Dokumentenfreigabe is granted. */
  const signReady =
    docsApproval === "granted" && (["comms", "fee", "terms", "scope"] as StepId[]).every((id) => done[id]);
  /** The partner whose Signatur-Freigabe was requested: deciding it later finishes that partner's agreement. */
  const signRequestFor = useRef<PartnerId | null>(null);

  const approvalOf = (step: ApprovalStep) => (step === "docs" ? docsApproval : signApproval);

  function setApprovalOf(step: ApprovalStep, value: Approval) {
    if (step === "docs") setDocsApproval(value);
    else setSignApproval(value);
  }

  /** Requests still waiting for a decision — this is the Bestandsmanager's inbox. */
  const openRequests = APPROVAL_STEPS.filter((step) => approvalOf(step) === "requested");

  /** Hand the step off to the Bestandsmanager and switch into their workspace. */
  function requestApproval(step: ApprovalStep, note = "") {
    if (step === "sign") {
      if (!signReady) return;
      signRequestFor.current = filePartnerId;
    }
    setApprovalOf(step, "requested");
    setRequestedAt((current) => ({ ...current, [step]: stamp() }));
    setRequestNote((current) => ({ ...current, [step]: note }));
    setDecisionNote((current) => ({ ...current, [step]: undefined }));
    setDecidedAt((current) => ({ ...current, [step]: undefined }));
    setReturnStep(step);
    setOpenMenu(null);
    setPdfOpen(false);
    setView("manager");
  }

  /** Grant without a handoff ("Freigabe selbst erteilen"). */
  function grantApproval(step: ApprovalStep) {
    if (step === "sign" && !signReady) return;
    setApprovalOf(step, "granted");
    setGrantedBy((current) => ({ ...current, [step]: "self" }));
    markDone(step);
    if (step === "sign") markMaklerFinished();
  }

  function addComment(step: ApprovalStep, person: PostedComment["person"], text: string) {
    const posted: PostedComment = { person, text, at: stamp() };
    setComments((current) => ({ ...current, [step]: [...(current[step] ?? []), posted] }));
  }

  /** Rewrites one of the posted comments, keeping its author and timestamp. */
  function editComment(step: ApprovalStep, index: number, text: string) {
    setComments((current) => ({
      ...current,
      [step]: (current[step] ?? []).map((entry, at) => (at === index ? { ...entry, text } : entry)),
    }));
  }

  function removeComment(step: ApprovalStep, index: number) {
    setComments((current) => ({
      ...current,
      [step]: (current[step] ?? []).filter((_, at) => at !== index),
    }));
  }

  function decideRequest(step: ApprovalStep, decision: "granted" | "rejected", note = "") {
    setApprovalOf(step, decision);
    setDecisionNote((current) => ({ ...current, [step]: note }));
    setDecidedAt((current) => ({ ...current, [step]: stamp() }));
    if (decision === "granted") {
      setGrantedBy((current) => ({ ...current, [step]: "manager" }));
      markDone(step);
      if (step === "sign") markMaklerFinished(signRequestFor.current ?? filePartnerId);
    }
    if (step === "sign") signRequestFor.current = null;
    setReviewStep(null);
    leaveManager(step);
  }

  /** Back to the workflow. Undecided requests stay pending. */
  function exitToWorkflow(step?: ApprovalStep) {
    setFinanzenProfileOpen(false);
    const target = step ?? returnStep;
    if (target) setActiveStep(target);
    setReturnStep(null);
    setReviewStep(null);
    setWorkflowPane("workflow");
    setMaklerOpen(true);
    setView("workflow");
  }

  function leaveManager(step?: ApprovalStep) {
    if (hasStammdatenDrafts()) {
      setLeaveDest("workflow");
      setLeavePrompt(true);
      return;
    }
    if (stammdatenBaseline) {
      setStammdatenBaseline(null);
      if (!hasUnpublishedStammdaten()) setStammdatenPublished(null);
    }
    exitToWorkflow(step);
  }

  /** Open one request from the Bestandsmanager's list as its own page. */
  function openFreigabe(id: string, partnerName?: string) {
    setFreigabeId(id);
    if (partnerName) setFreigabeName(partnerName);
    setView("freigabe");
  }

  /** Back to the Management list; the open Freigabe stays parked as its own tab. */
  function parkFreigabe() {
    setView("manager");
  }

  /** Closes the Freigabe tab only, wherever it is parked. */
  function dropFreigabe() {
    setFreigabeId(null);
    setFreigabeName(null);
    if (view === "freigabe") setView("manager");
  }

  /** Opens the person file. Open workflow tabs stay parked until their own close control. */
  function openPerson() {
    setView("person");
  }

  function ensureFileTab(id: PartnerId) {
    // Next to the current file when that tab is open; a closed file (e.g. Julia after closing her tab) stays closed.
    setOpenFileIds((ids) => {
      if (ids.includes(id)) return ids;
      const at = ids.indexOf(filePartnerId);
      return at < 0 ? [...ids, id] : [...ids.slice(0, at + 1), id, ...ids.slice(at + 1)];
    });
  }

  /**
   * Bankverbindung: a Wino partner other than the current file and the accounts in their own profile.
   * Null when the name is no Wino partner (their bank data has to be added in their own file first).
   */
  function bankAccountsOf(name: string): { partner: FilePartner; accounts: BankForm[] } | null {
    const key = name.trim().toLowerCase();
    const partner = [...Object.values(FILE_PARTNERS), ...extraPartners].find((entry) => entry.name.toLowerCase() === key);
    if (!partner) return null;
    return { partner, accounts: ownBankAccounts(partnerFiles[partner.id]?.sections ?? [], partner.name) };
  }

  /** Opens a partner as a tab. A freshly opened partner starts on its Dashboard. */
  /**
   * Privatperson Kontakte: a contact that is itself a partner with a file takes its Kontaktdaten from that
   * origin file. Returns the origin partner and its own contact card (null when it has none yet).
   */
  function originContact(name: string): { partnerId: PartnerId; name: string; form: ContactForm | null } | null {
    const key = name.trim().toLowerCase();
    if (!key) return null;
    const origin = [...Object.values(FILE_PARTNERS), ...extraPartners].find((entry) => entry.name.toLowerCase() === key);
    if (!origin || origin.id === filePartnerId) return null;
    const source = partnerFiles[origin.id]?.sections;
    if (!source) return null;
    const cards = source.find((section) => section.id === "kontakte")?.cards.filter((card) => !card.empty) ?? [];
    const own =
      cards.find((card) => {
        const person = card.blocks?.find((block) => block.kind === "person");
        return person?.kind === "person" && person.name.trim().toLowerCase() === key;
      }) ?? null;
    return { partnerId: origin.id, name: origin.name, form: own ? contactForm(own) : null };
  }

  function openPartner(id: PartnerId) {
    // An open file comes back where it was left; a newly opened one starts on its Dashboard.
    const wasOpen = openFileIds.includes(id);
    recordOpen(id);
    ensureFileTab(id);
    setFilePartnerId(id);
    setPersonModule(wasOpen ? getKept<PersonModule>(`file.${id}.module`, "dashboard") : "dashboard");
    setPersonArea(id === "ashley" ? "maklermandat" : "stammdaten");
    setVersionHistoryOpen(false);
    setView("person");
  }

  /** Forderungen tables: opens the Honorar partner's own file as a tab, on its Dashboard. */
  function openHonorarPartner(partner: HonorarPartner) {
    const seq = 90000 + [...partner.id].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 9999, 0);
    const id = `neu-${seq}` as PartnerId;
    if (!extraPartners.some((entry) => entry.id === id)) {
      const built = buildHonorarPartner(partner, seq);
      registerPartner(built.file);
      setExtraPartners((all) => [...all, built.file]);
      setPartnerFiles((all) => ({
        ...all,
        [id]: {
          sections: built.sections,
          versions: built.versions,
          viewingVersionId: built.viewingVersionId,
          stammdatenBaseline: null,
          stammdatenPublished: null,
        },
      }));
    }
    openPartner(id);
  }

  /** Park the current file and open the other partner's Stammdaten workflow at Verknüpfung. */
  function openPartnerBeside(id: PartnerId) {
    if (id === filePartnerId) {
      openStammdaten("verknuepfung");
      return;
    }
    ensureFileTab(id);
    setFileAreas((current) => ({ ...current, [filePartnerId]: stammdatenArea, [id]: "verknuepfung" }));
    openStammdaten("verknuepfung", undefined, id);
  }

  function openKonzernHub(id: string) {
    setKonzernHubFrom(view);
    setKonzernHubId(id);
    setView("konzernHub");
  }

  function closeKonzernHub() {
    const from = konzernHubFrom;
    setKonzernHubId(null);
    setKonzernHubFrom(null);
    if (view !== "konzernHub") return;
    if (from === "stammdaten") setView("stammdaten");
    else if (from && from !== "konzernHub") setView(from);
    else setView("person");
  }

  function activateKonzernHub() {
    if (!konzernHubId) return;
    setView("konzernHub");
  }

  function activateFile(id: PartnerId) {
    if (id === filePartnerId) {
      if (view === "konzernHub") {
        if (konzernHubFrom === "stammdaten") setView("stammdaten");
        else if (konzernHubFrom && konzernHubFrom !== "konzernHub") setView(konzernHubFrom);
        else setView("person");
      } else if (view !== "person" && view !== "stammdaten" && view !== "workflow") {
        // From Home or Management: back into the file that is already current.
        setView(fileAreas[id] ? "stammdaten" : "person");
      }
      return;
    }
    setFileAreas((current) => ({ ...current, [filePartnerId]: stammdatenArea }));
    const area = fileAreas[id];
    if (area) {
      openStammdaten(area, undefined, id);
      return;
    }
    setFilePartnerId(id);
    setPersonModule(getKept<PersonModule>(`file.${id}.module`, "dashboard"));
    setPersonArea(id === "ashley" ? "maklermandat" : "stammdaten");
    setView("person");
  }

  /** Closes a partner tab that is parked beside Management, without leaving Management. */
  function dropFileTab(id: PartnerId) {
    setOpenFileIds((ids) => ids.filter((entry) => entry !== id));
    setFileAreas((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  /** The last partner tab was closed: no file stays open and Home takes over (unsaved Stammdaten ask first). */
  function closeAllFiles() {
    if (view === "stammdaten" && hasStammdatenDrafts()) {
      leaveManager();
      return;
    }
    setOpenFileIds([]);
    setFileAreas({});
    openHome();
    setHomeFrom(null);
  }

  function closeFile(id: PartnerId) {
    const remaining = openFileIds.filter((entry) => entry !== id);
    setOpenFileIds(remaining.length ? remaining : openFileIds);
    setFileAreas((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    if (id !== filePartnerId) return;
    const fallback = remaining[remaining.length - 1];
    if (!fallback) {
      closeAllFiles();
      return;
    }
    const area = fileAreas[fallback];
    if (area) openStammdaten(area, undefined, fallback);
    else {
      setFilePartnerId(fallback);
      setPersonModule(getKept<PersonModule>(`file.${fallback}.module`, "dashboard"));
      setPersonArea(fallback === "ashley" ? "maklermandat" : "stammdaten");
      setView("person");
    }
  }

  /** From the Honorar tables: the partner's profile, Inkasso area (Zahlungsziel lives there). */
  function openPartnerInkasso(id: PartnerId = "julia", honorarPartnerId = "") {
    setFilePartnerId(id);
    setInkassoPartnerId(honorarPartnerId);
    setPersonModule("profil");
    setPersonArea("inkasso");
    setVersionHistoryOpen(false);
    setFinanzenProfileOpen(true);
    setView("person");
  }

  /** From a failed direct debit: the partner's profile, Stammdaten, Bankverbindung section. */
  function openPartnerBank(id: PartnerId = "julia") {
    setFilePartnerId(id);
    setPersonModule("profil");
    setPersonArea(id === "ashley" ? "maklermandat" : "stammdaten");
    setVersionHistoryOpen(false);
    setFinanzenProfileOpen(true);
    setView("person");
    window.setTimeout(() => document.getElementById("bankverbindungen")?.scrollIntoView({ behavior: "smooth", block: "start" }), 250);
  }

  /** Opens the workflow of one invoice beside its partner tab (one invoice workflow at a time). */
  function openRechnungWorkflow(feeId: string) {
    setRechnungFeeId(feeId);
    setView("rechnung");
  }

  /** Closes the invoice workflow tab and its partner tab; the workflow itself keeps its state. */
  function closeRechnungWorkflow() {
    setRechnungFeeId(null);
    if (view === "rechnung") setView("finanzen");
  }

  /** Back to the Forderungen tab, the parked profile tab stays open. */
  function backToFinanzen() {
    setView("finanzen");
  }

  /** Closes only the profile tab and returns to the Forderungen tab. */
  function closeFinanzenProfile() {
    setFinanzenProfileOpen(false);
    setView("finanzen");
  }

  function openPersonArea(area: PersonArea) {
    setPersonArea(area);
    setPersonModule("profil");
    setView("person");
  }

  /** Maklermandat → Umwandlung starten: the open Einfache Person becomes an Interessent everywhere. */
  function convertAshley() {
    markInteressent(filePartnerId);
    if (filePartnerId === "ashley") setAshleyConverted(true);
    setConversions((n) => n + 1);
  }

  function appendWicoHistory(kind: PersonVersion["kind"], to: string, from?: string) {
    const at = stamp();
    const file = getPartner(filePartnerId);
    const bits = file.name.split(" ");
    const entry = wicoDeviationHistoryEntry({
      id: `wico-${Date.now()}`,
      number: latestLegalNumber(versions),
      kind,
      date: at.date,
      time: at.time,
      from,
      to,
      vorname: bits[0] ?? file.name,
      nachname: bits.slice(1).join(" ") || file.name,
    });
    setVersions((current) => current.concat(entry));
    setViewingVersionId(entry.id);
  }

  /** One live Abweichung. History is append-only in Verlauf — never a stack of banners. */
  function commitWicoDeviation(nextOn: boolean, nextNote: string) {
    const prev = wicoCommitted.current;
    const note = nextNote.trim();
    const prevNote = prev.note.trim();
    if (prev.on === nextOn && prevNote === note) return;

    if (nextOn && note && (!prev.on || !prevNote)) {
      appendWicoHistory("added", note);
    } else if (nextOn && note && prev.on && prevNote && prevNote !== note) {
      appendWicoHistory("changed", note, prevNote);
    } else if (!nextOn && prev.on && (note || prevNote)) {
      appendWicoHistory("removed", note || prevNote);
    }

    wicoCommitted.current = { on: nextOn, note };
  }

  function setWicoDeviationOn(on: boolean) {
    setWicoDeviationOnState(on);
    commitWicoDeviation(on, wicoNoteRef.current);
  }

  function setWicoDeviationNote(note: string) {
    setWicoDeviationNoteState(note);
  }

  function commitWicoDeviationNote() {
    commitWicoDeviation(wicoDeviationOn, wicoNoteRef.current);
  }

  /** Prüfmodus: check the Stammdaten with the client on one page (no editing, Freigabe only). */
  function openPruefung(partnerId?: PartnerId) {
    if (partnerId) setFilePartnerId(partnerId);
    setPersonModule("profil");
    setPersonArea("stammdaten");
    setView("pruefung");
  }

  function closePruefung() {
    setView("person");
  }

  /** Profil vs Workflows & To-Dos, still inside the person file. */
  function openPersonModule(module: PersonModule) {
    parkVertragTab(filePartnerId);
    setPersonModule(module);
    setView("person");
  }

  function openPartnerCreate() {
    setPartnerCreateOpen(true);
  }

  function closePartnerCreate() {
    setPartnerCreateOpen(false);
  }

  function createPartner(
    built: {
      file: FilePartner;
      sections: Section[];
      versions: PersonVersion[];
      viewingVersionId: string;
    },
    mode: "done" | "stammdaten" | "draft",
    related: {
      file: FilePartner;
      sections: Section[];
      versions: PersonVersion[];
      viewingVersionId: string;
    }[] = [],
  ) {
    const files = [...related, built];
    files.forEach((entry) => registerPartner(entry.file));
    setExtraPartners((all) => {
      const next = all.filter((entry) => !files.some((item) => item.file.id === entry.id));
      return [...next, ...files.map((entry) => entry.file)];
    });
    setPartnerFiles((all) => {
      const next = { ...all };
      for (const entry of files) {
        next[entry.file.id] = {
          sections: withOfficeCard(entry.file, entry.sections),
          versions: entry.versions,
          viewingVersionId: entry.viewingVersionId,
          stammdatenBaseline: null,
          stammdatenPublished: null,
        };
      }
      return next;
    });
    setPartnerCreateOpen(false);
    ensureFileTab(built.file.id);
    setFilePartnerId(built.file.id);
    setPersonModule("profil");
    setPersonArea("stammdaten");
    if (mode === "stammdaten") {
      setStammdatenBaseline(structuredClone(built.sections));
      setStammdatenPublished(publishedSnapshot(built.sections));
      setStammdatenArea("personendaten");
      setStammdatenCardId(firstCardId("personendaten", built.sections));
      setView("stammdaten");
      return;
    }
    setView("person");
  }

  /** Which partner the workflow was last pre-filled for as a gültige Maklervereinbarung. */
  const filledMaklerFor = useRef<string | null>(null);
  /** Which partner the Maklervereinbarung draft state (steps, Freigaben, signature, Honorar …) belongs to. */
  const maklerDraftFor = useRef<PartnerId>(initialRoute.partnerId ?? "julia");

  /** Back to a fresh, empty Maklervereinbarung draft (the initial state values). */
  function resetMaklerDraft() {
    setDone({});
    setModel("privat");
    setBilling("custom");
    setPayment("debit");
    setDelivery("email");
    setBusinessAmount("EUR 1.200,00");
    setFrequency("yearly");
    setDay("01");
    setMonth(String(((new Date().getMonth() + 1) % 12) + 1).padStart(2, "0"));
    setYear(String(new Date().getFullYear() + (new Date().getMonth() === 11 ? 1 : 0)));
    setDueDay("01");
    setDueMonth("01");
    setOpenMenu(null);
    setPartnerId(null);
    setBankId("julia");
    setPaymentTerm("14");
    setInvoiceNote("");
    setCustomNote("Wurde Aufgrund der privaten Lebensverhältnisse genehmigt, dass kein Honorar fällig ist.");
    setTextBlock(null);
    setTermsText("");
    setTermsOn(true);
    setActiveDoc(0);
    setDocsApproval("idle");
    setDocSigner(null);
    setSignMode("upload");
    setSignFile(null);
    setSignature(null);
    setConsent(false);
    setSignDay("24");
    setSignMonth("11");
    setSignYear("2027");
    setWinterSignDay("");
    setWinterSignMonth("");
    setWinterSignYear("");
    setSignApproval("idle");
    setPreviewTab("signed");
    setPdfOpen(false);
    setGrantedBy({});
    setRequestedAt({});
    setRequestNote({});
    setDecisionNote({});
    setDecidedAt({});
    setComments({});
    setReturnStep(null);
    setReviewStep(null);
    signRequestFor.current = null;
    filledMaklerFor.current = null;
    setActiveStep("tasks");
  }

  /**
   * Opens the Maklervereinbarung workflow. A gültige one (Kunde, or Signaturen approved) opens finished: every
   * step done, both Freigaben granted, the signed PDF in place, the contact picks and the agreement text filled
   * from the Stammdaten. Opening a draft afterwards starts from a clean workflow again, and so does opening the
   * workflow of another partner (the draft state is shared, it belongs to one partner at a time).
   */
  function openMakler() {
    prepareMakler();
    setMaklerOpen(true);
    setView("workflow");
  }

  /** The Maklervereinbarung draft of the partner it belongs to (kept while another partner's workflow is open). */
  function snapshotMakler() {
    return {
      done,
      model,
      billing,
      payment,
      delivery,
      businessAmount,
      frequency,
      day,
      month,
      year,
      dueDay,
      dueMonth,
      partnerId,
      bankId,
      paymentTerm,
      invoiceNote,
      customNote,
      textBlock,
      termsText,
      termsOn,
      activeDoc,
      docsApproval,
      docSignerPick,
      signMode,
      signFile,
      signature,
      consent,
      signDay,
      signMonth,
      signYear,
      winterSignDay,
      winterSignMonth,
      winterSignYear,
      signApproval,
      previewTab,
      grantedBy,
      requestedAt,
      requestNote,
      decisionNote,
      decidedAt,
      comments,
      returnStep,
      reviewStep,
      activeStep,
      signRequest: signRequestFor.current,
      filled: filledMaklerFor.current,
    };
  }
  type MaklerDraft = ReturnType<typeof snapshotMakler>;
  const maklerDrafts = useRef(new Map<PartnerId, MaklerDraft>());
  function restoreMakler(d: MaklerDraft) {
    setDone(d.done);
    setModel(d.model);
    setBilling(d.billing);
    setPayment(d.payment);
    setDelivery(d.delivery);
    setBusinessAmount(d.businessAmount);
    setFrequency(d.frequency);
    setDay(d.day);
    setMonth(d.month);
    setYear(d.year);
    setDueDay(d.dueDay);
    setDueMonth(d.dueMonth);
    setPartnerId(d.partnerId);
    setBankId(d.bankId);
    setPaymentTerm(d.paymentTerm);
    setInvoiceNote(d.invoiceNote);
    setCustomNote(d.customNote);
    setTextBlock(d.textBlock);
    setTermsText(d.termsText);
    setTermsOn(d.termsOn);
    setActiveDoc(d.activeDoc);
    setDocsApproval(d.docsApproval);
    setDocSigner(d.docSignerPick);
    setSignMode(d.signMode);
    setSignFile(d.signFile);
    setSignature(d.signature);
    setConsent(d.consent);
    setSignDay(d.signDay);
    setSignMonth(d.signMonth);
    setSignYear(d.signYear);
    setWinterSignDay(d.winterSignDay);
    setWinterSignMonth(d.winterSignMonth);
    setWinterSignYear(d.winterSignYear);
    setSignApproval(d.signApproval);
    setPreviewTab(d.previewTab);
    setGrantedBy(d.grantedBy);
    setRequestedAt(d.requestedAt);
    setRequestNote(d.requestNote);
    setDecisionNote(d.decisionNote);
    setDecidedAt(d.decidedAt);
    setComments(d.comments);
    setReturnStep(d.returnStep);
    setReviewStep(d.reviewStep);
    setActiveStep(d.activeStep);
    signRequestFor.current = d.signRequest;
    filledMaklerFor.current = d.filled;
  }

  function prepareMakler() {
    const state = partnerFiles[filePartnerId];
    const previous = maklerDraftFor.current;
    const otherPartner = previous !== filePartnerId;
    maklerDraftFor.current = filePartnerId;
    const valid = getPartner(filePartnerId).kind === "kunde" || Boolean(state?.maklerFinished);
    // Another partner: park the current draft (incl. a Freigabe still waiting) and bring back this partner's own one.
    if (otherPartner) {
      if (previous) maklerDrafts.current.set(previous as PartnerId, snapshotMakler());
      const own = maklerDrafts.current.get(filePartnerId);
      if (own && !valid) {
        restoreMakler(own);
        return;
      }
      resetMaklerDraft();
    }
    if (valid) {
      const source = state?.sections ?? sections;
      const pickOf = (type: "phone" | "mail" | "post"): CommsPick | undefined => {
        const group = commsOptions(source, type)[0];
        const option = group?.options[0];
        return option
          ? { value: option.value, second: option.second, cardId: group.id, cardTitle: group.title, tags: option.tags, owner: group.person?.name }
          : undefined;
      };
      const mail = pickOf("mail");
      // Unternehmen: the first contact person is the Vertretungsbefugte Person; her phone and mail are picked.
      const company = getPartner(filePartnerId).fileKind === "company";
      const person = company
        ? [...commsOptions(source, "phone"), ...commsOptions(source, "mail")].find((group) => group.person && group.person.tag !== "Kanal")
        : undefined;
      const ownPick = (type: "phone" | "mail"): CommsPick | undefined => {
        const group = commsOptions(source, type).find((entry) => entry.person?.name === person?.person?.name);
        const option = group?.options[0];
        return group && option
          ? { value: option.value, second: option.second, cardId: group.id, cardTitle: group.title, tags: option.tags, owner: group.person?.name }
          : undefined;
      };
      const rep: CommsPick | undefined = person?.person
        ? { value: person.person.name, second: person.person.sub, cardId: person.id, cardTitle: person.title, tags: person.person.tag ? [person.person.tag] : [] }
        : undefined;
      setCommsChoices((current) => ({
        ...current,
        [filePartnerId]: rep
          ? { rep, phone: ownPick("phone"), mail: ownPick("mail"), post: pickOf("post"), versandMail: mail, ...current[filePartnerId] }
          : { phone: pickOf("phone"), mail, post: pickOf("post"), versandMail: mail, ...current[filePartnerId] },
      }));
      setDone(Object.fromEntries(STEP_IDS.map((id) => [id, true])) as Record<StepId, boolean>);
      setDocsApproval("granted");
      setSignApproval("granted");
      setSignMode("upload");
      setSignFile((file) => file ?? "Maklervereinbarung_unterschrieben.pdf");
      setConsent(true);
      setTermsOn(true);
      setTextBlock((block) => block ?? TEXT_BLOCKS[0].title);
      setTermsText((text) => text || TEXT_BLOCKS[0].text);
      // Signed by the Kunde and countersigned by Makler Winter on the date the documents are valid from.
      setSignDay("12");
      setSignMonth("12");
      setSignYear("2025");
      setWinterSignDay("12");
      setWinterSignMonth("12");
      setWinterSignYear("2025");
      setActiveStep("sign");
      filledMaklerFor.current = filePartnerId;
    } else if (filledMaklerFor.current) {
      // Coming from a finished agreement: a draft starts empty again.
      setDone({});
      setDocsApproval("idle");
      setSignApproval("idle");
      setSignFile(null);
      setSignature(null);
      setConsent(false);
      setTextBlock(null);
      setTermsText("");
      setSignDay("24");
      setSignMonth("11");
      setSignYear("2027");
      setWinterSignDay("");
      setWinterSignMonth("");
      setWinterSignYear("");
      setActiveStep("tasks");
      filledMaklerFor.current = null;
    }
  }

  // Routing (hash links, parked tab, Verlauf) can show the workflow for another partner without openMakler:
  // the draft state then still belongs to the previous one, so prepare it for this partner.
  useEffect(() => {
    if (view === "workflow" && maklerDraftFor.current !== filePartnerId) prepareMakler();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, filePartnerId]);

  function markMaklerCreated() {
    setPartnerFiles((all) => ({
      ...all,
      [filePartnerId]: { ...all[filePartnerId], maklerCreated: true },
    }));
  }

  function markMaklerFinished(id: PartnerId = filePartnerId) {
    setPartnerFiles((all) => ({
      ...all,
      [id]: { ...all[id], maklerCreated: true, maklerFinished: true },
    }));
    markKunde(id);
  }

  function closeMakler() {
    setMaklerOpen(false);
    if (view === "workflow") setView("person");
  }

  function firstCardId(area: StammdatenAreaId, source = sections) {
    const section = source.find((entry) => entry.id === sectionIdForArea(area));
    return section?.cards.find((card) => !card.empty)?.id ?? null;
  }

  function openStammdaten(area: StammdatenAreaId, cardId?: string, partnerId?: PartnerId) {
    if (partnerId) {
      setFilePartnerId(partnerId);
      setPersonModule("profil");
      setPersonArea(partnerId === "ashley" ? "maklermandat" : "stammdaten");
    }
    const source = partnerId ? partnerFiles[partnerId].sections : sections;
    setStammdatenBaseline((current) => current ?? structuredClone(source));
    setStammdatenPublished((current) => current ?? publishedSnapshot(source));
    setStammdatenArea(area);
    setStammdatenCardId(cardId ?? firstCardId(area, source));
    setView("stammdaten");
  }

  function resumeStammdaten() {
    setStammdatenBaseline((current) => current ?? structuredClone(sections));
    setStammdatenPublished((current) => current ?? publishedSnapshot(sections));
    setView("stammdaten");
  }

  function goStammdatenArea(area: StammdatenAreaId) {
    setStammdatenArea(area);
    setStammdatenCardId(firstCardId(area));
  }

  function selectStammdatenCard(id: string) {
    setStammdatenCardId(id);
  }

  function rewriteSection(area: StammdatenAreaId, rewrite: (cards: Card[]) => Card[]) {
    const sectionId = sectionIdForArea(area);
    setPartnerFiles((all) => {
      const current = all[filePartnerId];
      return {
        ...all,
        [filePartnerId]: {
          ...current,
          stammdatenBaseline: current.stammdatenBaseline ?? structuredClone(current.sections),
          stammdatenPublished: current.stammdatenPublished ?? publishedSnapshot(current.sections),
          sections: current.sections.map((section) =>
            section.id === sectionId ? { ...section, cards: rewrite(section.cards) } : section,
          ),
        },
      };
    });
  }

  function patchStammdatenCard(area: StammdatenAreaId, card: Card) {
    const baselineCard = stammdatenBaseline
      ?.find((section) => section.id === sectionIdForArea(area))
      ?.cards.find((entry) => entry.id === card.id);
    const published =
      card.previous ??
      baselineCard?.previous ??
      (baselineCard ? cardPayload(baselineCard) : undefined);
    const stillChanged = published ? JSON.stringify(cardPayload(card)) !== JSON.stringify(cardPayload(published)) : true;
    const next = {
      ...card,
      draft: stillChanged,
      previous: stillChanged && published ? published : undefined,
    };
    rewriteSection(area, (cards) => cards.map((entry) => (entry.id === next.id ? next : entry)));
  }

  function addStammdatenCard(preset?: Card) {
    if (!MULTI_CARD_AREAS.includes(stammdatenArea)) return;
    const id = preset?.id ?? `${stammdatenArea}-${Date.now()}`;
    const card = preset
      ? { ...preset, id, draft: true }
      : stammdatenArea === "kontakte"
        ? emptyContactCard(id)
        : stammdatenArea === "adressen"
          ? emptyAddressCard(id)
          : stammdatenArea === "bankverbindungen"
            ? emptyBankCard(id)
            : emptyWirtschaftCard(id);
    rewriteSection(stammdatenArea, (cards) => [...cards.filter((entry) => !entry.empty), card]);
    setStammdatenCardId(id);
  }

  function deleteStammdatenCard(area: StammdatenAreaId, cardId: string) {
    const leftover = sections
      .find((section) => section.id === sectionIdForArea(area))
      ?.cards.find((card) => card.id !== cardId && !card.empty)?.id ?? null;
    rewriteSection(area, (cards) => cards.filter((card) => card.id !== cardId));
    setStammdatenCardId((current) => (current === cardId ? leftover : current));
  }

  /**
   * Löschen on the Profil while the Stammdaten workflow holds unsaved entries: the card goes from the sections, the
   * workflow baseline and the published snapshot at once (and gets its Verlauf entry), so Abbrechen in the workflow
   * cannot bring it back and the other drafts stay drafts.
   */
  function deleteStammdatenCardFinal(area: StammdatenAreaId, cardId: string) {
    if (!stammdatenBaseline) return false;
    const sectionId = sectionIdForArea(area);
    const without = (list: Section[]) =>
      list.map((section) => (section.id === sectionId ? { ...section, cards: section.cards.filter((card) => card.id !== cardId) } : section));
    const before = stammdatenPublished ?? publishedSnapshot(stammdatenBaseline);
    const after = without(before);
    const live = currentVersion(versions);
    const entries = historyFromStammdatenSave(before, after, {
      number: latestLegalNumber(versions),
      at: stamp(),
      editor: EDITOR_ADVISOR,
      vorname: live?.vorname || getPartner(filePartnerId).name.split(" ")[0] || "Julia",
      nachname: live?.nachname || getPartner(filePartnerId).name.split(" ").at(-1) || "Atkinson",
    });
    setPartnerFiles((all) => {
      const current = all[filePartnerId];
      return {
        ...all,
        [filePartnerId]: {
          ...current,
          sections: without(current.sections),
          stammdatenBaseline: current.stammdatenBaseline ? without(current.stammdatenBaseline) : null,
          stammdatenPublished: after,
        },
      };
    });
    if (entries.length) setVersions((current) => current.concat(entries));
    setStammdatenCardId((current) => (current === cardId ? null : current));
    return true;
  }

  const viewingVersion = versions.find((version) => version.id === viewingVersionId) ?? latestEntry(versions);
  const liveVersion = currentVersion(versions);
  // A Stand is a date: older than the latest date → the whole file as it stood then (every area at once).
  const isHistorical = isOlderStand(versions, viewingVersion);
  const displaySections = useMemo(
    () => (isHistorical && viewingVersion ? standSections(sections, versions, viewingVersion) : sections),
    [sections, versions, isHistorical, viewingVersion],
  );

  function partnerCardOf(source: Section[]) {
    return source.find((section) => section.id === "personendaten")?.cards.find((card) => !card.empty);
  }

  const livePartner = partnerCardOf(sections);
  const livePartnerName = livePartner
    ? `${partnerForm(livePartner).vorname} ${partnerForm(livePartner).nachname}`.trim()
    : "";
  const shownName = isHistorical
    ? personNameFromVersion(viewingVersion, getPartner(filePartnerId).name)
    : livePartnerName || personNameFromVersion(liveVersion, getPartner(filePartnerId).name);

  function openVersionHistory() {
    setVersionHistoryOpen(true);
  }

  function closeVersionHistory() {
    setVersionHistoryOpen(false);
  }

  function viewCurrentVersion() {
    const latest = latestEntry(versions);
    if (latest) setViewingVersionId(latest.id);
    setStandRange(null);
  }

  /** Opens a time range (dd.mm.yyyy) as the file view: Stand at its end, changes inside it per area. */
  function openStandRange(from: string, to: string) {
    const toKey = dateKey(to);
    const atEnd = versions
      .filter((version) => dateKey(version.date) <= toKey)
      .reduce<PersonVersion | undefined>((latest, version) => (!latest || dateKey(version.date) >= dateKey(latest.date) ? version : latest), undefined);
    if (atEnd) setViewingVersionId(atEnd.id);
    setStandRange({ from, to });
    setPersonModule("profil");
    setPersonArea("stammdaten");
    setView("person");
  }

  function openHistoryChange(id: string) {
    const entry = versions.find((version) => version.id === id);
    if (!entry) return;
    setStandRange(null);
    setViewingVersionId(id);
    setVersionHistoryOpen(true);
    const { place } = entry;
    if (place.app === "stammdaten") {
      if (view !== "stammdaten") {
        setStammdatenBaseline((current) => current ?? structuredClone(sections));
        setStammdatenPublished((current) => current ?? publishedSnapshot(sections));
      }
      setStammdatenArea(place.area);
      setStammdatenCardId(place.cardId ?? firstCardId(place.area));
      setView("stammdaten");
      return;
    }
    if (place.app === "makler") {
      setActiveStep(place.step);
      setWorkflowPane("workflow");
      setMaklerOpen(true);
      setView("workflow");
      return;
    }
    setView("person");
  }

  function viewPersonVersion(id: string) {
    openHistoryChange(id);
  }

  function saveStammdaten(publish: boolean) {
    if (isHistorical) return false;
    if (!publish) {
      verknuepfungSave().commit();
      setStammdatenBaseline(structuredClone(sections));
      setStammdatenPublished((current) => current ?? publishedSnapshot(sections));
      return true;
    }

    const card = partnerCardOf(sections);
    const form = card ? partnerForm(card) : undefined;
    const nameChanged = Boolean(form && liveVersion && namesDiffer(form.nachname, liveVersion.nachname));
    if (nameChanged && form && !form.files.some(isMarriageCertificate)) {
      setVersionSaveError(
        "Eine Änderung des Nachnamens legt eine neue Version an. Dafür ist eine Heiratsurkunde als Anhang Pflicht.",
      );
      if (stammdatenArea !== "personendaten") goStammdatenArea("personendaten");
      return false;
    }

    const published = sections.map((section) => ({
      ...section,
      cards: section.cards.map((entry) => cardPayload(entry)),
    }));
    const at = stamp();
    const number = nameChanged ? latestLegalNumber(versions) + 1 : latestLegalNumber(versions);
    const proof = form?.files.find(isMarriageCertificate);
    const before = stammdatenPublished ?? publishedSnapshot(stammdatenBaseline ?? sections);
    const entries = historyFromStammdatenSave(before, published, {
      number,
      at,
      editor: EDITOR_ADVISOR,
      vorname: form?.vorname || liveVersion?.vorname || getPartner(filePartnerId).name.split(" ")[0] || "Julia",
      nachname: form?.nachname || liveVersion?.nachname || getPartner(filePartnerId).name.split(" ").at(-1) || "Atkinson",
      legalNachname:
        nameChanged && form && liveVersion
          ? {
              from: liveVersion.nachname,
              to: form.nachname,
              attachment: proof ? { label: proof.label, name: proof.name } : undefined,
            }
          : undefined,
    });

    // A partner created in Partner anlegen without a mail gets Kommunikation (and its Reisepass mail) with the first one.
    const created = getPartner(filePartnerId);
    if (created.createdAt && !versions.some((v) => v.place.app === "kommunikation") && partnerMail(published)) {
      const [first] = created.name.split(" ");
      const mailEntry = createdFileVersions(first, created.name.split(" ").slice(1).join(" "), "", `${filePartnerId}-mail-${Date.now()}`, at, "mail").at(-1)!;
      entries.push(mailEntry);
    }

    if (entries.length) {
      setVersions((current) => current.concat(entries));
      setViewingVersionId(entries[entries.length - 1].id);
    }

    setVersionSaveError(null);
    verknuepfungSave().publish();
    setSections(published);
    setStammdatenBaseline(structuredClone(published));
    setStammdatenPublished(structuredClone(published));
    setLeavePrompt(false);
    return true;
  }

  function hasStammdatenDrafts() {
    return Boolean(
      (stammdatenBaseline && JSON.stringify(sections) !== JSON.stringify(stammdatenBaseline)) ||
        verknuepfungSave().dirty(),
    );
  }

  function hasUnpublishedStammdaten() {
    if (verknuepfungSave().publishable()) return true;
    if (sections.some((section) => section.cards.some((card) => card.draft))) return true;
    const published = stammdatenPublished ?? publishedSnapshot(sections);
    return JSON.stringify(sectionData(sections)) !== JSON.stringify(sectionData(published));
  }

  function stammdatenDirtyAreas() {
    const areas = !stammdatenBaseline
      ? []
      : STAMMDATEN_AREAS.filter((area) => {
          const ids = area.id === "externe" ? ["firmenbuch", "gisa"] : [sectionIdForArea(area.id)];
          return ids.some((sectionId) => {
            const now = sections.find((section) => section.id === sectionId);
            const was = stammdatenBaseline.find((section) => section.id === sectionId);
            return JSON.stringify(now) !== JSON.stringify(was);
          });
        }).map((area) => ({ id: area.id, label: areaTitle(area.id) }));
    if (
      (verknuepfungSave().dirty() || verknuepfungSave().publishable()) &&
      !areas.some((area) => area.id === "verknuepfung")
    ) {
      areas.push({ id: "verknuepfung", label: "Verknüpfung" });
    }
    return areas;
  }

  function closeStammdaten(revert: boolean) {
    if (revert && hasStammdatenDrafts()) {
      setLeaveDest(view === "stammdaten" ? "person" : "stay");
      setLeavePrompt(true);
      return;
    }
    if (revert && stammdatenBaseline) setSections(stammdatenBaseline);
    else {
      setSections((current) =>
        current.map((section) => ({
          ...section,
          cards: section.cards.filter((card) => !card.draft),
        })),
      );
    }
    setStammdatenBaseline(null);
    if (!hasUnpublishedStammdaten()) setStammdatenPublished(null);
    setLeavePrompt(false);
    if (view === "stammdaten") setView("person");
  }

  function finishLeave(keepDrafts: boolean) {
    if (!keepDrafts) {
      verknuepfungSave().revert();
      if (stammdatenBaseline) {
        setSections(stammdatenBaseline);
        setStammdatenPublished(null);
      }
    }
    setStammdatenBaseline(null);
    setLeavePrompt(false);
    if (leaveDest === "workflow") exitToWorkflow();
    else if (leaveDest === "person") setView("person");
  }

  function cancelLeavePrompt() {
    setLeavePrompt(false);
  }

  function saveDraftAndLeave() {
    saveStammdaten(false);
    finishLeave(true);
  }

  function discardAndLeave() {
    finishLeave(false);
  }

  function openDirtyArea(area: StammdatenAreaId) {
    setLeavePrompt(false);
    goStammdatenArea(area);
    setView("stammdaten");
  }

  const stammdatenDirty = view === "stammdaten" && hasStammdatenDrafts();
  const stammdatenCanPublish = view === "stammdaten" && hasUnpublishedStammdaten();

  /** Back to the Bestandsmanager's list. */
  function closeFreigabe() {
    setFreigabeId(null);
    setFreigabeName(null);
    setView("manager");
  }

  /** Opens the Winter Versicherung Bestandsmanager tab (Freigaben list). An open Freigabe stays parked. */
  function openManager() {
    setReviewStep(null);
    setView("manager");
  }

  // Entering any Management view opens (or keeps) the Management tab and remembers where it was.
  useEffect(() => {
    if (!MANAGEMENT_VIEWS.includes(view)) return;
    setManagementOpen(true);
    setLastManagementView(view);
  }, [view]);

  /** Back to the parked Management tab, on the page it was left on. */
  function openManagement() {
    // The Freigabe has its own tab: Management always comes back to its list.
    if (lastManagementView === "freigabe") setView("manager");
    else if (lastManagementView === "rechnung" && !rechnungFeeId) setView("finanzen");
    else setView(lastManagementView);
  }

  /** Closes the Management tab only; the partner tabs stay. Without any, Home takes over. */
  function closeManagement() {
    setManagementOpen(false);
    setFinanzenProfileOpen(false);
    if (!MANAGEMENT_VIEWS.includes(view)) return;
    if (openFileIds.length) setView("person");
    else openHome();
  }

  /** The home area behind the logo. The tab that was open before stays in the header. */
  function openHome(area?: string, page?: string) {
    if (area && page) setHomeNav({ area, page });
    if (view !== "home") setHomeFrom(view);
    setReviewStep(null);
    setView("home");
  }

  function leaveHome() {
    setView(homeFrom && homeFrom !== "home" ? homeFrom : "manager");
  }

  /** The personal area behind the profile menu ("Mein Bereich"). */
  function openMeinBereich() {
    if (view !== "meinBereich") setMeinBereichFrom(view);
    setMeinBereichOpen(true);
    setReviewStep(null);
    setView("meinBereich");
  }

  /** Back to the tab that was open before, which keeps its pages; "Mein Bereich" stays open. */
  function leaveMeinBereich() {
    const back = meinBereichFrom && meinBereichFrom !== "meinBereich" && !(meinBereichFrom === "admin" && !adminOpen);
    setView(back ? meinBereichFrom : "manager");
  }

  /** Closes the "Mein Bereich" tab. */
  function closeMeinBereich() {
    setMeinBereichOpen(false);
    if (view === "meinBereich") leaveMeinBereich();
  }

  /** The admin area behind the profile menu; it opens as its own tab. */
  function openAdmin() {
    if (view !== "admin") setAdminFrom(view);
    setAdminOpen(true);
    setReviewStep(null);
    setView("admin");
  }

  /** Closes the "Admin" tab and goes back to the tab that was open before. */
  function closeAdmin() {
    setAdminOpen(false);
    if (view !== "admin") return;
    const back = adminFrom && adminFrom !== "admin" && !(adminFrom === "meinBereich" && !meinBereichOpen);
    setView(back ? adminFrom : "manager");
  }

  /** Opens an employee as a tab of its own (the open icon in the Mitarbeiter side nav). */
  function openMitarbeiter(id: string) {
    if (view !== "mitarbeiter") setMitarbeiterFrom(view);
    setMitarbeiterTabs((tabs) => (tabs.includes(id) ? tabs : [...tabs, id]));
    setMitarbeiterId(id);
    setReviewStep(null);
    setView("mitarbeiter");
  }

  /** Closes an employee tab; closing the shown one goes to the next employee tab or back to where it came from. */
  function closeMitarbeiter(id: string) {
    const rest = mitarbeiterTabs.filter((x) => x !== id);
    setMitarbeiterTabs(rest);
    if (view !== "mitarbeiter" || mitarbeiterId !== id) return;
    if (rest.length) return setMitarbeiterId(rest[rest.length - 1]);
    setMitarbeiterId(null);
    const back =
      mitarbeiterFrom && mitarbeiterFrom !== "mitarbeiter" && !(mitarbeiterFrom === "admin" && !adminOpen) && !(mitarbeiterFrom === "meinBereich" && !meinBereichOpen);
    setView(back ? mitarbeiterFrom : "manager");
  }

  /** Opens a department (Abteilung) as a tab of its own: its HRM, scoped to its employees. */
  function openAbteilung(id: string) {
    if (view !== "abteilung") setAbteilungFrom(view);
    setAbteilungTabs((tabs) => (tabs.includes(id) ? tabs : [...tabs, id]));
    setAbteilungId(id);
    setReviewStep(null);
    setView("abteilung");
  }

  /** Closes a department tab; closing the shown one goes to the next department tab or back to where it came from. */
  function closeAbteilung(id: string) {
    const rest = abteilungTabs.filter((x) => x !== id);
    setAbteilungTabs(rest);
    if (view !== "abteilung" || abteilungId !== id) return;
    if (rest.length) return setAbteilungId(rest[rest.length - 1]);
    setAbteilungId(null);
    const back =
      abteilungFrom && abteilungFrom !== "abteilung" && !(abteilungFrom === "admin" && !adminOpen) && !(abteilungFrom === "meinBereich" && !meinBereichOpen);
    setView(back ? abteilungFrom : "manager");
  }

  function openFinanzen(page: FinanzenPage = "month", month = finanzenMonth, step: HonorarStepKey = "status") {
    setFinanzenPage(page);
    setFinanzenMonth(month);
    setFinanzenStep(step);
    setView("finanzen");
  }

  /** The Sammelfaktura dashboard: all years, or one year when given. */
  function openSammelfaktura(year = "") {
    setFinanzenPage("sammelfaktura");
    setFinanzenYear(year);
    setView("finanzen");
  }

  function openFinanzenStep(step: HonorarStepKey) {
    setFinanzenPage("month");
    setFinanzenStep(step);
    setView("finanzen");
  }

  function openFinanzenInkasso(partnerId: string) {
    setFinanzenPage("inkasso");
    setFinanzenPartnerId(partnerId);
    setView("finanzen");
  }

  return {
    activeStep,
    done,
    goTo,
    goNext,
    goBack,
    markDone,
    model,
    chooseModel,
    modelLabel,
    billing,
    setBilling,
    payment,
    setPayment,
    delivery,
    setDelivery,
    amount,
    businessAmount,
    setBusinessAmount,
    frequency,
    setFrequency,
    day,
    setDay,
    month,
    setMonth,
    year,
    setYear,
    dueDay,
    setDueDay,
    dueMonth,
    setDueMonth,
    openMenu,
    setOpenMenu,
    toggleMenu,
    partners,
    setPartners,
    partnerId,
    setPartnerId,
    selectedPartner,
    bankId,
    setBankId,
    selectedBank,
    banks,
    paymentTerm,
    setPaymentTerm,
    invoiceNote,
    setInvoiceNote,
    customNote,
    setCustomNote,
    wicoDeviationOn,
    setWicoDeviationOn,
    wicoDeviationNote,
    setWicoDeviationNote,
    commitWicoDeviationNote,
    textBlock,
    setTextBlock,
    termsText,
    setTermsText,
    termsOn,
    setTermsOn,
    activeDoc,
    setActiveDoc,
    docsApproval,
    setDocsApproval,
    docSigner: docSignerPick ?? shownName,
    setDocSigner,
    signMode,
    setSignMode,
    signFile,
    setSignFile,
    signature,
    setSignature,
    consent,
    setConsent,
    signDay,
    setSignDay,
    signMonth,
    setSignMonth,
    signYear,
    setSignYear,
    winterSignDay,
    setWinterSignDay,
    winterSignMonth,
    setWinterSignMonth,
    winterSignYear,
    setWinterSignYear,
    signApproval,
    setSignApproval,
    previewTab,
    setPreviewTab,
    hasSignature,
    signReady,
    pdfOpen,
    setPdfOpen,
    view,
    grantedBy,
    requestedAt,
    requestNote,
    decisionNote,
    decidedAt,
    comments,
    addComment,
    editComment,
    removeComment,
    openRequests,
    approvalOf,
    requestApproval,
    grantApproval,
    reviewStep,
    setReviewStep,
    decideRequest,
    leaveManager,
    openManager,
    inkassoPartnerId,
    homeFrom,
    homeNav,
    managementOpen,
    openManagement,
    closeManagement,
    setHomeNav,
    openHome,
    leaveHome,
    meinBereichFrom,
    meinBereichOpen,
    meinBereichNav,
    setMeinBereichNav,
    managerNav,
    setManagerNav,
    commsChoice: commsChoices[filePartnerId] ?? {},
    setCommsChoice: (patch: CommsChoice) =>
      setCommsChoices((current) => ({ ...current, [filePartnerId]: { ...current[filePartnerId], ...patch } })),
    widgetOn,
    setWidgetOn,
    leaveMeinBereich,
    closeMeinBereich,
    openMeinBereich,
    adminOpen,
    openAdmin,
    bankAccountsOf,
    closeAdmin,
    mitarbeiterTabs,
    mitarbeiterId,
    openMitarbeiter,
    closeMitarbeiter,
    abteilungTabs,
    abteilungId,
    openAbteilung,
    closeAbteilung,
    openFinanzen,
    openFinanzenStep,
    openFinanzenInkasso,
    rechnungFeeId,
    openRechnungWorkflow,
    closeRechnungWorkflow,
    openSammelfaktura,
    finanzenYear,
    finanzenPage,
    finanzenMonth,
    setFinanzenMonth,
    finanzenStep,
    finanzenPartnerId,
    freigabeId,
    freigabeName,
    openFreigabe,
    parkFreigabe,
    dropFreigabe,
    closeFreigabe,
    openPerson,
    filePartnerId,
    openFileIds,
    openPartner,
    originContact,
    openHonorarPartner,
    partnerCreateOpen,
    extraPartners,
    openPartnerCreate,
    closePartnerCreate,
    createPartner,
    openPartnerBeside,
    openKonzernHub,
    closeKonzernHub,
    activateKonzernHub,
    konzernHubId,
    activateFile,
    closeFile,
    openPartnerInkasso,
    dropFileTab,
    openPartnerBank,
    finanzenProfileOpen,
    backToFinanzen,
    closeFinanzenProfile,
    ashleyConverted,
    convertAshley,
    personModule,
    openPersonModule,
    openPruefung,
    closePruefung,
    personArea,
    openPersonArea,
    maklerOpen,
    maklerCreated: Boolean(file.maklerCreated),
    maklerFinished: Boolean(file.maklerFinished),
    markMaklerCreated,
    openMakler,
    closeMakler,
    stammdatenOpen: view === "stammdaten" || stammdatenBaseline !== null,
    resumeStammdaten,
    sections,
    displaySections,
    personName: shownName,
    versions,
    viewingVersion,
    viewingVersionId,
    isHistorical,
    versionHistoryOpen,
    openVersionHistory,
    closeVersionHistory,
    viewPersonVersion,
    openHistoryChange,
    viewCurrentVersion,
    standRange,
    openStandRange,
    versionSaveError,
    publishedNachname: liveVersion?.nachname ?? getPartner(filePartnerId).name.split(" ").at(-1) ?? "Atkinson",
    stammdatenArea,
    stammdatenCardId,
    openStammdaten,
    goStammdatenArea,
    selectStammdatenCard,
    patchStammdatenCard,
    addStammdatenCard,
    deleteStammdatenCard,
    deleteStammdatenCardFinal,
    saveStammdaten,
    closeStammdaten,
    stammdatenDirty,
    stammdatenCanPublish,
    leavePrompt,
    stammdatenDirtyAreas,
    cancelLeavePrompt,
    saveDraftAndLeave,
    discardAndLeave,
    openDirtyArea,
    workflowPane,
    setWorkflowPane,
  };
}

type Workflow = ReturnType<typeof useWorkflowState>;

const WorkflowContext = createContext<Workflow | null>(null);

export function WorkflowProvider({ children }: { children: ReactNode }) {
  const value = useWorkflowState();
  return <WorkflowContext.Provider value={value}>{children}</WorkflowContext.Provider>;
}

export function useWorkflow() {
  const value = useContext(WorkflowContext);
  if (!value) throw new Error("useWorkflow must be used inside WorkflowProvider");
  return value;
}
