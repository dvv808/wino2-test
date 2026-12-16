import { NotizenPage } from "../notes/NotizenPage";
import { DokumentePage } from "../dms/DokumentePage";
import { HomeWorkflows } from "../home/HomeWorkflows";
import { useEffect, useState } from "react";
import { decide as decideHomeoffice, loadAntraege, onAntraegeChange, saveAntraege } from "../home/calendar/homeoffice";
import { useHonorar } from "../honorar/store";
import { ROLE_USER } from "../mocks/honorar/seed";
import { useWorkflow } from "../workflow";
import { WbManager } from "./WbManager";
import { TerminView, useTerminDock } from "../termine/TerminView";
import { BestandAreaNav, BestandMainNav, BestandModuleNav, HRM_WORKFLOWS, HrmModuleNav, keepManagerNav, lastManagerNav } from "./BestandChrome";
import { ConstructionArt } from "../mein-bereich/MeinBereichView";
import { HRM_LIST_TABS, moduleOfTab } from "./hrmModules";
import { EmptyPage } from "./MitarbeiterView";
import { DeleteWarning } from "./DeleteWarning";
import { FreigabenPanel, type BestandListenTab } from "./FreigabenPanel";
import { FreigabePage } from "./FreigabePage";
import { HrmListen } from "./HrmListen";
import { HR_BOX, KommunikationPage } from "../person/KommunikationPage";
import { INFRA_TABS, InfraNav, InfrastrukturView, type InfraTab } from "./InfrastrukturView";
import { HrmSettings, SETTINGS_TABS, type SettingsArea } from "./HrmSettings";
import { PruefungFreigabe } from "./PruefungFreigabe";
import { usePruefungen } from "../person/pruefung";
import { MitarbeiterSidebar } from "./MitarbeiterSidebar";
import { HonorarSideContext } from "../honorar/ui";
import {
  ADVISOR_REQUESTS,
  DEMO_REQUESTS,
  STAMMDATEN_REQUESTS,
  liveHomeofficeRows,
  liveMaklerRows,
  livePruefungRows,
  liveRechnungRows,
  type RequestRow,
  type RequestStatus,
} from "./requests";

/** Shown when a decision was made without typing anything into the prompt. */
const FALLBACK_NOTE = {
  granted: "Freigegeben – keine Anmerkungen.",
  rejected: "Abgelehnt – keine Begründung angegeben.",
};

