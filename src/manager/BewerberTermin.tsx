import { useEffect, useState } from "react";
import * as a from "../assets/index";
import { DataCard } from "../person/cards";
import { Field, Select } from "../person/forms";
import { Icon, Snackbar } from "../ui";
import { member, type TeamMember } from "./hrmTeam";
import { WINO_USER } from "./kooperation";
import {
  ERGEBNISSE,
  TERMIN_WORKFLOWS,
  addTerminNote,
  bewerbungOf,
  finishTermin,
  linkTerminWorkflow,
  onTermine,
  removeTerminNote,
  reopenTermin,
  suggestTodos,
  terminById,
  terminState,
  unlinkTerminWorkflow,
  type TErgebnis,
} from "./bewerber";

const dmy = (iso: string) => iso.slice(0, 10).split("-").reverse().join(".");
const hm = (iso: string) => new Date(iso).toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" });

function Who({ name }: { name: string }) {
  const photo = member(name)?.photo;
  return (
    <span className="bt-who">
      {photo ? <img src={photo} alt="" /> : <img src={a.bewerberAvatar} alt="" />}
      {name}
    </span>
  );
}

/**
 * A Termin of a Bewerber (Gespräch, Schnuppertag) as its own dock tab in the Mitarbeiter tab, opened from
 * Workflows → Termine. Left: the Termin infos, Notizen and the linked workflows (+ Workflow hinzufügen).
 * Right: Termin abschließen: Ergebnis, Protokoll and the To-Dos it generates (they join the Bewerbungsprozess).
 */
