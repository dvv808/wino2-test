import * as a from "../assets/index";
import { ModuleMenuGroups } from "./ModuleMenuGroups";
import { AufloesungWorkflow } from "./AufloesungWorkflow";
import { BeschaeftigungWorkflow, beschStartOf } from "./BeschaeftigungWorkflow";
import type { BeschAreaId } from "./beschaeftigung";
import { FileTabs, LogoButton, MeinBereichTab, ProfileMenu, WorkflowDockTab, WorkflowTabNav } from "../chrome";
import { GlobalSearch } from "../search/GlobalSearch";
import { useWorkflow } from "../workflow";
import { useMemo, useState } from "react";
import { Icon, useClickOutside } from "../ui";
import { HrmDashboard } from "./HrmDashboard";
import { HrmListen } from "./HrmListen";
import { MitarbeiterCard } from "./MitarbeiterCard";
import { AbteilungScope } from "./mitarbeiterAuswahl";
import { memberBySlug, slugOf, type TeamMember } from "./hrmTeam";
import { MitarbeiterProfil, MitarbeiterStammdatenWorkflow, isBeschArea, isInvArea, isKoopArea, levelOf, takeNextView, type EditTarget, type ProfilLevel } from "./MitarbeiterProfil";
import { MitarbeiterKoopWorkflow } from "./KooperationWorkflow";
import { MitarbeiterInventarWorkflow } from "./InventarWorkflow";
import type { InvAreaId } from "./inventar";
import type { KoopAreaId } from "./kooperation";
import { ConstructionArt } from "../mein-bereich/MeinBereichView";
import { KalenderPage } from "../home/calendar/KalenderPage";
import { HRM_MODULES, moduleShort, moduleIcon } from "./hrmModules";
import { HomeWorkflows } from "../home/HomeWorkflows";
import { KundenList } from "../home/KundenList";
import { KommunikationPage } from "../person/KommunikationPage";
import { ChatView } from "../chat/ChatView";
import { contactOf } from "./MitarbeiterCard";
import { useInfra } from "./infrastruktur";

/** HRM, then the person's Bestand, Planner and Kommunikation mirrored from Home. */
const AREAS = ["HRM", "Bestand", "Planner", "Kommunikation"] as const;
type Area = (typeof AREAS)[number];
/** Home pages mirrored in the Mitarbeiter tab (same lists as Home → Bestand / Planner). */
const MIRROR: Record<"Bestand" | "Planner", { label: string; icon: string }[]> = {
  Bestand: [
    { label: "Schnellsuche", icon: a.bestandFastSearch },
    { label: "Kunden", icon: a.bestandUser },
    { label: "Versicherer", icon: a.bestandInsurance },
    { label: "Verträge", icon: a.bestandFiles },
    { label: "Schäden", icon: a.bestandDamage },
    { label: "Angebote", icon: a.bestandOffer },
    { label: "Objekte", icon: a.bestandObject },
  ],
  Planner: [
    { label: "Dashboard", icon: a.dashboard },
    { label: "Kalender", icon: a.calendarNav },
    { label: "Workflows & To-Dos", icon: a.moduleWorkflow },
    { label: "Notizblock", icon: a.navNotes },
    { label: "Meine Dateien", icon: a.navFolder },
  ],
};
/**
 * HRM third nav of a Mitarbeiter: Dashboard, Profil, Module (dropdown of the HRM lists, narrowed to this person),
 * then Dokumente, Notizen, Mail, Workflows, Controlling, and Verlauf at the end.
 */
const PAGES_BEFORE = [
  { label: "Dashboard", icon: a.dashboard },
  { label: "Profil", icon: a.moduleProfile },
] as const;
const PAGES_AFTER = [
  { label: "Dokumente", icon: a.navFolder },
  { label: "Notizen", icon: a.navNotes },
  { label: "Mail", icon: a.navMail },
  { label: "Workflows", icon: a.moduleWorkflow },
  { label: "Controlling", icon: a.dashboard },
] as const;
type Page = (typeof PAGES_BEFORE)[number]["label"] | (typeof PAGES_AFTER)[number]["label"] | "Module" | "Verlauf";
export const MA_MODULES = HRM_MODULES;
type MaModule = (typeof MA_MODULES)[number];
/** The module behind an HRM Listen tab (dashboard tiles jump there; only Anträge has a list so far). */
const TAB_MODULE: Record<string, MaModule> = { zeit: "Zeitübersichten", reisen: "Reiselisten", antraege: "Beantragungen", weiterbildungen: "Weiterbildung", gespraeche: "MA Gespräche" };

