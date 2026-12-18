export type PartnerId =
  | "julia"
  | "ashley"
  | "karl"
  | "johanna"
  | "ash"
  | "marcus"
  | "sophie"
  | "udo"
  | "thomas-atkinson"
  | "lunixo"
  | "lunixo-holding"
  | "lunixo-immobilien"
  | "thomas";
export type PartnerKind = "interessent" | "kunde" | "einfach";
/** Privatperson files are "person"; business partners (not linkable into a family yet) are "company". */
export type FileKind = "person" | "company";

export type FileContact = {
  kind: "phone" | "mail" | "web";
  caption: string;
  value: string;
};

export type FilePartner = {
  id: PartnerId;
  slug: string;
  name: string;
  born?: string;
  address?: [string, string];
  fileId: string;
  phone?: string;
  email?: string;
  info?: string;
  contacts: FileContact[];
  moreContacts: number;
  /** Set for the family members; Julia and Ashley derive it from the file state. */
  kind?: PartnerKind;
  /** Defaults to "person"; set to "company" for business partners like Lunixo AG. */
  fileKind?: FileKind;
  /** Firmenbuchnummer, shown for company files. */
  fn?: string;
  website?: string;
  /** Created in Partner anlegen (dd.mm.yyyy hh:mm): Kommunikation then starts with the Reisepass mail. */
  createdAt?: string;
};

export const JULIA: FilePartner = {
  id: "julia",
  slug: "julia-atkinson",
  name: "Julia Atkinson",
  born: "12.09.1988",
  address: ["Mondseestrasse 32", "A-5310 Mondsee"],
  fileId: "2813",
  phone: "+43 3810 393 112 3",
  email: "julia.atkinson@mail-beispiel.demo",
  info: "Julia ist auch noch Geschäftsführerin der Lunixo AG.",
  contacts: [
    { kind: "phone", caption: "Mobil Privat", value: "+43 3810 393 112 3" },
    { kind: "mail", caption: "Mail Privat", value: "julia.atkinson@mail-beispiel.demo" },
  ],
  moreContacts: 1,
};

export const ASHLEY: FilePartner = {
  id: "ashley",
  slug: "ashley-johnson",
  name: "Ashley Johnson",
  born: "18.06.1991",
  address: ["Franz-Josef-Straße 9", "A-5020 Salzburg"],
  fileId: "3041",
  contacts: [],
  moreContacts: 0,
};

function familyPartner(
  id: PartnerId,
  slug: string,
  name: string,
  born: string,
  fileId: string,
  kind: PartnerKind,
  address: [string, string],
): FilePartner {
  return { id, slug, name, born, fileId, kind, address, contacts: [], moreContacts: 0 };
}

export const KARL = familyPartner("karl", "karl-atkinson", "Karl Atkinson", "12.09.1965", "3112", "interessent", [
  "Mondseestrasse 10",
  "A-5310 Mondsee",
]);
export const JOHANNA = familyPartner("johanna", "johanna-atkinson", "Johanna Atkinson", "03.10.1964", "3113", "kunde", [
  "Mondseestrasse 10",
  "A-5310 Mondsee",
]);
export const ASH = familyPartner("ash", "ash-atkinson", "Ash Atkinson", "22.11.2014", "3114", "einfach", [
  "Mondseestrasse 32",
  "A-5310 Mondsee",
]);
export const MARCUS = familyPartner(
  "marcus",
  "marcus-atkinson-sullivan",
  "Marcus Atkinson-Sullivan",
  "13.11.1994",
  "3115",
  "interessent",
  ["Linzer Straße 5", "A-5020 Salzburg"],
);
export const SOPHIE = familyPartner("sophie", "sophie-lang", "Sophie Lang", "15.04.1990", "3116", "einfach", [
  "Rainerstraße 14",
  "A-5020 Salzburg",
]);

/** Julia's husband: a Kontakt in her file and an Einfache Person with his own file. */
export const UDO = familyPartner("udo", "udo-ladraida", "Udo Ladraida", "12.09.1988", "3117", "einfach", [
  "Mondseestrasse 32",
  "A-5310 Mondsee",
]);

/** Julia's father-in-law: pays her Haftpflicht from his Sparkasse account (linked into her Bankverbindungen). */
export const THOMAS_ATKINSON = familyPartner(
  "thomas-atkinson",
  "thomas-atkinson",
  "Thomas Atkinson",
  "16.11.1968",
  "3118",
  "interessent",
  ["Mondseestrasse 10", "A-5310 Mondsee"],
);

export const LUNIXO: FilePartner = {
  id: "lunixo",
  slug: "lunixo-ag",
  name: "Lunixo AG",
  fileId: "4001",
  fileKind: "company",
  kind: "interessent",
  fn: "232312",
  website: "www.lunixo.demo",
  address: ["Getreidegasse 12", "A-5020 Salzburg"],
  contacts: [],
  moreContacts: 0,
};

