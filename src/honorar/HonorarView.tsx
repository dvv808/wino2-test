import { useTerminDock } from "../termine/TerminView";
import { NotizenPage } from "../notes/NotizenPage";
import { DokumentePage } from "../dms/DokumentePage";
import { MANAGEMENT_AREAS, lastManagerNav } from "../manager/BestandChrome";
import { ModulePick } from "../manager/ModuleMenuGroups";
import * as a from "../assets/index";
import { BestandMainNav } from "../manager/BestandChrome";
import { Icon } from "../ui";
import { monthYearLabel } from "../lib/honorar/format";
import { useWorkflow } from "../workflow";
import { CarrierStep } from "./CarrierStep";
import { DataStep } from "./DataStep";
import { DispatchStep } from "./DispatchStep";
import { HistoryDrawer } from "./HistoryDrawer";
import { InkassoPage } from "./InkassoPage";
import { OpenItemsPage } from "./OpenItemsPage";
import { SammelfakturaPage } from "./SammelfakturaPage";
import { HonorarSidebar } from "./Sidebar";
import { SingleInvoicesPage } from "./SingleInvoicesPage";
import { ReminderStep } from "./ReminderStep";
import { StatusStep } from "./StatusStep";
import { HonorarStepper } from "./Stepper";
import { TestPanel } from "./TestPanel";
import { useHonorar } from "./store";
import { HonorarSideContext } from "./ui";
import { useEffect, useState } from "react";

/** `notes` / `onNotes`: the Notizen pill opens the Finanzen notebook; any other pill closes it. */
export function FinanzenModuleNav({ notes = false, docs = false, onNotes, onDocs }: { notes?: boolean; docs?: boolean; onNotes?: (open: boolean) => void; onDocs?: () => void } = {}) {
  const { openManager } = useWorkflow();
  return (
    <div className="module-nav">
      <button
        type="button"
        className="module-pill"
        onClick={() => {
          onNotes?.(false);
          openManager();
        }}
      >
        <Icon src={a.dashboard} size={24} />
        Dashboard
      </button>
      {/* Finanzen nav = Wino - Comps 1523:40261: Dashboard, Module (Forderungen, Verbindlichkeiten: no page yet), group, Verlauf. */}
      <ModulePick
        title="Finanzen"
        items={[
          { id: "forderungen", label: "Forderungen", icon: a.honorar },
          { id: "verbindlichkeiten", label: "Verbindlichkeiten", icon: a.navBank },
        ]}
        active={notes || docs ? undefined : "forderungen"}
        onPick={() => onNotes?.(false)}
      />
      <div className="module-group">
        <button type="button" className={docs ? "module-pill ghost active" : "module-pill ghost"} onClick={onDocs}>
          <Icon src={a.navFolder} size={24} />
          Dokumente
        </button>
        <button type="button" className={notes ? "module-pill ghost active" : "module-pill ghost"} onClick={() => onNotes?.(true)}>
          <Icon src={a.navNotes} size={24} />
          Notizen
        </button>
        <button type="button" className="module-pill ghost">
          <Icon src={a.navMail} size={24} />
          Mail
        </button>
        <button type="button" className="module-pill ghost">
          <Icon src={a.moduleWorkflow} size={24} />
          Workflows
        </button>
      </div>
      <button
        type="button"
        className="module-pill ghost module-history"
        onClick={() => window.dispatchEvent(new Event("honorar-verlauf"))}
      >
        <Icon src={a.navVerlauf} size={24} />
        Verlauf
      </button>
    </div>
  );
}