/**
 * The employee tab (Figma 17315:165304), opened with the open icon in the Mitarbeiter side nav: HRM with
 * Dashboard, Profil, Listen and Dokumente. Dashboard and Listen are the HRM Listen pages narrowed to this one
 * person (no side nav); Profil holds the Stammdaten (Anstellung) and what was entered in "Mitarbeiter anlegen".
 */
/** Open workflow per Mitarbeiter (slug), so its dock tab survives leaving the Mitarbeiter tab. */
const OPEN_WORKFLOWS = new Map<string, EditTarget>();

export function MitarbeiterView() {
  const { mitarbeiterId } = useWorkflow();
  useInfra();
  const person = mitarbeiterId ? memberBySlug(mitarbeiterId) : undefined;
  const employee = person ? !person.typ || person.typ === "Mitarbeiter" : false;
  // Right after Partner anlegen the tab may open on Profil or straight in the Stammdaten Workflow.
  const [start] = useState(() => (mitarbeiterId ? takeNextView(mitarbeiterId) : undefined));
  const [page, setPage] = useState<Page>(start?.page ?? (employee ? "Dashboard" : "Profil"));
  // An open workflow stays in the bar (Maklervereinbarung behaviour): leaving it parks it, its tab brings it back.
  // Kept per person for the session, so it is still docked after visiting another file tab.
  const remembered = mitarbeiterId ? OPEN_WORKFLOWS.get(mitarbeiterId) : undefined;
  const [editing, setEditingState] = useState<EditTarget | null>(start?.edit ?? remembered ?? null);
  const [parked, setParked] = useState(!start?.edit && Boolean(remembered));
  const setEditing = (next: EditTarget | null) => {
    setEditingState(next);
    setParked(false);
    if (mitarbeiterId) {
      if (next) OPEN_WORKFLOWS.set(mitarbeiterId, next);
      else OPEN_WORKFLOWS.delete(mitarbeiterId);
    }
  };
  const showing = Boolean(editing && !parked);
  // After a workflow, Profil opens on the level it came from (Stammdaten, Inventar or Kooperation).
  const [level, setLevel] = useState<ProfilLevel>("stammdaten");
  const edit = (target: EditTarget | null) => {
    // The old "Beschäftigungsdaten" Stammdaten area now lives in its own workflow.
    const next = target === "beschaeftigung" ? "dienstverhaeltnis" : target;
    if (next) setLevel(levelOf(next));
    setEditing(next);
  };
  const [, setVersion] = useState(0);
  const [maModule, setMaModule] = useState<MaModule>("Arbeitszeit & Kalender");
  const [moduleMenu, setModuleMenu] = useState(false);
  const moduleRef = useClickOutside<HTMLDivElement>(moduleMenu, () => setModuleMenu(false));
  const openModule = (m: MaModule) => {
    setMaModule(m);
    setModuleMenu(false);
    setPage("Module");
  };
  const [area, setArea] = useState<Area>("HRM");
  const [mirrorPage, setMirrorPage] = useState<Record<"Bestand" | "Planner", string>>({ Bestand: "Kunden", Planner: "Kalender" });
  const [kommPage, setKommPage] = useState<"Chat" | "E-Mail" | "Telefonie">("Chat");
  const openArea = (next: Area) => {
    if (editing) setParked(true);
    setArea(next);
  };
  const scope = useMemo(() => (person ? [person.name] : null), [person]);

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

        {/* Figma 21745:76795 / 21745:72464: the small app pills; HRM is the light tab until the Stammdaten Workflow opens. */}
        <nav className="apps-nav ma-apps-nav">
          <div className="app-pills">
            {AREAS.map((item) => {
              const active = item === area && !(showing && person);
              return active ? (
                <span className="app-pill-tab" key={item}>
                  <img className="tab-ear left" src={a.appTabLeft} alt="" width={10} height={10} />
                  <button type="button" className="app-pill active" onClick={() => openArea(item)}>
                    {item}
                  </button>
                  <img className="tab-ear flip" src={a.appTabRight} alt="" width={10} height={10} />
                </span>
              ) : (
                <button type="button" className="app-pill" key={item} onClick={() => openArea(item)}>
                  {item}
                </button>
              );
            })}
          </div>
          {editing && person ? (
            <div className="workflow-dock">
              <WorkflowDockTab
                kicker={editing === "aufloesung" ? "Auflösung Workflow" : isBeschArea(editing) || editing === "dienstvertrag" ? "Beschäftigungsdaten Workflow" : isInvArea(editing) ? "Inventar Workflow" : editing === "zugang" ? "Wino Zugang" : "Stammdaten Workflow"}
                name={person.name}
                active={!parked}
                onActivate={() => setParked(false)}
                onClose={() => setEditing(null)}
              />
            </div>
          ) : null}
        </nav>

        {showing && person ? <WorkflowTabNav /> : null}
        {showing && person ? null : area === "Bestand" || area === "Planner" ? (
          <div className="module-nav">
            {MIRROR[area].map((item) => (
              <button type="button" key={item.label} className={item.label === mirrorPage[area] ? "module-pill active" : "module-pill"} onClick={() => setMirrorPage({ ...mirrorPage, [area]: item.label })}>
                <Icon src={item.icon} size={24} />
                {item.label}
              </button>
            ))}
          </div>
        ) : area === "Kommunikation" ? (
          <div className="module-nav">
            {(["Chat", "E-Mail", "Telefonie"] as const).map((label) => (
              <button type="button" key={label} className={label === kommPage ? "module-pill active" : "module-pill"} onClick={() => setKommPage(label)}>
                <Icon src={a.navMail} size={24} />
                {label}
              </button>
            ))}
          </div>
        ) : (
        <div className="module-nav">
          {PAGES_BEFORE.map((item) => (
            <button type="button" key={item.label} className={item.label === page ? "module-pill active" : "module-pill"} onClick={() => setPage(item.label)}>
              <Icon src={item.icon} size={24} />
              {item.label}
            </button>
          ))}
          <div className="module-pick" ref={moduleRef}>
            <div className={`module-pill module-select${moduleMenu ? " open" : ""}${page === "Module" ? " active" : ""}`}>
              <button type="button" className="module-select-label" onClick={() => openModule(maModule)}>
                Module
              </button>
              <div className="module-select-value">
                {/* Icon + name open the module page, the chevron opens the menu. */}
                <button type="button" className="module-select-open" onClick={() => { setModuleMenu(false); openModule(maModule); }}>
                  <Icon src={moduleIcon(maModule)} size={24} />
                  <span className="module-select-text" title={maModule}>{moduleShort(maModule)}</span>
                </button>
                <button type="button" className="module-select-chevron" aria-label="Module wählen" aria-haspopup="menu" aria-expanded={moduleMenu} onClick={() => setModuleMenu(!moduleMenu)}>
                  <Icon src={a.chevronDown} size={16} />
                </button>
              </div>
            </div>
            {moduleMenu ? (
              <div className="module-menu" role="menu">
                <ModuleMenuGroups modules={MA_MODULES} active={page === "Module" ? maModule : undefined} onPick={openModule} />
              </div>
            ) : null}
          </div>
          {/* Dokumente · Notizen · Mail · Workflows sit together in one pill group, as in the HRM nav. */}
          <div className="module-group">
            {PAGES_AFTER.filter((item) => item.label !== "Controlling").map((item) => (
              <button type="button" key={item.label} className={item.label === page ? "module-pill ghost active" : "module-pill ghost"} onClick={() => setPage(item.label)}>
                <Icon src={item.icon} size={24} />
                {item.label}
              </button>
            ))}
          </div>
          {PAGES_AFTER.filter((item) => item.label === "Controlling").map((item) => (
            <button type="button" key={item.label} className={item.label === page ? "module-pill active" : "module-pill"} onClick={() => setPage(item.label)}>
              <Icon src={item.icon} size={24} />
              {item.label}
            </button>
          ))}
          <button type="button" className={page === "Verlauf" ? "module-pill ghost module-history active" : "module-pill ghost module-history"} onClick={() => setPage("Verlauf")}>
            <Icon src={a.navVerlauf} size={24} />
            Verlauf
          </button>
        </div>
        )}

        {person && editing ? <div className="ma-wf-slot" style={parked ? { display: "none" } : undefined}>{person && editing === "aufloesung" ? (
          <AufloesungWorkflow
            key={`${person.name}-aufloesung`}
            person={person}
            onClose={() => {
              setEditing(null);
              setPage("Profil");
              setVersion((v) => v + 1);
            }}
          />
        ) : person && editing && (isBeschArea(editing) || editing === "dienstvertrag") ? (
          // Beschäftigungsverhältnis workflow (Maklervereinbarung pattern); the Dienstvertrag opens at its Freigabe / Signaturen.
          <BeschaeftigungWorkflow
            key={`${person.name}-besch`}
            person={person}
            area={editing === "dienstvertrag" ? beschStartOf(person) : editing}
            onStammdaten={(target) => setEditing(target)}
            onClose={() => {
              setEditing(null);
              setPage("Profil");
              setVersion((v) => v + 1);
            }}
          />
        ) : person && editing && isKoopArea(editing) ? (
          <MitarbeiterKoopWorkflow
            key={`${person.name}-${editing}`}
            person={person}
            area={editing}
            onClose={() => {
              setEditing(null);
              setPage("Profil");
              setVersion((v) => v + 1);
            }}
          />
        ) : person && editing && isInvArea(editing) ? (
          <MitarbeiterInventarWorkflow
            key={`${person.name}-inv`}
            person={person}
            area={editing}
            onArea={setEditing}
            onClose={() => {
              setEditing(null);
              setPage("Profil");
              setVersion((v) => v + 1);
            }}
          />

        ) : person && editing ? (
          <MitarbeiterStammdatenWorkflow
            key={`${person.name}-wf`}
            person={person}
            area={editing as Exclude<EditTarget, InvAreaId | KoopAreaId | BeschAreaId | "aufloesung">}
            onArea={setEditing}
            onClose={() => {
              setEditing(null);
              setPage("Profil");
              setVersion((v) => v + 1);
            }}
          />
) : null}</div> : null}
        {showing ? null : person && area === "Kommunikation" ? (
          kommPage === "Chat" ? (
            <ChatView key={person.name} viewer={person.name} />
          ) : kommPage === "E-Mail" ? (
            <KommunikationPage key={person.name} own={{ name: person.name, mail: contactOf(person).mail, photo: person.photo }} />
          ) : (
            <MirrorPage page="Telefonie" person={person} />
          )
        ) : person && (area === "Bestand" || area === "Planner") ? (
          <MirrorPage page={mirrorPage[area]} person={person} />
        ) : person ? (
          <AbteilungScope.Provider value={scope}>
            {page === "Dashboard" && !employee ? (
              // Bewerber: their dashboard follows.
              <div className="content-shell mb-body">
                <section className="mb-empty">
                  <ConstructionArt />
                  <h1>Seite noch im Aufbau</h1>
                  <p>Diese Seite wird noch erstellt und wird veröffentlicht sobald sie fertig entwickelt wurde.</p>
                </section>
              </div>
            ) : page === "Dashboard" ? (
              <div className="content-shell ma-dash">
                <MitarbeiterCard key={person.name} person={person} onPage={setPage} />
                <div className="ma-dash-main">
                  <HrmDashboard onTab={(next) => (next === "dashboard" ? undefined : openModule(TAB_MODULE[next] ?? "Beantragungen"))} />
                </div>
              </div>
            ) : page === "Module" && maModule === "Arbeitszeit & Kalender" ? (
              <KalenderPage owner={{ id: slugOf(person.name), name: person.name, photo: person.photo }} />
            ) : page === "Module" && maModule === "Beantragungen" ? (
              <div className="content-shell bestand-body ma-hrm">
                <HrmListen tab="antraege" hideTabs onTab={(next) => (next === "dashboard" ? setPage("Dashboard") : openModule(TAB_MODULE_NAME(next)))} />
              </div>
            ) : page === "Module" && maModule === "Reiselisten" ? (
              <div className="content-shell bestand-body ma-hrm">
                <HrmListen tab="reisen" hideTabs onTab={(next) => (next === "dashboard" ? setPage("Dashboard") : openModule(TAB_MODULE_NAME(next)))} />
              </div>
            ) : page === "Module" && maModule === "Weiterbildung" ? (
              <div className="content-shell bestand-body ma-hrm">
                <HrmListen tab="weiterbildungen" hideTabs onTab={(next) => (next === "dashboard" ? setPage("Dashboard") : openModule(TAB_MODULE_NAME(next)))} />
              </div>
            ) : page === "Module" && maModule === "MA Gespräche" ? (
              <div className="content-shell bestand-body ma-hrm">
                <HrmListen tab="gespraeche" hideTabs onTab={(next) => (next === "dashboard" ? setPage("Dashboard") : openModule(TAB_MODULE_NAME(next)))} />
              </div>
            ) : page === "Module" && maModule === "Zeitübersichten" ? (
              <div className="content-shell bestand-body ma-hrm">
                <HrmListen tab="zeit" hideTabs onTab={(next) => (next === "dashboard" ? setPage("Dashboard") : openModule(TAB_MODULE_NAME(next)))} />
              </div>
            ) : page === "Profil" ? (
              <MitarbeiterProfil key={`${person.name}-${level}`} person={person} level={level} onEdit={edit} />
            ) : page === "Mail" ? (
              <KommunikationPage key={`${person.name}-mail`} own={{ name: person.name, mail: contactOf(person).mail, photo: person.photo }} />
            ) : page === "Workflows" ? (
              <div className="content-shell hw-page">
                <HomeWorkflows person={person.name} photo={person.photo} />
              </div>
            ) : (
              <EmptyPage title={page === "Module" ? maModule : page} name={person.name} />
            )}
          </AbteilungScope.Provider>
        ) : (
          <p className="atab-empty center">Mitarbeiter nicht gefunden.</p>
        )}
      </div>
    </div>
  );
}

