import { useState } from "react";
import { NotizenPage } from "../notes/NotizenPage";
import { useKeptState } from "../lib/keptState";
import { TerminView, useTerminDock } from "../termine/TerminView";
import { DokumentePage } from "../dms/DokumentePage";
import { menuOrder, ModuleMenuGroups, ModuleStep, stepIn, useHoverMenu } from "./ModuleMenuGroups";
import * as a from "../assets/index";
import { FileTabs, LogoButton, MeinBereichTab, ProfileMenu } from "../chrome";
import { HonorarSideContext } from "../honorar/ui";
import { GlobalSearch } from "../search/GlobalSearch";
import { Icon, useClickOutside } from "../ui";
import { useWorkflow } from "../workflow";
import { HrmListen } from "./HrmListen";
import { MitarbeiterSidebar } from "./MitarbeiterSidebar";
import { abteilungBySlug } from "./hrmTeam";
import { AbteilungScope } from "./mitarbeiterAuswahl";
import { ABTEILUNG_MODULES, HRM_LIST_TABS, MODULE_TAB, moduleOfTab, type HrmModule, moduleShort, moduleIcon } from "./hrmModules";
import { EmptyPage } from "./MitarbeiterView";

/**
 * The department tab (Figma 17685:116438), opened with the open icon on a department in the Mitarbeiter side nav.
 * Its own HRM: the side nav lists only this department and HRM Listen shows only its employees.
 */
const AREAS = ["HRM", "Bestand", "Finanzen", "Berechtigung", "Controlling"] as const;
const PAGES = [
  { label: "Dashboard", icon: a.dashboard },
  { label: "Profil", icon: a.moduleProfile },
] as const;
/** Dokumente · Notizen · Mail · Workflows: one pill group after Module ▾ (Figma 17315:166178). */
const GROUP = [
  { label: "Dokumente", icon: a.navFolder },
  { label: "Notizen", icon: a.navNotes },
  { label: "Mail", icon: a.navMail },
  { label: "Workflows", icon: a.moduleWorkflow },
] as const;
type Page = (typeof PAGES)[number]["label"] | (typeof GROUP)[number]["label"] | "Module";

