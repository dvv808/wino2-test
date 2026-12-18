import { usePendingAction } from "../search/commands";
import type { ReactNode } from "react";
import * as a from "../assets/index";
import { getKept, setKept } from "../lib/keptState";
import type { ManagerNav } from "../routing";
import { menuOrder, ModuleMenuGroups, ModuleMenuHead, ModuleStep, stepIn, useHoverMenu } from "./ModuleMenuGroups";
import { LogoButton, ProfileMenu, MeinBereichTab } from "../chrome";
import { getPartner } from "../person/partners";
import { useState } from "react";
import { Icon, useClickOutside } from "../ui";
import { MitarbeiterCreate } from "./MitarbeiterCreate";
import { useWorkflow } from "../workflow";
import { GlobalSearch } from "../search/GlobalSearch";
import { HRM_AREA_MODULES, MODULE_TAB, moduleOfTab, type HrmModule, moduleShort, moduleIcon } from "./hrmModules";

/**
 * Management area tabs (Dec 2026): Dashboard, HRM, Finanzen, Bestand, Organisation, Controlling. Berichte, Marketing
 * and Honorare are gone (they had no content; Honorare lives under Finanzen). Organisation holds what was the
 * Infrastruktur tab (Mail, Telefonie, Tokens & Schlüssel, Hardware & Software).
 */
export const MANAGEMENT_AREAS = ["Dashboard", "HRM", "Finanzen", "Bestand", "Organisation", "Controlling"];
const AREAS = MANAGEMENT_AREAS;

const FIRST_TAB: Record<ManagerNav["area"], string> = { hrm: "dashboard", bestand: "freigaben", infrastruktur: "mail" };
/** A Management area comes back on the page it was left on (first time: its start page). */
export function lastManagerNav(area: ManagerNav["area"]): ManagerNav {
  return { area, tab: getKept<string>(`mgmt.tab.${area}`, FIRST_TAB[area]) };
}
export function keepManagerNav(nav: ManagerNav) {
  setKept(`mgmt.tab.${nav.area}`, nav.tab);
}

/** Same dark 24px icon set as the other content navs (Figma Content Nav 17685:117826). */
const MODULES = [
  { label: "Dokumente", icon: a.navFolder },
  { label: "Notizen", icon: a.navNotes },
  { label: "Mail", icon: a.navMail },
  { label: "Workflows", icon: a.moduleWorkflow },
];

/** The Module dropdown: Weiterbildungen and Mitarbeiter anlegen (opens the create flow). */
/** HRM Module ▾ → Workflows (actions, not lists). */
export const HRM_WORKFLOWS = [
  { id: "weiterbildungs-manager", label: "Weiterbildungs-Manager", icon: a.mmEducation },
  { id: "personalverrechnung", label: "Personalverrechnung", icon: a.mmPayroll },
  { id: "mitarbeiter-anlegen", label: "Mitarbeiter anlegen", icon: a.mmPartnerAdd },
  { id: "bewerber-anlegen", label: "Bewerber anlegen", icon: a.mmApplicant },
] as const;

const MODULE_ITEMS = ["Weiterbildungen", "Personalverrechnung", "Mitarbeiter anlegen"] as const;
const MODULE_ICON: Record<(typeof MODULE_ITEMS)[number], string> = {
  Weiterbildungen: a.mbEducation,
  Personalverrechnung: a.personalverrechnung,
  "Mitarbeiter anlegen": a.plusCircle,
};

/** The Management tab shows the Winter Versicherung area icon from the profile menu: the orbit shelf with the W mark. */
export function ManagementAreaIcon() {
  return (
    <span className="mgmt-icon area">
      <span className="layer" style={{ inset: "16.67% 3.25% 23.82% 4.17%" }}>
        <img src={a.profileAreaShelf} alt="" />
      </span>
      <span className="layer" style={{ inset: "44.79% 26.17% 7.3% 25.92%" }}>
        <img src={a.profileAreaWinter} alt="" />
      </span>
    </span>
  );
}

/**
 * Partner tabs that were open before Management: they stay in the header, parked, with Management beside them.
 * `hide` skips the file that the header already shows as its own partner tab.
 */
