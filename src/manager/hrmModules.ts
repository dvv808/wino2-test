import * as a from "../assets/index";
/**
 * The HRM modules (Module ▾ in the HRM nav, the Mitarbeiter tab and Mein Bereich). Each has an HRM Listen tab id,
 * so routes (`#/management/hrm/<tab>`) and dashboard tiles keep working.
 */
export const HRM_MODULES = [
  "Arbeitszeit & Kalender",
  "Zeitübersichten",
  "Reiselisten",
  "AZ Aufzeichnungen / Abschlüsse",
  "AZ Überträge",
  "Regiestunden",
  "Beantragungen",
  "Weiterbildung",
  "MA Gespräche",
  "Bewerber",
] as const;
export type HrmModule = (typeof HRM_MODULES)[number];

export const MODULE_TAB: Record<HrmModule, string> = {
  "Arbeitszeit & Kalender": "arbeitszeit",
  Zeitübersichten: "zeit",
  Reiselisten: "reisen",
  "AZ Aufzeichnungen / Abschlüsse": "az-aufzeichnungen",
  "AZ Überträge": "az-uebertraege",
  Regiestunden: "regiestunden",
  Beantragungen: "antraege",
  Weiterbildung: "weiterbildungen",
  "MA Gespräche": "gespraeche",
  Bewerber: "bewerber",
};

/** Modules of one person (Mitarbeiter tab, Mein Bereich): no HRM-wide lists like Bewerber. */
export const PERSON_MODULES: readonly HrmModule[] = HRM_MODULES.filter((m) => m !== "Bewerber");

/** Modules of the HRM area and Abteilung tabs: without the personal Arbeitszeit & Kalender (Mitarbeiter tab / Mein Bereich only). */
export const HRM_AREA_MODULES = HRM_MODULES.filter((m) => m !== "Arbeitszeit & Kalender");
/** Abteilung tabs: the HRM modules without the Bewerber list (Bewerber belong to no Abteilung yet). */
export const ABTEILUNG_MODULES: readonly HrmModule[] = HRM_AREA_MODULES.filter((m) => m !== "Bewerber");

/** HRM Listen tab id → module (undefined for dashboard / settings tabs). */
export const moduleOfTab = (tab: string): HrmModule | undefined => HRM_MODULES.find((m) => MODULE_TAB[m] === tab);

/** Tabs HrmListen has a list for; the other modules show the empty state. */
export const HRM_LIST_TABS = ["antraege", "zeit", "reisen", "weiterbildungen", "gespraeche", "bewerber"];

/** Module ▾ sections (same in HRM, Mitarbeiter tab, Mein Bereich and Abteilung tabs): what the modules are used for. */
export const MODULE_GROUPS: { label: string; icon: string; items: HrmModule[] }[] = [
  { label: "Zeiterfassung", icon: a.aktClock, items: ["Arbeitszeit & Kalender", "Zeitübersichten", "AZ Aufzeichnungen / Abschlüsse", "AZ Überträge", "Regiestunden"] },
  { label: "Anträge & Reisen", icon: a.aktRequest, items: ["Beantragungen", "Reiselisten"] },
  { label: "Entwicklung", icon: a.mbEducation, items: ["Weiterbildung", "MA Gespräche", "Bewerber"] },
];

/** Icon and label of each module in the Module ▾ menu (Figma Wino 23264:260523). */
export const MODULE_ICON: Record<HrmModule, string> = {
  "Arbeitszeit & Kalender": a.calendarNav,
  Zeitübersichten: a.mmClock,
  "AZ Aufzeichnungen / Abschlüsse": a.mmTodo,
  "AZ Überträge": a.mmOffer,
  Regiestunden: a.mmRegie,
  Beantragungen: a.mmRequest,
  Reiselisten: a.mmCar,
  Weiterbildung: a.mmEducation,
  "MA Gespräche": a.mmComment,
  Bewerber: a.mmApplicant,
};
const MENU_LABEL: Partial<Record<HrmModule, string>> = {
  Zeitübersichten: "Zeitübersicht",
  "AZ Aufzeichnungen / Abschlüsse": "AZ Aufzeichnungen",
};
export const moduleMenuLabel = (module: HrmModule) => MENU_LABEL[module] ?? module;

/** The group a module sits in (shown muted in the Module ▾ pill), "" for none. */
export const groupOf = (module: string) => MODULE_GROUPS.find((g) => (g.items as string[]).includes(module))?.label ?? "";


/** Short name shown in the Module ▾ pill (fixed width, so the nav never jumps); the menu keeps the full names. */
const SHORT: Partial<Record<string, string>> = {
  "Arbeitszeit & Kalender": "Arbeitszeit",
  "AZ Aufzeichnungen / Abschlüsse": "AZ Abschlüsse",
  Zeitübersichten: "Zeitübersicht",
  Personalverrechnung: "Personalverr.",
  "Weiterbildungs-Manager": "WB-Manager",
  "Mitarbeiter anlegen": "MA anlegen",
};
export const moduleShort = (module: string) => SHORT[module] ?? module;

/** Icon of a module for the Module pill (the value carries the icon, the "Module" label none). */
export const moduleIcon = (module: string) => (MODULE_ICON as Record<string, string>)[module] ?? a.category;
