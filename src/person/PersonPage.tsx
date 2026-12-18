import { withEmployeeProfile } from "./EmployeeProfileBox";
import { HomeWorkflows } from "../home/HomeWorkflows";
import { setTerminTabActive, terminTabOf, useTermine } from "../termine/termine";
import { TerminView } from "../termine/TerminView";
import { ProfileShelfProvider, ShelfBody, ShelfTitle } from "./ProfileShelf";
import { StyleTrial } from "./StyleTrial";
import { useEffect, useState } from "react";
import { getKept, setKept } from "../lib/keptState";
import type { AppScope } from "./ScopeBar";
import * as a from "../assets/index";
import { ContextMenu, Icon } from "../ui";
import { WicoDeviationBox } from "../Summary";
import { useWorkflow } from "../workflow";
import { LogoButton, FileIdentity, FileTabs, ProfileMenu, VerlaufCaption, WorkflowDock, MeinBereichTab } from "../chrome";
import { ManagementAreaIcon } from "../manager/BestandChrome";
import { DataCard } from "./cards";
import { kommunikationChoice, withKommunikation } from "./kommunikation";
import { areaChangesIn, areaStand, type PersonVersion } from "./versions";
import { draftFor, pendingFor, usePruefungen } from "./pruefung";
import type { StammdatenAreaId } from "./stammdaten";
import { DeleteCard } from "./DeleteCard";
import { InkassoMain } from "./InkassoMain";
import { MaklermandatPage } from "./MaklermandatPage";
import { PartnerDashboard } from "./PartnerDashboard";
import { KommunikationPage, partnerMail } from "./KommunikationPage";
import { getPartner } from "./partners";
import { familyKindLabel, familyMember, type FamilyMemberId } from "./family";
import { confirmedLinksFor, familyRoleFor, otherMemberOf, useFamilyLinks, type FamilyLink } from "./familyLinks";
import {
  honorarWarningFor,
  overviewKonzernLinks,
  partyChip,
  partyHonorarLine,
  partyMeta,
  partyName,
  useKonzernLinks,
  type KonzernGroup,
  type KonzernLink,
  type PartyKind,
} from "./konzernLinks";
import {
  NAV_GROUPS,
  STAMMDATEN_AREAS,
  areaForSection,
  countedTitle,
  navLabel,
  type Card,
} from "./stammdaten";
import { GlobalSearch } from "../search/GlobalSearch";
import { NotizenPage } from "../notes/NotizenPage";
import { DokumentePage } from "../dms/DokumentePage";
import { VertraegeList } from "../home/VertraegeList";
import { VertragPage } from "../home/VertragPage";
import { parkVertragTab, useVertragTabs, vertragTabsOf } from "../home/vertragTabs";
import { ConstructionArt } from "../mein-bereich/MeinBereichView";
import { ModulePick } from "../manager/ModuleMenuGroups";
import type { PersonModule } from "../routing";

function emptyVerknuepfungCard(id: string, title: string): Card {
  return {
    id,
    empty: {
      icon: a.verknuepfung,
      title,
      link: "neue Verknüpfungen hier anlegen",
    },
  };
}

function familyOverviewCards(memberId: FamilyMemberId, links: FamilyLink[]): Card[] {
  return confirmedLinksFor(links, memberId).map((link) => {
    const other = familyMember(otherMemberOf(link, memberId));
    return {
      id: link.id,
      title: familyRoleFor(link, memberId) || "Nicht definiert",
      blocks: [
        {
          kind: "person",
          tag: familyKindLabel(other.kind),
          name: other.name,
          sub: [other.born, other.address].filter(Boolean).join(" · ") || "-",
        },
      ],
    };
  });
}