function ParkedFileTabs({ hide }: { hide?: string }) {
  const { openFileIds, filePartnerId, activateFile, openPerson, dropFileTab } = useWorkflow();

  return (
    <>
      {openFileIds
        .filter((id) => getPartner(id).name !== hide)
        .map((id) => {
          const file = getPartner(id);
          return (
            <div className="person-tab inactive" key={id}>
              <img className="tab-ear left" src={a.tabLeft} alt="" width={10} height={11} />
              <span className="person-tab-body">
                <Icon src={file.fileKind === "company" ? a.company : a.person} size={24} />
                <button
                  type="button"
                  className="person-tab-open"
                  onClick={() => (id === filePartnerId ? openPerson() : activateFile(id))}
                >
                  {file.name}
                </button>
                <button type="button" className="close-icon" aria-label={`${file.name} schließen`} onClick={() => dropFileTab(id)}>
                  <img src={a.iconClose} alt="" width={18} height={18} />
                </button>
              </span>
              <img className="tab-ear flip" src={a.tabRight} alt="" width={10} height={11} />
            </div>
          );
        })}
    </>
  );
}

/** `partner` opens a second tab: the Bestandsmanager looking into someone's file. */
export function BestandMainNav({
  partner,
  onClosePartner,
  onOpenPartner,
  onOpenManagement,
}: {
  partner?: string;
  onClosePartner?: () => void;
  /** Makes the partner tab a button that switches to the partner's file. */
  onOpenPartner?: () => void;
  /** Parks the Management tab (the partner tab is the current one) and makes it a way back. */
  onOpenManagement?: () => void;
} = {}) {
  const { closeManagement, view, freigabeId, freigabeName, openFreigabe, dropFreigabe } = useWorkflow();
  // A Freigabe left for another tab stays open in the background, after Management.
  const parkedFreigabe = freigabeId && freigabeName && view !== "freigabe" && partner !== freigabeName ? freigabeName : null;

  return (
    <header className="main-nav">
      <div className="main-nav-left">
        <LogoButton />
        <ParkedFileTabs hide={partner} />
        <div className={onOpenManagement ? "person-tab inactive" : "person-tab"}>
          <img className="tab-ear left" src={a.tabLeft} alt="" width={10} height={11} />
          <span className="person-tab-body mgmt-tab">
            <ManagementAreaIcon />
            {onOpenManagement ? (
              <button type="button" className="mgmt-tab-copy person-tab-open" onClick={onOpenManagement}>
                Management
                <br />
                Winter Vers.
              </button>
            ) : (
              <span className="mgmt-tab-copy">
                Management
                <br />
                Winter Vers.
              </span>
            )}
            <button
              type="button"
              className="close-icon"
              aria-label="Bestandsmanagement schließen"
              onClick={closeManagement}
            >
              <img src={a.iconClose} alt="" width={18} height={18} />
            </button>
          </span>
          <img className="tab-ear flip" src={a.tabRight} alt="" width={10} height={11} />
        </div>
        {parkedFreigabe && freigabeId ? (
          <div className="person-tab inactive">
            <img className="tab-ear left" src={a.tabLeft} alt="" width={10} height={11} />
            <span className="person-tab-body">
              <Icon src={a.person} size={24} />
              <button type="button" className="person-tab-open" onClick={() => openFreigabe(freigabeId)}>
                {parkedFreigabe}
              </button>
              <button type="button" className="close-icon" aria-label={`${parkedFreigabe} schließen`} onClick={dropFreigabe}>
                <img src={a.iconClose} alt="" width={18} height={18} />
              </button>
            </span>
            <img className="tab-ear flip" src={a.tabRight} alt="" width={10} height={11} />
          </div>
        ) : null}
        {partner ? (
          <div className={onOpenPartner ? "person-tab inactive" : "person-tab"}>
            <img className="tab-ear left" src={a.tabLeft} alt="" width={10} height={11} />
            <span className="person-tab-body">
              <Icon src={a.person} size={24} />
              {onOpenPartner ? (
                <button type="button" className="person-tab-open" onClick={onOpenPartner}>
                  {partner}
                </button>
              ) : (
                partner
              )}
              <button
                type="button"
                className="close-icon"
                aria-label={`${partner} schließen`}
                onClick={onClosePartner}
              >
                <img src={a.iconClose} alt="" width={18} height={18} />
              </button>
            </span>
            <img className="tab-ear flip" src={a.tabRight} alt="" width={10} height={11} />
          </div>
        ) : null}
        <MeinBereichTab />
      </div>
      <div className="main-nav-right">
        <GlobalSearch />
        <ProfileMenu />
      </div>
    </header>
  );
}

