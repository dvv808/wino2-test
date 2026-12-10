import { useState, type ReactNode } from "react";
import * as a from "../assets/index";
import { ColumnFilter, FilterSummary, filterInputProps, matchesFilter } from "../honorar/ColumnFilter";
import { StickyScroll } from "../honorar/ui";
import { RowMenu } from "../dms/ui";
import { FilePreview } from "../person/cards";
import { Icon } from "../ui";
import { useWorkflow } from "../workflow";
import { member, photoOf, slugOf } from "./hrmTeam";
import { STAGE_OF, bewerbungen, type BStage, type Bewerbung } from "./bewerber";

/**
 * HRM → Module → Entwicklung → Bewerber: every Bewerber / Bewerber Potential with their application, as the
 * standard table (label, ColumnFilter, col-input per column). Hot cards Neu / Im Prozess / Vorgemerkt with filter
 * bubble, CSV export. The name and the open icon open the person's Mitarbeiter tab; Unterlagen open the preview.
 */
type ColKey = "person" | "position" | "eingang" | "quelle" | "status" | "gespraech" | "schritt" | "verfuegbar" | "gehalt" | "hr" | "unterlagen";
const COLS: { key: ColKey; label: string; width: string }[] = [
  { key: "person", label: "Bewerber", width: "minmax(250px, 250fr)" },
  { key: "position", label: "Bewerbung als", width: "minmax(250px, 250fr)" },
  { key: "eingang", label: "Eingang", width: "minmax(128px, 128fr)" },
  { key: "quelle", label: "Quelle", width: "minmax(160px, 160fr)" },
  { key: "status", label: "Status", width: "minmax(170px, 170fr)" },
  { key: "gespraech", label: "MA Gespräch", width: "minmax(190px, 190fr)" },
  { key: "schritt", label: "Nächster Schritt", width: "minmax(210px, 210fr)" },
  { key: "verfuegbar", label: "Verfügbar ab", width: "minmax(140px, 140fr)" },
  { key: "gehalt", label: "Gehaltswunsch", width: "minmax(170px, 170fr)" },
  { key: "hr", label: "HRM Zuständigkeit", width: "minmax(190px, 190fr)" },
  { key: "unterlagen", label: "Unterlagen", width: "minmax(170px, 170fr)" },
];

const HOT: { id: BStage; label: string; icon: string }[] = [
  { id: "neu", label: "Neu", icon: a.mmApplicant },
  { id: "prozess", label: "Im Prozess", icon: a.onhold },
  { id: "vorgemerkt", label: "Vorgemerkt", icon: a.confirm },
];
const STAGE_LABEL: Record<BStage, string> = { neu: "Neu", prozess: "Im Prozess", vorgemerkt: "Vorgemerkt" };

const dateText = (day: string) => (day ? day.split("-").reverse().join(".") : "-");

const text: Record<ColKey, (b: Bewerbung) => string> = {
  person: (b) => `${b.person.name} ${b.person.typ ?? ""}`,
  position: (b) => `${b.position} ${b.abteilung}`.trim() || "-",
  eingang: (b) => dateText(b.eingang),
  quelle: (b) => b.quelle,
  status: (b) => b.status,
  gespraech: (b) => (b.gespraech ? `${b.gespraech.art} ${dateText(b.gespraech.am)} ${b.gespraech.status}` : "nicht vorh."),
  schritt: (b) => `${b.schritt} ${dateText(b.schrittAm)}`,
  verfuegbar: (b) => dateText(b.verfuegbar),
  gehalt: (b) => b.gehalt || "-",
  hr: (b) => b.hr,
  unterlagen: (b) => b.unterlagen.join(", ") || "-",
};