export function ManagerView() {
  const {
    approvalOf,
    docSigner,
    requestedAt,
    requestNote,
    decisionNote,
    comments,
    decideRequest,
    freigabeId,
    openFreigabe,
    parkFreigabe,
    closeFreigabe,
    view,
  } = useWorkflow();
  /** Decisions on the demo rows stay local to this screen. */
  const [demoDecisions, setDemoDecisions] = useState<
    Record<string, { status: RequestStatus; decided: string; comment: string }>
  >({});
  /** Workflows deleted from the list, and the one waiting on the warning prompt. */
  const [deleted, setDeleted] = useState<string[]>([]);
  const [deleting, setDeleting] = useState<RequestRow | null>(null);
  /** HRM / Bestand Listen side nav (Mitarbeiter): shown or shelved. */
  const [sideCollapsed, setSideCollapsed] = useState(false);
  const { state: honorar, decideInvoiceCorrection } = useHonorar();
  // Area (Bestand / HRM) and list tab live in the URL: management/<area>/<tab>.
  const { managerNav, setManagerNav } = useWorkflow();
  const winterTermin = useTerminDock("winter");
  useEffect(() => keepManagerNav(managerNav), [managerNav]);
  const area = managerNav.area === "hrm" ? "HRM" : managerNav.area === "infrastruktur" ? "Organisation" : "Bestand";
  const infraTab = (managerNav.tab === "dashboard" || managerNav.tab === "notizen" || managerNav.tab === "dokumente" || INFRA_TABS.some((t) => t.id === managerNav.tab) ? managerNav.tab : "mail") as InfraTab | "dashboard" | "notizen" | "dokumente";
  const listenTab = (managerNav.area === "bestand" ? managerNav.tab : "freigaben") as BestandListenTab;
  /** HRM → Settings (management/hrm/organigramm | regelung). */
  const settingsArea = area === "HRM" && (SETTINGS_TABS as string[]).includes(managerNav.tab) ? (managerNav.tab as SettingsArea) : null;
  const setListenTab = (tab: BestandListenTab) => setManagerNav({ area: "bestand", tab });
  /** Homeoffice-Anträge from the Kalender, shared through the same store. */
  const [homeoffice, setHomeoffice] = useState(loadAntraege);
  useEffect(() => onAntraegeChange(setHomeoffice), []);
  /** Stammdaten-Prüfungen from the Prüfmodus (beim Kunden geprüft). */
  const pruefungen = usePruefungen();

  const liveRows = liveMaklerRows({
    approvalOf,
    docSigner,
    requestedAt,
    requestNote,
    decisionNote,
    comments,
  });

  const rows = [
    /* The workflow only reaches this list once the advisor has asked for something. */
    ...(liveRows.every((row) => row.pending) ? [] : liveRows),
    ...liveRechnungRows(honorar),
    ...liveHomeofficeRows(homeoffice),
    ...livePruefungRows(pruefungen),
    ...DEMO_REQUESTS.map((row) => ({ ...row, ...demoDecisions[row.id] })),
    ...ADVISOR_REQUESTS.map((row) => ({ ...row, ...demoDecisions[row.id] })),
    ...STAMMDATEN_REQUESTS.map((row) => ({ ...row, ...demoDecisions[row.id] })),
  ].filter((row) => !deleted.includes(row.group));

  /** A shared link can name a request that this session never created. */
  const reviewing = rows.find((row) => row.id === freigabeId) ?? null;

  function decide(decision: "granted" | "rejected", note: string) {
    if (!reviewing) return;
    if (reviewing.feeId) {
      /* An invoice Antrag goes back to the invoice workflow, where the Honorarverwalter books it. */
      decideInvoiceCorrection(reviewing.feeId, decision === "granted", note || FALLBACK_NOTE[decision], ROLE_USER.head);
      return;
    }
    if (reviewing.homeofficeId) {
      /* Homeoffice: the decision goes straight back to the employee's calendar. */
      const current = loadAntraege();
      if (!current.some((x) => x.id === reviewing.homeofficeId && x.status === "offen")) {
        // Changed or withdrawn meanwhile (e.g. in another tab): refresh instead of deciding a request that is gone.
        setHomeoffice(current);
        window.alert("Dieser Antrag wurde inzwischen geändert. Die Liste ist jetzt aktuell.");
        closeFreigabe();
        return;
      }
      saveAntraege(
        decideHomeoffice(
          current,
          reviewing.homeofficeId,
          decision === "granted" ? "genehmigt" : "zurueckgesetzt",
          new Date().toISOString(),
          ROLE_USER.head,
          note,
        ),
      );
      closeFreigabe();
      return;
    }
    if (reviewing.step) {
      /* A live request hands the workflow back to the advisor. */
      decideRequest(reviewing.step, decision, note || FALLBACK_NOTE[decision]);
      return;
    }
    setDemoDecisions((current) => ({
      ...current,
      [reviewing.id]: {
        status: decision === "granted" ? "abgeschlossen" : "abgelehnt",
        decided: `${reviewing.date}, CHAN`,
        comment: note || FALLBACK_NOTE[decision],
      },
    }));
    closeFreigabe();
  }

  if (reviewing?.pruefungId && view === "freigabe") {
    return <PruefungFreigabe id={reviewing.pruefungId} onClose={closeFreigabe} onPark={parkFreigabe} />;
  }

  if (reviewing && view === "freigabe") {
    return <FreigabePage row={reviewing} onClose={closeFreigabe} onPark={parkFreigabe} onDecide={decide} />;
  }

  return (
    <div className="app">
      <div className="shell">
        <BestandMainNav />
        <BestandAreaNav
          active={area}
          onArea={(next) =>
            setManagerNav(lastManagerNav(next === "HRM" ? "hrm" : next === "Organisation" ? "infrastruktur" : "bestand"))
          }
          dock={winterTermin.dock}
          dockOn={winterTermin.on}
          onLeaveDock={winterTermin.park}
        />
        {/* Internal Termine without an Abteilung (and Versicherer Termine) belong to Winter: their tab sits here. */}
        {winterTermin.on ? (
          <TerminView key="winter-termin" tabKey="winter" />
        ) : area === "Organisation" ? (
          <>
            <InfraNav tab={infraTab} onTab={(tab) => setManagerNav({ area: "infrastruktur", tab })} />
            <InfrastrukturView tab={infraTab} />
          </>
        ) : (
        <>
        {area === "HRM" ? (
          <HrmModuleNav
            tab={managerNav.tab}
            settings={settingsArea !== null}
            onTab={(tab) => setManagerNav({ area: "hrm", tab })}
            onSettings={() => setManagerNav({ area: "hrm", tab: "organigramm" })}
          />
        ) : (
          <BestandModuleNav
            settings={settingsArea !== null}
            notes={managerNav.tab === "notizen"}
            docs={managerNav.tab === "dokumente"}
            onDocs={() => setManagerNav({ area: "bestand", tab: "dokumente" })}
            onListen={() => setManagerNav({ area: "bestand", tab: "freigaben" })}
            onNotes={() => setManagerNav({ area: "bestand", tab: "notizen" })}
          />
        )}

        {managerNav.tab === "dokumente" && !settingsArea ? (
          <DokumentePage key={`${area}-docs`} title={`Dokumente ${area === "HRM" ? "HRM" : "Bestand"}`} />
        ) : area === "HRM" && managerNav.tab === "mail" && !settingsArea ? (
          // HRM → Mail: the HR shared mailbox with its folders, like Home → Kommunikation → E-Mail.
          <KommunikationPage key="hr-mail" home own={HR_BOX} box="hr-box" />
        ) : area === "HRM" && managerNav.tab === "workflows" && !settingsArea ? (
          // HRM → Workflows: the HR workflows (Offboarding from Profil ⋮ → Mitarbeiter entfernen).
          <div className="content-shell hw-page">
            <HomeWorkflows key="hrm-workflows" hrm />
          </div>
        ) : area === "HRM" && managerNav.tab === "notizen" && !settingsArea ? (
          <NotizenPage key="hrm-notes" book="hrm" owner="Human Resources" />
        ) : area !== "HRM" && managerNav.tab === "notizen" && !settingsArea ? (
          <NotizenPage key="bestand-notes" book="bestand" owner="Bestand" />
        ) : area === "HRM" && managerNav.tab === "weiterbildungs-manager" ? (
          // HRM → Module → Workflows → Weiterbildungs-Manager (Figma Wino 23291:503660): full width, no side nav.
          <WbManager />
        ) : settingsArea ? (
          <div className="content-shell bestand-body hrm-settings">
            <HrmSettings area={settingsArea} onArea={(tab) => setManagerNav({ area: "hrm", tab })} />
          </div>
        ) : (
        <>
        {/* Side nav logic as in Forderungen: the shelve toggle in the page title hides it; shelved, the
            title opens it as a dropdown. */}
        <HonorarSideContext.Provider
          value={{ collapsed: sideCollapsed, toggle: () => setSideCollapsed((value) => !value), sidebar: <MitarbeiterSidebar /> }}
        >
        <div className="content-shell bestand-body">
          {sideCollapsed ? null : <MitarbeiterSidebar />}
          {area === "HRM" && HRM_WORKFLOWS.some((wf) => wf.id === managerNav.tab) ? (
            // Workflows (Weiterbildungs-Manager, Personalverrechnung) follow.
            <section className="mb-empty hrm-wf-empty">
              <ConstructionArt />
              <h1>{HRM_WORKFLOWS.find((wf) => wf.id === managerNav.tab)?.label}: Workflow noch im Aufbau</h1>
              <p>Dieser Workflow wird noch erstellt und wird veröffentlicht sobald er fertig entwickelt wurde.</p>
            </section>
          ) : area === "HRM" && managerNav.tab !== "dashboard" && !HRM_LIST_TABS.includes(managerNav.tab) ? (
            // Modules without a list yet (Arbeitszeit & Kalender, AZ …, Regiestunden, Personalverrechnung).
            <EmptyPage title={moduleOfTab(managerNav.tab) ?? managerNav.tab} name="allen Mitarbeitern" />
          ) : area === "HRM" ? (
            <HrmListen tab={managerNav.tab} hideTabs onTab={(tab) => setManagerNav({ area: "hrm", tab })} />
          ) : (
          <FreigabenPanel
            rows={rows}
            tab={listenTab}
            onTab={setListenTab}
            onStart={(row) => openFreigabe(row.id, row.partner.name)}
            onView={(row) => openFreigabe(row.id, row.partner.name)}
            onDelete={setDeleting}
          />
          )}
        </div>
        </HonorarSideContext.Provider>
        </>
        )}
        </>
        )}
      </div>

      {deleting ? (
        <DeleteWarning
          row={deleting}
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            setDeleted((current) => [...current, deleting.group]);
            setDeleting(null);
          }}
        />
      ) : null}
    </div>
  );
}