/** `dock`: a docked tab after the areas (the Winter Termin tab); while it is in front no area tab is active. */
export function BestandAreaNav({
  active: current = "Bestand",
  onArea,
  dock,
  dockOn = false,
  onLeaveDock,
}: { active?: string; onArea?: (area: string) => void; dock?: ReactNode; dockOn?: boolean; onLeaveDock?: () => void } = {}) {
  const { openFinanzen, finanzenPage, finanzenMonth, finanzenStep } = useWorkflow();

  return (
    <nav className="area-nav">
      {AREAS.map((area) => {
        const active = area === current && !dockOn;
        return (
          <span className={active ? "area-tab active" : "area-tab"} key={area}>
            {active ? (
              <img className="tab-ear left" src={a.appTabLeft} alt="" width={10} height={10} />
            ) : null}
            <button
              type="button"
              className="area-tab-body"
              onClick={() => {
                onLeaveDock?.();
                if (area === "Finanzen") openFinanzen(finanzenPage, finanzenMonth, finanzenStep);
                else if (area === "HRM" || area === "Bestand" || area === "Organisation") onArea?.(area);
              }}
            >
              {area}
            </button>
            {active ? (
              <img className="tab-ear flip" src={a.appTabRight} alt="" width={10} height={10} />
            ) : null}
          </span>
        );
      })}
      {dock}
    </nav>
  );
}

/**
 * HRM third nav (as in the Mitarbeiter tab): Dashboard, Module ▾ (the HRM lists, plus Personalverrechnung and the
 * "Mitarbeiter anlegen" action), Dokumente · Notizen · Mail · Workflows, Settings.
 */
export function HrmModuleNav({ tab, settings = false, onTab, onSettings }: { tab: string; settings?: boolean; onTab: (tab: string) => void; onSettings?: () => void }) {
  const [menu, setMenu] = useState(false);
  const [create, setCreate] = useState<false | "mitarbeiter" | "bewerber">(false);
  // Schnellsuche "mitarbeiter anlegen".
  usePendingAction("mitarbeiterAnlegen", () => setCreate("mitarbeiter"));
  const current = moduleOfTab(tab);
  const [last, setLast] = useState<HrmModule>(current ?? "Beantragungen");
  const shown = current ?? last;
  const openWf = settings ? undefined : HRM_WORKFLOWS.find((wf) => wf.id === tab);
  const ref = useClickOutside<HTMLDivElement>(menu, () => setMenu(false));
  const moduleHover = useHoverMenu(setMenu);
  const open = (m: HrmModule) => {
    setMenu(false);
    setLast(m);
    onTab(MODULE_TAB[m]);
  };
  // Workflows do something (start a flow) instead of showing a list: Weiterbildungs-Manager, Personalverrechnung, Mitarbeiter anlegen.
  const startWorkflow = (id: (typeof HRM_WORKFLOWS)[number]["id"]) => {
    setMenu(false);
    if (id === "mitarbeiter-anlegen") setCreate("mitarbeiter");
    else if (id === "bewerber-anlegen") setCreate("bewerber");
    else onTab(id);
  };
  return (
    <div className="module-nav">
      <button type="button" className={!settings && tab === "dashboard" ? "module-pill active" : "module-pill"} onClick={() => onTab("dashboard")}>
        <Icon src={a.dashboard} size={24} />
        Dashboard
      </button>

      <div className="module-pick" ref={ref} {...moduleHover}>
        <div className={`module-pill module-select${menu ? " open" : ""}${!settings && (current || openWf) ? " active" : ""}`}>
          <button type="button" className="module-select-label" onClick={() => (openWf ? onTab(openWf.id) : open(shown))}>
            Module
          </button>
          <div className="module-select-value">
            {/* Icon + name open the module page, the chevron opens the menu. */}
            <ModuleStep dir="prev" onStep={() => open(stepIn(menuOrder(HRM_AREA_MODULES), shown, -1))} />
            <button type="button" className="module-select-open" onClick={() => { setMenu(false); (openWf ? onTab(openWf.id) : open(shown)); }}>
              {/* An open workflow page (Weiterbildungs-Manager, Personalverrechnung) shows in the pill like a module. */}
              <Icon src={openWf ? openWf.icon : moduleIcon(shown)} size={24} />
              <span className="module-select-text" title={openWf ? openWf.label : shown}>{moduleShort(openWf ? openWf.label : shown)}</span>
            </button>
            <ModuleStep dir="next" onStep={() => open(stepIn(menuOrder(HRM_AREA_MODULES), shown, 1))} />
            <button type="button" className="module-select-chevron" aria-label="Module wählen" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
              <Icon src={a.chevronDown} size={16} />
            </button>
          </div>
        </div>
        {menu ? (
          <div className="module-menu two-col" role="menu">
            <div className="module-menu-col">
              <ModuleMenuGroups modules={HRM_AREA_MODULES} active={current} onPick={open} />
            </div>
            <span className="module-menu-vline" aria-hidden />
            <div className="module-menu-col">
            <ModuleMenuHead label="Workflows" i={1} />
            {HRM_WORKFLOWS.map((wf, i) => (
              <button type="button" role="menuitem" key={wf.id} style={{ "--i": i + 2 } as React.CSSProperties} className={`module-menu-wf${tab === wf.id ? " active" : ""}`} onClick={() => startWorkflow(wf.id)}>
                <Icon src={wf.icon} size={24} />
                {wf.label}
                <Icon src={a.mmArrowLink} size={24} className="module-menu-wf-go" />
              </button>
            ))}
          </div>
          </div>
        ) : null}
      </div>

      <div className="module-group">
        {MODULES.map((module) => {
          // HRM → Mail: the HR shared mailbox (hr@); HRM → Notizen: the HRM notebook.
          const id = module.label === "Mail" ? "mail" : module.label === "Notizen" ? "notizen" : module.label === "Workflows" ? "workflows" : "dokumente";
          return (
            <button type="button" className={id && !settings && tab === id ? "module-pill ghost active" : "module-pill ghost"} key={module.label} onClick={id ? () => onTab(id) : undefined}>
              <Icon src={module.icon} size={24} />
              {module.label}
            </button>
          );
        })}
      </div>

      <button type="button" className={settings ? "module-pill active" : "module-pill"} onClick={onSettings}>
        <Icon src={a.settings} size={24} />
        Settings
      </button>

      <button type="button" className="module-pill ghost module-history">
        <Icon src={a.navVerlauf} size={24} />
        Verlauf
      </button>

      {create ? <MitarbeiterCreate bewerber={create === "bewerber"} onClose={() => setCreate(false)} /> : null}
    </div>
  );
}