export function BewerberTermin({ person, terminId, onClose }: { person: TeamMember; terminId: string; onClose: () => void }) {
  const [, bump] = useState(0);
  useEffect(() => onTermine(() => bump((v) => v + 1)), []);
  const found = terminById(person.name, terminId);
  const b = bewerbungOf(person.name);
  const st = terminState(terminId);
  const [wf, setWf] = useState("");
  const [ergebnis, setErgebnis] = useState<TErgebnis | "">("");
  const [protokoll, setProtokoll] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [extra, setExtra] = useState("");
  const [snack, setSnack] = useState<{ message: string; undo?: () => void } | null>(null);

  const suggestions = found ? suggestTodos(found.termin.title, ergebnis) : [];
  // A new Ergebnis picks all its suggestions again.
  useEffect(() => setPicked(suggestions), [ergebnis]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!found) return <p className="atab-empty center">Termin nicht gefunden.</p>;
  const { flow, termin } = found;
  const done = termin.state === "abgeschlossen";
  const flowTitle = b?.position ? `${flow.title}: ${b.position}` : flow.title;

  const infoCard = {
    id: "info",
    icon: a.calendar,
    title: "Termininfos",
    blocks: [
      {
        kind: "rows" as const,
        rows: [
          { label: "Termin", value: termin.title },
          { label: "Datum", value: dmy(termin.am) },
          { label: "Uhrzeit", value: `${termin.zeit} Uhr` },
          { label: "Ort", value: termin.ort },
          { label: "Status", value: done ? "Abgeschlossen" : "Geplant" },
        ],
      },
      { kind: "person" as const, caption: "Bewerber", tag: person.typ ?? "Bewerber", name: person.name, sub: b?.position ? `Bewerbung als ${b.position}` : "Bewerber", static: true },
      { kind: "person" as const, caption: "Leitung", tag: "Mitarbeiter", name: termin.mit, sub: member(termin.mit)?.role ?? "", photo: member(termin.mit)?.photo, static: true },
      ...(b ? [{ kind: "rows" as const, caption: "Bewerbung", rows: [{ label: "Abteilung", value: b.abteilung || "-" }, { label: "HRM Zuständigkeit", value: b.hr }] }] : []),
    ],
  };

  const addWf = () => {
    if (!wf) return;
    linkTerminWorkflow(terminId, wf);
    const added = wf;
    setWf("");
    setSnack({ message: `Workflow „${added}“ wurde verknüpft.`, undo: () => unlinkTerminWorkflow(terminId, added) });
  };
  const finish = () => {
    if (!ergebnis) return;
    const todos = [...picked];
    finishTermin(terminId, flow.id, { at: new Date().toISOString(), by: WINO_USER, ergebnis, protokoll: protokoll.trim(), todos });
    setSnack({
      message: `Termin abgeschlossen. ${todos.length} ${todos.length === 1 ? "To-Do wurde" : "To-Dos wurden"} erstellt.`,
      undo: () => reopenTermin(terminId, flow.id),
    });
  };

  return (
    <div className="content-shell bt-page">
      <header className="bt-head">
        <span className="bt-head-icon">
          <Icon src={a.calendar} size={26} />
        </span>
        <span className="bt-head-copy">
          <small>Termin · {flowTitle}</small>
          <strong>
            {termin.title} mit {person.name}
          </strong>
          <span>
            {dmy(termin.am)}, {termin.zeit} Uhr · {termin.ort}
          </span>
        </span>
        <span className={`bt-state${done ? " done" : ""}`}>{done ? "Abgeschlossen" : "Geplant"}</span>
      </header>

      <div className="bt-grid">
        <div className="bt-col">
          <DataCard card={infoCard} />

          <TerminNotes terminId={terminId} onSnack={setSnack} />

          <section className="bt-card">
            <h3>
              <Icon src={a.moduleWorkflow} size={22} />
              Workflows
              <span className="bt-count">{st.workflows.length + 1}</span>
            </h3>
            <ul className="bt-wfs">
              <li>
                <Icon src={a.moduleWorkflow} size={18} />
                <span>
                  <strong>{flowTitle}</strong>
                  <small>{flow.step}</small>
                </span>
                <span className="bt-tag">Hauptworkflow</span>
              </li>
              {st.workflows.map((w) => (
                <li key={w}>
                  <Icon src={a.moduleWorkflow} size={18} />
                  <span>
                    <strong>{w}</strong>
                    <small>Verknüpft mit diesem Termin</small>
                  </span>
                  <button type="button" className="bt-x" aria-label={`${w} entfernen`} onClick={() => unlinkTerminWorkflow(terminId, w)}>
                    <img src={a.iconCloseDark} alt="" width={12} height={12} />
                  </button>
                </li>
              ))}
            </ul>
            <div className="bt-add">
              <Select value={wf} onChange={setWf} options={TERMIN_WORKFLOWS.filter((w) => !st.workflows.includes(w))} placeholder="Workflow auswählen" />
              <button type="button" className="form-add-btn" disabled={!wf} onClick={addWf}>
                <img src={a.plusCircle} alt="" width={18} height={18} />
                Workflow hinzufügen
              </button>
            </div>
          </section>
        </div>

        <div className="bt-col">
          <section className="bt-card bt-finish">
            <h3>
              <Icon src={a.confirm} size={22} />
              Termin abschließen
            </h3>
            {done ? (
              <>
                <dl className="bt-done">
                  <dt>Abgeschlossen</dt>
                  <dd>{st.done ? `${dmy(st.done.at)}, ${hm(st.done.at)} · ${st.done.by}` : dmy(termin.am)}</dd>
                  <dt>Ergebnis</dt>
                  <dd>{st.done?.ergebnis ?? "Siehe Gesprächsprotokoll"}</dd>
                  {st.done?.protokoll ? (
                    <>
                      <dt>Protokoll</dt>
                      <dd>{st.done.protokoll}</dd>
                    </>
                  ) : null}
                  {st.done?.todos.length ? (
                    <>
                      <dt>Erstellte To-Dos</dt>
                      <dd>
                        <ul className="bt-todo-list">
                          {st.done.todos.map((t) => (
                            <li key={t}>
                              <Icon src={a.tickList} size={16} />
                              {t}
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </>
                  ) : null}
                </dl>
                {st.done ? (
                  <button type="button" className="btn-secondary" onClick={() => reopenTermin(terminId, flow.id)}>
                    Termin wieder öffnen
                  </button>
                ) : null}
              </>
            ) : (
              <>
                <Field label="Ergebnis" required>
                  <Select value={ergebnis} onChange={(v) => setErgebnis(v as TErgebnis | "")} options={ERGEBNISSE} placeholder="Ergebnis wählen" />
                </Field>
                <Field label="Protokoll">
                  <textarea className="text-field bt-textarea" placeholder="Wie ist der Termin gelaufen?" value={protokoll} onChange={(e) => setProtokoll(e.target.value)} />
                </Field>
                <div className="bt-todos">
                  <span className="field-label">To-Dos erstellen</span>
                  {ergebnis ? null : <p className="bt-muted">Wähle ein Ergebnis, dann schlägt Wino die nächsten To-Dos vor.</p>}
                  {[...new Set([...suggestions, ...picked])].map((t) => (
                    <label key={t} className="bt-check">
                      <input type="checkbox" checked={picked.includes(t)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, t] : p.filter((x) => x !== t)))} />
                      <span>{t}</span>
                    </label>
                  ))}
                  <div className="bt-add">
                    <input
                      className="text-field"
                      placeholder="Weiteres To-Do …"
                      value={extra}
                      onChange={(e) => setExtra(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && extra.trim()) {
                          setPicked((p) => [...p, extra.trim()]);
                          setExtra("");
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="form-add-btn"
                      disabled={!extra.trim()}
                      onClick={() => {
                        setPicked((p) => [...p, extra.trim()]);
                        setExtra("");
                      }}
                    >
                      <img src={a.plusCircle} alt="" width={18} height={18} />
                      To-Do hinzufügen
                    </button>
                  </div>
                </div>
                <p className="bt-muted">Die To-Dos landen im {flow.title} und sind in 3 Tagen fällig.</p>
              </>
            )}
          </section>
        </div>
      </div>

      <footer className="bt-footer">
        <button type="button" className="btn-secondary" onClick={onClose}>
          Schließen
        </button>
        {done ? null : (
          <button type="button" className="btn-primary" disabled={!ergebnis} onClick={finish}>
            <Icon src={a.confirm} size={20} />
            Termin abschließen
          </button>
        )}
      </footer>
      {snack ? <Snackbar message={snack.message} onUndo={snack.undo} onClose={() => setSnack(null)} /> : null}
    </div>
  );
}

/** Notizen of a Termin: write one, list with author and time, delete with Rückgängig (Workflow pane and Notizen page). */
export function TerminNotes({ terminId, onSnack, page = false }: { terminId: string; onSnack: (s: { message: string; undo?: () => void }) => void; page?: boolean }) {
  const [, bump] = useState(0);
  useEffect(() => onTermine(() => bump((v) => v + 1)), []);
  const st = terminState(terminId);
  const [note, setNote] = useState("");
  const setSnack = onSnack;
  const addNote = () => {
    if (!note.trim()) return;
    addTerminNote(terminId, note.trim(), WINO_USER);
    setNote("");
    setSnack({ message: "Notiz wurde hinzugefügt." });
  };
  return (
    <section className={page ? "bt-card bt-notes-page" : "bt-card"}>
      <h3>
        <Icon src={a.navNotes} size={22} />
        Notizen
        <span className="bt-count">{st.notes.length}</span>
      </h3>
      <textarea className="text-field bt-textarea" placeholder="Notiz zum Termin …" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="bt-row-end">
        <button type="button" className="btn-secondary" disabled={!note.trim()} onClick={addNote}>
          Notiz hinzufügen
        </button>
      </div>
      {st.notes.length ? (
        <ul className="bt-notes">
          {st.notes.map((n) => (
            <li key={n.id}>
              <p>{n.text}</p>
              <span className="bt-note-meta">
                <Who name={n.by} />
                {dmy(n.at)}, {hm(n.at)}
                <button
                  type="button"
                  className="bt-x"
                  aria-label="Notiz löschen"
                  onClick={() => {
                    const kept = n;
                    removeTerminNote(terminId, n.id);
                    setSnack({ message: "Notiz wurde gelöscht.", undo: () => addTerminNote(terminId, kept.text, kept.by) });
                  }}
                >
                  <img src={a.iconCloseDark} alt="" width={12} height={12} />
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="bt-muted">Noch keine Notizen zu diesem Termin.</p>
      )}
    </section>
  );
}

/** Termin tab → Notizen: the Termin's notes as a page, plus the Protokoll once the Termin is abgeschlossen. */
export function TerminNotizenPage({ person, terminId }: { person: TeamMember; terminId: string }) {
  const [, bump] = useState(0);
  useEffect(() => onTermine(() => bump((v) => v + 1)), []);
  const [snack, setSnack] = useState<{ message: string; undo?: () => void } | null>(null);
  const found = terminById(person.name, terminId);
  const done = terminState(terminId).done;
  return (
    <div className="content-shell bt-page">
      <header className="bt-head">
        <span className="bt-head-icon">
          <Icon src={a.navNotes} size={26} />
        </span>
        <span className="bt-head-copy">
          <small>Notizen zum Termin</small>
          <strong>
            {found?.termin.title ?? "Termin"} mit {person.name}
          </strong>
          {found ? (
            <span>
              {dmy(found.termin.am)}, {found.termin.zeit} Uhr · {found.termin.ort}
            </span>
          ) : null}
        </span>
      </header>
      <div className="bt-grid">
        <div className="bt-col">
          <TerminNotes terminId={terminId} onSnack={setSnack} page />
        </div>
        <div className="bt-col">
          <section className="bt-card">
            <h3>
              <Icon src={a.docList} size={22} />
              Gesprächsprotokoll
            </h3>
            {done?.protokoll ? (
              <>
                <p className="bt-protokoll">{done.protokoll}</p>
                <span className="bt-note-meta">
                  <Who name={done.by} />
                  {dmy(done.at)}, {hm(done.at)} · {done.ergebnis}
                </span>
              </>
            ) : (
              <p className="bt-muted">Das Protokoll wird beim Abschließen des Termins geschrieben (Workflow → Termin abschließen).</p>
            )}
          </section>
        </div>
      </div>
      {snack ? <Snackbar message={snack.message} onUndo={snack.undo} onClose={() => setSnack(null)} /> : null}
    </div>
  );
}