function konzernOverviewCards(partyId: string, kind: PartyKind, groups: KonzernGroup[], links: KonzernLink[]): Card[] {
  const holdingName = groups.find((group) =>
    links.some((link) => link.groupId === group.id && (link.ownerId === partyId || link.targetId === partyId)),
  )?.konzernId;
  const honorarOf = holdingName ? partyName(holdingName) : "";
  return overviewKonzernLinks(groups, links, partyId, kind).flatMap((link) => {
    const id = link.targetId;
    if (!id) return [];
    const featured = link.id.startsWith("hub-");
    const honorar = honorarOf ? partyHonorarLine(id, honorarOf) : "";
    return [
      {
        id: link.id,
        icon: featured ? a.ksGroupCompanies : undefined,
        title: featured ? `Konzern: ${partyName(id)}` : partyName(id),
        blocks: [
          {
            kind: "person" as const,
            party: link.targetKind === "company" ? ("company" as const) : ("person" as const),
            tag: partyChip(id),
            name: partyName(id),
            sub: [partyMeta(id) || "-", honorar].filter(Boolean).join(" · "),
          },
        ],
      },
    ];
  });
}

/** Same apps as the workflow bar. Person and Verträge are open in the prototype. */
const AREAS = ["Person", "Verträge", "Schäden", "Angebote"] as const;
type PartnerApp = (typeof AREAS)[number];

/** Pages that belong to the Verträge app; the shared group (Dokumente · Notizen · Mail · Workflows) stays in the app
    it was opened from. */
const VERTRAG_MODULES: PersonModule[] = ["vertraege", "vertragsliste", "angebot"];
const GROUP_MODULES: PersonModule[] = ["dokumente", "notizen", "kommunikation", "workflows"];
/** Per file: the app the shared group pages were opened from. */
const lastApp = new Map<string, PartnerApp>();
function appOf(module: PersonModule, id: string): PartnerApp {
  if (VERTRAG_MODULES.includes(module)) lastApp.set(id, "Verträge");
  else if (!GROUP_MODULES.includes(module)) lastApp.set(id, "Person");
  return lastApp.get(id) ?? "Person";
}

/** Content Nav group, as in HRM and the Mitarbeiter tab: Dokumente · Notizen · Mail · Workflows. Mail = Kommunikation. */
const GROUP = [
  { label: "Dokumente", icon: a.navFolder, module: "dokumente" as const },
  { label: "Notizen", icon: a.navNotes, module: "notizen" as const },
  { label: "Mail", icon: a.navMail, module: "kommunikation" as const },
  { label: "Workflows", icon: a.moduleWorkflow, module: "workflows" as const },
];

/** Verträge → Module ▾: Vertragsliste and Angebot erstellen (icons as Bestand → Verträge / Angebote, Figma). */
const VERTRAG_LISTS = [
  { id: "vertragsliste" as const, label: "Vertragsliste", icon: a.bestandFiles },
  { id: "angebot" as const, label: "Angebot erstellen", icon: a.bestandOffer },
];

const SIDE_AREAS = [
  { label: "Riskmanagement", icon: a.riskTarget },
  { label: "Maklermandat", icon: a.iconBrokerContract },
  { label: "Inkasso", icon: a.tickList },
  { label: "Wino", icon: a.logoMark, mark: true },
];

