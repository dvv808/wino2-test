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
};

/** Modules of the HRM area and Abteilung tabs: without the personal Arbeitszeit & Kalender (Mitarbeiter tab / Mein Bereich only). */
export const HRM_AREA_MODULES = HRM_MODULES.filter((m) => m !== "Arbeitszeit & Kalender");

/** HRM Listen tab id → module (undefined for dashboard / settings tabs). */
export const moduleOfTab = (tab: string): HrmModule | undefined => HRM_MODULES.find((m) => MODULE_TAB[m] === tab);

/** Tabs HrmListen has a list for; the other modules show the empty state. */
export const HRM_LIST_TABS = ["antraege", "zeit", "reisen", "weiterbildungen", "gespraeche"];