export const LUNIXO_HOLDING: FilePartner = {
  id: "lunixo-holding",
  slug: "lunixo-holding",
  name: "Lunixo Holding",
  fileId: "4002",
  fileKind: "company",
  kind: "kunde",
  fn: "63241",
  address: ["Mirabellplatz 4", "A-5020 Salzburg"],
  contacts: [],
  moreContacts: 0,
};

export const LUNIXO_IMMOBILIEN: FilePartner = {
  id: "lunixo-immobilien",
  slug: "lunixo-immobilien-gmbh",
  name: "Lunixo Immobilien GmbH",
  fileId: "4003",
  fileKind: "company",
  kind: "kunde",
  address: ["Hauptplatz 8", "A-4020 Linz"],
  contacts: [],
  moreContacts: 0,
};

/** Kunde with a signed Maklervereinbarung and complete Stammdaten – the demo for the Prüfmodus (beim Kunden prüfen). */
export const THOMAS: FilePartner = {
  id: "thomas",
  slug: "thomas-debrezina",
  name: "Thomas Debrezina",
  born: "07.04.1979",
  address: ["Linzer Gasse 21", "A-5020 Salzburg"],
  fileId: "2950",
  phone: "+43 3699 231 07 47",
  email: "thomas.debrezina@mail-beispiel.demo",
  info: "Langjähriger Kunde, bevorzugt Termine am Vormittag.",
  contacts: [
    { kind: "phone", caption: "Mobil Privat", value: "+43 3699 231 07 47" },
    { kind: "mail", caption: "Mail Privat", value: "thomas.debrezina@mail-beispiel.demo" },
  ],
  moreContacts: 2,
  kind: "kunde",
};

export const FILE_PARTNERS: Record<PartnerId, FilePartner> = {
  julia: JULIA,
  ashley: ASHLEY,
  karl: KARL,
  johanna: JOHANNA,
  ash: ASH,
  marcus: MARCUS,
  sophie: SOPHIE,
  udo: UDO,
  "thomas-atkinson": THOMAS_ATKINSON,
  lunixo: LUNIXO,
  "lunixo-holding": LUNIXO_HOLDING,
  "lunixo-immobilien": LUNIXO_IMMOBILIEN,
  thomas: THOMAS,
};

export const PARTNER_BY_SLUG = new Map<string, PartnerId>(
  Object.values(FILE_PARTNERS).map((partner) => [partner.slug, partner.id]),
);

const extraPartners = new Map<string, FilePartner>();

export function registerPartner(partner: FilePartner) {
  extraPartners.set(partner.id, partner);
  PARTNER_BY_SLUG.set(partner.slug, partner.id);
}

/** Partners whose Maklervereinbarung was finished in this session: they are Kunden everywhere. */
const promoted = new Set<string>();

export function markKunde(id: string) {
  promoted.add(id);
}

/** Einfache Personen converted to Interessent in the Maklermandat ("Umwandlung starten") in this session. */
const converted = new Set<string>();

export function markInteressent(id: string) {
  converted.add(id);
}

export function getPartner(id: string): FilePartner {
  const partner = extraPartners.get(id) ?? FILE_PARTNERS[id as PartnerId] ?? JULIA;
  if (promoted.has(partner.id)) return { ...partner, kind: "kunde" };
  return converted.has(partner.id) ? { ...partner, kind: "interessent" } : partner;
}

/**
 * The one place that says what a partner is: a finished Maklervereinbarung makes them Kunde; Julia (and Ashley once
 * converted) are Interessentinnen until then; otherwise the seeded kind.
 */
export function partnerKind(partner: Pick<FilePartner, "id" | "kind">, ashleyConverted = false): PartnerKind {
  if (promoted.has(partner.id)) return "kunde";
  if (converted.has(partner.id)) return "interessent";
  if (partner.id === "julia" || (partner.id === "ashley" && ashleyConverted)) return "interessent";
  return partner.kind ?? "einfach";
}

/** Is there a partner file with this id (seeded or created in Partner anlegen / demo Kunde)? */
export function hasPartnerFile(id: string) {
  return extraPartners.has(id) || id in FILE_PARTNERS;
}

/** Every partner file: the seeded ones and those created at runtime (Partner anlegen, demo Kunden). */
export function allPartnerFiles(): FilePartner[] {
  return [...Object.values(FILE_PARTNERS).filter((p) => !extraPartners.has(p.id)), ...extraPartners.values()];
}

export function extraPartnerList(): FilePartner[] {
  return [...extraPartners.values()];
}

export function listedPartners(): FilePartner[] {
  return [
    FILE_PARTNERS.julia,
    FILE_PARTNERS.thomas,
    FILE_PARTNERS.ashley,
    FILE_PARTNERS.lunixo,
    FILE_PARTNERS["lunixo-holding"],
    FILE_PARTNERS["lunixo-immobilien"],
    ...extraPartners.values(),
  ];
}

export function kindLabel(kind: PartnerKind) {
  return kind === "interessent" ? "Interessent" : "";
}

export function partnerKindText(kind?: PartnerKind) {
  if (kind === "kunde") return "Kunde";
  if (kind === "einfach") return "Einfache Person";
  return "Interessent";
}