function PersonAreaNav() {
  const { personModule, openPersonModule, filePartnerId } = useWorkflow();
  useTermine();
  // While the Termin or a Vertrag dock tab is in front, no app tab is active.
  useVertragTabs();
  const terminOn = !!terminTabOf(filePartnerId)?.active || !!vertragTabsOf(filePartnerId).active;
  const app = terminOn ? null : appOf(personModule, filePartnerId);
  const target: Partial<Record<PartnerApp, PersonModule>> = { Person: "profil", "Verträge": "vertragsliste" };
  return (
    <nav className="area-nav person">
      {AREAS.map((area) => {
        const active = area === app;
        return (
          <span className={active ? "area-tab active" : "area-tab"} key={area}>
            {active ? (
              <img className="tab-ear left" src={a.appTabLeft} alt="" width={10} height={10} />
            ) : null}
            <button type="button" className="area-tab-body" onClick={
                target[area] && !active
                  ? () => {
                      setTerminTabActive(filePartnerId, false);
                      // Back on the page this app was left on (first time: its start page).
                      // A shared group page (Workflows, Mail …) left in this app must open in this app, not in Person.
                      lastApp.set(filePartnerId, area);
                      openPersonModule(getKept<PersonModule>(`file.${filePartnerId}.app.${area}`, target[area]!));
                    }
                  : terminOn && area === appOf(personModule, filePartnerId)
                    ? () => {
                        setTerminTabActive(filePartnerId, false);
                        parkVertragTab(filePartnerId);
                      }
                    : undefined
              }
            >
              {area}
            </button>
            {active ? (
              <img className="tab-ear flip" src={a.appTabRight} alt="" width={10} height={10} />
            ) : null}
          </span>
        );
      })}
      <WorkflowDock />
    </nav>
  );
}

function PersonModuleNav() {
  const { personModule, openPersonModule, openVersionHistory, sections, filePartnerId } = useWorkflow();
  // Mail (Kommunikation) is available once the partner has a mail address in the Stammdaten.
  const hasMail = Boolean(partnerMail(sections));
  const app = appOf(personModule, filePartnerId);
  const pill = (module: PersonModule, label: string, icon: string, ghost = false) => (
    <button
      type="button"
      className={`module-pill${ghost ? " ghost" : ""}${personModule === module ? " active" : ""}`}
      key={label}
      disabled={module === "kommunikation" && !hasMail}
      title={module === "kommunikation" && !hasMail ? "Verfügbar, sobald eine E-Mail-Adresse angelegt ist" : undefined}
      onClick={() => openPersonModule(module)}
    >
      <Icon src={icon} size={24} />
      {label}
    </button>
  );

  return (
    <div className="module-nav">
      {app === "Verträge" ? (
        <>
          {pill("vertraege", "Dashboard", a.dashboard)}
          <ModulePick title="Verträge" items={VERTRAG_LISTS} active={personModule === "vertragsliste" || personModule === "angebot" ? personModule : undefined} onPick={(id) => openPersonModule(id)} />
        </>
      ) : (
        <>
          {pill("dashboard", "Dashboard", a.dashboard)}
          {pill("profil", "Profil", a.moduleProfile)}
        </>
      )}
      <div className="module-group">{GROUP.map((g) => pill(g.module, g.label, g.icon, true))}</div>
      {app === "Person" ? pill("controlling", "Controlling", a.moduleControlling) : null}
      {/* Verlauf always sits at the very right of this nav, on every person page. */}
      <button type="button" className="btn-secondary fg-verlauf-btn module-verlauf" onClick={openVersionHistory}>
        <Icon src={a.navVerlauf} size={24} />
        <VerlaufCaption />
      </button>
    </div>
  );
}

