import { Fragment, useState } from "react";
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
import { HRM_AREA_MODULES, HRM_LIST_TABS, MODULE_TAB, moduleOfTab, type HrmModule } from "./hrmModules";
import { EmptyPage } from "./MitarbeiterView";

/**
 * The department tab (Figma 17685:116438), opened with the open icon on a department in the Mitarbeiter side nav.
 * Its own HRM: the side nav lists only this department and HRM Listen shows only its employees.
 */
const AREAS = ["HRM", "Bestand", "Finanzen", "Berechtigung", "Controlling"] as const;
const PAGES = [
  { label: "Dashboard", icon: a.dashboard },
  { label: "Profil", icon: a.moduleProfile },
  { label: "Dokumente", icon: a.folder },
] as const;
type Page = (typeof PAGES)[number]["label"] | "Module";

export function AbteilungView() {
  const { abteilungId } = useWorkflow();
  const dept = abteilungId ? abteilungBySlug(abteilungId) : undefined;
  // Third nav as in HRM and the Mitarbeiter tab: Dashboard, Profil, Module ▾ (opens on Beantragungen), Dokumente.
  const [page, setPage] = useState<Page>("Module");
  const [mod, setMod] = useState<HrmModule>("Beantragungen");
  const [menu, setMenu] = useState(false);
  const moduleRef = useClickOutside<HTMLDivElement>(menu, () => setMenu(false));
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

        <nav className="area-nav">
          {AREAS.map((area) => {
            const active = area === "HRM";
            return (
              <span className={active ? "area-tab active" : "area-tab"} key={area}>
                {active ? <img className="tab-ear left" src={a.appTabLeft} alt="" width={10} height={10} /> : null}
                <button type="button" className="area-tab-body">
                  {area}
                </button>
                {active ? <img className="tab-ear flip" src={a.appTabRight} alt="" width={10} height={10} /> : null}
              </span>
            );
          })}
        </nav>

        <div className="module-nav">
          {PAGES.map((item) => (
            <Fragment key={item.label}>
              {item.label === "Dokumente" ? (
                <div className="module-pick" ref={moduleRef}>
                  <div className={`module-pill module-select${menu ? " open" : ""}${page === "Module" ? " active" : ""}`}>
                    <button type="button" className="module-select-label" onClick={() => openModule(mod)}>
                      <Icon src={a.category} size={24} />
                      Module
                    </button>
                    <button type="button" className="module-select-value" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
                      {mod}
                      <Icon src={a.chevronDown} size={16} />
                    </button>
                  </div>
                  {menu ? (
                    <div className="module-menu" role="menu">
                      {HRM_AREA_MODULES.map((m) => (
                        <button type="button" role="menuitem" key={m} className={m === mod && page === "Module" ? "active" : ""} onClick={() => openModule(m)}>
                          {m}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
              <button type="button" className={item.label === page ? "module-pill active" : "module-pill"} onClick={() => setPage(item.label)}>
                <Icon src={item.icon} size={24} />
                {item.label}
              </button>
            </Fragment>
          ))}
        </div>

        {dept ? (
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
      </div>
    </div>
  );
}
