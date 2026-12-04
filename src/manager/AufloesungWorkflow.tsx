import { useState } from "react";
import * as a from "../assets/index";
import { Notice } from "../ui";
import { DataCard } from "../person/cards";
import { Area, Field, Select, Text } from "../person/forms";
import { type TeamMember } from "./hrmTeam";
import { anstellungOf } from "./MitarbeiterProfil";
import { beschaeftigungOf, dienstCard, kuendigungsfrist } from "./beschaeftigung";
import { inventarOf } from "./inventar";
import { WINO_USER } from "./kooperation";
import { isoDate } from "./organigramm";
import { AUFLOESUNG_ARTEN, URLAUB_OPTIONEN, aufloesungCard, dayAfter, aufloesungOf, blankAufloesung, saveAufloesung, type Aufloesung, type AufloesungArt } from "./aufloesung";
import { DateInput, Shell, type Step } from "./KooperationWorkflow";

const STEPS = ["aufloesung", "abwicklung", "summary"] as const;
const JA_NEIN = ["Ja", "Nein"];
const today = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
};

/**
 * Profil → Kooperation → Editieren → "Dienstverhältnis auflösen": its own dock-tab workflow (Stammdaten workflow
 * frame: business card, form left, "Aktuell in Wino" right). 1 Auflösung (Art, Datum, Ende, Grund), 2 Abwicklung
 * (Resturlaub, Inventar, Wino Zugang, ÖGK, Dienstzeugnis), 3 Zusammenfassung → "Auflösung abschließen": from the day
 * after the Ende the person is Mitarbeiter ehemalig (`aufloesung.ts`).
 */