/** A partner page without content yet ("Seite noch im Aufbau", as in Home). */
function Aufbau() {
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

function TreeNavItem({
  label,
  icon,
  target,
}: {
  label: string;
  icon: string;
  target?: string;
}) {
  const { openStammdaten } = useWorkflow();
  const area = target ? areaForSection(target) : null;

  return (
    <div className="pp-tree-item">
      {target ? (
        <button
          type="button"
          className="pp-tree-main"
          onClick={() => document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" })}
        >
          <span className="pp-tree-name">
            <Icon src={icon} size={18} />
            {label}
          </span>
        </button>
      ) : (
        <span className="pp-tree-main">
          <span className="pp-tree-name">
            <Icon src={icon} size={18} />
            {label}
          </span>
        </span>
      )}
      {/* Second level: no arrow; the ⋮ Editieren menu shows on hover. */}
      <span className="pp-tree-trail">
        {area ? (
          <span className="pp-tree-menu">
            <ContextMenu
              items={[
                {
                  label: "Editieren",
                  icon: a.menuEdit,
                  onSelect: () => openStammdaten(area),
                },
              ]}
              label={`${label} bearbeiten`}
            />
          </span>
        ) : null}
      </span>
    </div>
  );
}

/** The areas of the file. Stammdaten expands; the rest are placeholders. */
function Sidebar() {
  // Counts follow the Stand on screen (an older Stand can have fewer cards).
  const { displaySections: sections, personName, personArea, openPersonArea } = useWorkflow();
  const [stammdatenOpen, setStammdatenOpen] = useState(true);
  return (
    <aside className="pp-side">
      <header className="pp-side-head og-side-head">
        <span className="og-side-avatar">
          <Icon src={a.moduleProfile} size={24} />
        </span>
        <span className="pp-side-title">
          <strong>Profil</strong>
          <small>{personName}</small>
        </span>
      </header>

      <div className="pp-side-search">
        <Icon src={a.searchDark} size={18} />
        Suchen...
      </div>

      <button
        type="button"
        className="pp-area open"
        aria-expanded={stammdatenOpen}
        onClick={() => {
          setStammdatenOpen((open) => !open);
          if (personArea !== "stammdaten") openPersonArea("stammdaten");
        }}
      >
        <span className="pp-area-label">
          <Icon src={a.stammdaten} size={18} />
          Stammdaten
        </span>
        <Icon
          src={stammdatenOpen ? a.chevronDown : a.chevronDark}
          size={18}
          className={stammdatenOpen ? undefined : "caret-side"}
        />
      </button>

      {stammdatenOpen ? (
        <div className="pp-tree">
          {NAV_GROUPS.map((group) => (
            <div className="pp-tree-group" key={group.label}>
              <span className="pp-tree-label">{group.label}</span>
              {group.items.map((item) => (
                <TreeNavItem
                  key={item.label}
                  label={navLabel(item, sections)}
                  icon={item.icon}
                  target={"target" in item ? item.target : undefined}
                />
              ))}
            </div>
          ))}
        </div>
      ) : null}

      {SIDE_AREAS.map((area) => (
        <button
          type="button"
          className={
            (area.label === "Inkasso" && personArea === "inkasso") ||
            (area.label === "Maklermandat" && personArea === "maklermandat")
              ? "pp-area open"
              : "pp-area"
          }
          key={area.label}
          onClick={
            area.label === "Inkasso"
              ? () => openPersonArea("inkasso")
              : area.label === "Maklermandat"
                ? () => openPersonArea("maklermandat")
                : undefined
          }
        >
          <span className="pp-area-label">
            <Icon src={area.icon} size={18} className={area.mark ? "mm-wino" : undefined} />
            {area.label}
          </span>
          <Icon src={a.chevronDark} size={18} className="caret-side" />
        </button>
      ))}
    </aside>
  );
}

const PLAUSI_AREAS: StammdatenAreaId[] = ["personendaten", "wirtschaftsdaten", "kontakte", "adressen", "bankverbindungen", "verknuepfung"];

/** The partner at a glance, next to the note and the Plausibilitäts-Check. */
/** `links`: Familie + Konzern Verknüpfungen (they live outside the sections). */
function IdentityStrip({ links }: { links: number }) {
  const { filePartnerId, openStammdaten, displaySections } = useWorkflow();
  const file = getPartner(filePartnerId);
  // The Plausibilitäts Check covers the Stammdaten you are in: one entry per data area of this file (Allgemeine
  // Partnerdaten, Wirtschaftsdaten for companies, Kontakte, Adressen, Bankverbindung, Verknüpfung), Abgeschlossen once
  // the area holds data. Systemdaten / Externe Quellen are not checked. Every entry opens its area in the workflow.
  const plausi = PLAUSI_AREAS.flatMap((id) => {
    const section = displaySections.find((entry) => entry.id === id);
    if (!section) return [];
    const meta = STAMMDATEN_AREAS.find((entry) => entry.id === id)!;
    const done = id === "verknuepfung" ? links > 0 : section.cards.some((card) => !card.empty);
    return [{ id, label: meta.label.replace("\n", " "), icon: meta.icon, done, state: done ? "Abgeschlossen" : "Offen" }];
  });

  return (
    <div className="pp-strip">
      <div className="pp-strip-main">
        <FileIdentity />

        {file.info ? (
          <div className="pp-info">
            <small>Info</small>
            <p>{file.info}</p>
          </div>
        ) : null}
      </div>

      <div className="pp-plausi">
        <header>
          <Icon src={a.plausiCheck} size={22} />
          Plausibilitäts Check
        </header>
        <ul>
          {plausi.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                className="pp-plausi-link"
                onClick={() => openStammdaten(entry.id)}
                aria-label={`${entry.label} im Stammdaten Workflow öffnen`}
              >
                <span className="pp-plausi-icon">
                  <Icon src={entry.icon} size={18} />
                </span>
                <span className="pp-plausi-copy">
                  <strong>{entry.label}</strong>
                  <small>{entry.state}</small>
                </span>
                <Icon src={entry.done ? a.checkGreen : a.onhold} size={18} />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Per area on an older Stand: "geändert am" (highlighted) or "unverändert seit" (grey). */
function AreaStandLine({ area, date, versions }: { area: StammdatenAreaId; date: string; versions: PersonVersion[] }) {
  const stand = areaStand(versions, area, date);
  if (stand.state === "changed") return <span className="pp-stand changed">geändert am {stand.date}</span>;
  if (stand.state === "unchanged") return <span className="pp-stand">unverändert seit {stand.date}</span>;
  // No change recorded for this area at all: its data is not tracked in the Verlauf yet.
  return <span className="pp-stand">keine Änderungen erfasst</span>;
}

/** Zeitraum view: how many changes this area got within the range. */
function AreaRangeLine({ area, range, versions }: { area: StammdatenAreaId; range: { from: string; to: string }; versions: PersonVersion[] }) {
  const count = areaChangesIn(versions, area, range.from, range.to);
  if (count) return <span className="pp-stand changed">{count} {count === 1 ? "Änderung" : "Änderungen"} im Zeitraum</span>;
  return <span className="pp-stand">unverändert im Zeitraum</span>;
}

export function PersonPage() {
  const {
    leaveManager,
    displaySections,
    openStammdaten,
    deleteStammdatenCard,
    deleteStammdatenCardFinal,
    saveStammdaten,
    closeStammdaten,
    stammdatenOpen,
    isHistorical,
    versions,
    viewingVersion,
    standRange,
    personModule,
    filePartnerId,
    personArea,
    openPruefung,
    finanzenProfileOpen,
    backToFinanzen,
    commsChoice,
    maklerFinished,
    personName,
  } = useWorkflow();
  useTermine();
  const terminTab = terminTabOf(filePartnerId);
  useVertragTabs();
  const vertragOpen = terminTab?.active ? null : vertragTabsOf(filePartnerId).active;
  // Dokumente · Notizen · Mail · Workflows opened from an app other than Person show only that app's content
  // (filter bubble "Verträge ×"); the bubble comes back on whenever another app or file is opened.
  const scopeApp = appOf(personModule, filePartnerId);
  const [scopeOn, setScopeOn] = useState(true);
  useEffect(() => setScopeOn(true), [scopeApp, filePartnerId]);
  // Where this file was left (per app and overall): app tabs and file tabs come back there.
  useEffect(() => {
    setKept(`file.${filePartnerId}.app.${scopeApp}`, personModule);
    setKept(`file.${filePartnerId}.module`, personModule);
  }, [filePartnerId, personModule, scopeApp]);
  const appScope: AppScope | undefined = scopeApp !== "Person" ? { label: scopeApp, on: scopeOn, set: setScopeOn } : undefined;
  // Maklervereinbarung complete (Signaturen approved, or a Kunde): its Kommunikationsdaten show on the cards.
  const maklerDone = maklerFinished || getPartner(filePartnerId).kind === "kunde";
  const kommunikation = maklerDone ? kommunikationChoice(displaySections, commsChoice) : commsChoice;
  const { links, unlinkLink } = useFamilyLinks();
  const pruefList = usePruefungen();
  const pruefStatus = (pendingFor(pruefList, filePartnerId) ?? draftFor(pruefList, filePartnerId))?.status;
  const konzern = useKonzernLinks();
  const isCompanyFile = getPartner(filePartnerId).fileKind === "company";
  const partyKind: PartyKind = isCompanyFile ? "company" : "person";
  const familyCards = isCompanyFile ? [] : familyOverviewCards(filePartnerId, links);
  const konzernCards = konzernOverviewCards(filePartnerId, partyKind, konzern.groups, konzern.links);
  const holdingName = (() => {
    const group = konzern.groupOf(filePartnerId, partyKind);
    return group?.konzernId ? partyName(group.konzernId) : "";
  })();
  const familyShown = familyCards.length ? familyCards : [emptyVerknuepfungCard("verknuepfung-familie-empty", "Noch keine Familienverknüpfung angelegt")];
  const konzernShown = konzernCards.length ? konzernCards : [emptyVerknuepfungCard("verknuepfung-konzern-empty", "Noch keine Konzernverknüpfung angelegt")];
  const vkCount = familyCards.length + konzernCards.length;
  const sectionsShown = displaySections.map((section) =>
    section.id === "verknuepfung"
      ? { ...section, title: vkCount ? `Verknüpfungen (${vkCount})` : "Verknüpfungen" }
      : section,
  );
  const [pendingDelete, setPendingDelete] = useState<{
    area: ReturnType<typeof areaForSection>;
    card: Card;
    unlink?: "family" | "konzern";
  } | null>(null);
  // A Löschen on the Profil is final: once the card is gone from the sections, publish it like Speichern in the
  // workflow (baseline + published snapshot move on, Verlauf entry), so a later Abbrechen cannot bring it back.
  const [publishDelete, setPublishDelete] = useState(false);
  useEffect(() => {
    if (!publishDelete) return;
    setPublishDelete(false);
    if (saveStammdaten(true)) closeStammdaten(false);
  }, [publishDelete, displaySections, saveStammdaten, closeStammdaten]);

  const appClass = [
    "app",
    "person",
    isHistorical ? "historical" : "",
    personModule === "workflows" ? "workflows" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <ProfileShelfProvider>
    <div className={appClass}>
      <div className="shell">
        <header className="main-nav">
          <div className="main-nav-left">
            <LogoButton />
            {finanzenProfileOpen ? (
              <div className="person-tab inactive">
                <img className="tab-ear left" src={a.tabLeft} alt="" width={10} height={11} />
                <span className="person-tab-body mgmt-tab">
                  <ManagementAreaIcon />
                  <button type="button" className="mgmt-tab-copy person-tab-open" onClick={backToFinanzen}>
                    Management
                    <br />
                    Winter Vers.
                  </button>
                  <button
                    type="button"
                    className="close-icon"
                    aria-label="Bestandsmanagement schließen"
                    onClick={() => leaveManager()}
                  >
                    <img src={a.iconClose} alt="" width={18} height={18} />
                  </button>
                </span>
                <img className="tab-ear flip" src={a.tabRight} alt="" width={10} height={11} />
              </div>
            ) : null}
            <FileTabs />
            <MeinBereichTab />
          </div>
          <div className="main-nav-right">
            <GlobalSearch />
            <ProfileMenu />
          </div>
        </header>

        {/* Marker for the new nav / head colours (Dave, Dec 2026): Julia Atkinson's partner file only, for now. */}
        {personName === "Julia Atkinson" ? <span className="pt-new-look" hidden /> : null}
        {personName === "Julia Atkinson" ? <StyleTrial /> : null}
        <PersonAreaNav />
        {terminTab?.active || vertragOpen ? null : <PersonModuleNav />}

        {terminTab?.active ? (
          <TerminView key={`termin-${filePartnerId}`} tabKey={filePartnerId} partnerId={filePartnerId} />
        ) : vertragOpen ? (
          <VertragPage key={`vertrag-${vertragOpen}`} vertragKey={vertragOpen} />
        ) : personModule === "dashboard" ? (
          <PartnerDashboard key={filePartnerId} familyCards={familyCards} holdingName={holdingName} />
        ) : personModule === "kommunikation" ? (
          <KommunikationPage key={filePartnerId} scope={appScope} />
        ) : personModule === "workflows" ? (
          // Same Workflows page as Home / HRM (side nav Alle · Workflows · To-Dos · Termine · Projekte), about this partner.
          <div className="content-shell hw-page">
            <HomeWorkflows key={`wf-${filePartnerId}`} partner={{ id: filePartnerId, name: personName, company: isCompanyFile }} appScope={appScope} />
          </div>
        ) : personModule === "notizen" ? (
          <NotizenPage key={`notes-${filePartnerId}`} book={`partner:${personName}`} owner={personName} scope={appScope} />
        ) : personModule === "vertragsliste" ? (
          <div className="content-shell kd-shell">
            <VertraegeList key={filePartnerId} partner={filePartnerId} />
          </div>
        ) : personModule === "dokumente" ? (
          <DokumentePage key={`docs-${filePartnerId}`} title={`Dokumente ${personName}`} start={personName} scope={appScope} />
        ) : personModule === "controlling" || personModule === "vertraege" || personModule === "angebot" ? (
          <Aufbau />
        ) : personArea === "inkasso" ? (
          <ShelfBody>
            <Sidebar />
            <InkassoMain />
          </ShelfBody>
        ) : personArea === "maklermandat" ? (
          <MaklermandatPage />
        ) : (
        <ShelfBody>
          <Sidebar />

          <main className="pp-main">
            <header className="fg-head pp-main-head">
              <ShelfTitle icon={a.stammdaten}>Stammdaten</ShelfTitle>
              <span className="fg-head-actions">
                {/* Prüfmodus: go through the Stammdaten with the client, collect Änderungswünsche, send for Freigabe.
                    For now only on Thomas Debrezina (the demo Kunde). */}
                {filePartnerId === "thomas" ? (
                  <button type="button" className="btn-primary pm-start" onClick={() => openPruefung()}>
                    <Icon src={a.tickList} size={16} />
                    {pruefStatus === "offen" ? "Prüfung bei Bestandsmanager" : pruefStatus === "entwurf" ? "Prüfung fortsetzen" : "Beim Kunden prüfen"}
                  </button>
                ) : null}
                <button type="button" className="fg-head-search" aria-label="Suche">
                  <Icon src={a.searchDark} size={18} />
                </button>
              </span>
            </header>

            <IdentityStrip links={vkCount} />

            {sectionsShown.map((section) => {
              const area = areaForSection(section.id);
              const empty = !section.cards.length || Boolean(section.cards[0]?.empty);
              const vkGroups = isCompanyFile
                ? [{ id: "konzern" as const, title: `Konzern (${konzernCards.length})`, cards: konzernShown }]
                : [
                    { id: "familie" as const, title: `Familie (${familyCards.length})`, cards: familyShown },
                    { id: "konzern" as const, title: `Konzern (${konzernCards.length})`, cards: konzernShown },
                  ];
              return (
                <section className="pp-section" id={section.id} key={section.id}>
                  <header className="pp-section-head">
                    <span className="pp-section-title">
                      <Icon src={section.icon} size={32} />
                      {countedTitle(section)}
                      {/* Older Stand open: did this area change on that date, or since when is it unchanged? */}
                      {standRange ? (
                        <AreaRangeLine area={area} range={standRange} versions={versions} />
                      ) : isHistorical && viewingVersion ? (
                        <AreaStandLine area={area} date={viewingVersion.date} versions={versions} />
                      ) : null}
                    </span>
                    <button
                      type="button"
                      className="btn-primary pp-edit"
                      onClick={() => openStammdaten(area)}
                    >
                      Editieren
                    </button>
                  </header>
                  {section.id === "verknuepfung" ? (
                    vkGroups.map((group) => {
                      const groupEmpty = Boolean(group.cards[0]?.empty);
                      return (
                        <div className="pp-vk-sub" key={group.id}>
                          <h3 className="pp-vk-subtitle">{group.title}</h3>
                          <div className={groupEmpty ? "pp-cards center" : "pp-cards"}>
                            {group.cards.map((card) => (
                              <DataCard
                                card={card}
                                key={card.id}
                                onEdit={() => openStammdaten(area, card.id)}
                                onDelete={() =>
                                  setPendingDelete({
                                    area,
                                    card,
                                    unlink: group.id === "konzern" ? "konzern" : "family",
                                  })
                                }
                                onAdd={() => openStammdaten(area)}
                                deleteLabel="Verknüpfung auflösen"
                                deleteIcon={a.menuUnlink}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <>
                      <div className={empty ? "pp-cards center" : "pp-cards"}>
                        {section.cards.map((card) => (
                          <DataCard
                            // A partner who is also an employee: "Weitere Profile" at the end of the Systemdaten card.
                            card={withKommunikation(section.id === "systemdaten" ? withEmployeeProfile(card, personName) : card, kommunikation, maklerDone, isCompanyFile)}
                            key={card.id}
                            onEdit={() => openStammdaten(area, card.id)}
                            // The first contact card is the partner's own and mandatory: no Löschen.
                            onDelete={section.id === "kontakte" && card.id === section.cards.find((entry) => !entry.empty)?.id ? undefined : () => setPendingDelete({ area, card })}
                            onAdd={() => openStammdaten(area)}
                          />
                        ))}
                      </div>
                      {section.id === "wirtschaftsdaten" ? <WicoDeviationBox /> : null}
                    </>
                  )}
                </section>
              );
            })}
          </main>
        </ShelfBody>
        )}
      </div>

      {pendingDelete ? (
        <DeleteCard
          title={pendingDelete.area === "verknuepfung" ? "Verknüpfung" : pendingDelete.card.title || "Eintrag"}
          action={pendingDelete.area === "verknuepfung" ? "auflösen" : "löschen"}
          name={
            pendingDelete.area === "verknuepfung"
              ? pendingDelete.card.blocks?.find((block) => block.kind === "person")?.name
              : undefined
          }
          warning={
            pendingDelete.unlink === "konzern"
              ? honorarWarningFor(
                  [
                    pendingDelete.card.id.startsWith("hub-") && partyKind === "person"
                      ? filePartnerId
                      : overviewKonzernLinks(konzern.groups, konzern.links, filePartnerId, partyKind).find(
                          (link) => link.id === pendingDelete.card.id,
                        )?.targetId ?? "",
                  ].filter(Boolean),
                  holdingName,
                )
              : undefined
          }
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            if (pendingDelete.unlink === "konzern") konzern.unlink(pendingDelete.card.id, filePartnerId, partyKind);
            else if (pendingDelete.unlink === "family" || pendingDelete.area === "verknuepfung") {
              unlinkLink(pendingDelete.card.id, filePartnerId);
            } else {
              // Workflow open with unsaved entries: delete it from the draft and the saved state alone (the drafts stay);
              // otherwise delete and publish like Speichern.
              if (!(stammdatenOpen && deleteStammdatenCardFinal(pendingDelete.area, pendingDelete.card.id))) {
                deleteStammdatenCard(pendingDelete.area, pendingDelete.card.id);
                setPublishDelete(true);
              }
            }
            setPendingDelete(null);
          }}
        />
      ) : null}
    </div>
    </ProfileShelfProvider>
  );
}
