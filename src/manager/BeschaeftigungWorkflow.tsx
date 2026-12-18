import { useState } from "react";
import * as a from "../assets/index";
import { Icon, Notice, Segmented } from "../ui";
import { CommentPrompt } from "../CommentPrompt";
import { DataCard } from "../person/cards";
import type { Card } from "../person/stammdaten";
import { Field, Select, Text } from "../person/forms";
import { ABTEILUNGEN, type TeamMember } from "./hrmTeam";
import { anstellungOf, stammOf } from "./MitarbeiterProfil";
import { WINO_USER, blankVertrag, euro, saveVertrag, vertragOf, type Dienstvertrag, type Freigabe } from "./kooperation";
import { DateInput, DmsUpload, Shell, SignaturePad, type Step } from "./KooperationWorkflow";
import {
  AUSMASS,
  BEFRISTUNG,
  BEITRAGSGRUPPEN,
  BESCH_ARTEN,
  DIENSTGEBER,
  DIENSTORTE,
  HOMEOFFICE,
  KOLLEKTIVVERTRAEGE,
  KUENDIGUNGSTERMINE,
  PENDLER,
  PROBEZEIT,
  SONDERZAHLUNGEN,
  UEBERSTUNDEN,
  VERWENDUNGSGRUPPEN,
  VORSORGEKASSEN,
  ZEITMODELLE,
  beschaeftigungOf,
  dienstCard,
  dienstDone,
  dienstjahre,
  entgeltCard,
  entgeltDone,
  kuendigungsfrist,
  organigrammCard,
  STATUS_TEXT,
  saveBeschaeftigung,
  urlaubsanspruch,
  type BeschAreaId,
  type Beschaeftigung,
} from "./beschaeftigung";
import {
  DIENSTE,
  directBereichOf,
  dienstLabel,
  FNS,
  ROLE_LABEL,
  dienstOf,
  isoDate,
  saveZuordnungen,
  useOrganigramm,
  zStatus,
  zuordnungenOf,
  type OrgFn,
  type OrgGroup,
  type Zuordnung,
} from "./organigramm";

const pad = (n: number) => String(n).padStart(2, "0");
const fmt = (d: Date) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
const today = () => fmt(new Date());
let counter = 0;
const newId = () => `z-${Date.now().toString(36)}-${counter++}`;

/** Steps of the Beschäftigungsverhältnis workflow (like the Maklervereinbarung): Offene Aufgaben, 1–3, Freigabe, Signaturen. */
export type BeschStep = "aufgaben" | BeschAreaId | "freigabe" | "signaturen";
const STEP_ORDER: BeschStep[] = ["aufgaben", "dienstverhaeltnis", "entgelt", "organigramm", "freigabe", "signaturen"];

/** Opening the Dienstvertrag lands on what is still open: Dokumentenfreigabe, else Signaturen. */
export function beschStartOf(person: TeamMember): BeschStep {
  const v = vertragOf(person, anstellungOf(person));
  if (!v) return "aufgaben";
  return v.docsFreigabe === "granted" || (!v.docsFreigabe && (v.signatur || v.signFile)) ? "signaturen" : "freigabe";
}

/** What the Arbeitsvertrag needs from the Stammdaten (Offene Aufgaben), each opening its Stammdaten area. */
type Essential = { id: string; label: string; icon: string; target: "personendaten" | "adressen" | "bank"; ok: boolean };
function essentialsOf(person: TeamMember): Essential[] {
  const s = stammOf(person);
  const ausweis = (s.dokumente ?? []).some((d) => /Reisepass|Personalausweis|Ausweis/i.test(`${d.docTyp ?? ""} ${d.label} ${d.name}`));
  return [
    { id: "geburt", label: "Geburtsdatum angeben", icon: a.navPerson, target: "personendaten", ok: /\d/.test(s.geburt) },
    { id: "sv", label: "Sozialversicherungsnummer angeben", icon: a.navPerson, target: "personendaten", ok: /\d{4}/.test(s.svNummer) },
    { id: "adresse", label: "Hauptwohnsitz angeben", icon: a.house, target: "adressen", ok: Boolean(s.strasse.trim() && s.plz.trim() && s.ort.trim()) },
    { id: "bank", label: "Gehaltskonto (Bankverbindung) angeben", icon: a.bank, target: "bank", ok: Boolean(s.bank?.iban.trim()) },
    { id: "ausweis", label: "Ausweis und/oder Reisepass hochladen", icon: a.navPerson, target: "personendaten", ok: ausweis || !person.angelegt },
  ];
}

/**
 * Mitarbeiter → Profil → Beschäftigungsverhältnis → Editieren: the Beschäftigungsverhältnis workflow (dock tab),
 * built like the Maklervereinbarung: Offene Aufgaben (Stammdaten the Arbeitsvertrag needs), 1 Dienstverhältnis,
 * 2 Arbeitszeit & Entgelt, 3 Organigramm, 4 Dokumentenfreigabe (Arbeitsvertrag as PDF, "MUSTER" until released),
 * 5 Signaturen (upload the signed PDF or sign digitally, then the Freigabe). Signed = Gültig in the Profil.
 */
