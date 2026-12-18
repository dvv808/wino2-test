import * as a from "../assets/index";
import { menuOrder, ModuleMenuGroups, ModuleStep, stepIn, useHoverMenu } from "../manager/ModuleMenuGroups";
import { AdminTab, FileTabs, LogoButton, ProfileMenu } from "../chrome";
import { Icon, useClickOutside } from "../ui";
import { useWorkflow } from "../workflow";
import { useHonorar } from "../honorar/store";
import { MyForderungen, ownActionCount } from "./MyForderungen";
import { DmsBrowser } from "../dms/DmsBrowser";
import { MeineListen } from "./MeineAntraege";
import { GlobalSearch } from "../search/GlobalSearch";
import { ME_MEMBER, MeinProfil } from "./MeinProfil";
import { Fragment, useEffect, useMemo, useState } from "react";
import { getKept, setKept, useKeptState } from "../lib/keptState";
import { EmptyPage } from "../manager/MitarbeiterView";
import { PERSON_MODULES as MA_MODULES, moduleShort, moduleIcon } from "../manager/hrmModules";
import { KalenderPage } from "../home/calendar/KalenderPage";
import { HrmListen } from "../manager/HrmListen";
import { AbteilungScope } from "../manager/mitarbeiterAuswahl";
import { HrmDashboard } from "../manager/HrmDashboard";
import { HrmGespraeche } from "../manager/HrmGespraeche";
import { MeineWeiterbildungen } from "./MeineWeiterbildungen";
import { WbTerminView } from "./WbTerminView";
import { closeWbTermin, onWbTab, setWbTab, wbTab } from "./wbTermin";
import { findWeiterbildung } from "../manager/weiterbildung";
import { MitarbeiterCard } from "../manager/MitarbeiterCard";

type Area = "Mein Bereich" | "Bestand";
type MbModule = (typeof MA_MODULES)[number];
/** Mein Bereich third nav: Dashboard, Profil, Module ▾ (the Mitarbeiter tab's modules, for the user), Dokumente. */
const isModule = (page: string): page is MbModule => (MA_MODULES as readonly string[]).includes(page);
/** HRM Listen tab → module (dashboard tiles / list links jump there). */
const TAB_MODULE: Record<string, MbModule> = { zeit: "Zeitübersichten", reisen: "Reiselisten", antraege: "Beantragungen", weiterbildungen: "Weiterbildung", gespraeche: "MA Gespräche" };
const AREAS: Area[] = ["Mein Bereich", "Bestand"];

const PAGES: Record<Area, { label: string; icon: string }[]> = {
  "Mein Bereich": [
    { label: "Dashboard", icon: a.dashboard },
    { label: "Profil", icon: a.moduleProfile },
    { label: "Dokumente", icon: a.navFolder },
  ],
  Bestand: [
    { label: "Dashboard", icon: a.dashboard },
    { label: "Honorare/Forderungen", icon: a.honorar },
  ],
};

/** "Seite noch im Aufbau" illustration: a sphere with a crane, and the Winter + W badges on its lower edge. */
export function ConstructionArt() {
  return (
    <div className="mb-art" aria-hidden>
      <img className="mb-sphere" src={a.mbSphere} alt="" />
      <span className="mb-sphere-inner">
        <img src={a.mbSphereInner} alt="" />
      </span>
      <img className="mb-construction" src={a.mbConstruction} alt="" />
      <span className="mb-tower">
        <img src={a.mbTower} alt="" />
      </span>
      <span className="mb-sphere-shade">
        <img src={a.mbSphereShade} alt="" />
      </span>
      <span className="mb-badge dark">
        <img src={a.mbBadgeDark} alt="" />
      </span>
      <img className="mb-badge-icon" src={a.mbIconWinter} alt="" />
      <span className="mb-badge light">
        <img src={a.mbBadgeLight} alt="" />
      </span>
      <img className="mb-badge-w" src={a.mbBadgeW} alt="" />
      <span className="mb-crane-arm">
        <span>
          <img src={a.mbCraneArm} alt="" />
        </span>
      </span>
      <span className="mb-crane-hook">
        <span>
          <img src={a.mbCraneHook} alt="" />
        </span>
      </span>
    </div>
  );
}