const TAB_MODULE_NAME = (tab: string): MaModule => TAB_MODULE[tab] ?? "Beantragungen";

const EMPTY_TEXT: Record<string, string> = {
  Zeitübersichten: "Hier erscheinen die Zeitübersichten",
  Reiselisten: "Hier erscheinen die Reisen",
  "AZ Aufzeichnungen / Abschlüsse": "Hier erscheinen die Arbeitszeit-Aufzeichnungen und Monatsabschlüsse",
  "AZ Überträge": "Hier erscheinen die Überträge der Arbeitszeit",
  Regiestunden: "Hier erscheinen die Regiestunden",
  Weiterbildung: "Hier erscheinen die Weiterbildungen",
  "MA Gespräche": "Hier erscheinen die Mitarbeitergespräche",
  Dokumente: "Hier erscheinen die Dokumente",
  Notizen: "Hier erscheinen die Notizen",
  Controlling: "Hier erscheinen die Controlling-Kennzahlen",
  Verlauf: "Hier erscheinen alle Änderungen",
};

/** A module / page without content yet: the standard empty state (orb + plates), per person. */
export function EmptyPage({ title, name }: { title: string; name: string }) {
  return (
    <div className="content-shell ma-body ma-empty-page">
      <section className="pp-section">
        <div className="pp-cards center">
          <article className="pp-card empty">
            <div className="pp-empty-art">
              <span className="plate p3" />
              <span className="plate p2" />
              <span className="plate p1" />
              <span className="orb">
                <Icon src={a.tickList} size={40} />
              </span>
            </div>
            <strong>
              {title}: noch keine Einträge
            </strong>
            <p>
              {EMPTY_TEXT[title] ?? "Hier erscheinen die Einträge"} von {name}.
            </p>
          </article>
        </div>
      </section>
    </div>
  );
}

/** Bestand / Planner page mirrored from Home for this person (their Kalender, their Workflows); pages without a design stay "im Aufbau". */
function MirrorPage({ page, person }: { page: string; person: TeamMember }) {
  if (page === "Kunden")
    return (
      <div className="content-shell kd-shell">
        <KundenList />
      </div>
    );
  if (page === "Kalender") return <KalenderPage owner={{ id: slugOf(person.name), name: person.name, photo: person.photo }} />;
  if (page === "Workflows & To-Dos")
    return (
      <div className="content-shell hw-page">
        <HomeWorkflows person={person.name} photo={person.photo} />
      </div>
    );
  return (
    <div className="content-shell mb-body">
      <section className="mb-empty">
        <ConstructionArt />
        <h1>Seite noch im Aufbau</h1>
        <p>Diese Seite wird noch erstellt und wird veröffentlicht sobald sie fertig entwickelt wurde.</p>
      </section>
    </div>
  );
}