export function AufloesungWorkflow({ person, onClose }: { person: TeamMember; onClose: () => void }) {
  const existing = aufloesungOf(person);
  const [draft, setDraft] = useState<Aufloesung>(() => existing ?? blankAufloesung());
  const [step, setStep] = useState<string>("aufloesung");
  const [saved, setSaved] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const patch = (fields: Partial<Aufloesung>) => setDraft((current) => ({ ...current, ...fields }));
  const besch = beschaeftigungOf(person, anstellungOf(person));
  const first = person.name.split(" ")[0];
  const endeIso = isoDate(draft.ende);
  const erklaertIso = isoDate(draft.erklaertAm);
  const endeBeforeErklaert = Boolean(endeIso && erklaertIso && endeIso < erklaertIso);
  const formDone = Boolean(draft.art && endeIso && !endeBeforeErklaert);
  const abwicklungDone = Boolean(draft.urlaub);
  const resturlaub = Math.max(0, person.urlaubAnspruch - person.urlaubVerbraucht);
  const items = inventarOf(person).filter((item) => item.status === "Aktiv");
  const steps: Step[] = [
    { id: "aufloesung", label: "Auflösung", icon: a.docMissing, done: formDone },
    { id: "abwicklung", label: "Abwicklung", icon: a.tickList, done: abwicklungDone },
    { id: "summary", label: "Zusammenfassung", icon: a.docList },
  ];
  const stamp = (next: Aufloesung): Aufloesung => (next.erstelltVon ? next : { ...next, erstelltVon: WINO_USER, erstelltAm: today() });
  const saveDraft = () => {
    // An abgeschlossene Auflösung stays abgeschlossen; edits are saved onto it.
    saveAufloesung(person, stamp(draft));
    setSaved("Entwurf gespeichert.");
  };
  const abschliessen = () => {
    if (!formDone) {
      setTried(true);
      setStep("aufloesung");
      return;
    }
    saveAufloesung(person, stamp({ ...draft, status: "abgeschlossen" }));
    onClose();
  };
  const next = () => {
    const at = STEPS.indexOf(step as (typeof STEPS)[number]);
    if (at === STEPS.length - 1) abschliessen();
    else setStep(STEPS[at + 1]);
  };
  const fristHint =
    draft.art === "Kündigung durch Dienstgeber"
      ? `Kündigungsfrist Dienstgeber (§ 20 AngG): ${kuendigungsfrist(besch.eintritt)}, Kündigungstermin: ${besch.kuendigungstermin || "Quartalsende"}.`
      : draft.art === "Kündigung durch Dienstnehmer"
        ? "Kündigungsfrist Dienstnehmer (§ 20 Abs. 4 AngG): 1 Monat zum Monatsletzten."
        : draft.art === "Lösung in der Probezeit"
          ? "In der Probezeit (§ 19 AngG) jederzeit ohne Frist möglich."
          : draft.art === "Entlassung" || draft.art === "Vorzeitiger Austritt"
            ? "Fristlos: das Dienstverhältnis endet mit dem Tag der Erklärung."
            : "";

  const left =
    step === "aufloesung" ? (
      <form className="sw-form pa-card" onSubmit={(event) => event.preventDefault()}>
        <h2>Auflösung</h2>
        <p className="ma-wf-hint">Wie und wann das Dienstverhältnis von {person.name} endet. Ab dem Folgetag des Endes ist {first} Mitarbeiter ehemalig.</p>
        <Field label="Art der Auflösung" required>
          <Select value={draft.art} onChange={(v) => patch({ art: v as AufloesungArt })} options={[...AUFLOESUNG_ARTEN]} />
        </Field>
        {fristHint ? <p className="ma-wf-hint">{fristHint}</p> : null}
        <DateInput label="Erklärt / vereinbart am" value={draft.erklaertAm} onChange={(v) => patch({ erklaertAm: v })} />
        <DateInput label="Ende des Dienstverhältnisses (letzter Tag) *" value={draft.ende} onChange={(v) => patch({ ende: v })} />
        {endeBeforeErklaert ? (
          <Notice tone="error" title="Ende liegt vor der Erklärung">
            Das Ende des Dienstverhältnisses kann nicht vor dem Datum der Erklärung liegen.
          </Notice>
        ) : tried && !formDone ? (
          <Notice tone="error" title="Angaben fehlen">
            Bitte Art der Auflösung und Ende des Dienstverhältnisses angeben.
          </Notice>
        ) : null}
        <Field label="Grund">
          <Text value={draft.grund} onChange={(v) => patch({ grund: v })} placeholder="z. B. Neuorientierung, Umzug …" />
        </Field>
      </form>
    ) : step === "abwicklung" ? (
      <form className="sw-form pa-card" onSubmit={(event) => event.preventDefault()}>
        <h2>Abwicklung</h2>
        <p className="ma-wf-hint">
          Resturlaub laut Zeitübersicht: <strong>{resturlaub} Tage</strong>. Aktives Inventar: <strong>{items.length}</strong>
          {items.length ? ` (${items.slice(0, 3).map((item) => item.name).join(", ")}${items.length > 3 ? " …" : ""})` : ""}.
        </p>
        <Field label="Resturlaub">
          <Select value={draft.urlaub} onChange={(v) => patch({ urlaub: v })} options={URLAUB_OPTIONEN} />
        </Field>
        <DateInput label="Inventar zurück bis (leer = Ende)" value={draft.inventarBis} onChange={(v) => patch({ inventarBis: v })} />
        <Field label="Wino Zugang ab dem Folgetag sperren">
          <Select value={draft.zugangSperren ? "Ja" : "Nein"} onChange={(v) => patch({ zugangSperren: v === "Ja" })} options={JA_NEIN} />
        </Field>
        <Field label="ÖGK Abmeldung (innerhalb von 7 Tagen)">
          <Select value={draft.oegkAbmeldung ? "Ja" : "Nein"} onChange={(v) => patch({ oegkAbmeldung: v === "Ja" })} options={JA_NEIN} />
        </Field>
        <Field label="Dienstzeugnis ausstellen (§ 39 AngG)">
          <Select value={draft.dienstzeugnis ? "Ja" : "Nein"} onChange={(v) => patch({ dienstzeugnis: v === "Ja" })} options={JA_NEIN} />
        </Field>
        <Field label="Notiz">
          <Area value={draft.notiz} onChange={(v) => patch({ notiz: v })} />
        </Field>
      </form>
    ) : (
      <div className="sw-form pa-card">
        <h2>Zusammenfassung</h2>
        {formDone ? (
          <Notice tone="pending" title={`${person.name} ist ab ${dayAfter(draft.ende)} Mitarbeiter ehemalig`}>
            Mit „Auflösung abschließen“ enden die Organigramm-Zuordnungen am {draft.ende}; danach steht {first} unter „Ehemalige Mitarbeiter“ und das Dienstverhältnis unter Abgelaufen.
          </Notice>
        ) : (
          <Notice tone="error" title="Angaben fehlen">
            Bitte im Schritt Auflösung die Art und das Ende angeben.
          </Notice>
        )}
        <DataCard card={aufloesungCard({ ...draft, status: "abgeschlossen" }, person)} full />
      </div>
    );

  return (
    <Shell
      person={person}
      steps={steps}
      step={step}
      onStep={setStep}
      left={left}
      right={
        <aside className="sw-preview">
          <header className="sw-preview-head">
            <span>
              <img src={a.suitcaseWork} alt="" width={22} height={22} />
              Dienstverhältnis
            </span>
          </header>
          <p className="sw-now">Aktuell in Wino</p>
          <div className="sw-cards">
            <DataCard card={dienstCard(besch, person)} full />
            {existing ? <DataCard card={aufloesungCard(existing, person)} full /> : null}
          </div>
        </aside>
      }
      onClose={onClose}
      onDraft={saveDraft}
      onNext={next}
      last={step === "summary"}
      saved={saved}
      actions={
        step === "summary" ? (
          <button type="button" className="btn-primary" disabled={!formDone} onClick={abschliessen}>
            Auflösung abschließen
          </button>
        ) : undefined
      }
    />
  );
}