/** Personal area behind the profile menu. "Dokumente" is the user DMS; "Bestand" shows the own Honorare/Forderungen. */
export function MeinBereichView() {
  const { closeMeinBereich, meinBereichNav, setMeinBereichNav } = useWorkflow();
  const area = meinBereichNav.area as Area;
  // Old "Listen" links open the Beantragungen module (the former Anträge list).
  const page = meinBereichNav.page === "Listen" ? "Beantragungen" : meinBereichNav.page;
  const setPage = (next: string) => setMeinBereichNav({ area, page: next });
  const forderungen = area === "Bestand" && page === "Honorare/Forderungen";
  // The user DMS: the Standard view over the same documents, filtered by the person's permissions.
  const dokumente = area === "Mein Bereich" && page === "Dokumente";
  // Module → Beantragungen: what I asked for (Homeoffice, Urlaub, Krank …) and where it stands.
  const mbModule = area === "Mein Bereich" && isModule(page) ? page : null;
  const [lastModule, setLastModule] = useKeptState<MbModule>("meinBereich.module", mbModule ?? "Beantragungen");
  const [moduleMenu, setModuleMenu] = useState(false);
  const moduleRef = useClickOutside<HTMLDivElement>(moduleMenu, () => setModuleMenu(false));
  const moduleHover = useHoverMenu(setModuleMenu);
  const openModule = (m: MbModule) => {
    setLastModule(m);
    setModuleMenu(false);
    setPage(m);
  };
  const shownModule = mbModule ?? lastModule;
  const ownScope = useMemo(() => [ME_MEMBER.name], []);
  const profil = area === "Mein Bereich" && page === "Profil";
  const { state } = useHonorar();
  // Red bubble on Honorare/Forderungen: own invoices that are open and need action.
  const actionCount = ownActionCount(state);

  // Terminansicht of a Weiterbildung: its own tab after Bestand (Figma "Terminansicht").
  const [, bump] = useState(0);
  useEffect(() => onWbTab(() => bump((v) => v + 1)), []);
  const terminTab = wbTab();
  const terminWb = terminTab ? findWeiterbildung(terminTab.wbId) : undefined;
  const terminDay = terminWb ? (terminWb.termine.find((t) => t.id === terminTab?.terminId) ?? terminWb.termine[0])?.day ?? terminWb.day : "";
  const terminActive = Boolean(terminTab?.active && terminWb);

  // Every area comes back on the page you left it on.
  useEffect(() => setKept(`meinBereich.page.${area}`, page), [area, page]);
  function openArea(next: Area) {
    setWbTab({ active: false });
    setMeinBereichNav({ area: next, page: getKept<string>(`meinBereich.page.${next}`, "Dashboard") });
  }

  return (
    <div className="app">
      <div className="shell">
        <header className="main-nav">
          <div className="main-nav-left">
            <LogoButton />
            <FileTabs />
            <div className="person-tab">
              <img className="tab-ear left" src={a.tabLeft} alt="" width={10} height={11} />
              <span className="person-tab-body">
                <img className="mb-tab-avatar" src={a.avatar} alt="" width={24} height={24} />
                Mein Bereich
                <button type="button" className="close-icon" aria-label="Mein Bereich schließen" onClick={closeMeinBereich}>
                  <img src={a.iconClose} alt="" width={18} height={18} />
                </button>
              </span>
              <img className="tab-ear flip" src={a.tabRight} alt="" width={10} height={11} />
            </div>
            <AdminTab />
          </div>
          <div className="main-nav-right">
            <GlobalSearch />
            <ProfileMenu />
          </div>
        </header>

        <nav className="area-nav mb-area-nav">
          {AREAS.map((item) => {
            const active = item === area && !terminActive;
            return (
              <span className={active ? "area-tab active" : "area-tab"} key={item}>
                {active ? <img className="tab-ear left" src={a.appTabLeft} alt="" width={10} height={10} /> : null}
                <button type="button" className="area-tab-body" onClick={() => (item === area ? setWbTab({ active: false }) : openArea(item))}>
                  {item}
                </button>
                {active ? <img className="tab-ear flip" src={a.appTabRight} alt="" width={10} height={10} /> : null}
              </span>
            );
          })}
          {terminWb ? (
            <span className={terminActive ? "area-tab active wbt-tab" : "area-tab wbt-tab"}>
              {terminActive ? <img className="tab-ear left" src={a.appTabLeft} alt="" width={10} height={10} /> : null}
              <button type="button" className="area-tab-body" onClick={() => setWbTab({ active: true })} title={terminWb.titel}>
                <Icon src={a.calendar} size={18} />
                <span className="wbt-tab-copy">
                  <span>{terminWb.titel}</span>
                  <small>Termin: {terminDay.split("-").reverse().join(".")}</small>
                </span>
                <span
                  className="close-icon"
                  role="button"
                  aria-label="Terminansicht schließen"
                  onClick={(event) => {
                    event.stopPropagation();
                    closeWbTermin();
                  }}
                >
                  <img src={terminActive ? a.iconCloseDark : a.iconClose} alt="" width={16} height={16} />
                </span>
              </button>
              {terminActive ? <img className="tab-ear flip" src={a.appTabRight} alt="" width={10} height={10} /> : null}
            </span>
          ) : null}
        </nav>

        {terminActive ? (
          <WbTerminView
            onWeiterbildungen={() => {
              setWbTab({ active: false });
              setMeinBereichNav({ area: "Mein Bereich", page: "Weiterbildung" });
            }}
          />
        ) : (
        <>
        <div className="module-nav">
          {PAGES[area].map((item) => (
            <Fragment key={item.label}>
              {/* Module ▾ sits before Dokumente, as in the Mitarbeiter tab. */}
              {area === "Mein Bereich" && item.label === "Dokumente" ? (
                <div className="module-pick" ref={moduleRef} {...moduleHover}>
                  <div className={`module-pill module-select${moduleMenu ? " open" : ""}${mbModule ? " active" : ""}`}>
                    <button type="button" className="module-select-label" onClick={() => openModule(shownModule)}>
                      Module
                    </button>
                    <div className="module-select-value">
                      {/* Icon + name open the module page, the chevron opens the menu. */}
                      <ModuleStep dir="prev" onStep={() => openModule(stepIn(menuOrder(MA_MODULES), shownModule, -1))} />
                      <button type="button" className="module-select-open" onClick={() => { setModuleMenu(false); openModule(shownModule); }}>
                        <Icon src={moduleIcon(shownModule)} size={24} />
                        <span className="module-select-text" title={shownModule}>{moduleShort(shownModule)}</span>
                      </button>
                      <ModuleStep dir="next" onStep={() => openModule(stepIn(menuOrder(MA_MODULES), shownModule, 1))} />
                      <button type="button" className="module-select-chevron" aria-label="Module wählen" aria-haspopup="menu" aria-expanded={moduleMenu} onClick={() => setModuleMenu(!moduleMenu)}>
                        <Icon src={a.chevronDown} size={16} />
                      </button>
                    </div>
                  </div>
                  {moduleMenu ? (
                    <div className="module-menu" role="menu">
                      <ModuleMenuGroups modules={MA_MODULES} active={mbModule ?? undefined} onPick={openModule} />
                    </div>
                  ) : null}
                </div>
              ) : null}
              <button type="button" className={item.label === page ? "module-pill active" : "module-pill"} onClick={() => setPage(item.label)}>
                <Icon src={item.icon} size={24} />
                {item.label}
                {item.label === "Honorare/Forderungen" && actionCount > 0 ? (
                  <span className="mb-action-count" aria-label={`${actionCount} offen, Handlung nötig`}>
                    {actionCount}
                  </span>
                ) : null}
              </button>
            </Fragment>
          ))}
        </div>

        {forderungen ? (
          <MyForderungen />
        ) : area === "Mein Bereich" && page === "Dashboard" ? (
          // Same dashboard as the Mitarbeiter tab: profile card + HRM dashboard, narrowed to the user.
          <AbteilungScope.Provider value={ownScope}>
            <div className="content-shell ma-dash">
              <MitarbeiterCard person={ME_MEMBER} onPage={setPage} />
              <div className="ma-dash-main">
                <HrmDashboard onTab={(next) => (next === "dashboard" ? undefined : openModule(TAB_MODULE[next] ?? "Beantragungen"))} />
              </div>
            </div>
          </AbteilungScope.Provider>
        ) : mbModule === "Beantragungen" ? (
          <MeineListen tab="antraege" hideTabs />
        ) : mbModule === "Reiselisten" ? (
          <MeineListen tab="reisen" hideTabs />
        ) : mbModule === "Weiterbildung" ? (
          <div className="content-shell mb-listen-body">
            <section className="freigaben mb-listen">
              <MeineWeiterbildungen person={ME_MEMBER} onReisen={() => openModule("Reiselisten")} onOpenTermin={() => undefined} />
            </section>
          </div>
        ) : mbModule === "MA Gespräche" ? (
          <div className="content-shell mb-listen-body">
            <section className="freigaben mb-listen">
              <HrmGespraeche own={ME_MEMBER} />
            </section>
          </div>
        ) : mbModule === "Kalender & Arbeitszeit" ? (
          <KalenderPage />
        ) : mbModule === "Zeitübersichten" ? (
          <AbteilungScope.Provider value={ownScope}>
            <div className="content-shell bestand-body ma-hrm">
              <HrmListen tab="zeit" hideTabs onTab={(next) => (next === "dashboard" ? setPage("Dashboard") : openModule(TAB_MODULE[next] ?? "Beantragungen"))} />
            </div>
          </AbteilungScope.Provider>
        ) : mbModule ? (
          <EmptyPage title={mbModule} name={ME_MEMBER.name} />
        ) : profil ? (
          <MeinProfil />
        ) : dokumente ? (
          <div className="content-shell admin-body">
            <DmsBrowser ansicht="Standard" title="Meine Dateien" />
          </div>
        ) : (
          <div className="content-shell mb-body">
            <section className="mb-empty">
              <ConstructionArt />
              <h1>Seite noch im Aufbau</h1>
              <p>Diese Seite wird noch erstellt und wird veröffentlicht sobald sie fertig entwickelt wurde.</p>
            </section>
          </div>
        )}
        </>
        )}
      </div>
    </div>
  );
}
