import { Fragment, useRef, useState, type ReactElement } from "react";
import * as a from "../assets/index";
import { Field, Select, Text } from "../person/forms";
import { Icon, Snackbar } from "../ui";
import { emptyFrage, newId, type WbFrage, type WbLernerfolg } from "./wbStore";

/**
 * Lernerfolgskontrolle (Figma Wino 18526:291533 "+ Lernerfolgskontrolle"): only when step 1 is Intern with the
 * Lernerfolgskontrolle toggle on, an extra wizard step after Allgemein. Freischaltung (Datum, Uhrzeit): the Teilnehmer see
 * it only from then on, and the editor is locked from then on. Fragen-Editor: Frage, Antwortmöglichkeiten with
 * "Richtige Antwort", "Weitere Antwort hinzufügen", "Frage hinzufügen" after every box (questions can go in between),
 * × removes an answer or a question with a snackbar + Rückgängig.
 */

const TIMES = Array.from({ length: 53 }, (_, i) => {
  const min = 7 * 60 + i * 15;
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
});

type Undo = { message: string; undo: () => void } | null;

export function LernerfolgStep({
  lk,
  onChange,
  DateRow,
  errors,
}: {
  lk: WbLernerfolg;
  onChange: (lk: WbLernerfolg) => void;
  DateRow: (p: { prefix: string; value: string; onChange: (iso: string) => void }) => ReactElement;
  errors: string[];
}) {
  const [snack, setSnack] = useState<Undo>(null);
  // Undo needs the state from before the removal, not the one of a later render.
  const latest = useRef(lk);
  latest.current = lk;
  const setFragen = (fragen: WbFrage[]) => onChange({ ...latest.current, fragen });
  const patchFrage = (id: string, f: Partial<WbFrage>) => setFragen(latest.current.fragen.map((x) => (x.id === id ? { ...x, ...f } : x)));
  const insertAfter = (index: number) => {
    const next = [...latest.current.fragen];
    next.splice(index + 1, 0, emptyFrage());
    setFragen(next);
  };
  const removeFrage = (id: string) => {
    const before = latest.current.fragen;
    setFragen(before.filter((x) => x.id !== id));
    setSnack({ message: "Frage wurde gelöscht.", undo: () => setFragen(before) });
  };
  const removeAntwort = (f: WbFrage, id: string) => {
    const before = latest.current.fragen;
    patchFrage(f.id, { antworten: f.antworten.filter((x) => x.id !== id) });
    setSnack({ message: "Antwort wurde gelöscht.", undo: () => setFragen(before) });
  };
  const has = (key: string) => errors.some((e) => e.includes(key));

  return (
    <div className="wbw-lk">
      <section className="wbw-lk-box wbw-lk-when">
        <h3>Wann sollte die Lernerfolgskontrolle freigeschaltet werden?</h3>
        <p>
          Stelle sicher, dass die Lernerfolgskontrolle erst am Ende der Weiterbildung für die Teilnehmer zugänglich ist - nicht vorher. So wird sichergestellt, dass Mitarbeiter keinen vorzeitigen Einblick erhalten. Ab dem Stichtag & Uhrzeit ist der Editor auch nicht mehr veränderbar.
        </p>
        <div className="wbw-lk-when-fields">
          <div className="block">
            <span className="field-label">
              Datum<span className="field-required"> *</span>
            </span>
            <DateRow prefix="Von" value={lk.ab} onChange={(ab) => onChange({ ...latest.current, ab })} />
            {has("Datum") ? <small className="wbw-err">Bitte das Datum der Freischaltung eingeben.</small> : null}
          </div>
          <div className="block">
            <span className="field-label">
              Uhrzeit<span className="field-required"> *</span>
            </span>
            <span className="wbw-lk-time">
              <small>Ab</small>
              <Select value={lk.uhrzeit} options={TIMES} placeholder="Uhrzeit wählen" onChange={(uhrzeit) => onChange({ ...latest.current, uhrzeit })} />
            </span>
            {has("Uhrzeit") ? <small className="wbw-err">Bitte die Uhrzeit wählen.</small> : null}
          </div>
        </div>
      </section>

      <h3 className="wbw-lk-title">
        <span>
          <Icon src={a.wbFragen} size={22} />
        </span>
        Fragen-Editor zur Lernerfolgskontrolle
      </h3>
      {has("Frage") || has("richtige") ? <small className="wbw-err wbw-lk-err">Bitte mindestens eine Frage mit einer richtigen Antwort anlegen.</small> : null}

      {lk.fragen.map((f, i) => (
        <Fragment key={f.id}>
          <section className="wbw-lk-box wbw-lk-frage">
            {lk.fragen.length > 1 ? (
              <button type="button" className="wbw-lk-x wbw-lk-remove" aria-label={`Frage ${i + 1} löschen`} onClick={() => removeFrage(f.id)}>
                <img src={a.iconCloseDark} alt="" width={10} height={10} />
              </button>
            ) : null}
            <Field label="Frage">
              <Text value={f.frage} onChange={(frage) => patchFrage(f.id, { frage })} placeholder="Fragetext eingeben" />
            </Field>
            <span className="field-label">Antwortmöglichkeiten</span>
            {f.antworten.map((x, j) => (
              <div className="wbw-lk-answer" key={x.id}>
                <Text value={x.text} placeholder={`Antwort ${j + 1}`} onChange={(text) => patchFrage(f.id, { antworten: f.antworten.map((y) => (y.id === x.id ? { ...y, text } : y)) })} />
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={x.richtig}
                  className={`wbw-lk-right${x.richtig ? " on" : ""}`}
                  onClick={() => patchFrage(f.id, { antworten: f.antworten.map((y) => (y.id === x.id ? { ...y, richtig: !y.richtig } : y)) })}
                >
                  <span className={`wbw-check${x.richtig ? " on" : ""}`}>{x.richtig ? <img src={a.tick} alt="" width={14} height={14} /> : null}</span>
                  Richtige Antwort
                </button>
                <button type="button" className="wbw-lk-x" aria-label={`Antwort ${j + 1} löschen`} disabled={f.antworten.length <= 1} onClick={() => removeAntwort(f, x.id)}>
                  <img src={a.iconCloseDark} alt="" width={10} height={10} />
                </button>
              </div>
            ))}
            <button type="button" className="form-add-btn" onClick={() => patchFrage(f.id, { antworten: [...f.antworten, { id: newId("a"), text: "", richtig: false }] })}>
              <img src={a.plusCircle} alt="" width={18} height={18} />
              Weitere Antwort hinzufügen
            </button>
          </section>
          <button type="button" className="form-add-btn wbw-lk-add" onClick={() => insertAfter(i)}>
            <img src={a.plusCircle} alt="" width={18} height={18} />
            Frage hinzufügen
          </button>
        </Fragment>
      ))}
      {snack ? (
        <Snackbar
          message={snack.message}
          tone="error"
          onUndo={() => {
            snack.undo();
            setSnack(null);
          }}
          onClose={() => setSnack(null)}
        />
      ) : null}
    </div>
  );
}

