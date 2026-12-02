import { withEmployeeProfile } from "./EmployeeProfileBox";
import { useEffect, useMemo, useRef, useState } from "react";
import { StepFade, WaveStepper } from "../stepperOverflow";
import * as a from "../assets/index";
import { AppsNav, FileIdentity, FileTabs, LogoButton, ProfileMenu, MeinBereichTab, WorkflowTabNav } from "../chrome";
import { Icon, Notice, Snackbar } from "../ui";
import { WicoDeviationBox } from "../Summary";
import { channelOwner, useWorkflow } from "../workflow";
import { DataCard, focusForm } from "./cards";
import { kommunikationChoice, withKommunikation } from "./kommunikation";
import { DeleteCard } from "./DeleteCard";
import { FILE_PARTNERS, getPartner, type PartnerId } from "./partners";
import { partnerDashboardHash } from "../routing";

/** Kontoinhaber can only be Wino partners (persons): their accounts are linked, not retyped. */
const BANK_PEOPLE = Object.values(FILE_PARTNERS)
  .filter((partner) => partner.fileKind !== "company")
  .map((partner) => partner.name);
import { useFamilyLinks } from "./familyLinks";
import { useKonzernLinks } from "./konzernLinks";
import { SaveConfirm } from "./SaveConfirm";
import { bindVerknuepfungSave } from "./verknuepfungSave";
import { sonstigeSave, useSonstigeLinks } from "./sonstigeLinks";
import { standDate } from "./versions";
import { PruefDock } from "./PruefDock";
import { VerknuepfungPanel } from "./Verknuepfung";
import {
  AddressFields,
  AnhaengeFields,
  BankFields,
  CompanyFirmenbuchFields,
  CompanyGisaFields,
  CompanyOrganeFields,
  ContactFields,
  WicoDatenFields,
  GewerbeFields,
  PartnerFields,
  partnerUpload,
  VereinFields,
  WirtschaftFields,
} from "./forms";
import {
  applyCompanyFiles,
  applyCompanyFirmenbuch,
  applyCompanyGisa,
  applyCompanyOrgane,
  EMPTY_COMPANY_GISA,
  EMPTY_COMPANY_ORGANE,
  INITIAL_COMPANY_FILES,
  INITIAL_COMPANY_FIRMENBUCH,
  INITIAL_COMPANY_GISA,
  INITIAL_COMPANY_ORGANE,
  INITIAL_WICO_ID,
  companyShellFirmenbuch,
  lookupWico,
  type CompanyFirmenbuchForm,
  type CompanyGisaForm,
  type CompanyOrganeForm,
  type WicoRecord,
} from "./companyWirtschaft";
import {
  BLANK_AREAS,
  EMPTY_ADDRESS,
  EMPTY_BANK,
  EMPTY_CONTACT,
  EMPTY_PARTNER,
  INITIAL_GEWERBE,
  INITIAL_PERSON_WICO_ID,
  INITIAL_VEREIN,
  INITIAL_WIRTSCHAFT,
  INITIAL_WIRTSCHAFT_FILES,
  lookupPersonWico,
  MULTI_CARD_AREAS,
  STAMMDATEN_AREAS,
  addressForm,
  applyAddress,
  applyBank,
  applyContact,
  applyGewerbe,
  applyPartner,
  applyVerein,
  applyWirtschaft,
  applyWirtschaftFiles,
  bankForm,
  contactForm,
  countedTitle,
  partnerForm,
  plusLabel,
  sectionIdForArea,
  type AddressForm,
  type BankForm,
  type Card,
  type ContactForm,
  type FileEntry,
  type GewerbeEntry,
  type PartnerForm,
  type PersonWicoRecord,
  type VereinEntry,
  type WirtschaftForm,
} from "./stammdaten";
import { GlobalSearch } from "../search/GlobalSearch";

/** Empty-state copy for the areas that start with nothing in Wino. */
const EMPTY_COPY: Partial<Record<string, { title: string; link: string }>> = {
  kontakte: { title: "Noch keine Kontakte angelegt", link: "neue Kontakte hier anlegen" },
  adressen: { title: "Noch keine Adresse angelegt", link: "neue Adressen hier anlegen" },
  bankverbindungen: { title: "Noch keine Bankverbindung angelegt", link: "neue Bankverbindungen hier anlegen" },
};

function Identity() {
  return <FileIdentity className="sw-id" />;
}

