import { NavOverflow } from "./NavOverflow";
import { MitarbeiterView } from "./manager/MitarbeiterView";
import { usePhotos } from "./photos";
import { StepFade, WaveStepper } from "./stepperOverflow";
import { AbteilungView } from "./manager/AbteilungView";
import { useState } from "react";
import * as a from "./assets/index";
import { AppsNav, FileTabs, LogoButton, ProfileMenu, WorkflowTabNav, MeinBereichTab, useFilePerson, useParkedTabClicks } from "./chrome";
import { MINDESTBETRAG } from "./lib/maklervereinbarung/zahlweise";
import { CommentPrompt } from "./CommentPrompt";
import { WicoDeviationBox } from "./Summary";
import { ConsentWarning } from "./ConsentWarning";
import { PdfModal } from "./documents";
import { CommsStep } from "./steps/CommsStep";
import { DocsStep } from "./steps/DocsStep";
import { HonorarStep } from "./steps/HonorarStep";
import { ScopeStep } from "./steps/ScopeStep";
import { SignStep } from "./steps/SignStep";
import { TasksStep } from "./steps/TasksStep";
import { TermsStep } from "./steps/TermsStep";
import { ManagerView } from "./manager/ManagerView";
import { HonorarProvider } from "./honorar/store";
import { DmsProvider } from "./dms/store";
import { HonorarView } from "./honorar/HonorarView";
import { RechnungWorkflowPage } from "./honorar/RechnungWorkflow";
import { MeinBereichView } from "./mein-bereich/MeinBereichView";
import { AdminView } from "./admin/AdminView";
import { HomeView } from "./home/HomeView";
import { CompanyGroupsProvider } from "./person/companyGroups";
import { FamilyLinksProvider } from "./person/familyLinks";
import { KonzernLinksProvider } from "./person/konzernLinks";
import { KonzernHubPage } from "./person/KonzernHub";
import { PartnerCreate } from "./person/PartnerCreate";
import { PersonPage } from "./person/PersonPage";
import { StammdatenWorkflow } from "./person/StammdatenWorkflow";
import { PruefModus } from "./person/PruefModus";
import { UnsavedChanges } from "./person/UnsavedChanges";
import { VersionLayer } from "./person/VersionHistory";
import { Icon } from "./ui";
import { openTasks } from "./person/stammdaten";
import { amountOf, dateOf } from "./lib/maklervereinbarung/gueltigkeit";
import { WidgetBar } from "./widget/WidgetBar";
import { CallWidget } from "./call/CallWidget";
import { CommentLayer } from "./comments/CommentLayer";
import {
  STEPS,
  WorkflowProvider,
  useWorkflow,
  type ApprovalStep,
  type StepId,
} from "./workflow";
import { GlobalSearch } from "./search/GlobalSearch";
import { MobileApp, useIsMobile } from "./mobile/MobileApp";

const LAYOUT: Record<StepId, string> = {
  tasks: "page single",
  comms: "page",
  fee: "page",
  terms: "page",
  scope: "page single",
  docs: "page docs",
  sign: "page docs",
};

/**
 * Honorar is complete when the chosen model has what it needs:
 * Privat – a valid first billing (future 1st of a month when individual), Hauptfälligkeit, the Zahlart details
 * and the Rechnungsversand mail / address; bei anderem Partner – a linked partner with a matching tariff;
 * Individuell – the Notiz.
 */
function useHonorarComplete() {
  const { model, customNote, selectedPartner, billing, month, year, dueDay, dueMonth, payment, paymentTerm, delivery, commsChoice, businessAmount } =
    useWorkflow();
  const { isCompany } = useFilePerson();
  if (model === "custom") return Boolean(customNote.trim());
  if (model === "partner") return Boolean(selectedPartner?.ok);
  const first = billing === "custom" ? dateOf("01", month, year) : null;
  const billingOk = billing !== "custom" || Boolean(first && first > new Date());
  const dueOk = Boolean(dateOf(dueDay, dueMonth, "2000"));
  const paymentOk = payment === "debit" || !isCompany || Number(paymentTerm) > 0;
  // Unternehmen: Rechnungen go to the Versand mail; the Honorarbetrag needs at least EUR 300,00.
  const deliveryOk =
    delivery === "email" ? Boolean(isCompany ? commsChoice.versandMail : commsChoice.mail) : Boolean(commsChoice.post);
  const amountOk = !isCompany || amountOf(businessAmount) >= MINDESTBETRAG;
  return billingOk && dueOk && paymentOk && deliveryOk && amountOk;
}

