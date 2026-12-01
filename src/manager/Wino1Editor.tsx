import { useState } from "react";
import * as a from "../assets/index";
import { DataCard } from "../person/cards";
import { Field, Select, Text } from "../person/forms";
import { Icon } from "../ui";
import { TEAM, isEmployee } from "./hrmTeam";
import { W1_ICON, W1_TITLE, WEEKDAYS, saveWino1, wino1Card, type W1Berechtigung, type W1CardId, type W1Data, type W1Ereignis } from "./wino1";

/**
 * Editieren of a Wino 1 Beschäftigungsdaten card, on the modal template (Partner / Mitarbeiter anlegen: titlebar,
 * numbered steps, footer): 1 "<Karte> bearbeiten", 2 "Zusammenfassung" (the card as it will look), Speichern.
 */

const ARTEN = ["Aussendienst", "Innendienst", "Privatkunden-Abteilung", "Geschäftskunden-Abteilung", "Karenz", "Lehre"];
const STELLEN = ["Mitarbeiter", "Leiter", "Leiter Stv.", "Lehrling"];
const ABTEILUNGEN_W1 = ["Aussendienst", "Innendienst"];
const MODELLE = ["Fünf_Tage_Woche", "Vier_Tage_Woche", "Teilzeit", "Geringfügig"];
const RAHMEN = ["Default", "Gleitzeit", "Fixzeit"];
const DRUCK = ["Default", "Kompakt", "Detailliert"];

/** "8:30" → 8.5 */
const hours = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) + (m || 0) / 60;
};