export function HrmBewerber() {
  const { openMitarbeiter } = useWorkflow();
  const [hot, setHot] = useState<BStage | null>(null);
  const [filters, setFilters] = useState<Partial<Record<ColKey, string>>>({});
  const [doc, setDoc] = useState<{ file: string; who: string } | null>(null);
  const all = bewerbungen();
  const rows = all.filter((b) => (!hot || STAGE_OF[b.status] === hot) && COLS.every((c) => !filters[c.key] || matchesFilter(filters[c.key], text[c.key](b))));
  const set = (key: ColKey) => (next: string) => setFilters((f) => ({ ...f, [key]: next }));
  const samples = (key: ColKey) => [...new Set(all.map(key === "person" ? (b: Bewerbung) => b.person.name : text[key]))];
  const countHot = (s: BStage) => all.filter((b) => STAGE_OF[b.status] === s).length;
  const open = (b: Bewerbung) => openMitarbeiter(slugOf(b.person.name));

  const runExport = () => {
    const lines = [COLS.map((c) => c.label)];
    for (const b of rows) lines.push(COLS.map((c) => (c.key === "person" ? b.person.name : text[c.key](b))));
    const csv = lines.map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "Bewerber.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const cell = (key: ColKey, b: Bewerbung): ReactNode => {
    switch (key) {
      case "person":
        return (
          <span className="hr-person">
            <button type="button" className="hrm-person bw-name" onClick={() => open(b)} title="Im Mitarbeiter öffnen">
              <img src={a.bewerberAvatar} alt="" />
              <span>
                <strong>{b.person.name}</strong>
                <small>{b.person.typ}</small>
              </span>
            </button>
            <button type="button" className="hz-open" aria-label={`${b.person.name} öffnen`} title="Im Mitarbeiter öffnen" onClick={() => open(b)}>
              <img src={a.openTab} alt="" width={15} height={15} />
            </button>
          </span>
        );
      case "position":
        return b.position ? (
          <span className="bw-two">
            <strong>{b.position}</strong>
            <small>{b.abteilung}</small>
          </span>
        ) : (
          "-"
        );
      case "eingang":
      case "verfuegbar":
        return (
          <span className="mg-date">
            <img src={a.calendar} alt="" width={13} height={12} />
            {text[key](b)}
          </span>
        );
      case "quelle":
        return <span className="mg-word">{b.quelle}</span>;
      case "status":
        return <span className={`bw-status ${STAGE_OF[b.status]}`}>{b.status}</span>;
      case "gespraech":
        return b.gespraech ? (
          <span className="bw-two">
            <strong>
              {b.gespraech.art}
              {b.gespraech.status === "offen" ? <span className="bw-status prozess bw-g-pill">offen</span> : null}
            </strong>
            <small>
              {b.gespraech.status === "offen" ? "geplant am" : "am"} {dateText(b.gespraech.am)}
              {b.gespraech.status === "abgeschlossen" ? " · abgeschlossen" : ""}
            </small>
          </span>
        ) : (
          <span className="bw-muted">nicht vorh.</span>
        );
      case "schritt":
        return (
          <span className="bw-two">
            <strong>{b.schritt}</strong>
            <small>{b.schrittAm ? `am ${dateText(b.schrittAm)}` : "noch kein Termin"}</small>
          </span>
        );
      case "gehalt":
        return b.gehalt ? <span className="bw-gehalt">{b.gehalt}</span> : "-";
      case "hr": {
        const photo = member(b.hr)?.photo ?? photoOf(b.hr);
        return (
          <span className="mg-inhaber">
            {photo ? <img src={photo} alt="" /> : <span className="hrm-person-blank" />}
            {b.hr}
          </span>
        );
      }
      case "unterlagen":
        return (
          <span className="mg-doc">
            {b.unterlagen.length ? (
              <button type="button" className="mg-doc-link" onClick={() => setDoc({ file: b.unterlagen[0], who: b.person.name })} title={b.unterlagen.join(", ")}>
                <img src={a.hnMenuDoc} alt="" width={11} height={14} />
                {b.unterlagen.length} {b.unterlagen.length === 1 ? "Dokument" : "Dokumente"}
              </button>
            ) : (
              <span className="bw-muted">Keine</span>
            )}
            <RowMenu
              label={`Aktionen für ${b.person.name}`}
              items={[
                { label: "Bewerber öffnen", icon: a.openTab, onSelect: () => open(b) },
                ...b.unterlagen.map((file) => ({ label: `${file} ansehen`, icon: a.eye, onSelect: () => setDoc({ file, who: b.person.name }) })),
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
                  <span>Bewerber</span>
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
      {hot ? (
        <div className="mb-ant-filterbar hz-filterbar">
          <div className="mb-ant-bubbles">
            <button type="button" className="mb-ant-bubble" onClick={() => setHot(null)}>
              {STAGE_LABEL[hot]}
              <img src={a.iconCloseDark} alt={`Filter ${STAGE_LABEL[hot]} entfernen`} width={12} height={12} />
            </button>
          </div>
          <button
            type="button"
            className="mb-ant-reset"
            onClick={() => {
              setHot(null);
              setFilters({});
            }}
          >
            <img src={a.antRefresh} alt="" width={16} height={16} />
            Alle Filter zurücksetzen
          </button>
        </div>
      ) : null}
      <FilterSummary filters={filters} shown={rows.length} total={all.length} unit="Bewerber" onReset={() => setFilters({})} />
      <div className="hz-table mg-table">
        <StickyScroll>
          <div className="hn-status-table dms-table" role="table" aria-label="Bewerber" style={{ ["--st-cols" as string]: COLS.map((c) => c.width).join(" ") }}>
            <div className="hn-st-head" role="row">
              {COLS.map((c) => (
                <div className="hn-st-th" role="columnheader" key={c.key}>
                  <span className="hn-st-label">
                    {c.label}
                    <ColumnFilter label={c.label} value={filters[c.key] ?? ""} samples={samples(c.key)} onChange={set(c.key)} />
                  </span>
                  <input className="col-input" aria-label={`${c.label} filtern`} {...filterInputProps(filters[c.key], set(c.key))} />
                </div>
              ))}
            </div>
            {rows.map((b) => (
              <div key={b.person.name} className="hn-st-row mg-row" role="row">
                {COLS.map((c) => (
                  <div key={c.key} className={`mg-c-${c.key}`}>
                    {cell(c.key, b)}
                  </div>
                ))}
              </div>
            ))}
            {!rows.length ? <p className="dms-empty">Keine Bewerber gefunden.</p> : null}
          </div>
        </StickyScroll>
      </div>
      {doc ? <FilePreview value={{ kind: "file", text: doc.file, type: "pdf", docTyp: `Bewerbung · ${doc.who}` }} onClose={() => setDoc(null)} /> : null}
    </>
  );
}