function Stepper() {
  const { activeStep, done, goTo, sections } = useWorkflow();
  // Offene Aufgaben is done as soon as the Stammdaten hold everything it asks for.
  const honorar = useHonorarComplete();
  const { commsChoice, termsOn, termsText } = useWorkflow();
  const { isCompany } = useFilePerson();
  const isDone = (id: StepId) =>
    // Kommunikationsdaten: Fertig only while Telefon, Mail and Postadresse are all picked.
    id === "comms"
      ? Boolean(
          commsChoice.phone &&
            commsChoice.mail &&
            commsChoice.post &&
            // Unternehmen also need the Vertretungsbefugte Person and the Versand mail.
            (!isCompany || (commsChoice.rep && commsChoice.versandMail)),
        )
      : // Honorar: Fertig as soon as everything the chosen model needs is filled in.
        id === "fee"
        ? honorar
        : // Individuelle Vereinbarung: off → Fertig; on → Fertig once text is there and "Weiter" was clicked.
          id === "terms"
          ? !termsOn || Boolean(termsText.trim() && done.terms)
          : done[id] || (id === "tasks" && openTasks(sections).length === 0);

  return (
    // Figma 22742:231226: the shared responsive wave stepper (pinned last step, ‹ › pocket).
    <WaveStepper active={activeStep}>
      {(overflow) =>
        STEPS.map((step) => (
          <button
            key={step.id}
            type="button"
            className={`step${activeStep === step.id ? " active" : ""}`}
            onClick={() => goTo(step.id)}
          >
            {step.id === "tasks" ? (
              <span className="step-tasks">
                <img src={a.stepRing} alt="" />
                <img src={a.tasksInner} alt="" />
                <img className="glyph" src={a.tasks} alt="" />
              </span>
            ) : (
              <span className={`step-num${activeStep === step.id ? " active" : ""}`}>
                <img src={activeStep === step.id ? a.stepActive : a.stepDone} alt="" />
                <span>{step.n}</span>
              </span>
            )}
            {/* The pinned last step: a white fade on its left, so the steps sliding underneath read as behind it. */}
            {overflow && step.id === STEPS[STEPS.length - 1].id ? <StepFade /> : null}
            <span className="step-label">
              {step.label.split("\n").map((line) => (
                <span key={line} style={{ display: "block" }}>
                  {line}
                </span>
              ))}
            </span>
            {isDone(step.id) ? (
              <span className="badge done">
                <Icon src={a.confirm} size={16} />
                Fertig
              </span>
            ) : (
              <span className="badge">
                <Icon src={a.onhold} size={16} />
                Offen
              </span>
            )}
          </button>
        ))
      }
    </WaveStepper>
  );
}

function Footer() {
  const {
    activeStep,
    goBack,
    goNext,
    docsApproval,
    signApproval,
    grantApproval,
    requestApproval,
    hasSignature,
    signReady,
    signMode,
    consent,
  } = useWorkflow();
  /** Requesting a Freigabe is a short flow: warn about missing consent, then take a note. */
  const [asking, setAsking] = useState<"consent" | "comment" | null>(null);

  const isApprovalStep = activeStep === "docs" || activeStep === "sign";
  const step: ApprovalStep = activeStep === "docs" ? "docs" : "sign";
  const approval = activeStep === "docs" ? docsApproval : signApproval;
  /** A rejected request can be sent again; a pending or granted one cannot. */
  const canAct =
    (approval === "idle" || approval === "rejected") &&
    !(activeStep === "sign" && (!hasSignature || !signReady));
  /** The consent switch only exists on the digital path, so only warn there. */
  const needsConsentWarning = activeStep === "sign" && signMode === "digital" && !consent;

  return (
    <footer className="footer">
      {activeStep === "tasks" ? <span /> : (
        <button type="button" className="btn-secondary" onClick={goBack}>
          Zurück
        </button>
      )}

      {!isApprovalStep && (
        <button type="button" className="btn-primary" onClick={goNext}>
          Weiter
        </button>
      )}

      {activeStep === "docs" && approval === "granted" && (
        <button type="button" className="btn-primary" onClick={goNext}>
          Weiter
        </button>
      )}

      {isApprovalStep && !(activeStep === "docs" && approval === "granted") && (
        <div className="footer-actions">
          <button
            type="button"
            className="btn-secondary"
            disabled={!canAct}
            onClick={() => grantApproval(step)}
          >
            Freigabe selbst erteilen
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={!canAct}
            onClick={() => setAsking(needsConsentWarning ? "consent" : "comment")}
          >
            Freigabe anfordern
          </button>
        </div>
      )}

      {asking === "consent" ? (
        <ConsentWarning onBack={() => setAsking(null)} onContinue={() => setAsking("comment")} />
      ) : null}

      {asking === "comment" ? (
        <CommentPrompt
          title="Freigabe anfordern"
          confirmLabel="Anfordern"
          onCancel={() => setAsking(null)}
          onConfirm={(note) => {
            setAsking(null);
            requestApproval(step, note);
          }}
        />
      ) : null}
    </footer>
  );
}