function Stepper() {
  const { stammdatenArea, goStammdatenArea } = useWorkflow();

  return (
    <WaveStepper active={stammdatenArea} className="sw-stepper">
      {(overflow) =>
        STAMMDATEN_AREAS.map((area, index) => (
          <button
            key={area.id}
            type="button"
            className={`step${stammdatenArea === area.id ? " active" : ""}`}
            onClick={() => goStammdatenArea(area.id)}
          >
            <span className={`step-num${stammdatenArea === area.id ? " active" : ""}`}>
              <img src={stammdatenArea === area.id ? a.stepActive : a.stepDone} alt="" />
              <span className="sw-step-icon">
                <Icon src={area.icon} size={16} />
              </span>
            </span>
            {overflow && index === STAMMDATEN_AREAS.length - 1 ? <StepFade /> : null}
            <span className="step-label" title={area.label.replace("\n", " ")}>
              {area.label.split("\n").map((line) => (
                <span key={line} style={{ display: "block" }}>
                  {line}
                </span>
              ))}
            </span>
          </button>
        ))
      }
    </WaveStepper>
  );
}

export function StammdatenWorkflow() {
  const {
    displaySections,
    filePartnerId,
    stammdatenArea,
    stammdatenCardId,
    selectStammdatenCard,
    patchStammdatenCard,
    addStammdatenCard,
    deleteStammdatenCard,
    saveStammdaten,
    closeStammdaten,
    stammdatenDirty,
    stammdatenCanPublish,
    isHistorical,
    versions,
    viewingVersion,
    viewingVersionId,
    openVersionHistory,
    publishedNachname,
    versionSaveError,
    wicoDeviationOn,
    setWicoDeviationOn,
    wicoDeviationNote,
    setWicoDeviationNote,
    commitWicoDeviationNote,
    originContact,
    personName,
    openPartner,
    bankAccountsOf,
    commsChoice,
    maklerFinished,
  } = useWorkflow();
  const maklerDone = maklerFinished || getPartner(filePartnerId).kind === "kunde";
  const kommunikation = maklerDone ? kommunikationChoice(displaySections, commsChoice) : commsChoice;
  const family = useFamilyLinks();
  const konzern = useKonzernLinks();
  const isCompanyFile = getPartner(filePartnerId).fileKind === "company";

  useEffect(() => {
    return bindVerknuepfungSave({
      snapshot: () => {
        family.snapshot();
        konzern.snapshot();
        sonstigeSave.snapshot();
      },
      commit: () => {
        family.commitSnapshot();
        konzern.commitSnapshot();
        sonstigeSave.snapshot();
      },
      revert: () => {
        family.revert();
        konzern.revert();
        sonstigeSave.revert();
      },
      publish: () => {
        family.publish(filePartnerId);
        konzern.publish(filePartnerId, isCompanyFile ? "company" : "person");
        sonstigeSave.publish(filePartnerId);
      },
      dirty: () => family.isDirty() || konzern.isDirty() || sonstigeSave.dirty(),
      publishable: () =>
        family.hasPublishable(filePartnerId) ||
        konzern.hasPublishable(filePartnerId, isCompanyFile ? "company" : "person") ||
        sonstigeSave.publishable(filePartnerId),
    });
  }, [family, konzern, filePartnerId, isCompanyFile]);

  const section = displaySections.find((entry) => entry.id === sectionIdForArea(stammdatenArea));
  const cards = useMemo(
    () => (section?.cards ?? []).filter((card) => !card.empty),
    [section],
  );
  const selected = cards.find((card) => card.id === stammdatenCardId) ?? cards[0] ?? null;
  // Empty-state pattern (Figma 21755:28744): nothing in Wino yet → the form is open on the left, the right panel
  // shows the empty state instead of "Aktuell in Wino".
  const emptyState: Card | null =
    cards.length === 0 && EMPTY_COPY[stammdatenArea]
      ? (section?.cards.find((card) => card.empty) ?? {
          id: `${stammdatenArea}-leer`,
          empty: { icon: section?.icon ?? a.stammdaten, lead: "Du kannst", ...EMPTY_COPY[stammdatenArea]! },
        })
      : null;
  const blank = BLANK_AREAS.includes(stammdatenArea);
  const isCompany = getPartner(filePartnerId).fileKind === "company";
  // Re-render when a Sonstiges link changes (its store lives outside React context).
  useSonstigeLinks();
  const vkDirty = family.isDirty() || konzern.isDirty() || sonstigeSave.dirty();
  const vkPublishable =
    family.hasPublishable(filePartnerId) ||
    konzern.hasPublishable(filePartnerId, isCompany ? "company" : "person") ||
    sonstigeSave.publishable(filePartnerId);
  const canSaveDraft = stammdatenDirty || vkDirty;
  // Speichern: new links and changes to existing ones (Familie, Konzern, Sonstiges) alike.
  const canPublish = (stammdatenCanPublish || vkPublishable || vkDirty) && !sonstigeSave.incomplete(filePartnerId);
  const canAdd = MULTI_CARD_AREAS.includes(stammdatenArea) && !(isCompany && stammdatenArea === "wirtschaftsdaten");

  const [partner, setPartner] = useState<PartnerForm>(EMPTY_PARTNER);
  const [contact, setContact] = useState<ContactForm>(EMPTY_CONTACT);
  const [address, setAddress] = useState<AddressForm>(EMPTY_ADDRESS);
  const [bank, setBank] = useState<BankForm>(EMPTY_BANK);
  const [wirtschaft, setWirtschaft] = useState<WirtschaftForm>(INITIAL_WIRTSCHAFT);
  const [gewerbe, setGewerbe] = useState<GewerbeEntry[]>(INITIAL_GEWERBE);
  const [verein, setVerein] = useState<VereinEntry[]>(INITIAL_VEREIN);
  const [wirtschaftFiles, setWirtschaftFiles] = useState<FileEntry[]>(INITIAL_WIRTSCHAFT_FILES);
  const [companyFirmenbuch, setCompanyFirmenbuch] = useState<CompanyFirmenbuchForm>(INITIAL_COMPANY_FIRMENBUCH);
  const [companyOrgane, setCompanyOrgane] = useState<CompanyOrganeForm>(INITIAL_COMPANY_ORGANE);
  const [companyGisa, setCompanyGisa] = useState<CompanyGisaForm>(INITIAL_COMPANY_GISA);
  const [companyFiles, setCompanyFiles] = useState<FileEntry[]>(INITIAL_COMPANY_FILES);
  const defaultWicoId = isCompany ? INITIAL_WICO_ID : INITIAL_PERSON_WICO_ID;
  const [wicoDraft, setWicoDraft] = useState(defaultWicoId);
  const [wicoId, setWicoId] = useState(defaultWicoId);
  const [wicoSyncing, setWicoSyncing] = useState(false);
  const [wicoSnapshot, setWicoSnapshot] = useState<WicoRecord>(() => lookupWico(INITIAL_WICO_ID));
  const [personWico, setPersonWico] = useState<PersonWicoRecord>(() => lookupPersonWico(INITIAL_PERSON_WICO_ID));
  const [pendingDelete, setPendingDelete] = useState<Card | null>(null);
  const [confirmSave, setConfirmSave] = useState(false);
  const [snack, setSnack] = useState<{ id: number; message: string; undo?: () => void } | null>(null);
  const wicoTimer = useRef(0);
  const cardsRef = useRef(cards);
  cardsRef.current = cards;

  useEffect(() => {
    if (stammdatenArea !== "wirtschaftsdaten") return;
    if (isCompany) {
      const file = getPartner(filePartnerId);
      const filled = filePartnerId === "lunixo";
      setCompanyFirmenbuch(
        filled
          ? INITIAL_COMPANY_FIRMENBUCH
          : companyShellFirmenbuch(file.name, file.address?.[1] ?? "", file.fn ?? ""),
      );
      setCompanyOrgane(filled ? INITIAL_COMPANY_ORGANE : EMPTY_COMPANY_ORGANE);
      setCompanyGisa(filled ? INITIAL_COMPANY_GISA : EMPTY_COMPANY_GISA);
      setCompanyFiles(filled ? INITIAL_COMPANY_FILES : []);
      setWicoDraft(filled ? INITIAL_WICO_ID : "");
      setWicoId(filled ? INITIAL_WICO_ID : "");
      setWicoSyncing(false);
      setWicoSnapshot(filled ? lookupWico(INITIAL_WICO_ID) : lookupWico(""));
      return;
    }
    setWirtschaft(INITIAL_WIRTSCHAFT);
    setGewerbe(INITIAL_GEWERBE);
    setVerein(INITIAL_VEREIN);
    setWirtschaftFiles(INITIAL_WIRTSCHAFT_FILES);
    setWicoDraft(INITIAL_PERSON_WICO_ID);
    setWicoId(INITIAL_PERSON_WICO_ID);
    setWicoSyncing(false);
    setPersonWico(lookupPersonWico(INITIAL_PERSON_WICO_ID));
  }, [stammdatenArea, isCompany, filePartnerId]);

  useEffect(() => {
    if (!selected) return;
    if (stammdatenArea === "personendaten") setPartner(partnerForm(selected));
    if (stammdatenArea === "kontakte") {
      const next = contactForm(selected);
      setContact({
        ...next,
        phones: next.phones.length ? next.phones : EMPTY_CONTACT.phones,
        mails: next.mails.length ? next.mails : EMPTY_CONTACT.mails,
        websites: next.websites.length ? next.websites : EMPTY_CONTACT.websites,
      });
    }
    if (stammdatenArea === "adressen") setAddress(addressForm(selected));
    if (stammdatenArea === "bankverbindungen") setBank(bankForm(selected));
  }, [stammdatenArea, stammdatenCardId, selected, viewingVersionId, isHistorical]);

  function updatePartner(form: PartnerForm) {
    if (isHistorical) return;
    setPartner(form);
    if (selected) patchStammdatenCard(stammdatenArea, applyPartner(selected, form, true));
  }

  // Privatperson: every person contact is a partner of its own (e.g. Udo Ladraida, Ehemann). Its Telefon,
  // E-Mail and Links come from that partner's profile and are locked here (Figma 22712:142039). With an own
  // file the data is taken from there; without one, the stored data stays as it is.
  // Unternehmen are the exception – e.g. the Geschäftsführung keeps its own company numbers.
  const sameName = (left: string, right: string) => left.trim().toLowerCase() === right.trim().toLowerCase();
  function lockedOrigin(form: ContactForm) {
    if (isCompanyFile || form.kind !== "person" || !form.partner.trim() || sameName(form.partner, personName)) return null;
    const origin = originContact(form.partner);
    return origin ?? { partnerId: null, name: form.partner, form: null };
  }
  const contactOrigin = stammdatenArea === "kontakte" ? lockedOrigin(contact) : null;

  function updateContact(next: ContactForm) {
    if (isHistorical) return;
    const origin = lockedOrigin(next);
    const form = !origin
      ? next
      : origin.partnerId
        ? { ...next, phones: origin.form?.phones ?? [], mails: origin.form?.mails ?? [], websites: origin.form?.websites ?? [] }
        : sameName(next.partner, contact.partner)
          ? { ...next, phones: contact.phones, mails: contact.mails, websites: contact.websites }
          : { ...next, phones: [], mails: [], websites: [] };
    setContact(form);
    if (selected) {
      patchStammdatenCard(stammdatenArea, applyContact(selected, form, true, channelOwner(getPartner(filePartnerId))));
      return;
    }
    addStammdatenCard(applyContact({ id: `kontakte-${Date.now()}` }, form, true, channelOwner(getPartner(filePartnerId))));
  }

  function updateAddress(form: AddressForm) {
    if (isHistorical) return;
    setAddress(form);
    if (selected) {
      patchStammdatenCard(stammdatenArea, applyAddress(selected, form, true));
      return;
    }
    addStammdatenCard(applyAddress({ id: `adressen-${Date.now()}`, icon: a.flag }, form, true));
  }

  function updateBank(form: BankForm) {
    if (isHistorical) return;
    setBank(form);
    // Another Wino partner's account: the card shows that partner as linked Kontoinhaber.
    const linked = form.person && form.person !== personName ? (bankAccountsOf(form.person)?.partner ?? undefined) : undefined;
    if (selected) {
      patchStammdatenCard(stammdatenArea, applyBank(selected, form, true, linked));
      return;
    }
    addStammdatenCard(applyBank({ id: `bankverbindungen-${Date.now()}` }, form, true, linked));
  }

  function updateWirtschaft(form: WirtschaftForm) {
    if (isHistorical) return;
    setWirtschaft(form);
    const firmenbuch = cards.find((card) => card.id === "wirtschaft-firmenbuch");
    if (firmenbuch) patchStammdatenCard(stammdatenArea, applyWirtschaft(firmenbuch, form, true));
  }

  function updateGewerbe(entries: GewerbeEntry[]) {
    if (isHistorical) return;
    setGewerbe(entries);
    const card = cards.find((entry) => entry.id === "wirtschaft-gewerbe");
    if (card) patchStammdatenCard(stammdatenArea, applyGewerbe(card, entries, true));
  }

  function updateVerein(entries: VereinEntry[]) {
    if (isHistorical) return;
    setVerein(entries);
    const card = cards.find((entry) => entry.id === "wirtschaft-verein");
    if (card) patchStammdatenCard(stammdatenArea, applyVerein(card, entries, true));
  }

  function updateWirtschaftFiles(files: FileEntry[]) {
    if (isHistorical) return;
    setWirtschaftFiles(files);
    const card = cards.find((entry) => entry.id === "wirtschaft-anhaenge");
    if (card) patchStammdatenCard(stammdatenArea, applyWirtschaftFiles(card, files, true));
  }

  function updateCompanyFirmenbuch(form: CompanyFirmenbuchForm) {
    if (isHistorical) return;
    setCompanyFirmenbuch(form);
    const card = cards.find((entry) => entry.id === "wirtschaft-firmenbuch");
    if (card) patchStammdatenCard(stammdatenArea, applyCompanyFirmenbuch(card, form, true));
  }

  function updateCompanyOrgane(form: CompanyOrganeForm) {
    if (isHistorical) return;
    setCompanyOrgane(form);
    const card = cards.find((entry) => entry.id === "wirtschaft-organe");
    if (card) patchStammdatenCard(stammdatenArea, applyCompanyOrgane(card, form, true));
  }

  function updateCompanyGisa(form: CompanyGisaForm) {
    if (isHistorical) return;
    setCompanyGisa(form);
    const card = cards.find((entry) => entry.id === "wirtschaft-gisa");
    if (card) patchStammdatenCard(stammdatenArea, applyCompanyGisa(card, form, true));
  }

  function updateCompanyFiles(files: FileEntry[]) {
    if (isHistorical) return;
    setCompanyFiles(files);
    const card = cards.find((entry) => entry.id === "wirtschaft-anhaenge");
    if (card) patchStammdatenCard(stammdatenArea, applyCompanyFiles(card, files, true));
  }

  function applyWicoRecord(record: WicoRecord) {
    setWicoId(record.id);
    setWicoDraft(record.id);
    setWicoSnapshot(record);
    setCompanyFirmenbuch(record.firmenbuch);
    setCompanyOrgane(record.organe);
    setCompanyGisa(record.gisa);
    const current = cardsRef.current;
    const firmenbuch = current.find((entry) => entry.id === "wirtschaft-firmenbuch");
    const organe = current.find((entry) => entry.id === "wirtschaft-organe");
    const gisa = current.find((entry) => entry.id === "wirtschaft-gisa");
    if (firmenbuch) patchStammdatenCard(stammdatenArea, applyCompanyFirmenbuch(firmenbuch, record.firmenbuch, true));
    if (organe) patchStammdatenCard(stammdatenArea, applyCompanyOrgane(organe, record.organe, true));
    if (gisa) patchStammdatenCard(stammdatenArea, applyCompanyGisa(gisa, record.gisa, true));
  }

  function applyPersonWico(record: PersonWicoRecord) {
    setWicoId(record.id);
    setWicoDraft(record.id);
    setPersonWico(record);
    setWirtschaft(record.wirtschaft);
    setGewerbe(record.gewerbe);
    setVerein(record.verein);
    const current = cardsRef.current;
    const firmenbuch = current.find((entry) => entry.id === "wirtschaft-firmenbuch");
    const gewerbeCard = current.find((entry) => entry.id === "wirtschaft-gewerbe");
    const vereinCard = current.find((entry) => entry.id === "wirtschaft-verein");
    if (firmenbuch) patchStammdatenCard(stammdatenArea, applyWirtschaft(firmenbuch, record.wirtschaft, true));
    if (gewerbeCard) patchStammdatenCard(stammdatenArea, applyGewerbe(gewerbeCard, record.gewerbe, true));
    if (vereinCard) patchStammdatenCard(stammdatenArea, applyVerein(vereinCard, record.verein, true));
  }

  function runWicoSync(id: string) {
    if (isCompany) {
      const record = lookupWico(id);
      applyWicoRecord(record);
      setWicoSyncing(false);
      setSnack({ id: Date.now(), message: `WICO-Daten für ${record.name} übernommen.` });
      return;
    }
    const record = lookupPersonWico(id);
    applyPersonWico(record);
    setWicoSyncing(false);
    setSnack({ id: Date.now(), message: `WICO-Daten für ${record.name} übernommen.` });
  }

  function scheduleWicoSync(id: string) {
    if (isHistorical) return;
    const next = id.trim();
    window.clearTimeout(wicoTimer.current);
    if (!next || next === wicoId) {
      setWicoSyncing(false);
      return;
    }
    setWicoSyncing(true);
    wicoTimer.current = window.setTimeout(() => runWicoSync(next), 700);
  }

  function flushWicoSync() {
    if (isHistorical) return;
    const next = wicoDraft.trim();
    window.clearTimeout(wicoTimer.current);
    if (!next || next === wicoId) {
      setWicoSyncing(false);
      return;
    }
    setWicoSyncing(true);
    runWicoSync(next);
  }

  useEffect(() => () => window.clearTimeout(wicoTimer.current), []);

  function notifyRemoved(message: string, undo: () => void) {
    setSnack({ id: Date.now(), message, undo });
  }

  const previewTitle =
    stammdatenArea === "personendaten"
      ? "Allgemeine Partnerdaten"
      : STAMMDATEN_AREAS.find((area) => area.id === stammdatenArea)?.label.replace("\n", " ") ?? "";

  const formTitle =
    selected?.id === "wirtschaft-firmenbuch"
      ? isCompany
        ? "Stammdaten laut Firmenbuch"
        : "Firmenbuch"
      : selected?.id === "wirtschaft-organe"
        ? "Organe & Beteiligungen"
        : selected?.id === "wirtschaft-gisa"
          ? "Stammdaten laut GISA"
          : selected?.id === "wirtschaft-gewerbe"
            ? "Gewerberegister (GISA)"
            : selected?.id === "wirtschaft-verein"
              ? "Vereinsregister"
              : selected?.id === "wirtschaft-anhaenge"
                ? "Anhänge"
                : previewTitle;

  const showWico = stammdatenArea === "wirtschaftsdaten" && selected?.id !== "wirtschaft-anhaenge";

  return (
    <div className={isHistorical ? "app person stammdaten-wf historical" : "app person stammdaten-wf"}>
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
        <WorkflowTabNav onVerlauf={openVersionHistory} />

        <div className="content-shell">
          <Stepper />

          <div className="sw-body">
            <div className="sw-strip">
              <Identity />
            <button
              type="button"
              className={isHistorical ? "sw-version old" : "sw-version"}
              onClick={openVersionHistory}
            >
              <Icon src={a.history} size={16} />
              {/* No version numbers: a Stand is named by its date; the latest date is aktuell. */}
              {isHistorical ? `Stand ${viewingVersion?.date ?? ""} · veraltet` : `Stand ${standDate(versions)} · aktuell`}
            </button>
            </div>

            <main className="sw-main">
            {stammdatenArea === "verknuepfung" ? (
              <VerknuepfungPanel key={filePartnerId} memberId={filePartnerId} initialId={stammdatenCardId} />
            ) : blank ? (
              <>
                {stammdatenArea === "systemdaten" && cards.some((card) => withEmployeeProfile(card, personName) !== card) ? (
                  // The Systemdaten form follows; meanwhile the card shows "Weitere Profile" (e.g. the Mitarbeiterprofil).
                  <div className="sw-emp-box">
                    {cards.map((card) => (
                      <DataCard key={card.id} card={withEmployeeProfile(card, personName)} full />
                    ))}
                  </div>
                ) : null}
                <p className="sw-blank">Dieser Bereich folgt.</p>
              </>
            ) : (
              <>
                <div className="sw-forms">
                {showWico ? (
                  <form
                    className="sw-form"
                    onSubmit={(event) => {
                      event.preventDefault();
                      flushWicoSync();
                    }}
                  >
                    <fieldset className="sw-fieldset" disabled={isHistorical}>
                      <WicoDatenFields
                        value={wicoDraft}
                        syncing={wicoSyncing}
                        onChange={(value) => {
                          setWicoDraft(value);
                          scheduleWicoSync(value);
                        }}
                        onSync={flushWicoSync}
                        deviationOn={wicoDeviationOn}
                        deviationNote={wicoDeviationNote}
                        onDeviationOn={setWicoDeviationOn}
                        onDeviationNote={setWicoDeviationNote}
                        onDeviationCommit={commitWicoDeviationNote}
                      />
                    </fieldset>
                  </form>
                ) : null}
                <form className={wicoSyncing ? "sw-form syncing" : "sw-form"} onSubmit={(event) => event.preventDefault()}>
                  <h1>{formTitle}</h1>
                  {stammdatenArea === "personendaten" && (
                    <>
                      {isHistorical ? (
                        <Notice tone="pending" title="Nur Ansicht">
                          Das ist der Stand vom {viewingVersion?.date} · veraltet. Änderungen machst du im aktuellen
                          Stand ({standDate(versions)}).
                        </Notice>
                      ) : null}
                      {versionSaveError ? (
                        <Notice tone="error" title="Speichern nicht möglich">
                          {versionSaveError}
                        </Notice>
                      ) : null}
                      <fieldset className="sw-fieldset" disabled={isHistorical}>
                        <PartnerFields
                          form={partner}
                          onChange={updatePartner}
                          publishedNachname={isHistorical ? undefined : publishedNachname}
                          partnerId={filePartnerId}
                        />
                      </fieldset>
                    </>
                  )}
                  {stammdatenArea === "wirtschaftsdaten" && isCompany && selected?.id === "wirtschaft-firmenbuch" && (
                    <CompanyFirmenbuchFields
                      form={companyFirmenbuch}
                      wico={wicoSnapshot.firmenbuch}
                      onChange={updateCompanyFirmenbuch}
                    />
                  )}
                  {stammdatenArea === "wirtschaftsdaten" && isCompany && selected?.id === "wirtschaft-organe" && (
                    <CompanyOrganeFields
                      form={companyOrgane}
                      wico={wicoSnapshot.organe}
                      onChange={updateCompanyOrgane}
                      onRemoved={notifyRemoved}
                    />
                  )}
                  {stammdatenArea === "wirtschaftsdaten" && isCompany && selected?.id === "wirtschaft-gisa" && (
                    <CompanyGisaFields
                      form={companyGisa}
                      wico={wicoSnapshot.gisa}
                      onChange={updateCompanyGisa}
                      onRemoved={notifyRemoved}
                    />
                  )}
                  {stammdatenArea === "wirtschaftsdaten" && isCompany && selected?.id === "wirtschaft-anhaenge" && (
                    <AnhaengeFields
                      files={companyFiles}
                      onChange={updateCompanyFiles}
                      onRemoved={notifyRemoved}
                      context={partnerUpload("partner.stammdaten.anhang", filePartnerId, "anhang")}
                    />
                  )}
                  {stammdatenArea === "wirtschaftsdaten" && !isCompany && selected?.id === "wirtschaft-gewerbe" && (
                    <GewerbeFields
                      entries={gewerbe}
                      wico={personWico.gewerbe}
                      onChange={updateGewerbe}
                      onRemoved={notifyRemoved}
                    />
                  )}
                  {stammdatenArea === "wirtschaftsdaten" && !isCompany && selected?.id === "wirtschaft-verein" && (
                    <VereinFields
                      entries={verein}
                      wico={personWico.verein}
                      onChange={updateVerein}
                      onRemoved={notifyRemoved}
                    />
                  )}
                  {stammdatenArea === "wirtschaftsdaten" && !isCompany && selected?.id === "wirtschaft-anhaenge" && (
                    <AnhaengeFields
                      files={wirtschaftFiles}
                      onChange={updateWirtschaftFiles}
                      onRemoved={notifyRemoved}
                      context={partnerUpload("partner.stammdaten.anhang", filePartnerId, "wirtschaft")}
                    />
                  )}
                  {stammdatenArea === "wirtschaftsdaten" &&
                    !isCompany &&
                    selected?.id !== "wirtschaft-gewerbe" &&
                    selected?.id !== "wirtschaft-verein" &&
                    selected?.id !== "wirtschaft-anhaenge" && (
                      <WirtschaftFields
                        form={wirtschaft}
                        wico={personWico.wirtschaft}
                        onChange={updateWirtschaft}
                      />
                    )}
                  {stammdatenArea === "kontakte" && (
                    <ContactFields
                      // The first contact card is the partner's own and mandatory: its head is locked.
                      own={selected && selected.id === cards[0]?.id ? { company: isCompanyFile } : undefined}
                      form={contact}
                      onChange={updateContact}
                      onRemoved={notifyRemoved}
                      origin={
                        contactOrigin
                          ? {
                              name: contactOrigin.name,
                              // Without an own file the profile data is what this card already holds.
                              form: contactOrigin.partnerId ? contactOrigin.form : contact,
                              onOpen: contactOrigin.partnerId
                                ? () => openPartner(contactOrigin.partnerId as PartnerId)
                                : undefined,
                            }
                          : null
                      }
                    />
                  )}
                  {stammdatenArea === "adressen" && (
                    <AddressFields form={address} onChange={updateAddress} />
                  )}
                  {stammdatenArea === "bankverbindungen" && (
                    <BankFields
                      form={bank}
                      onChange={updateBank}
                      partnerId={filePartnerId}
                      holder={personName}
                      people={BANK_PEOPLE.filter((name) => name !== personName)}
                      lookup={bankAccountsOf}
                      onOpenOwner={(id) =>
                        window.open(`${location.pathname}${partnerDashboardHash(id as PartnerId)}`, "_blank", "noopener")
                      }
                    />
                  )}
                </form>
                </div>

                <aside className="sw-preview">
                  <header className="sw-preview-head">
                    <span>
                      <Icon src={section?.icon ?? a.stammdaten} size={22} />
                      {section ? countedTitle(section) : previewTitle}
                      <Icon src={a.infoFull} size={18} />
                    </span>
                    {canAdd ? (
                      <button type="button" className="btn-primary sw-plus" onClick={() => (emptyState ? focusForm() : addStammdatenCard())}>
                        {emptyState ? <Icon src={section?.icon ?? a.stammdaten} size={16} className="sw-plus-icon" /> : null}
                        {plusLabel(stammdatenArea)}
                      </button>
                    ) : null}
                  </header>
                  {emptyState && !canSaveDraft && !canPublish ? null : (
                  <p className={selected?.draft || canSaveDraft || canPublish ? "sw-now unsaved" : "sw-now"}>
                    {canSaveDraft
                      ? "Ungespeicherte Änderungen"
                      : canPublish || selected?.draft
                        ? "Entwurf"
                        : "Aktuell in Wino"}
                  </p>
                  )}
                  <div className="sw-cards">
                    {emptyState ? <DataCard card={emptyState} full onAdd={focusForm} /> : null}
                    {stammdatenArea === "wirtschaftsdaten" ? <WicoDeviationBox /> : null}
                    {cards.map((card) => (
                      <DataCard
                        key={card.id}
                        card={withKommunikation(stammdatenArea === "systemdaten" ? withEmployeeProfile(card, personName) : card, kommunikation, maklerDone, isCompanyFile)}
                        full
                        selected={card.id === selected?.id}
                        onSelect={() => selectStammdatenCard(card.id)}
                        onEdit={() => selectStammdatenCard(card.id)}
                        // The first contact card is mandatory: it cannot be deleted.
                        onDelete={stammdatenArea === "kontakte" && card.id === cards[0]?.id ? undefined : () => setPendingDelete(card)}
                      />
                    ))}
                    {stammdatenArea === "personendaten" ? <VertretungBox /> : null}
                  </div>
                </aside>
              </>
            )}
          </main>
          </div>

          <footer className="footer sw-footer">
            {/* Only Abbrechen and Speichern for now, spanning the form column (Entwurf speichern is parked). */}
            <div className="sw-footer-actions">
              <button type="button" className="btn-secondary" onClick={() => closeStammdaten(true)}>
                Abbrechen
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={isHistorical || !canPublish}
                onClick={() => setConfirmSave(true)}
              >
                Speichern
              </button>
            </div>
          </footer>
        </div>
      </div>

      {snack ? (
        <Snackbar
          key={snack.id}
          message={snack.message}
          onUndo={
            snack.undo
              ? () => {
                  snack.undo?.();
                  setSnack(null);
                }
              : undefined
          }
          onClose={() => setSnack(null)}
        />
      ) : null}

      {/* A Stammdaten-Prüfung of this partner is open: its Änderungswünsche dock beside the form. */}
      <PruefDock />

      {confirmSave ? (
        <SaveConfirm
          onCancel={() => setConfirmSave(false)}
          onConfirm={() => {
            setConfirmSave(false);
            if (saveStammdaten(true)) {
              setSnack({ id: Date.now(), message: "Änderungen gespeichert." });
            }
          }}
        />
      ) : null}

      {pendingDelete ? (
        <DeleteCard
          title={pendingDelete.title || "Eintrag"}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            deleteStammdatenCard(stammdatenArea, pendingDelete.id);
            setPendingDelete(null);
          }}
        />
      ) : null}
    </div>
  );
}

/** Vertretung erstellen: sits under the Partnerdaten card (Figma 20521:223451). */
function VertretungBox() {
  const [on, setOn] = useState(false);
  return (
    <div className="sw-vertretung">
      <p>
        <strong>Vertretung erstellen</strong>
        Wird die Person vertreten? Erstelle Bevollmächtigte Person oder Erwachsenenvertreter mit eigenen Kontaktdaten.
      </p>
      <button
        type="button"
        className={on ? "sw-switch on" : "sw-switch"}
        aria-pressed={on}
        aria-label="Vertretung erstellen"
        onClick={() => setOn(!on)}
      >
        <span className="sw-switch-knob" />
      </button>
    </div>
  );
}