export function BeschaeftigungWorkflow({
  person,
  area,
  onClose,
  onStammdaten,
}: {
  person: TeamMember;
  area: BeschStep;
  onArea?: (area: BeschAreaId) => void;
  onClose: () => void;
  /** Offene Aufgaben → "hinzufügen": opens that Stammdaten area. */
  onStammdaten?: (target: "personendaten" | "adressen" | "bank") => void;
}) {
  const anstellung = anstellungOf(person);
  const saved = beschaeftigungOf(person, anstellung);
  const groups = useOrganigramm();
  const [step, setStep] = useState<BeschStep>(area);
  const [draft, setDraft] = useState<Beschaeftigung>(saved);
  const [zs, setZs] = useState<Zuordnung[]>(() => zuordnungenOf(person.name, saved.eintritt));
  const [vertrag, setVertrag] = useState<Dienstvertrag>(() => vertragOf(person, anstellung) ?? blankVertrag(person, anstellung));
  const [note, setNote] = useState<string | null>(null);
  const [asking, setAsking] = useState<"freigabe" | "signaturen" | null>(null);
  const patch = (fields: Partial<Beschaeftigung>) => setDraft((d) => ({ ...d, ...fields }));
  const patchV = (fields: Partial<Dienstvertrag>) => setVertrag((v) => ({ ...v, ...fields }));
  const memberNow = zs.filter((z) => z.member && zStatus(z) === "aktiv");
  const orgDone = memberNow.length === 1 && groups.some((g) => g.id === memberNow[0].gruppe);
  const essentials = essentialsOf(person);
  // Older / seeded contracts have no Freigabe yet: a signed one counts as released and signed.
  const legacySigned = !vertrag.signFreigabe && Boolean(vertrag.signatur || vertrag.signFile);
  const docs: Freigabe = vertrag.docsFreigabe ?? (legacySigned ? "granted" : "idle");
  const sign: Freigabe = vertrag.signFreigabe ?? (legacySigned ? "granted" : "idle");
  const hasSignature = Boolean(vertrag.signFile || vertrag.signatur);
  const abteilung = groups.find((g) => g.id === memberNow[0]?.gruppe)?.name ?? person.abteilung;
  const steps: Step[] = [
    { id: "aufgaben", label: "Offene Aufgaben", icon: a.tasks, tasks: true, done: essentials.every((x) => x.ok) },
    { id: "dienstverhaeltnis", label: "Dienstverhältnis", icon: a.suitcaseWork, done: dienstDone(draft), n: "1" },
    { id: "entgelt", label: "Arbeitszeit & Entgelt", icon: a.aktClock, done: entgeltDone(draft), n: "2" },
    { id: "organigramm", label: "Organigramm", icon: a.mOvGroup, done: orgDone, n: "3" },
    { id: "freigabe", label: "Dokumentenfreigabe", icon: a.docList, done: docs === "granted", n: "4" },
    { id: "signaturen", label: "Signaturen", icon: a.docList, done: sign === "granted", n: "5" },
  ];

  const orgBlocked = orgProblems(zs).blocked;
  const save = (close: boolean) => {
    // Overlapping Mitgliedschaften or a reversed Zeitraum: nothing is saved, the Organigramm step shows why.
    if (orgBlocked) {
      go("organigramm");
      return;
    }
    saveBeschaeftigung(person, draft);
    // Profil, Dienstvertrag and Kooperation read the Anstellung: keep it in step.
    const [tag = "", monat = "", jahr = ""] = draft.eintritt.split(".");
    person.anstellung = {
      ...anstellung,
      position: draft.position,
      ausmass: draft.ausmass,
      wochenstunden: draft.wochenstunden,
      urlaub: draft.urlaub,
      standort: /Kapfenberg/.test(draft.dienstort) ? "Kapfenberg" : "Schladming",
      ...(isoDate(draft.eintritt) ? { eintrittTag: tag, eintrittMonat: monat, eintrittJahr: jahr } : {}),
    };
    if (draft.position) person.role = draft.position;
    const done = saveOrg(person, zs, groups);
    setZs(() => done);
    // The Arbeitsvertrag always carries what the steps say; created by whoever saves it first.
    const next: Dienstvertrag = {
      ...vertrag,
      beginn: draft.eintritt,
      unternehmen: draft.dienstgeber,
      position: draft.position,
      abteilung,
      art: draft.ausmass,
      stunden: draft.wochenstunden,
      gehalt: draft.gehalt.replace(/[^\d]/g, ""),
      urlaub: draft.urlaub,
      probezeit: draft.probezeit,
      kuendigung: draft.eintritt ? kuendigungsfrist(draft.eintritt) : vertrag.kuendigung,
      ort: draft.dienstort.replace(/\s*\(.*$/, ""),
      docsFreigabe: docs,
      signFreigabe: sign,
      ...(vertrag.erstelltVon ? {} : { erstelltVon: WINO_USER, erstelltAm: today() }),
    };
    setVertrag(next);
    saveVertrag(person, next);
    if (close) onClose();
    else setNote("Änderungen gespeichert.");
  };
  const at = STEP_ORDER.indexOf(step);
  const go = (next: BeschStep) => {
    setStep(next);
    setNote(null);
  };
  const next = () => (at === STEP_ORDER.length - 1 ? save(true) : go(STEP_ORDER[at + 1]));
  const grant = (which: "freigabe" | "signaturen", by: string) =>
    patchV(which === "freigabe" ? { docsFreigabe: "granted", docsVon: by } : { signFreigabe: "granted", signVon: by, unterschriebenAm: vertrag.unterschriebenAm || today() });

  const contract = { person, draft, abteilung, vertrag, released: docs === "granted" };
  const [pdfOpen, setPdfOpen] = useState(false);
  const [doc, setDoc] = useState<BvDoc>("vertrag");
  // Zusammenfassung (Maklervereinbarung): the cards of the steps so far, live from the forms, the current one outlined.
  const summaryCards = [
    { id: "dienstverhaeltnis", card: dienstCard(draft, person) },
    { id: "entgelt", card: entgeltCard(draft) },
    ...(zs.some((z) => z.gruppe) ? [{ id: "organigramm", card: organigrammCard(zs.filter((z) => z.gruppe), groups) }] : []),
  ];
  const upTo = Math.max(1, STEP_ORDER.indexOf(step));
  const summary = (
    <aside className="summary ma-bv-summary">
      <div className="summary-head">
        <div>
          <h2>Zusammenfassung</h2>
          <p>Die bisher erfassten Eingaben:</p>
        </div>
        <button type="button" className="pdf-btn" onClick={() => setPdfOpen(true)}>
          <span className="pdf-graphic" aria-hidden="true">
            <img src={a.pdf} alt="" width={14.67} height={18} />
            <img src={a.pdfLabel} alt="" width={14.71} height={6.02} />
          </span>
          PDF anzeigen
        </button>
      </div>
      {summaryCards
        .filter((x) => STEP_ORDER.indexOf(x.id as BeschStep) <= upTo)
        .map((x) => (
          <DataCard key={x.id} card={x.card} selected={x.id === step} full />
        ))}
    </aside>
  );
  const rail = <DocRail title={step === "signaturen" ? "Signaturen" : "Dokumentenfreigabe"} doc={doc} onDoc={setDoc} />;
  const layout =
    step === "aufgaben"
      ? { page: "page single", left: <TasksForm person={person} essentials={essentials} onOpen={onStammdaten} />, right: null }
      : step === "freigabe" || step === "signaturen"
        ? {
            page: "page docs",
            left: (
              <>
                {rail}
                {step === "freigabe" ? (
                  <FreigabeForm state={docs} by={vertrag.docsVon} doc={doc} cards={summaryCards.map((x) => x.card)} />
                ) : (
                  <SignForm vertrag={vertrag} patch={patchV} state={sign} released={docs === "granted"} doc={doc} cards={summaryCards.map((x) => x.card)} />
                )}
              </>
            ),
            right: <ContractViewer {...contract} doc={doc} signedView={step === "signaturen"} />,
          }
        : {
            page: "page",
            left: (
              <section className="ma-bv-form">
                {step === "dienstverhaeltnis" ? (
                  <DienstForm draft={draft} patch={patch} />
                ) : step === "entgelt" ? (
                  <EntgeltForm draft={draft} patch={patch} />
                ) : (
                  <OrgForm person={person} groups={groups} zs={zs} setZs={setZs} eintritt={draft.eintritt} />
                )}
              </section>
            ),
            right: summary,
          };

  // Dokumentenfreigabe and Signaturen: Freigabe selbst erteilen / anfordern instead of Weiter (Maklervereinbarung footer).
  const approvalStep = step === "freigabe" ? docs : step === "signaturen" ? sign : null;
  const actions =
    approvalStep && approvalStep !== "granted" ? (
      <>
        <button type="button" className="btn-secondary" disabled={step === "signaturen" && !hasSignature} onClick={() => grant(step as "freigabe" | "signaturen", "selbst")}>
          Freigabe selbst erteilen
        </button>
        <button
          type="button"
          className="btn-primary"
          disabled={approvalStep === "requested" || (step === "signaturen" && !hasSignature)}
          onClick={() => setAsking(step as "freigabe" | "signaturen")}
        >
          Freigabe anfordern
        </button>
      </>
    ) : undefined;

  return (
    <>
      <Shell
        className="ma-bv"
        person={person}
        steps={steps}
        step={step}
        onStep={(id) => go(id as BeschStep)}
        page={layout.page}
        left={layout.left}
        right={layout.right}
        onClose={onClose}
        onDraft={() => save(false)}
        onNext={next}
        last={at === STEP_ORDER.length - 1}
        blocked={orgBlocked ? "Organigramm: Mitgliedschaften überschneiden sich oder ein Zeitraum ist ungültig." : undefined}
        saved={note}
        actions={actions}
      />
      {pdfOpen ? (
        <div className="pdf-modal" role="dialog" aria-label="PDF Vorschau">
          <button type="button" className="pdf-modal-scrim" aria-label="Schließen" onClick={() => setPdfOpen(false)} />
          <div className="pdf-modal-body">
            <button type="button" className="pdf-modal-close" aria-label="Schließen" onClick={() => setPdfOpen(false)}>
              <img src={a.iconCloseDark} alt="" width={18} height={18} />
            </button>
            <ContractViewer {...contract} doc="vertrag" signedView={false} />
          </div>
        </div>
      ) : null}
      {asking ? (
        <CommentPrompt
          title="Freigabe anfordern"
          confirmLabel="Anfordern"
          onCancel={() => setAsking(null)}
          onConfirm={() => {
            patchV(asking === "freigabe" ? { docsFreigabe: "requested" } : { signFreigabe: "requested" });
            setAsking(null);
          }}
        />
      ) : null}
    </>
  );
}

/** Offene Aufgaben (Maklervereinbarung TasksStep): person card, title, only what is still missing in the Stammdaten. */
function TasksForm({ person, essentials, onOpen }: { person: TeamMember; essentials: Essential[]; onOpen?: (target: Essential["target"]) => void }) {
  const s = stammOf(person);
  const open = essentials.filter((x) => !x.ok);
  const adresse = [`${s.strasse} ${s.nummer}`.trim(), `${s.plz} ${s.ort}`.trim()].filter(Boolean);
  return (
    <div className="tasks-page">
      <div className="tasks-person">
        <span className="stack-icon" style={{ width: 32, height: 32 }}>
          <img src={a.avatarBg} alt="" width={32} height={32} />
          <img src={a.personSmall} alt="" width={21} height={21} style={{ inset: 5 }} />
        </span>
        <div className="tasks-person-copy">
          <span className="chip">{person.typ && person.typ !== "Mitarbeiter" ? person.typ : "Mitarbeiter"}</span>
          <strong>{person.name}</strong>
          {s.geburt ? <small>{s.geburt}</small> : null}
          {adresse.length ? (
            <p>
              {adresse[0]}
              {adresse[1] ? <br /> : null}
              {adresse[1]}
            </p>
          ) : null}
        </div>
      </div>

      <h1>Offene Aufgaben</h1>
      {open.length ? (
        <p className="tasks-intro">
          Bevor der Arbeitsvertrag vollständig abgeschlossen werden kann, fehlen noch einige Angaben. Ergänze diese gebündelt im Stammdaten-Workflow. Du kannst das
          Beschäftigungsverhältnis bereits jetzt bearbeiten.
        </p>
      ) : (
        <p className="tasks-done">
          <Icon src={a.checkGreen} size={16} />
          Alle Angaben sind in den Stammdaten hinterlegt.
        </p>
      )}
      <ul className="task-list">
        {open.map((task) => (
          <li key={task.id}>
            <span className="task-main">
              <Icon src={a.onhold} size={16} />
              <Icon src={task.icon} size={16} />
              {task.label}
            </span>
            <button type="button" className="task-add" onClick={() => onOpen?.(task.target)}>
              <Icon src={a.plusCircle} size={16} />
              hinzufügen
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

type BvDoc = "vertrag" | "dienstzettel";
const BV_DOCS: { id: BvDoc; label: string }[] = [
  { id: "vertrag", label: "Arbeitsvertrag" },
  { id: "dienstzettel", label: "Dienstzettel (§ 2 AVRAG)" },
];
const docLabel = (doc: BvDoc) => BV_DOCS.find((d) => d.id === doc)!.label;

/** Document rail of Dokumentenfreigabe / Signaturen (Maklervereinbarung DocumentRail). */
function DocRail({ title, doc, onDoc }: { title: string; doc: BvDoc; onDoc: (doc: BvDoc) => void }) {
  return (
    <aside className="doc-rail">
      <div className="doc-rail-head">
        <span className="stack-icon" style={{ width: 42, height: 42 }}>
          <img src={a.docBadgeBg} alt="" width={42} height={42} />
          <img src={a.docWhite} alt="" width={16} height={21} style={{ left: 13, top: 11 }} />
        </span>
        <p>
          <strong>{title}</strong>
          <small>{BV_DOCS.length} Dokumente</small>
        </p>
      </div>
      <ul className="doc-list">
        {BV_DOCS.map((d) => (
          <li key={d.id}>
            <button type="button" className={`doc-item${d.id === doc ? " active" : ""}`} onClick={() => onDoc(d.id)}>
              <Icon src={a.docList} size={14} />
              {d.label}
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}

type BvTab = "aufgaben" | "kommentare" | "verlauf" | "zusammenfassung";
/** Aufgaben / Kommentare / Verlauf / Zusammenfassung (Maklervereinbarung ApprovalTabsBar look). */
function BvTabs({ tasks, cards, children }: { tasks: string[]; cards: Card[]; children?: React.ReactNode }) {
  const [tab, setTab] = useState<BvTab>("aufgaben");
  const tabs: [BvTab, string][] = [
    ["aufgaben", `Aufgaben (${tasks.length})`],
    ["kommentare", "Kommentare (0)"],
    ["verlauf", "Verlauf"],
    ["zusammenfassung", "Zusammenfassung"],
  ];
  return (
    <>
      <div className="atabs">
        {tabs.map(([id, label]) => (
          <button type="button" key={id} className={`atab${tab === id ? " active" : ""}`} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="atab-body">
        {tab === "aufgaben" ? (
          <>
            <ul className="atasks">
              {tasks.map((t) => (
                <li key={t}>
                  <p>{t}</p>
                </li>
              ))}
            </ul>
            {children}
          </>
        ) : tab === "zusammenfassung" ? (
          <div className="ma-bv-cards">
            {cards.map((card) => (
              <DataCard key={card.id} card={card} full />
            ))}
          </div>
        ) : (
          <p className="doc-lede">{tab === "kommentare" ? "Noch keine Kommentare." : "Noch keine Einträge."}</p>
        )}
      </div>
    </>
  );
}

/** The document name over the step label ("Arbeitsvertrag / Dokumentenfreigabe"). */
const DocHead = ({ doc, label }: { doc: BvDoc; label: string }) => (
  <div className="doc-heading">
    <strong>{docLabel(doc)}</strong>
    <span>{label}</span>
  </div>
);

/** Step 4 Dokumentenfreigabe: the Arbeitsvertrag is released (MUSTER until then), by yourself or the Geschäftsführung. */
function FreigabeForm({ state, by, doc, cards }: { state: Freigabe; by?: string; doc: BvDoc; cards: Card[] }) {
  return (
    <section className="doc-main">
      {state === "idle" ? (
        <Notice tone="pending" title="Dokumentenfreigabe ausstehend">
          Eine Freigabeanforderung an die Geschäftsführung ist noch ausstehend.
        </Notice>
      ) : state === "requested" ? (
        <Notice tone="pending" title="Freigabe ausstehend" commentBy="an Geschäftsführung">
          Die Geschäftsführung wurde benachrichtigt und muss die Dokumente noch freigeben.
        </Notice>
      ) : (
        <Notice tone="success" title="Dokumente freigegeben">
          {by === "selbst" ? "Du hast diese Dokumente selbst freigegeben." : by ? `Freigegeben durch ${by}.` : "Die Dokumente sind freigegeben."} Im nächsten Schritt kannst du sie
          unterschrieben hochladen oder digital signieren lassen.
        </Notice>
      )}
      <DocHead doc={doc} label="Dokumentenfreigabe" />
      <BvTabs
        tasks={["Bitte gehe die Dokumente noch einmal durch und bestätige diese unten durch die Freigabeanforderung.", "Anschließend werden diese durch die Geschäftsführung geprüft und zur finalen Signatur freigegeben."]}
        cards={cards}
      >
        <p className="doc-lede">Folgende Dokumente wurden aus den Schritten 1–3 erstellt und sind zur Freigabe sowie zur Vervollständigung des Beschäftigungsverhältnisses bereit.</p>
      </BvTabs>
    </section>
  );
}

/** Step 5 Signaturen: upload the signed PDF or sign digitally; then its own Freigabe. Locked once requested / granted. */
function SignForm({ vertrag, patch, state, released, doc, cards }: { vertrag: Dienstvertrag; patch: (f: Partial<Dienstvertrag>) => void; state: Freigabe; released: boolean; doc: BvDoc; cards: Card[] }) {
  const mode = vertrag.signMode ?? (vertrag.signatur ? "digital" : "upload");
  const locked = state !== "idle";
  return (
    <section className="doc-main">
      {!released ? (
        <Notice tone="pending" title="Dokumentenfreigabe ausstehend">
          Die Dokumente können unterschrieben werden, sobald sie in Schritt 4 freigegeben sind.
        </Notice>
      ) : state === "idle" ? (
        <Notice tone="pending" title="Signaturen ausstehend">
          Signaturen müssen im Dokument noch ergänzt und bestätigt werden.
        </Notice>
      ) : state === "requested" ? (
        <Notice tone="pending" title="Freigabe ausstehend" commentBy="an Geschäftsführung">
          Die Geschäftsführung wurde benachrichtigt und muss die Signatur noch freigeben.
        </Notice>
      ) : (
        <Notice tone="success" title="Workflow abgeschlossen" />
      )}
      <DocHead doc={doc} label="Signaturen" />
      <BvTabs tasks={["Lade den unterschriebenen Arbeitsvertrag hoch oder lass ihn digital unterschreiben.", "Anschließend die Freigabe erteilen oder anfordern."]} cards={cards}>
        <div className="ma-bv-sign">
          <Segmented
            className="sign-switch"
            value={mode}
            onChange={(m) => patch({ signMode: m })}
            disabled={locked || !released}
            options={[
              { id: "upload", label: "Unterz. Dokument hochladen" },
              { id: "digital", label: "Digitale Unterschrift" },
            ]}
          />
          {mode === "upload" ? (
            <div className="block">
              <span className="field-label">Dokument hochladen:</span>
              {vertrag.signFile ? (
                <div className="file-chip">
                  <span className="stack-icon" style={{ width: 22, height: 22 }}>
                    <img src={a.pdf} alt="" width={22} height={22} />
                    <img src={a.pdfLabel} alt="" width={22} height={22} style={{ inset: 0 }} />
                  </span>
                  <span className="file-copy">
                    <strong>{vertrag.signFile}</strong>
                    <small>PDF</small>
                  </span>
                  <button type="button" className="file-remove" aria-label="Dokument entfernen" disabled={locked} onClick={() => patch({ signFile: null })}>
                    <Icon src={a.trash} size={18} />
                  </button>
                </div>
              ) : (
                <DmsUpload
                  context={{ source: "partner.stammdaten.anhang", entityType: null, entityId: null, slot: "dienstvertrag", knownMetadata: {} }}
                  accept="application/pdf"
                  multiple={false}
                  disabled={locked || !released}
                  note={false}
                  onFiles={(files) => files[0] && patch({ signFile: files[0].name, signatur: null, unterschriebenAm: vertrag.unterschriebenAm || today() })}
                >
                  <Icon src={a.upload} size={36} />
                  <span>Dateien hier hinziehen</span>
                  <small>oder</small>
                  <span className="dropzone-btn">Datei auswählen</span>
                </DmsUpload>
              )}
            </div>
          ) : (
            <div className="block">
              <div className="label-row">
                <span className="field-label">Digitale Unterschrift (Arbeitnehmer/in)</span>
                <button type="button" className="edit-link plain" disabled={locked} onClick={() => patch({ signatur: null })}>
                  Unterschrift löschen
                </button>
              </div>
              <SignaturePad disabled={locked || !released} value={vertrag.signatur} onChange={(signature) => patch({ signatur: signature, signFile: null, unterschriebenAm: signature ? vertrag.unterschriebenAm || today() : "" })} />
            </div>
          )}
          <DateInput label="Unterzeichnet am" value={vertrag.unterschriebenAm} onChange={(v) => patch({ unterschriebenAm: v })} />
          <DateInput label="Gegengezeichnet von Makler Winter am" value={vertrag.gegengezeichnetAm ?? ""} onChange={(v) => patch({ gegengezeichnetAm: v })} />
        </div>
      </BvTabs>
    </section>
  );
}

/** Right side of Offene Aufgaben, Dokumentenfreigabe and Signaturen: the Arbeitsvertrag as a PDF page (Maklervereinbarung viewer). */
function ContractViewer({ person, draft, abteilung, vertrag, released, signedView, doc }: { person: TeamMember; draft: Beschaeftigung; abteilung: string; vertrag: Dienstvertrag; released: boolean; signedView: boolean; doc: BvDoc }) {
  const [tab, setTab] = useState<"original" | "signed">("original");
  const [zoom, setZoom] = useState(100);
  const showSigned = signedView && tab === "signed";
  return (
    <section className="doc-viewer ma-bv-viewer">
      {signedView ? (
        <Segmented
          className="preview-switch"
          value={tab}
          onChange={setTab}
          options={[
            { id: "original", label: "Original Dokument" },
            { id: "signed", label: "Unterzeichnetes Dokument" },
          ]}
        />
      ) : null}
      {showSigned && !vertrag.signFile && !vertrag.signatur ? (
        <PdfEmptyViewer />
      ) : (
        <div className="pdf-frame">
          <ViewerBar fileName={`${doc === "vertrag" ? "Arbeitsvertrag" : "Dienstzettel"}_${person.name.replace(/\s+/g, "_")}.pdf`} size={doc === "vertrag" ? "48,6 KB" : "21,3 KB"} zoom={zoom} onZoom={setZoom} />
          <div className="pdf-body ma-bv-pdf">
            <div className="pdf-pages">
              <div style={{ width: `${zoom}%` }}>
                {doc === "vertrag" ? (
                  <Arbeitsvertrag person={person} draft={draft} abteilung={abteilung} vertrag={vertrag} muster={!released} signed={showSigned} />
                ) : (
                  <Dienstzettel person={person} draft={draft} abteilung={abteilung} muster={!released} />
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/** The PDF viewer bar of the Maklervereinbarung (documents.tsx `ViewerBar`; not imported there to avoid an import cycle). */
function ViewerBar({ fileName, size, zoom, onZoom }: { fileName: string; size: string; zoom: number; onZoom: (next: number) => void }) {
  return (
    <header className="pdf-bar">
      <p className="pdf-file">
        <strong>{fileName}</strong>
        <small>PDF · {size}</small>
      </p>
      <div className="pdf-zoom">
        <button type="button" aria-label="Verkleinern" disabled={zoom <= 50} onClick={() => onZoom(Math.max(50, zoom - 10))}>
          <Icon src={a.zoomOut} size={14} />
        </button>
        <span>{zoom}%</span>
        <button type="button" aria-label="Vergrößern" disabled={zoom >= 200} onClick={() => onZoom(Math.min(200, zoom + 10))}>
          <Icon src={a.zoomIn} size={14} />
        </button>
      </div>
    </header>
  );
}
function PdfEmptyViewer() {
  return (
    <div className="pdf-frame">
      <header className="pdf-bar" />
      <div className="pdf-empty">
        <span className="pdf-empty-art">
          <Icon src={a.docList} size={34} />
        </span>
        <strong>Dokumenten vorschau</strong>
        <span>Sobald ein Dokument hochgeladen wurde, wird es hier angezeigt.</span>
      </div>
    </div>
  );
}

/** Dienstzettel nach § 2 AVRAG: the key data of the Dienstverhältnis as one page. */
function Dienstzettel({ person, draft, abteilung, muster }: { person: TeamMember; draft: Beschaeftigung; abteilung: string; muster: boolean }) {
  const rows: [string, string][] = [
    ["Arbeitgeber", draft.dienstgeber],
    ["Arbeitnehmer/in", person.name],
    ["Beginn", draft.eintritt],
    ["Befristung", draft.befristung === "Befristet" ? `bis ${draft.befristetBis}` : "Unbefristet"],
    ["Dienstort", draft.dienstort],
    ["Verwendung", `${draft.position} (${abteilung})`],
    ["Kollektivvertrag / Einstufung", `${draft.kollektivvertrag}, ${draft.verwendungsgruppe}`],
    ["Beschäftigungsausmaß", `${draft.ausmass}, ${draft.wochenstunden} h / Woche`],
    ["Entgelt", `${draft.gehalt ? euro(draft.gehalt.replace(/[^\d]/g, "")) : "…"} brutto, ${draft.sonderzahlungen}`],
    ["Urlaub", `${draft.urlaub} Arbeitstage`],
    ["Kündigung", `${draft.eintritt ? kuendigungsfrist(draft.eintritt) : "…"} zum ${draft.kuendigungstermin}`],
    ["Mitarbeitervorsorgekasse", draft.vorsorgekasse],
  ];
  return (
    <div className={muster ? "pdf-page ma-dv-page muster" : "pdf-page ma-dv-page"}>
      <header>
        <strong>{draft.dienstgeber || "Winter Versicherungsmakler Ges.m.b.H."}</strong>
        <small>Versicherungsmakler · Obere Klaus 244 · 8970 Schladming</small>
      </header>
      <h4>DIENSTZETTEL</h4>
      <p className="ma-dv-sub">nach § 2 Arbeitsvertragsrechts-Anpassungsgesetz (AVRAG)</p>
      <dl className="ma-dz-rows">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v && /\S/.test(v) ? v : "…"}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** The Arbeitsvertrag (Angestelltendienstvertrag) filled from steps 1–3; "MUSTER" until the Dokumentenfreigabe. */
function Arbeitsvertrag({ person, draft, abteilung, vertrag, muster, signed }: { person: TeamMember; draft: Beschaeftigung; abteilung: string; vertrag: Dienstvertrag; muster: boolean; signed: boolean }) {
  const s = stammOf(person);
  const b = (value: string) => <strong>{value && /\S/.test(value) && value !== ".." ? value : "…"}</strong>;
  const ort = draft.dienstort.replace(/\s*\(.*$/, "") || "Schladming";
  return (
    <div className={muster ? "pdf-page ma-dv-page muster" : "pdf-page ma-dv-page"}>
      <header>
        <strong>{draft.dienstgeber || "Winter Versicherungsmakler Ges.m.b.H."}</strong>
        <small>Versicherungsmakler · Obere Klaus 244 · 8970 Schladming</small>
      </header>
      <h4>ARBEITSVERTRAG</h4>
      <p className="ma-dv-sub">Angestelltendienstvertrag nach dem Angestelltengesetz (AngG)</p>
      <p>
        Zwischen {b(draft.dienstgeber)}, Obere Klaus 244, 8970 Schladming (im Folgenden „Arbeitgeber“) und {b(person.name)}, geboren am {b(s.geburt)}, wohnhaft in{" "}
        {b([`${s.strasse} ${s.nummer}`.trim(), `${s.plz} ${s.ort}`.trim()].filter(Boolean).join(", "))}, SV-Nr. {b(s.svNummer)} (im Folgenden „Arbeitnehmer/in“) wird folgender
        Arbeitsvertrag geschlossen:
      </p>
      <h5>§ 1 Beginn und Dauer</h5>
      <p>
        Das Arbeitsverhältnis beginnt am {b(draft.eintritt)} und wird {draft.befristung === "Befristet" ? <>befristet bis {b(draft.befristetBis)}</> : "auf unbestimmte Zeit"}{" "}
        abgeschlossen. {draft.probezeit === "1 Monat" ? "Der erste Monat gilt als Probezeit (§ 19 AngG)." : "Eine Probezeit wird nicht vereinbart."}
      </p>
      <h5>§ 2 Tätigkeit und Einstufung</h5>
      <p>
        Der/die Arbeitnehmer/in wird als {b(draft.position)} in der Abteilung {b(abteilung)} beschäftigt ({b(draft.art)}). Es gilt der {b(draft.kollektivvertrag)}; die Einstufung erfolgt
        in {b(draft.verwendungsgruppe)}.
      </p>
      <h5>§ 3 Dienstort</h5>
      <p>
        Dienstort ist {b(draft.dienstort)}. Homeoffice: {b(draft.homeoffice)}.
      </p>
      <h5>§ 4 Arbeitszeit</h5>
      <p>
        Das Beschäftigungsausmaß ist {b(draft.ausmass)} mit {b(draft.wochenstunden)} Wochenstunden ({b(draft.zeitmodell)}
        {draft.kernzeit ? <>, Kernzeit {b(draft.kernzeit)}</> : null}). Überstunden: {b(draft.ueberstunden)}.
      </p>
      <h5>§ 5 Entgelt</h5>
      <p>
        Das monatliche Bruttogehalt beträgt {b(draft.gehalt ? euro(draft.gehalt.replace(/[^\d]/g, "")) : "")}; {b(draft.sonderzahlungen)}. Mitarbeitervorsorgekasse: {b(draft.vorsorgekasse)}.
      </p>
      <h5>§ 6 Urlaub</h5>
      <p>Der jährliche Urlaubsanspruch beträgt {b(draft.urlaub)} Arbeitstage (§ 2 UrlG).</p>
      <h5>§ 7 Kündigung</h5>
      <p>
        Es gelten die Fristen des § 20 AngG: Arbeitgeber {b(draft.eintritt ? kuendigungsfrist(draft.eintritt) : "")} zum {b(draft.kuendigungstermin)}, Arbeitnehmer/in 1 Monat zum
        Monatsletzten.
      </p>
      <footer>
        <span>
          <small>Ort, Datum</small>
          {vertrag.gegengezeichnetAm ? `${ort}, ${vertrag.gegengezeichnetAm}` : "________________"}
          <i />
          <small>Arbeitgeber</small>
        </span>
        <span>
          <small>Ort, Datum</small>
          {signed && vertrag.unterschriebenAm ? `${ort}, ${vertrag.unterschriebenAm}` : "________________"}
          {signed && vertrag.signatur ? <img src={vertrag.signatur} alt="Unterschrift" /> : <i />}
          <small>Arbeitnehmer/in</small>
        </span>
      </footer>
      {signed && vertrag.signFile ? <p className="ma-dv-file">Unterschrieben hochgeladen: {vertrag.signFile}</p> : null}
    </div>
  );
}

function DienstForm({ draft, patch }: { draft: Beschaeftigung; patch: (f: Partial<Beschaeftigung>) => void }) {
  return (
    <form className="sw-form pa-card" onSubmit={(e) => e.preventDefault()}>
      <div className="page-title">
        <h1>Dienstverhältnis</h1>
        <p>Inhalt des Dienstzettels nach § 2 AVRAG.</p>
      </div>
      <Field label="Dienstgeber">
        <Select value={draft.dienstgeber} onChange={(v) => patch({ dienstgeber: v })} options={DIENSTGEBER} />
      </Field>
      <Field label="Dienstort">
        <Select value={draft.dienstort} onChange={(v) => patch({ dienstort: v })} options={DIENSTORTE} />
      </Field>
      <Field label="Beschäftigungsart">
        <Select value={draft.art} onChange={(v) => patch({ art: v })} options={BESCH_ARTEN} />
      </Field>
      <Field label="Position / Verwendung">
        <Text value={draft.position} onChange={(v) => patch({ position: v })} />
      </Field>
      <DateInput label="Eintrittsdatum" value={draft.eintritt} onChange={(v) => patch({ eintritt: v, urlaub: draft.urlaub || urlaubsanspruch(v) })} />
      <Field label="Befristung">
        <Select value={draft.befristung} onChange={(v) => patch({ befristung: v })} options={BEFRISTUNG} />
      </Field>
      {draft.befristung === "Befristet" ? <DateInput label="Befristet bis" value={draft.befristetBis} onChange={(v) => patch({ befristetBis: v })} /> : null}
      <Field label="Probezeit (§ 19 AngG, höchstens 1 Monat)">
        <Select value={draft.probezeit} onChange={(v) => patch({ probezeit: v })} options={PROBEZEIT.includes(draft.probezeit) || !draft.probezeit ? PROBEZEIT : [...PROBEZEIT, draft.probezeit]} />
      </Field>
      <Field label="Kollektivvertrag">
        <Select value={draft.kollektivvertrag} onChange={(v) => patch({ kollektivvertrag: v })} options={KOLLEKTIVVERTRAEGE} />
      </Field>
      <Field label="Einstufung">
        <Select value={draft.verwendungsgruppe} onChange={(v) => patch({ verwendungsgruppe: v })} options={VERWENDUNGSGRUPPEN} />
      </Field>
      <DateInput label="Vorrückungsstichtag (Vordienstzeiten)" value={draft.vorrueckungsstichtag} onChange={(v) => patch({ vorrueckungsstichtag: v })} />
      <Field label="Kündigungstermin">
        <Select value={draft.kuendigungstermin} onChange={(v) => patch({ kuendigungstermin: v })} options={KUENDIGUNGSTERMINE} />
      </Field>
      <p className="ma-wf-hint">
        Kündigungsfrist Dienstgeber (§ 20 AngG): <strong>{draft.eintritt ? kuendigungsfrist(draft.eintritt) : "-"}</strong>
        {draft.eintritt ? ` bei ${dienstjahre(draft.eintritt)} Dienstjahren` : ""}. Dienstnehmer: 1 Monat zum Monatsletzten.
      </p>
      <DateInput label="Dienstzettel ausgestellt am (§ 2 AVRAG)" value={draft.dienstzettel} onChange={(v) => patch({ dienstzettel: v })} />
      <Field label="Homeoffice-Vereinbarung (§ 2h AVRAG, schriftlich)">
        <Select value={draft.homeoffice} onChange={(v) => patch({ homeoffice: v })} options={HOMEOFFICE} />
      </Field>
      <DateInput label="Karenz von (MSchG / VKG, optional)" value={draft.karenzVon} onChange={(v) => patch({ karenzVon: v })} />
      <DateInput label="Karenz bis" value={draft.karenzBis} onChange={(v) => patch({ karenzBis: v })} />
    </form>
  );
}

function EntgeltForm({ draft, patch }: { draft: Beschaeftigung; patch: (f: Partial<Beschaeftigung>) => void }) {
  return (
    <form className="sw-form pa-card" onSubmit={(e) => e.preventDefault()}>
      <div className="page-title">
        <h1>Arbeitszeit & Entgelt</h1>
        <p>Ausmaß, Arbeitszeitmodell, Urlaub und Entgelt laut Kollektivvertrag.</p>
      </div>
      <Field label="Beschäftigungsausmaß">
        <Select
          value={draft.ausmass}
          onChange={(v) => patch({ ausmass: v, wochenstunden: v === "Vollzeit" || v === "Lehrling" ? "38,5" : v === "Karenz" ? "0" : v === "Geringfügig" ? "8" : "20" })}
          options={AUSMASS}
        />
      </Field>
      <Field label="Normalarbeitszeit (Stunden / Woche, KV 38,5)">
        <Text value={draft.wochenstunden} onChange={(v) => patch({ wochenstunden: v })} />
      </Field>
      <Field label="Arbeitszeitmodell">
        <Select value={draft.zeitmodell} onChange={(v) => patch({ zeitmodell: v })} options={ZEITMODELLE} />
      </Field>
      {/Kernzeit \(/.test(draft.zeitmodell) ? (
        <Field label="Kernzeit">
          <Text value={draft.kernzeit} onChange={(v) => patch({ kernzeit: v })} />
        </Field>
      ) : null}
      <Field label="Arbeitstage">
        <Text value={draft.arbeitstage} onChange={(v) => patch({ arbeitstage: v })} />
      </Field>
      <Field label="Überstunden">
        <Select value={draft.ueberstunden} onChange={(v) => patch({ ueberstunden: v })} options={UEBERSTUNDEN} />
      </Field>
      <Field label="Urlaubsanspruch (Arbeitstage / Jahr, § 2 UrlG: 25, ab 25 Dienstjahren 30)">
        <Text value={draft.urlaub} onChange={(v) => patch({ urlaub: v })} />
      </Field>
      <Field label="Bruttomonatsgehalt (€)">
        <Text value={draft.gehalt} onChange={(v) => patch({ gehalt: v })} />
      </Field>
      <Field label="KV-Mindestgehalt der Einstufung (€)">
        <Text value={draft.kvMindest} onChange={(v) => patch({ kvMindest: v })} />
      </Field>
      {draft.gehalt && draft.kvMindest && Number(draft.gehalt.replace(/\D/g, "")) < Number(draft.kvMindest.replace(/\D/g, "")) ? (
        <Notice tone="error" title="Unter dem KV-Mindestgehalt">
          Das Bruttomonatsgehalt darf das kollektivvertragliche Mindestgehalt nicht unterschreiten.
        </Notice>
      ) : null}
      <Field label="Sonderzahlungen">
        <Select value={draft.sonderzahlungen} onChange={(v) => patch({ sonderzahlungen: v })} options={SONDERZAHLUNGEN} />
      </Field>
      <Field label="Sozialversicherungsträger">
        <Text value={draft.sv} onChange={(v) => patch({ sv: v })} />
      </Field>
      <Field label="Beitragsgruppe">
        <Select value={draft.beitragsgruppe} onChange={(v) => patch({ beitragsgruppe: v })} options={BEITRAGSGRUPPEN} />
      </Field>
      <Field label="Mitarbeitervorsorgekasse (Abfertigung NEU, 1,53 %)">
        <Select value={draft.vorsorgekasse} onChange={(v) => patch({ vorsorgekasse: v })} options={VORSORGEKASSEN} />
      </Field>
      <Field label="Pendlerpauschale">
        <Select value={draft.pendler} onChange={(v) => patch({ pendler: v })} options={PENDLER} />
      </Field>
    </form>
  );
}

/** Rollen of one Zuordnung: Mitglied plus the Führung functions, each its own dropdown with ×, "+" adds the next one. */
type Rolle = "mitglied" | OrgFn;
const ROLLEN: Rolle[] = ["mitglied", ...FNS];
const rolleLabel = (r: Rolle) => (r === "mitglied" ? "Mitglied" : ROLE_LABEL[r]);
const rollenOf = (z: Zuordnung): Rolle[] => [...(z.member ? (["mitglied"] as Rolle[]) : []), ...z.fns];
const fromRollen = (list: Rolle[]): Pick<Zuordnung, "member" | "fns"> => ({ member: list.includes("mitglied"), fns: list.filter((r): r is OrgFn => r !== "mitglied") });

/** The Abteilung (or Unternehmensbereich) of a Zuordnung: one dropdown, grouped by Unternehmensbereich / Einsatzbereich. */
function GroupSelect({ groups, value, onChange }: { groups: OrgGroup[]; value: string; onChange: (id: string) => void }) {
  const label = (g: OrgGroup) => {
    const parent = g.level === 2 && g.parent ? groups.find((x) => x.id === g.parent && x.level === 2) : undefined;
    return parent ? `${parent.name} › ${g.name}` : g.name;
  };
  const h1 = groups.filter((g) => g.level === 1);
  const h2 = groups.filter((g) => g.level === 2);
  const blocks: [string, OrgGroup[]][] = [
    ["Unternehmensbereich", h1],
    ...h1.map((b): [string, OrgGroup[]] => [b.name, h2.filter((g) => directBereichOf(g) === b.id)]),
    ...[...DIENSTE, null].map((d): [string, OrgGroup[]] => [dienstLabel(d), h2.filter((g) => !directBereichOf(g) && dienstOf(g) === d)]),
  ];
  return (
    <span className="sw-select">
    <select className="text-field" value={value} aria-label="Abteilung" onChange={(event) => onChange(event.target.value)}>
      {value ? null : (
        <option value="" disabled>
          Abteilung wählen …
        </option>
      )}
      {blocks
        .filter(([, list]) => list.length)
        .map(([title, list]) => (
          <optgroup key={title} label={title}>
            {list.map((g) => (
              <option key={g.id} value={g.id}>
                {label(g)}
              </option>
            ))}
          </optgroup>
        ))}
    </select>
    <Icon src={a.selectCaret} size={16} />
    </span>
  );
}

/**
 * Saves the Zuordnungen of a person (Beschäftigung workflow and Organigramm workflow): only complete ones (Abteilung +
 * at least one Rolle) reach the Organigramm; the Abteilung of the side nav follows today's Mitgliedschaft (H2).
 */
/** Von after Bis on a card. */
const badRange = (z: Zuordnung) => Boolean(isoDate(z.von) && isoDate(z.bis) && isoDate(z.von) > isoDate(z.bis));
/**
 * What blocks saving the Zuordnungen: two Mitgliedschaften that overlap in time (Mitglied is one only ever in one
 * group, at any time) and cards whose Gültig von lies after Gültig bis.
 */
export function orgProblems(zs: Zuordnung[]) {
  const members = zs.filter((z) => z.member && z.gruppe && !badRange(z));
  const from = (z: Zuordnung) => isoDate(z.von) || "0000-00-00";
  const to = (z: Zuordnung) => isoDate(z.bis) || "9999-99-99";
  const overlap = members.some((x, i) => members.slice(i + 1).some((y) => from(x) <= to(y) && from(y) <= to(x)));
  const bad = zs.filter(badRange).map((z) => z.id);
  return { overlap, bad, blocked: overlap || bad.length > 0 };
}

export function saveOrg(person: TeamMember, zs: Zuordnung[], groups: OrgGroup[]): Zuordnung[] {
  // Never write a double Mitgliedschaft or a reversed Zeitraum into the Organigramm (the form shows why).
  if (orgProblems(zs).blocked) return zs;
  const done = zs.filter((z) => z.gruppe && (z.member || z.fns.length));
  saveZuordnungen(person.name, done);
  const home = groups.find((g) => g.id === done.find((z) => z.member && zStatus(z) === "aktiv")?.gruppe);
  if (home && ABTEILUNGEN.some((d) => d.name === home.name) && person.abteilung !== home.name) {
    for (const dept of ABTEILUNGEN) dept.people = dept.people.filter((n) => n !== person.name);
    ABTEILUNGEN.find((d) => d.name === home.name)?.people.push(person.name);
    person.abteilung = home.name;
  }
  return done;
}

export function OrgForm({ person, groups, zs, setZs, eintritt }: { person: TeamMember; groups: OrgGroup[]; zs: Zuordnung[]; setZs: (f: (list: Zuordnung[]) => Zuordnung[]) => void; eintritt: string }) {
  // New Zuordnungen stay on top (in the order added) until saved; the rest newest first.
  const [fresh, setFresh] = useState<string[]>([]);
  const update = (id: string, fields: Partial<Zuordnung>) => setZs((list) => list.map((z) => (z.id === id ? { ...z, ...fields } : z)));
  const { overlap, bad } = orgProblems(zs);
  const sorted = [...zs.filter((z) => fresh.includes(z.id)).reverse(), ...zs.filter((z) => !fresh.includes(z.id)).sort((x, y) => (isoDate(y.von) || "9").localeCompare(isoDate(x.von) || "9"))];
  const add = () => {
    const id = newId();
    const member = !zs.some((z) => z.member && zStatus(z) === "aktiv");
    setZs((list) => [...list, { id, gruppe: "", member, fns: [], von: list.length ? today() : eintritt || today(), bis: "" }]);
    setFresh((list) => [...list, id]);
  };

  return (
    <div className="sw-form pa-card ma-org">
      <div className="page-title">
        <h1>Organigramm</h1>
        <p>
          Wo {person.name} im Organigramm steht: Abteilung wählen, Rollen hinzufügen und den Zeitraum setzen. Mitglied ist man immer nur in einer Abteilung. Für einen Wechsel
          bei der bisherigen Zuordnung ein Bis-Datum setzen und eine neue ab dem Folgetag anlegen.
        </p>
      </div>
      {overlap ? (
        <Notice tone="error" title="Mitglied in zwei Gruppen gleichzeitig">
          Bitte bei einer der Mitgliedschaften ein Enddatum setzen. Erst dann kann gespeichert werden.
        </Notice>
      ) : null}
      {bad.length ? (
        <Notice tone="error" title="Gültig von liegt nach Gültig bis">
          Bitte den Zeitraum der markierten Zuordnung korrigieren. Erst dann kann gespeichert werden.
        </Notice>
      ) : null}

      {/* As in Kontakte: the list title with Hinzufügen top right; new Zuordnungen open on top. */}
      <div className="sw-toolbar">
        <p className="sw-lead">Abteilungen</p>
        <button type="button" className="btn-secondary sw-add" onClick={add}>
          <Icon src={a.plusCircle} size={18} />
          Hinzufügen
        </button>
      </div>

      <ul className="ma-org-list">
        {sorted.map((z) => {
          const g = groups.find((x) => x.id === z.gruppe);
          const status = z.gruppe ? zStatus(z) : "neu";
          const rollen = rollenOf(z);
          const setRollen = (list: Rolle[]) => update(z.id, fromRollen(list));
          return (
            <li key={z.id} className={`sw-entry ma-org-row ${status}${bad.includes(z.id) ? " error" : ""}`}>
              <button type="button" className="sw-entry-close" aria-label="Zuordnung entfernen" title="Zuordnung entfernen" onClick={() => setZs((list) => list.filter((x) => x.id !== z.id))}>
                <img src={a.iconCloseDark} alt="" width={18} height={18} />
              </button>
              <header>
                <strong>{g ? g.name : "Neue Zuordnung"}</strong>
                {status === "aktiv" ? (
                  <span className="status-pill fertig">
                    <Icon src={a.confirm} size={16} />
                    {STATUS_TEXT[status]}
                  </span>
                ) : status === "geplant" ? (
                  <span className="status-pill open">
                    <Icon src={a.onhold} size={16} />
                    {STATUS_TEXT[status]}
                  </span>
                ) : (
                  <span className="status-pill done">{status === "neu" ? "Neu" : STATUS_TEXT[status]}</span>
                )}
              </header>
              {g?.level === 3 ? null : (
                <Field label="Abteilung">
                  <GroupSelect groups={groups} value={z.gruppe} onChange={(id) => update(z.id, { gruppe: id })} />
                </Field>
              )}
              <div className="block ma-org-rollen">
                <span className="field-label">Rollen</span>
                {rollen.map((r) => (
                  <span className="ma-org-rolle" key={r}>
                    <span className="sw-select">
                      <select className="text-field" value={r} disabled={g?.level === 3} aria-label="Rolle" onChange={(e) => setRollen(rollen.map((x) => (x === r ? (e.target.value as Rolle) : x)))}>
                        {ROLLEN.filter((x) => x === r || !rollen.includes(x)).map((x) => (
                          <option key={x} value={x}>
                            {rolleLabel(x)}
                          </option>
                        ))}
                      </select>
                      <Icon src={a.selectCaret} size={16} />
                    </span>
                    {g?.level === 3 ? null : (
                      <button type="button" className="ma-org-rolle-x" aria-label={`${rolleLabel(r)} entfernen`} title="Entfernen" onClick={() => setRollen(rollen.filter((x) => x !== r))}>
                        <Icon src={a.iconCloseDark} size={14} />
                      </button>
                    )}
                  </span>
                ))}
                {g?.level !== 3 && ROLLEN.some((r) => !rollen.includes(r)) ? (
                  <button type="button" className="form-add-btn" onClick={() => setRollen([...rollen, ROLLEN.find((r) => !rollen.includes(r))!])}>
                    <Icon src={a.plusCircle} size={18} />
                    Rolle hinzufügen
                  </button>
                ) : null}
              </div>
              <DateInput label="Gültig von" value={z.von} onChange={(v) => update(z.id, { von: v })} />
              <DateInput label="Gültig bis (leer = offen)" value={z.bis} onChange={(v) => update(z.id, { bis: v })} />
              {bad.includes(z.id) ? (
                <Notice tone="error" title="Zeitraum ungültig">
                  Gültig von liegt nach Gültig bis.
                </Notice>
              ) : null}
            </li>
          );
        })}
        {!zs.length ? <li className="ma-org-empty">Noch keine Zuordnung.</li> : null}
      </ul>
    </div>
  );
}
