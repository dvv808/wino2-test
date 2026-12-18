import { useState } from "react";
import * as a from "../assets/index";
import { DmsTable, RowMenu, type DmsColumn } from "../dms/ui";
import { Snackbar } from "../ui";
import { initials, when, WhoDialog } from "./CommentLayer";
import { getWho, type Kommentar, linkOf, setWho, pageName, remote, removeComment, restoreComment, setStatus, useComments } from "./commentStore";

type Filter = "offen" | "erledigt" | "alle";

/** Home → Admin → Kommentare: every comment from the Kommentar-Modus (standard table), each with a deep link. */
export function KommentarListe() {
  const { comments, sync } = useComments();
  const [filter, setFilter] = useState<Filter>("offen");
  const [ask, setAsk] = useState(false);
  // Connected but no (valid) Zugangscode in this browser yet: nothing can be read until it is entered.
  const locked = remote && (!getWho()?.code || sync === "code");
  const [snack, setSnack] = useState<{ message: string; undo?: () => void } | null>(null);
  const rows = [...comments]
    .filter((c) => filter === "alle" || c.status === filter)
    .sort((x, y) => y.erstellt.localeCompare(x.erstellt));
  const count = (f: Filter) => comments.filter((c) => f === "alle" || c.status === f).length;

  const columns: DmsColumn<Kommentar>[] = [
    {
      key: "text",
      label: "Kommentar",
      width: "minmax(260px, 3fr)",
      text: (k) => `${k.text} ${k.antworten.map((r) => r.text).join(" ")}`,
      render: (k) => (
        <div className="cm-list-text">
          <p>{k.text}</p>
          {k.antworten.length ? (
            <small>
              {k.antworten.length} {k.antworten.length === 1 ? "Antwort" : "Antworten"} · zuletzt {k.antworten[k.antworten.length - 1]!.autor}
            </small>
          ) : null}
        </div>
      ),
    },
    { key: "seite", label: "Seite", width: "minmax(190px, 2fr)", text: (k) => pageName(k.seite) },
    { key: "kontext", label: "Stelle", width: "minmax(130px, 1.5fr)", text: (k) => k.kontext },
    {
      key: "autor",
      label: "Von",
      width: "minmax(150px, 1fr)",
      text: (k) => k.autor,
      render: (k) => (
        <span className="cm-list-who">
          <span className="cm-avatar">{initials(k.autor)}</span>
          {k.autor}
        </span>
      ),
    },
    { key: "datum", label: "Datum", width: "minmax(130px, 1fr)", text: (k) => when(k.erstellt) },
    {
      key: "status",
      label: "Status",
      width: "minmax(100px, 0.8fr)",
      text: (k) => (k.status === "offen" ? "Offen" : "Erledigt"),
      render: (k) => <span className={`cm-status ${k.status}`}>{k.status === "offen" ? "Offen" : "Erledigt"}</span>,
    },
    {
      key: "link",
      label: "Link",
      width: "minmax(110px, 0.8fr)",
      text: () => "Seite öffnen",
      render: (k) => (
        <a className="rn-link" href={linkOf(k)} target="_blank" rel="noreferrer">
          Seite öffnen
        </a>
      ),
    },
  ];

  return (
    <div className="content-shell rn-shell">
      <section className="cm-admin">
        <header className="rn-head">
          <h1>Kommentare</h1>
          <p>
            Alles, was im Kommentar-Modus gesetzt wurde (Taste C oder das Sprechblasen-Symbol unten links). „Seite öffnen“ führt direkt zur Stelle.
          </p>
          <p className={`cm-admin-sync ${sync}`}>
            {!remote
              ? "Noch nicht mit dem Google Sheet verbunden: Kommentare bleiben vorerst in diesem Browser."
              : sync === "verbunden"
                ? "Mit dem Google Sheet verbunden · aktualisiert sich alle 20 Sekunden."
                : sync === "laden"
                  ? getWho()?.code
                    ? "Lädt…"
                    : "Mit dem Google Sheet verbunden · noch kein Zugangscode in diesem Browser."
                  : sync === "code"
                    ? "Der Zugangscode stimmt nicht. Im Kommentar-Modus auf deinen Namen klicken, um ihn zu ändern."
                    : "Keine Verbindung zum Google Sheet."}
          </p>
        </header>
        {locked ? (
          <div className="cm-admin-lock">
            <p>Um die Kommentare zu sehen, gib einmal deinen Namen und den Zugangscode ein.</p>
            <button type="button" className="btn-primary" onClick={() => setAsk(true)}>
              Name und Zugangscode eingeben
            </button>
          </div>
        ) : null}
        <div className="cm-filter" role="tablist" aria-label="Status">
          {(["offen", "erledigt", "alle"] as Filter[]).map((f) => (
            <button key={f} type="button" role="tab" aria-selected={filter === f} className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>
              {f === "offen" ? "Offen" : f === "erledigt" ? "Erledigt" : "Alle"}
              <span>{count(f)}</span>
            </button>
          ))}
        </div>
        <div className="cm-admin-panel">
          <DmsTable
            rows={rows}
            columns={columns}
            rowKey={(k) => k.id}
            label="Kommentare"
            unit="Kommentare"
            empty={<p className="dms-empty">{comments.length ? "Keine Kommentare in dieser Ansicht." : "Noch keine Kommentare gesetzt."}</p>}
            actions={(k) => (
              <RowMenu
                label={`Kommentar von ${k.autor}`}
                items={[
                  { label: "Seite öffnen", icon: a.comment, onSelect: () => window.open(linkOf(k), "_blank", "noreferrer") },
                  k.status === "offen"
                    ? { label: "Als erledigt markieren", icon: a.checkGreen, onSelect: () => setStatus(k.id, "erledigt") }
                    : { label: "Wieder öffnen", icon: a.comment, onSelect: () => setStatus(k.id, "offen") },
                  {
                    label: "Löschen",
                    icon: a.trash,
                    onSelect: () => {
                      removeComment(k.id);
                      setSnack({ message: "Kommentar wurde gelöscht.", undo: () => restoreComment(k) });
                    },
                  },
                ]}
              />
            )}
          />
        </div>
      </section>
      {ask ? (
        <WhoDialog
          error={sync === "code" && !!getWho()?.code}
          onCancel={() => setAsk(false)}
          onSave={(w) => {
            setWho(w);
            setAsk(false);
          }}
        />
      ) : null}
      {snack ? <Snackbar message={snack.message} onUndo={snack.undo ? () => { snack.undo!(); setSnack(null); } : undefined} onClose={() => setSnack(null)} /> : null}
    </div>
  );
}
