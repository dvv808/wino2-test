import { useContext, useEffect, useState, type ReactNode } from "react";
import * as a from "../assets/index";
import { ColumnFilter, FilterSummary, filterInputProps, matchesFilter } from "../honorar/ColumnFilter";
import { StickyScroll } from "../honorar/ui";
import { RowMenu } from "../dms/ui";
import { FilePreview } from "../person/cards";
import { Icon, Snackbar } from "../ui";
import { useWorkflow } from "../workflow";
import { ME } from "../chat/chatStore";
import { ABTEILUNGEN, TEAM, isEmployee, member, photoOf, slugOf, type TeamMember } from "./hrmTeam";
import { AbteilungScope, inAuswahl, inZeitpunkt, setSelected, useAuswahl, useAuswahlRaw } from "./mitarbeiterAuswahl";
import { gespraecheOf, gespraechPatch, onGespraecheChange, restoreGespraech, setGespraechStatus, type GStatus, type Gespraech } from "./gespraeche";

/**
 * HRM Listen → Mitarbeitergespräche (Figma Wino 17729:32697 HRM, 17729:35802 Abteilung, 17729:34374 Mitarbeiter tab,
 * 17729:36621 Mein Bereich). Flat standard table, one row per Gespräch; the Mitarbeiter column only when the list shows
 * more than one person. Abgeschlossen rows are faded. Hot cards Offen / Abgeschl. with filter bubbles.
 */

type ColKey = "person" | "datum" | "typ" | "status" | "stichworte" | "inhaber" | "bearbeitet" | "dokument";
const COLS: { key: ColKey; label: string; width: string }[] = [
  { key: "person", label: "Mitarbeiter", width: "minmax(236px, 236fr)" },
  { key: "datum", label: "Datum", width: "minmax(138px, 138fr)" },
  { key: "typ", label: "Typ", width: "minmax(154px, 154fr)" },
  { key: "status", label: "Status", width: "minmax(140px, 140fr)" },
  { key: "stichworte", label: "Stichworte", width: "minmax(286px, 286fr)" },
  { key: "inhaber", label: "Termin-Inhaber", width: "minmax(192px, 192fr)" },
  { key: "bearbeitet", label: "Letzte Bearbeitung", width: "minmax(196px, 196fr)" },
  { key: "dokument", label: "Dokument / Terminansicht", width: "minmax(176px, 176fr)" },
];

const STATUS_LABEL: Record<GStatus, string> = { offen: "Offen", abgeschlossen: "Abgeschlossen" };
const HOT: { id: GStatus; label: string; icon: string }[] = [
  { id: "offen", label: "Offen", icon: a.onhold },
  { id: "abgeschlossen", label: "Abgeschl.", icon: a.confirm },
];

const dateText = (day: string) => day.split("-").reverse().join(".");
const stampText = (at: string) => `${dateText(at.slice(0, 10))} - ${at.slice(11, 16)}`;

const text: Record<ColKey, (g: Gespraech) => string> = {
  person: (g) => `${g.person} ${member(g.person)?.role ?? ""}`,
  datum: (g) => dateText(g.datum),
  typ: (g) => g.typ,
  status: (g) => STATUS_LABEL[g.status],
  stichworte: (g) => g.stichworte.join(", "),
  inhaber: (g) => g.inhaber,
  bearbeitet: (g) => `${stampText(g.bearbeitet.at)} ${g.bearbeitet.by}`,
  dokument: (g) => g.dokument,
};

/** Stichworte in at most two lines: as many chips as fit roughly, then "+N weitere". */
function Stichworte({ words }: { words: string[] }) {
  const [all, setAll] = useState(false);
  let budget = 52;
  let shown = 0;
  for (const w of words) {
    if (!all && shown > 0 && budget - w.length < 0) break;
    budget -= w.length + 6;
    shown++;
  }
  if (all) shown = words.length;
  const rest = words.length - shown;
  return (
    <span className="mg-words">
      {words.slice(0, shown).map((w) => (
        <span key={w} className="mg-word">
          {w}
        </span>
      ))}
      {rest > 0 ? (
        <button type="button" className="mg-word more" onClick={() => setAll(true)} title={words.slice(shown).join(", ")}>
          +{rest} weitere
        </button>
      ) : null}
    </span>
  );
}

function Person({ name }: { name: string }) {
  const photo = member(name)?.photo ?? photoOf(name);
  return (
    <span className="mg-inhaber">
      {photo ? <img src={photo} alt="" /> : <span className="hrm-person-blank" />}
      {name}
    </span>
  );
}