export function AbteilungView() {
  const { abteilungId } = useWorkflow();
  const abtTermin = useTerminDock(`abt:${abteilungId}`);
  const dept = abteilungId ? abteilungBySlug(abteilungId) : undefined;
  // Third nav as in HRM and the Mitarbeiter tab: Dashboard, Profil, Module ▾ (opens on Beantragungen), Dokumente.
  // Comes back where it was left, per Abteilung.
  const [page, setPage] = useKeptState<Page>(`abt.${abteilungId}.page`, "Module");
  const [mod, setMod] = useKeptState<HrmModule>(`abt.${abteilungId}.module`, "Beantragungen");
  const [menu, setMenu] = useState(false);
  const moduleRef = useClickOutside<HTMLDivElement>(menu, () => setMenu(false));
  const moduleHover = useHoverMenu(setMenu);
  const openModule = (m: HrmModule) => {
    setMod(m);
    setMenu(false);
    setPage("Module");
  };
  const tab = MODULE_TAB[mod];
  const [sideCollapsed, setSideCollapsed] = useState(false);

  return (
    <div className="app">
      <div className="shell">
        <header className="main-nav">
          <div className="main-nav-left">
            <LogoButton />
            <FileTabs />
            <MeinBereichTab />
          </div>
          <div className="main-nav-right">
            <GlobalSearch />
            <ProfileMenu />
          </div>
        </header>

        {/* Same area tabs as a partner file (small dark tabs, Person | Verträge …). */}
        <nav className="area-nav person">
          {AREAS.map((area) => {
            const active = area === "HRM" && !abtTermin.on;
            return (
              <span className={active ? "area-tab active" : "area-tab"} key={area}>
                {active ? <img className="tab-ear left" src={a.appTabLeft} alt="" width={10} height={10} /> : null}
                <button type="button" className="area-tab-body" onClick={area === "HRM" ? abtTermin.park : undefined}>
                  {area}
                </button>
                {active ? <img className="tab-ear flip" src={a.appTabRight} alt="" width={10} height={10} /> : null}
              </span>
            );
          })}
          {abtTermin.dock}
        </nav>

        {/* Internal Termine about this Abteilung open here as their own tab. */}
        {abtTermin.on ? (
          <TerminView key={`abt-termin-${abteilungId}`} tabKey={`abt:${abteilungId}`} />
        ) : (
        <>
        <div className="module-nav">
          {PAGES.map((item) => (
            <button type="button" key={item.label} className={item.label === page ? "module-pill active" : "module-pill"} onClick={() => setPage(item.label)}>
              <Icon src={item.icon} size={24} />
              {item.label}
            </button>
          ))}
          <div className="module-pick" ref={moduleRef} {...moduleHover}>
            <div className={`module-pill module-select${menu ? " open" : ""}${page === "Module" ? " active" : ""}`}>
              <button type="button" className="module-select-label" onClick={() => openModule(mod)}>
                Module
              </button>
              <div className="module-select-value">
                {/* Icon + name open the module page, the chevron opens the menu. */}
                <ModuleStep dir="prev" onStep={() => openModule(stepIn(menuOrder(ABTEILUNG_MODULES), mod, -1))} />
                <button type="button" className="module-select-open" onClick={() => { setMenu(false); openModule(mod); }}>
                  <Icon src={moduleIcon(mod)} size={24} />
                  <span className="module-select-text" title={mod}>{moduleShort(mod)}</span>
                </button>
                <ModuleStep dir="next" onStep={() => openModule(stepIn(menuOrder(ABTEILUNG_MODULES), mod, 1))} />
                <button type="button" className="module-select-chevron" aria-label="Module wählen" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
                  <Icon src={a.chevronDown} size={16} />
                </button>
              </div>
            </div>
            {menu ? (
              <div className="module-menu" role="menu">
                <ModuleMenuGroups modules={ABTEILUNG_MODULES} active={page === "Module" ? mod : undefined} onPick={openModule} />
              </div>
            ) : null}
          </div>
          <div className="module-group">
            {GROUP.map((item) => (
              <button type="button" key={item.label} className={item.label === page ? "module-pill ghost active" : "module-pill ghost"} onClick={() => setPage(item.label)}>
                <Icon src={item.icon} size={24} />
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {dept && page === "Dokumente" ? (
          <DokumentePage key={`${dept.name}-docs`} title={`Dokumente ${dept.name}`} />
        ) : dept && page === "Notizen" ? (
          <NotizenPage key={`${dept.name}-notes`} book={`abt:${abteilungId}`} owner={dept.name} />
        ) : dept && (page === "Mail" || page === "Workflows") ? (
          <EmptyPage key={`${dept.name}-${page}`} title={page} name={dept.name} />
        ) : dept ? (
          <AbteilungScope.Provider value={dept.people}>
            <HonorarSideContext.Provider
              value={{ collapsed: sideCollapsed, toggle: () => setSideCollapsed((value) => !value), sidebar: <MitarbeiterSidebar /> }}
            >
              <div className="content-shell bestand-body">
                {sideCollapsed ? null : <MitarbeiterSidebar />}
                {page === "Module" && !HRM_LIST_TABS.includes(tab) ? (
                  <EmptyPage title={mod} name={dept.name} />
                ) : page === "Module" || page === "Dashboard" ? (
                  <HrmListen
                    tab={page === "Dashboard" ? "dashboard" : tab}
                    hideTabs
                    onTab={(next) => (next === "dashboard" ? setPage("Dashboard") : openModule(moduleOfTab(next) ?? "Beantragungen"))}
                  />
                ) : (
                  <p className="dms-empty">Diese Seite folgt.</p>
                )}
              </div>
            </HonorarSideContext.Provider>
          </AbteilungScope.Provider>
        ) : (
          <p className="atab-empty center">Abteilung nicht gefunden.</p>
        )}
        </>
        )}
      </div>
    </div>
  );
}