export function HonorarView() {
  const { state } = useHonorar();
  const {
    finanzenPage,
    finanzenMonth,
    finanzenStep,
    finanzenYear,
    finanzenProfileOpen,
    personName,
    openPerson,
    closeFinanzenProfile,
    rechnungFeeId,
    openRechnungWorkflow,
    closeRechnungWorkflow,
  } = useWorkflow();
  const [history, setHistory] = useState(false);
  /** Notizen / Dokumente of the Finanzen nav replace the page; any other pill closes them. */
  const [pane, setPane] = useState<null | "notes" | "docs">(null);
  const [sideCollapsed, setSideCollapsed] = useState(false);
  const workflowFee = rechnungFeeId ? state.fees.find((fee) => fee.id === rechnungFeeId) : undefined;
  const workflowPartner = workflowFee ? state.partners.find((partner) => partner.id === workflowFee.partnerId)?.name : undefined;
  const dashboard = finanzenPage === "sammelfaktura";
  const monthEntries = state.history.filter(
    (entry) =>
      entry.refType === "month" &&
      (dashboard
        ? entry.refId.startsWith(finanzenYear)
        : entry.refId === finanzenMonth),
  );

  useEffect(() => {
    function open() {
      setHistory(true);
    }
    window.addEventListener("honorar-verlauf", open);
    return () => window.removeEventListener("honorar-verlauf", open);
  }, []);

  return (
    <div className="app">
      <div className="shell">
        <BestandMainNav
          {...(workflowPartner && rechnungFeeId
            ? {
                // An open invoice workflow parks its partner tab here; clicking it goes back to the workflow.
                partner: workflowPartner,
                onOpenPartner: () => openRechnungWorkflow(rechnungFeeId),
                onClosePartner: closeRechnungWorkflow,
              }
            : finanzenProfileOpen
              ? {
                  partner: personName,
                  onOpenPartner: openPerson,
                  onClosePartner: closeFinanzenProfile,
                }
              : {})}
        />
        <FinanzenAreaNav />
        <FinanzenModuleNav notes={pane === "notes"} docs={pane === "docs"} onNotes={(open) => setPane(open ? "notes" : null)} onDocs={() => setPane("docs")} />
        {pane === "notes" ? <NotizenPage key="fin-notes" book="finanzen" owner="Finanzen" /> : pane === "docs" ? <DokumentePage key="fin-docs" title="Dokumente Finanzen" /> : (
        <HonorarSideContext.Provider
          value={{ collapsed: sideCollapsed, toggle: () => setSideCollapsed((value) => !value), sidebar: <HonorarSidebar /> }}
        >
        <div className="content-shell bestand-body">
          {sideCollapsed ? null : <HonorarSidebar />}
          <div className="hn-main">
            {finanzenPage === "month" && finanzenStep !== "status" ? <HonorarStepper /> : null}
            {finanzenPage === "month" && finanzenStep === "status" ? (
              <StatusStep />
            ) : null}
            {finanzenPage === "month" && finanzenStep === "data" ? (
              <DataStep />
            ) : null}
            {finanzenPage === "month" && finanzenStep === "carrier" ? (
              <CarrierStep />
            ) : null}
            {finanzenPage === "month" && finanzenStep === "dispatch" ? (
              <DispatchStep />
            ) : null}
            {finanzenPage === "month" && finanzenStep === "reminders" ? (
              <ReminderStep />
            ) : null}
            {finanzenPage === "sammelfaktura" ? <SammelfakturaPage /> : null}
            {finanzenPage === "openItems" ? <OpenItemsPage /> : null}
            {finanzenPage === "singleInvoices" ? <SingleInvoicesPage /> : null}
            {finanzenPage === "inkasso" ? <InkassoPage /> : null}
            {finanzenPage === "meinBereich" ? <OpenItemsPage /> : null}
          </div>
        </div>
        </HonorarSideContext.Provider>
        )}
      </div>
      <TestPanel />
      {history ? (
        <HistoryDrawer
          title={
            dashboard
              ? `Sammelfaktura ${finanzenYear}`.trim()
              : monthYearLabel(finanzenMonth)
          }
          entries={monthEntries}
          onClose={() => setHistory(false)}
        />
      ) : null}
    </div>
  );
}

function FinanzenAreaNav() {
  const { openManager, openFinanzen, setManagerNav } = useWorkflow();
  // The Winter Termin tab stays in the Management area bar; it shows in the Management view.
  const winterTermin = useTerminDock("winter", openManager);
  const areas = MANAGEMENT_AREAS;
  return (
    <nav className="area-nav">
      {areas.map((area) => {
        const active = area === "Finanzen";
        return (
          <span className={active ? "area-tab active" : "area-tab"} key={area}>
            {active ? (
              <img
                className="tab-ear left"
                src={a.appTabLeft}
                alt=""
                width={10}
                height={10}
              />
            ) : null}
            <button
              type="button"
              className="area-tab-body"
              onClick={() => {
                // HRM and Bestand both live in the Management view; HRM opens on its dashboard.
                if (area === "HRM") {
                  setManagerNav(lastManagerNav("hrm"));
                  openManager();
                }
                if (area === "Bestand") {
                  setManagerNav(lastManagerNav("bestand"));
                  openManager();
                }
                if (area === "Finanzen") openFinanzen();
                if (area === "Organisation") {
                  setManagerNav(lastManagerNav("infrastruktur"));
                  openManager();
                }
              }}
            >
              {area}
            </button>
            {active ? (
              <img
                className="tab-ear flip"
                src={a.appTabRight}
                alt=""
                width={10}
                height={10}
              />
            ) : null}
          </span>
        );
      })}
      {winterTermin.dock}
    </nav>
  );
}