export function BestandModuleNav({ settings = false, notes = false, docs = false, onSettings, onListen, onNotes, onDocs }: { settings?: boolean; notes?: boolean; docs?: boolean; onSettings?: () => void; onListen?: () => void; onNotes?: () => void; onDocs?: () => void } = {}) {
  const [menu, setMenu] = useState(false);
  const [create, setCreate] = useState(false);
  // The picked module shows in the pill; "Mitarbeiter anlegen" is an action, not a module.
  const [module, setModule] = useState<(typeof MODULE_ITEMS)[number]>("Weiterbildungen");
  const ref = useClickOutside<HTMLDivElement>(menu, () => setMenu(false));
  const moduleHover = useHoverMenu(setMenu);
  return (
    <div className="module-nav">
      <button type="button" className={settings || notes || docs ? "module-pill" : "module-pill active"} onClick={onListen}>
        <Icon src={a.tickList} size={24} />
        Dashboard &amp; Listen
      </button>

      <div className="module-pick" ref={ref} {...moduleHover}>
        <div className={menu ? "module-pill module-select open" : "module-pill module-select"}>
          <span className="module-select-label">
            Module
          </span>
          <div className="module-select-value">
            {/* Icon + name open the module page, the chevron opens the menu. */}
            <button type="button" className="module-select-open" onClick={() => setMenu(!menu)}>
              <Icon src={MODULE_ICON[module]} size={24} />
              <span className="module-select-text" title={module}>{moduleShort(module)}</span>
            </button>
            <button type="button" className="module-select-chevron" aria-label="Module wählen" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
              <Icon src={a.chevronDown} size={16} />
            </button>
          </div>
        </div>
        {menu ? (
          <div className="module-menu" role="menu">
            {MODULE_ITEMS.map((item) => (
              <button
                type="button"
                role="menuitem"
                key={item}
                className={item === module ? "active" : ""}
                onClick={() => {
                  setMenu(false);
                  if (item === "Mitarbeiter anlegen") setCreate(true);
                  else setModule(item);
                }}
              >
                <Icon src={MODULE_ICON[item]} size={18} />
                {item}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="module-group">
        {MODULES.map((module) => (
          <button type="button" className={(module.label === "Notizen" && notes) || (module.label === "Dokumente" && docs) ? "module-pill ghost active" : "module-pill ghost"} key={module.label} onClick={module.label === "Notizen" ? onNotes : module.label === "Dokumente" ? onDocs : undefined}>
            <Icon src={module.icon} size={24} />
            {module.label}
          </button>
        ))}
      </div>

      <button type="button" className={settings ? "module-pill active" : "module-pill"} onClick={onSettings}>
        <Icon src={a.settings} size={24} />
        Settings
      </button>

      {create ? <MitarbeiterCreate onClose={() => setCreate(false)} /> : null}
    </div>
  );
}