export function Wino1Editor({ name, card, data, onClose, onSaved }: { name: string; card: W1CardId; data: W1Data; onClose: () => void; onSaved?: () => void }) {
  const [step, setStep] = useState<0 | 1>(0);
  const [draft, setDraft] = useState<W1Data>(() => structuredClone(data));
  const steps = [`${W1_TITLE[card]} bearbeiten`, "Zusammenfassung"];
  const save = () => {
    saveWino1(name, { [card]: draft[card] } as Partial<W1Data>);
    onSaved?.();
    onClose();
  };

  return (
    <div className="umw-modal pa-modal w1-modal" role="dialog" aria-label={`${W1_TITLE[card]} bearbeiten`}>
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="umw-body pa-body">
        <header className="review-titlebar">
          <span className="review-titlebar-label">Wino 1 Beschäftigungsdaten · {name}</span>
          <button type="button" className="review-titlebar-close" aria-label="Schließen" onClick={onClose}>
            <Icon src={a.iconCloseDark} size={12} />
          </button>
        </header>

        <nav className="pa-steps" aria-label="Schritte">
          {steps.map((label, i) => (
            <button type="button" key={label} className={i === step ? "pa-step active" : i < step ? "pa-step done" : "pa-step"} onClick={() => setStep(i as 0 | 1)}>
              <span className="pa-step-num">{i < step ? <img src={a.snackConfirm} alt="" width={34} height={34} /> : i + 1}</span>
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="pa-main">
          {step === 0 ? (
            <section className="pa-typ w1-form">
              <h2>
                <Icon src={W1_ICON[card]} size={22} />
                {W1_TITLE[card]}
              </h2>
              {card === "ereignisse" ? <EreignisseForm list={draft.ereignisse} onChange={(ereignisse) => setDraft({ ...draft, ereignisse })} /> : null}
              {card === "arbeitszeit" ? (
                <ArbeitszeitForm value={draft.arbeitszeit} onChange={(arbeitszeit) => setDraft({ ...draft, arbeitszeit })} />
              ) : null}
              {card === "personalnummer" ? (
                <>
                  <Field label="Nummer">
                    <Text value={draft.personalnummer.nummer} onChange={(nummer) => setDraft({ ...draft, personalnummer: { ...draft.personalnummer, nummer } })} />
                  </Field>
                  <Field label="Gültig bis">
                    <Text value={draft.personalnummer.gueltigBis} placeholder="TT.MM.JJJJ oder -" onChange={(gueltigBis) => setDraft({ ...draft, personalnummer: { ...draft.personalnummer, gueltigBis } })} />
                  </Field>
                  <Field label="Bemerkung">
                    <Text value={draft.personalnummer.bemerkung} onChange={(bemerkung) => setDraft({ ...draft, personalnummer: { ...draft.personalnummer, bemerkung } })} />
                  </Field>
                </>
              ) : null}
              {card === "berechtigungen" ? <BerechtigungenForm list={draft.berechtigungen} onChange={(berechtigungen) => setDraft({ ...draft, berechtigungen })} /> : null}
              {card === "vorgesetzter" ? (
                <Field label="Derzeitige Vorgesetzter">
                  <Select
                    value={draft.vorgesetzter}
                    options={TEAM.filter(isEmployee)
                      .map((m) => m.name)
                      .filter((n) => n !== name)
                      .sort((x, y) => x.localeCompare(y, "de"))}
                    onChange={(vorgesetzter) => setDraft({ ...draft, vorgesetzter })}
                  />
                </Field>
              ) : null}
            </section>
          ) : (
            <section className="pa-summary">
              <header>
                <h2>Zusammenfassung</h2>
                <p>So wird {W1_TITLE[card]} in den Wino 1 Beschäftigungsdaten gespeichert:</p>
              </header>
              <div className="pa-summary-cards w1-summary">
                <DataCard card={wino1Card(card, draft)} full />
              </div>
            </section>
          )}
        </div>

        <footer className="pa-foot">
          {step === 0 ? (
            <button type="button" className="btn-secondary" onClick={onClose}>
              Abbrechen
            </button>
          ) : (
            <button type="button" className="btn-secondary" onClick={() => setStep(0)}>
              Zurück
            </button>
          )}
          <span className="pa-foot-right">
            <button type="button" className="btn-primary" onClick={() => (step === 0 ? setStep(1) : save())}>
              {step === 0 ? "Weiter" : "Speichern"}
            </button>
          </span>
        </footer>
      </div>
    </div>
  );
}

function EreignisseForm({ list, onChange }: { list: W1Ereignis[]; onChange: (list: W1Ereignis[]) => void }) {
  const set = (i: number, patch: Partial<W1Ereignis>) => onChange(list.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  return (
    <div className="w1-list">
      {list.map((e, i) => (
        <fieldset className="w1-item" key={i}>
          <legend>
            Ereignis {i + 1}
            {list.length > 1 ? (
              <button type="button" className="w1-remove" onClick={() => onChange(list.filter((_, j) => j !== i))} aria-label={`Ereignis ${i + 1} entfernen`}>
                <Icon src={a.trash} size={16} />
              </button>
            ) : null}
          </legend>
          <Field label="Ereignis Art">
            <Select value={e.art} options={ARTEN.includes(e.art) ? ARTEN : [e.art, ...ARTEN]} onChange={(art) => set(i, { art })} />
          </Field>
          <div className="w1-row">
            <Field label="Ereignis von">
              <Text value={e.von} placeholder="TT.MM.JJJJ" onChange={(von) => set(i, { von })} />
            </Field>
            <Field label="Ereignis bis">
              <Text value={e.bis} placeholder="TT.MM.JJJJ oder -" onChange={(bis) => set(i, { bis })} />
            </Field>
          </div>
          <Field label="Bemerkung">
            <Text value={e.bemerkung} onChange={(bemerkung) => set(i, { bemerkung })} />
          </Field>
        </fieldset>
      ))}
      <button type="button" className="w1-add" onClick={() => onChange([{ art: "Innendienst", von: "", bis: "-", bemerkung: "-" }, ...list])}>
        <Icon src={a.plusCircle} size={18} />
        Ereignis hinzufügen
      </button>
    </div>
  );
}

function BerechtigungenForm({ list, onChange }: { list: W1Berechtigung[]; onChange: (list: W1Berechtigung[]) => void }) {
  const set = (i: number, patch: Partial<W1Berechtigung>) => onChange(list.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  return (
    <div className="w1-list">
      {list.map((b, i) => (
        <fieldset className="w1-item" key={i}>
          <legend>
            Berechtigung {i + 1}
            {list.length > 1 ? (
              <button type="button" className="w1-remove" onClick={() => onChange(list.filter((_, j) => j !== i))} aria-label={`Berechtigung ${i + 1} entfernen`}>
                <Icon src={a.trash} size={16} />
              </button>
            ) : null}
          </legend>
          <div className="w1-row">
            <Field label="Mandat">
              <Text value={b.mandat} onChange={(mandat) => set(i, { mandat })} />
            </Field>
            <Field label="Abteilung">
              <Select value={b.abteilung} options={ABTEILUNGEN_W1} onChange={(abteilung) => set(i, { abteilung })} />
            </Field>
          </div>
          <Field label="Stelle">
            <Select value={b.stelle} options={STELLEN} onChange={(stelle) => set(i, { stelle })} />
          </Field>
          <div className="w1-row">
            <Field label="Gültig von">
              <Text value={b.von} placeholder="TT.MM.JJJJ" onChange={(von) => set(i, { von })} />
            </Field>
            <Field label="Gültig bis">
              <Text value={b.bis} placeholder="TT.MM.JJJJ oder -" onChange={(bis) => set(i, { bis })} />
            </Field>
          </div>
        </fieldset>
      ))}
      <button type="button" className="w1-add" onClick={() => onChange([...list, { mandat: "Winter", abteilung: "Innendienst", stelle: "Mitarbeiter", von: "", bis: "-" }])}>
        <Icon src={a.plusCircle} size={18} />
        Berechtigung hinzufügen
      </button>
    </div>
  );
}

function ArbeitszeitForm({ value, onChange }: { value: W1Data["arbeitszeit"]; onChange: (v: W1Data["arbeitszeit"]) => void }) {
  // The week's hours follow the days (Wochenarbeitszeit and VollzeitÄquivalent are recalculated).
  const setTag = (i: number, t: string) => {
    const tage = value.tage.map((x, j) => (j === i ? t : x));
    const sum = Math.round(tage.reduce((s, x) => s + hours(x), 0) * 10) / 10;
    onChange({ ...value, tage, wochenarbeitszeit: String(sum), vza: String(Math.round((sum / 38.5) * 100) / 100) });
  };
  return (
    <>
      <Field label="Bis">
        <Text value={value.bis} placeholder="TT.MM.JJJJ oder -" onChange={(bis) => onChange({ ...value, bis })} />
      </Field>
      <div className="w1-days">
        {WEEKDAYS.map((day, i) => (
          <Field label={day} key={day}>
            <Text value={value.tage[i] ?? ""} placeholder="h:mm" onChange={(t) => setTag(i, t)} />
          </Field>
        ))}
      </div>
      <p className="w1-sum">
        Wochenarbeitszeit <strong>{value.wochenarbeitszeit} h</strong> · VollzeitÄquivalent <strong>{value.vza}</strong>
      </p>
      <div className="w1-row">
        <Field label="Urlaubsanspruch">
          <Select value={value.urlaub} options={["25", "30"]} onChange={(urlaub) => onChange({ ...value, urlaub })} />
        </Field>
        <Field label="Arbeitszeitmodell">
          <Select value={value.modell} options={MODELLE} onChange={(modell) => onChange({ ...value, modell })} />
        </Field>
      </div>
      <div className="w1-row">
        <Field label="Zeitrahmen">
          <Select value={value.zeitrahmen} options={RAHMEN} onChange={(zeitrahmen) => onChange({ ...value, zeitrahmen })} />
        </Field>
        <Field label="Zeitaufzeichnung Druck Modell">
          <Select value={value.druck} options={DRUCK} onChange={(druck) => onChange({ ...value, druck })} />
        </Field>
      </div>
    </>
  );
}
