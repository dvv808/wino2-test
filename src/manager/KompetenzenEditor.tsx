import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import * as a from "../assets/index";
import { Icon } from "../ui";
import { kompetenzKatalog, saveOwnProfile } from "./kompetenzen";

/**
 * "Über mich & Kompetenzen" (Mitarbeiter tab → Dashboard card → Kompetenzen → Bearbeiten): the "Über mich" text and
 * the Kompetenzen, picked from the bubbles of every Kompetenz in Wino or added as a new one. Saved per person
 * (`saveOwnProfile`); the Wissen Organigramm, its person overlay and the HRM person modal read the same.
 */
export function KompetenzenEditor({ name, bio, fallback, kompetenzen, onClose }: { name: string; bio: string; /** The made-up text: saved as "no own text" when left as is. */ fallback: string; kompetenzen: string[]; onClose: () => void }) {
  const [text, setText] = useState(bio);
  const [picked, setPicked] = useState<string[]>(kompetenzen);
  useEffect(() => {
    const esc = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  return createPortal(
    <div className="wmodal" role="dialog" aria-label="Über mich & Kompetenzen">
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="wmodal-body komp-editor">
        <button type="button" className="wmodal-close" aria-label="Schließen" onClick={onClose}>
          <img src={a.iconCloseDark} alt="" width={16} height={16} />
        </button>
        <h2>Über mich & Kompetenzen</h2>
        <p className="komp-editor-lead">{name}</p>
        <KompetenzenForm text={text} setText={setText} picked={picked} setPicked={setPicked} />
        <footer className="wmodal-foot centered">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              saveKompetenzen(name, text, fallback, picked);
              onClose();
            }}
          >
            Speichern
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

/** Saves "Über mich" (the made-up text counts as no own text) and the Kompetenzen of a person. */
export const saveKompetenzen = (name: string, text: string, fallback: string, picked: string[]) =>
  saveOwnProfile(name, { bio: text.trim() === fallback.trim() ? "" : text.trim(), kompetenzen: picked });

/** The fields of "Über mich & Kompetenzen": in the modal (Mein Bereich, Dashboard) and in the Organigramm workflow. */
export function KompetenzenForm({
  text,
  setText,
  picked,
  setPicked,
}: {
  text: string;
  setText: (v: string) => void;
  picked: string[];
  setPicked: (f: (list: string[]) => string[]) => void;
}) {
  const [neu, setNeu] = useState("");
  const [filter, setFilter] = useState("");
  const katalog = kompetenzKatalog();
  const f = filter.trim().toLowerCase();
  const offer = katalog.filter((k) => !picked.includes(k) && (!f || k.toLowerCase().includes(f)));
  const add = (k: string) => {
    const clean = k.trim().replace(/\s+/g, " ");
    if (!clean) return;
    const known = [...katalog, ...picked].find((x) => x.toLowerCase() === clean.toLowerCase()) ?? clean;
    setPicked((list) => (list.includes(known) ? list : [...list, known]));
    setNeu("");
  };
  const remove = (k: string) => setPicked((list) => list.filter((x) => x !== k));
  return (
    <>
        <label className="komp-editor-block">
          <span className="field-label">Über mich</span>
          <textarea className="text-field komp-editor-bio" value={text} maxLength={400} rows={4} onChange={(event) => setText(event.target.value)} placeholder="Ein paar Sätze über dich, deine Aufgaben und dein Wissen …" />
          <small className="komp-editor-count">{text.length} / 400</small>
        </label>

        <div className="komp-editor-block">
          <span className="field-label">Meine Kompetenzen ({picked.length})</span>
          <div className="komp-editor-chips picked">
            {picked.length ? (
              picked.map((k) => (
                <button type="button" key={k} className="komp-chip on" onClick={() => remove(k)} title="Entfernen">
                  {k}
                  <Icon src={a.iconClose} size={10} />
                </button>
              ))
            ) : (
              <span className="komp-editor-empty">Noch keine Kompetenzen gewählt.</span>
            )}
          </div>
        </div>

        <div className="komp-editor-block">
          <span className="field-label">Aus der Liste wählen</span>
          <input className="text-field komp-editor-filter" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Kompetenzen filtern …" aria-label="Kompetenzen filtern" />
          <div className="komp-editor-chips offer">
            {offer.map((k) => (
              <button type="button" key={k} className="komp-chip" onClick={() => add(k)}>
                + {k}
              </button>
            ))}
            {!offer.length ? <span className="komp-editor-empty">{f ? "Keine passende Kompetenz – unten neu anlegen." : "Alle Kompetenzen gewählt."}</span> : null}
          </div>
        </div>

        <form
          className="komp-editor-new"
          onSubmit={(event) => {
            event.preventDefault();
            add(neu || filter);
            setFilter("");
          }}
        >
          <input className="text-field" value={neu} onChange={(event) => setNeu(event.target.value)} placeholder="Neue Kompetenz, z. B. Cyberversicherung" aria-label="Neue Kompetenz" />
          <button type="submit" className="btn-secondary" disabled={!(neu || filter).trim()}>
            Hinzufügen
          </button>
        </form>

    </>
  );
}