/** `own`: Mein Bereich → the user's own Gespräche (no "Mitarbeiter öffnen"). */
export function HrmGespraeche({ own }: { own?: TeamMember } = {}) {
  const { openMitarbeiter } = useWorkflow();
  const [, setVersion] = useState(0);
  useEffect(() => onGespraecheChange(() => setVersion((v) => v + 1)), []);
  const [hot, setHot] = useState<GStatus | null>(null);
  const [filters, setFilters] = useState<Partial<Record<ColKey, string>>>({});
  const [doc, setDoc] = useState<Gespraech | null>(null);
  const [snack, setSnack] = useState<{ message: string; undo: () => void } | null>(null);
  const { selected, zeitpunkt } = useAuswahl();
  const raw = useAuswahlRaw().selected;
  const scope = useContext(AbteilungScope);
  const single = Boolean(own) || scope?.length === 1;
  const ticked = scope ? raw.filter((name) => scope.includes(name)) : raw;
  const fullDepts = ABTEILUNGEN.filter((dept) => dept.people.length > 1 && dept.people.every((name) => ticked.includes(name)));
  const selectionBubbles = single
    ? []
    : [
        ...fullDepts.map((dept) => ({ key: dept.name, label: dept.name, names: dept.people })),
        ...ticked.filter((name) => !fullDepts.some((dept) => dept.people.includes(name))).map((name) => ({ key: name, label: name, names: [name] })),
      ];

  const people = own ? [own] : TEAM.filter((m) => isEmployee(m) && inAuswahl(selected, m.name));
  // The current one of each person first (newest date first), their older ones after.
  const all = people.flatMap((m) => gespraecheOf(m).filter((g, i) => i === 0 || inZeitpunkt(zeitpunkt, g.datum)));
  all.sort((x, y) => y.datum.localeCompare(x.datum) || x.person.localeCompare(y.person));
  const cols = COLS.filter((c) => c.key !== "person" || !single);
  const rows = all.filter((g) => (!hot || g.status === hot) && cols.every((c) => !filters[c.key] || matchesFilter(filters[c.key], text[c.key](g))));
  const set = (key: ColKey) => (next: string) => setFilters((f) => ({ ...f, [key]: next }));
  const samples = (key: ColKey) => [...new Set(all.slice(0, 60).map(key === "person" ? (g: Gespraech) => g.person : text[key]))];
  const countHot = (s: GStatus) => all.filter((g) => g.status === s).length;

  const runExport = () => {
    const lines = [cols.map((c) => c.label)];
    for (const g of rows) lines.push(cols.map((c) => (c.key === "person" ? g.person : text[c.key](g))));
    const csv = lines.map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "Mitarbeitergespraeche.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const change = (g: Gespraech, status: GStatus) => {
    const before = gespraechPatch(g.id);
    setGespraechStatus(g, status, ME);
    setSnack({
      message: status === "abgeschlossen" ? "Mitarbeitergespräch wurde abgeschlossen." : "Mitarbeitergespräch wurde wieder geöffnet.",
      undo: () => restoreGespraech(g.id, before),
    });
  };

  const cell = (key: ColKey, g: Gespraech): ReactNode => {
    switch (key) {
      case "person": {
        const m = member(g.person);
        return (
          <span className="hr-person">
            <span className="hrm-person">
              {m?.photo ? <img src={m.photo} alt="" /> : <span className="hrm-person-blank" />}
              <span>
                <strong>{g.person}</strong>
                <small>{m?.role}</small>
              </span>
            </span>
            <button type="button" className="hz-open" aria-label={`${g.person} öffnen`} title="Im Mitarbeiter öffnen" onClick={() => openMitarbeiter(slugOf(g.person))}>
              <img src={a.openTab} alt="" width={15} height={15} />
            </button>
          </span>
        );
      }
      case "datum":
        return (
          <span className="mg-date" title={`${g.von} - ${g.bis}`}>
            <img src={a.calendar} alt="" width={13} height={12} />
            {dateText(g.datum)}
          </span>
        );
      case "typ":
        return <span className={`mg-typ ${g.typ === "Jahresgespräch" ? "jahr" : g.typ === "Probezeitgespräch" ? "probe" : ""}`}>{g.typ}</span>;
      case "status":
        return g.status === "offen" ? (
          <span className="wb-chip wait mg-offen">
            <img src={a.onhold} alt="" width={14} height={14} />
            Offen
          </span>
        ) : (
          <span className="mg-done">
            <img src={a.confirm} alt="" width={14} height={14} />
            Abgeschlossen
          </span>
        );
      case "stichworte":
        return <Stichworte words={g.stichworte} />;
      case "inhaber":
        return <Person name={g.inhaber} />;
      case "bearbeitet":
        return (
          <span className="mg-stamp">
            <span>{stampText(g.bearbeitet.at)}</span>
            <span>{g.bearbeitet.by}</span>
          </span>
        );
      case "dokument":
        return (
          <span className="mg-doc">
            <button type="button" className="mg-doc-link" onClick={() => setDoc(g)} title={g.dokument}>
              <img src={a.hnMenuDoc} alt="" width={11} height={14} />
              Dokument
            </button>
            <RowMenu
              label={`Aktionen für Gespräch am ${dateText(g.datum)}`}
              items={[
                { label: "Dokument ansehen", icon: a.eye, onSelect: () => setDoc(g) },
                ...(own
                  ? []
                  : [
                      g.status === "offen"
                        ? { label: "Als abgeschlossen markieren", icon: a.confirm, onSelect: () => change(g, "abgeschlossen") }
                        : { label: "Wieder öffnen", icon: a.onhold, onSelect: () => change(g, "offen") },
                      ...(single ? [] : [{ label: "Mitarbeiter öffnen", icon: a.openTab, onSelect: () => openMitarbeiter(slugOf(g.person)) }]),
                    ]),
              ]}
            />
          </span>
        );
    }
  };

  return (
    <>
      <div className="freigaben-statbar hz-statbar">
        <div className="freigaben-stats hz-stats">
          {HOT.map((h) => {
            const active = hot === h.id;
            return (
              <button type="button" key={h.id} className={`stat-card clickable wb-stat ${h.id}${active ? " active" : ""}`} aria-pressed={active} onClick={() => setHot((c) => (c === h.id ? null : h.id))}>
                <span className="stat-copy">
                  <small>{h.label}</small>
                  <strong>{String(countHot(h.id)).padStart(2, "0")}</strong>
                  <span>gesamt</span>
                </span>
                <span className="stat-icon">
                  <img src={h.icon} alt="" width={16} height={16} />
                </span>
              </button>
            );
          })}
        </div>
        <button type="button" className="hd-export" onClick={runExport}>
          <Icon src={a.download} size={18} />
          Export
        </button>
      </div>
      {hot || selectionBubbles.length ? (
        <div className="mb-ant-filterbar hz-filterbar">
          <div className="mb-ant-bubbles">
            {hot ? (
              <button type="button" className="mb-ant-bubble" onClick={() => setHot(null)}>
                {STATUS_LABEL[hot]}
                <img src={a.iconCloseDark} alt={`Filter ${STATUS_LABEL[hot]} entfernen`} width={12} height={12} />
              </button>
            ) : null}
            {selectionBubbles.map((bubble) => (
              <button type="button" key={bubble.key} className="mb-ant-bubble" onClick={() => setSelected(raw.filter((name) => !bubble.names.includes(name)))}>
                {bubble.label}
                <img src={a.iconCloseDark} alt={`Filter ${bubble.label} entfernen`} width={12} height={12} />
              </button>
            ))}
          </div>
          <button
            type="button"
            className="mb-ant-reset"
            onClick={() => {
              setHot(null);
              setFilters({});
              if (!single) setSelected(scope ? raw.filter((name) => !scope.includes(name)) : []);
            }}
          >
            <img src={a.antRefresh} alt="" width={16} height={16} />
            Alle Filter zurücksetzen
          </button>
        </div>
      ) : null}
      <FilterSummary filters={filters} shown={rows.length} total={all.length} unit="Gespräche" onReset={() => setFilters({})} />
      <div className="hz-table mg-table">
        <StickyScroll>
          <div className="hn-status-table dms-table" role="table" aria-label="Mitarbeitergespräche" style={{ ["--st-cols" as string]: cols.map((c) => c.width).join(" ") }}>
            <div className="hn-st-head" role="row">
              {cols.map((c) => (
                <div className="hn-st-th" role="columnheader" key={c.key}>
                  <span className="hn-st-label">
                    {c.label}
                    <ColumnFilter label={c.label} value={filters[c.key] ?? ""} samples={samples(c.key)} onChange={set(c.key)} />
                  </span>
                  <input className="col-input" aria-label={`${c.label} filtern`} {...filterInputProps(filters[c.key], set(c.key))} />
                </div>
              ))}
            </div>
            {rows.map((g) => (
              <div key={g.id} className={`hn-st-row mg-row${g.status === "abgeschlossen" ? " done" : ""}`} role="row">
                {cols.map((c) => (
                  <div key={c.key} className={`mg-c-${c.key}`}>
                    {cell(c.key, g)}
                  </div>
                ))}
              </div>
            ))}
            {!rows.length ? <p className="dms-empty">Keine Mitarbeitergespräche gefunden.</p> : null}
          </div>
        </StickyScroll>
      </div>
      {doc ? (
        <FilePreview value={{ kind: "file", text: doc.dokument, type: "pdf", docTyp: `${doc.typ} · ${doc.person}` }} onClose={() => setDoc(null)} />
      ) : null}
      {snack ? (
        <Snackbar
          message={snack.message}
          onUndo={() => {
            snack.undo();
            setSnack(null);
          }}
          onClose={() => setSnack(null)}
        />
      ) : null}
    </>
  );
}