function LeavePrompt() {
  const {
    leavePrompt,
    stammdatenDirtyAreas,
    cancelLeavePrompt,
    openDirtyArea,
    saveDraftAndLeave,
    discardAndLeave,
  } = useWorkflow();
  if (!leavePrompt) return null;
  return (
    <UnsavedChanges
      areas={stammdatenDirtyAreas()}
      onCancel={cancelLeavePrompt}
      onOpenArea={openDirtyArea}
      onSaveDraft={saveDraftAndLeave}
      onLeave={discardAndLeave}
    />
  );
}

function Screen() {
  const { activeStep, view, isHistorical, openVersionHistory, mitarbeiterId, abteilungId } = useWorkflow();
  /* At phone width every URL lands in the mobile version (Kalender + Kontakte); the desktop app is not shown. */
  const mobile = useIsMobile();
  if (mobile) return <MobileApp />;

  if (view === "home") {
    return (
      <>
        <HomeView />
        <VersionLayer />
        <LeavePrompt />
      </>
    );
  }
  if (view === "abteilung") {
    return (
      <>
        <AbteilungView key={abteilungId ?? ""} />
        <VersionLayer />
        <LeavePrompt />
      </>
    );
  }
  if (view === "mitarbeiter") {
    return (
      <>
        <MitarbeiterView key={mitarbeiterId ?? ""} />
        <VersionLayer />
        <LeavePrompt />
      </>
    );
  }
  if (view === "admin") {
    return (
      <>
        <AdminView />
        <VersionLayer />
        <LeavePrompt />
      </>
    );
  }
  if (view === "meinBereich") {
    return (
      <>
        <MeinBereichView />
        <VersionLayer />
        <LeavePrompt />
      </>
    );
  }
  if (view === "rechnung") {
    return (
      <>
        <RechnungWorkflowPage />
        <VersionLayer />
        <LeavePrompt />
      </>
    );
  }
  if (view === "finanzen") {
    return (
      <>
        <HonorarView />
        <VersionLayer />
        <LeavePrompt />
      </>
    );
  }
  if (view === "manager" || view === "freigabe") {
    return (
      <>
        <ManagerView />
        <VersionLayer />
        <LeavePrompt />
      </>
    );
  }
  if (view === "konzernHub") {
    return (
      <>
        <KonzernHubPage />
        <VersionLayer />
        <LeavePrompt />
      </>
    );
  }
  if (view === "person") {
    return (
      <>
        <PersonPage />
        <VersionLayer />
        <LeavePrompt />
      </>
    );
  }
  if (view === "pruefung") {
    return (
      <>
        <PruefModus />
        <VersionLayer />
        <LeavePrompt />
      </>
    );
  }
  if (view === "stammdaten") {
    return (
      <>
        <StammdatenWorkflow />
        <VersionLayer />
        <LeavePrompt />
      </>
    );
  }

  return (
    <>
    <div className={isHistorical ? "app historical" : "app"}>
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

        <AppsNav />
        {/* The third nav of every dock-tab workflow (Figma 20521:223537). */}
        <WorkflowTabNav onVerlauf={openVersionHistory} />

        <div className="content-shell">
          <>
              <Stepper />

              <main className={LAYOUT[activeStep]}>
                <WicoDeviationBox />
                {activeStep === "tasks" && <TasksStep />}
                {activeStep === "comms" && <CommsStep />}
                {activeStep === "fee" && <HonorarStep />}
                {activeStep === "terms" && <TermsStep />}
                {activeStep === "scope" && <ScopeStep />}
                {activeStep === "docs" && <DocsStep />}
                {activeStep === "sign" && <SignStep />}
              </main>

              <Footer />
            </>
        </div>
      </div>
      <PdfModal />
    </div>
    <VersionLayer />
    <LeavePrompt />
    </>
  );
}

export default function App() {
  // Profilfotos changed in Organisation → Marketing: re-render everything.
  usePhotos();
  useParkedTabClicks();
  return (
    <WorkflowProvider>
      <HonorarProvider>
        <DmsProvider>
        <FamilyLinksProvider>
          <CompanyGroupsProvider>
            <KonzernLinksProvider>
              <Screen />
              <PartnerCreate />
              <WidgetBar />
              <CallWidget />
              <NavOverflow />
              <CommentLayer />
            </KonzernLinksProvider>
          </CompanyGroupsProvider>
        </FamilyLinksProvider>
        </DmsProvider>
      </HonorarProvider>
    </WorkflowProvider>
  );
}