/** Detail tab "Lernerfolgskontrolle": Freischaltung and the questions, read only (Editieren → wizard step). */
export function LernerfolgView({ lk, onEdit }: { lk: WbLernerfolg | undefined; onEdit: () => void }) {
  if (!lk || !lk.fragen.length)
    return (
      <div className="wbw-lk wbw-lk-view">
        <p className="wbw-hint">Für diese Weiterbildung wird die Standard-Lernerfolgskontrolle verwendet.</p>
        <button type="button" className="btn-secondary" onClick={onEdit}>
          Fragen bearbeiten
        </button>
      </div>
    );
  const dmy = (iso: string) => iso.split("-").reverse().join(".");
  const locked = new Date(`${lk.ab}T${lk.uhrzeit || "00:00"}`) <= new Date();
  return (
    <div className="wbw-lk wbw-lk-view">
      <section className="wbw-lk-box wbw-lk-when">
        <h3>Freischaltung</h3>
        <p>
          Ab {dmy(lk.ab)}, {lk.uhrzeit} Uhr für die Teilnehmer sichtbar.{locked ? " Der Fragen-Editor ist seitdem gesperrt." : ""}
        </p>
        {locked ? null : (
          <button type="button" className="btn-secondary" onClick={onEdit}>
            Fragen bearbeiten
          </button>
        )}
      </section>
      {lk.fragen.map((f, i) => (
        <section className="wbw-lk-box wbw-lk-frage" key={f.id}>
          <small className="wbc-cap">Frage {i + 1}</small>
          <strong className="wbw-lk-q">{f.frage}</strong>
          <ul className="wbw-lk-list">
            {f.antworten.map((x) => (
              <li key={x.id} className={x.richtig ? "right" : ""}>
                {x.richtig ? <img src={a.tick} alt="Richtig" width={14} height={14} /> : <span />}
                {x.text}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
