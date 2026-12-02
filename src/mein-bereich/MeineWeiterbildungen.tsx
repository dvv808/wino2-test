import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import * as a from "../assets/index";
import { ColumnFilter, FilterSummary, filterInputProps, matchesFilter } from "../honorar/ColumnFilter";
import { StickyScroll } from "../honorar/ui";
import { RowMenu } from "../dms/ui";
import { Icon, Snackbar } from "../ui";
import { member, type TeamMember } from "../manager/hrmTeam";
import { InfoTip } from "../manager/HrmZeit";
import { PruefenModal } from "../manager/HrmWeiterbildung";
import {
  MA_STATUS_LABEL,
  abmelden,
  dropNotice,
  einreichen,
  hasIdd,
  hoursText,
  maStatus,
  missing,
  offeneAngebote,
  onWeiterbildungChange,
  patchOf,
  restorePatch,
  speichernEinreichung,
  weiterbildungenOf,
  type MaStatus,
  type Weiterbildung,
} from "../manager/weiterbildung";
import { AngebotDetails, WbAnlegenModal } from "../home/calendar/WeiterbildungCal";
import { openWbTermin } from "./wbTermin";
import { IddCard, ohneHours } from "../manager/IddCard";

export { ohneHours };

/**
 * Mein Bereich → Module → Weiterbildung (Figma Wino 18526:295214, "Mein Bereich: Weiterbildungen"): the user's own
 * Weiterbildungen of a year. Employee wording: Ausstehend (Einreichen / Lernerfolgskontrolle), In Prüfung, Abgeschlossen.
 * IDD Stunden Gesamt (Modul 1 of 5 h, Modul 2 of 10 h = the 15 h a year), Einreichen overlay, Kalendereinträge,
 * Terminansicht, Abmelden, Weiterbildung anmelden.
 */

type ColKey = "titel" | "status" | "kommentar" | "idd" | "idd1" | "idd2" | "ohne" | "zert" | "datum" | "termine" | "ort" | "reise";
const COLS: { key: ColKey; label: string; width: string; info?: string; fold?: boolean }[] = [
  { key: "titel", label: "Titel", width: "minmax(240px, 240fr)" },
  { key: "status", label: "Status", width: "minmax(140px, 140fr)" },
  { key: "kommentar", label: "Status Kommentar", width: "minmax(150px, 150fr)" },
  { key: "idd", label: "IDD Gesamt", width: "minmax(124px, 124fr)" },
  { key: "idd1", label: "IDD Modul 1", width: "minmax(112px, 112fr)", info: "IDD Modul 1: Rechtskompetenz und Berufsrecht (Rahmenbedingungen, Standesregeln, Verbraucherschutz, DSGVO, Compliance).", fold: true },
  { key: "idd2", label: "IDD Modul 2", width: "minmax(112px, 112fr)", info: "IDD Modul 2: Fach- und Spartenkompetenz (Produkte, Sparten, Schaden, Vorsorge).", fold: true },
  { key: "ohne", label: "Bildung ohne IDD", width: "minmax(132px, 132fr)", info: "Bildung ohne IDD: interne Schulungen, teils mit Lernerfolgskontrolle in Wino. Zählt nicht zu den 15 IDD Stunden.", fold: true },
  { key: "zert", label: "Zertifikat oder Lernerfolg", width: "minmax(132px, 132fr)" },
  { key: "datum", label: "Datum", width: "minmax(176px, 176fr)" },
  { key: "termine", label: "Kalendereintrag & Terminansicht", width: "minmax(150px, 150fr)" },
  { key: "ort", label: "Ort & Art", width: "minmax(150px, 150fr)" },
  { key: "reise", label: "Reise", width: "minmax(120px, 120fr)" },
];

const HOT: { id: MaStatus; label: string; icon: string }[] = [
  { id: "pruefung", label: "In Prüfung", icon: a.plausiCheck },
  { id: "ausstehend", label: "Ausstehend", icon: a.onhold },
  { id: "abgeschlossen", label: "Abgeschl.", icon: a.confirm },
];

const dmy = (day: string) => day.split("-").reverse().join(".");
export const dateRange = (w: Weiterbildung) => (w.bisDay && w.bisDay !== w.day ? `${dmy(w.day)} - ${dmy(w.bisDay)}` : dmy(w.day));
const comment = (w: Weiterbildung) => (w.abgelehnt ? { text: w.abgelehnt.text, by: w.abgelehnt.by } : w.genehmigt?.text ? { text: w.genehmigt.text, by: w.genehmigt.by } : null);

const text: Record<ColKey, (w: Weiterbildung) => string> = {
  titel: (w) => w.titel,
  status: (w) => `${MA_STATUS_LABEL[maStatus(w)]}${w.abgelehnt ? " abgelehnt" : ""}`,
  kommentar: (w) => comment(w)?.text ?? "",
  idd: (w) => (hasIdd(w) && w.status !== "angemeldet" ? `${(w.idd1 ?? 0) + (w.idd2 ?? 0)} Stunden` : ""),
  idd1: (w) => (w.idd1 && w.status !== "angemeldet" ? `${w.idd1} Stunden` : ""),
  idd2: (w) => (w.idd2 && w.status !== "angemeldet" ? `${w.idd2} Stunden` : ""),
  ohne: (w) => (hasIdd(w) ? "" : w.status === "lernerfolg" ? "Lernerfolgskontrolle ausstehend" : w.status === "abgeschlossen" ? `${ohneHours(w)} Stunden` : ""),
  zert: (w) => (w.zertifikate.length ? `${w.zertifikate.length} Zertifikate` : w.lernerfolg ? "Lernerfolgskontrolle" : ""),
  datum: (w) => dateRange(w),
  termine: (w) => `${w.termine.length} Einträge`,
  ort: (w) => `${w.ort} ${w.art}`,
  reise: (w) => (w.reisen ? `${w.reisen} Reisen` : ""),
};

const Fehlt = () => (
  <span className="wb-fehlt">
    <img src={a.warningCircle} alt="" width={14} height={14} />
    Fehlt
  </span>
);

function MaStatusCell({ w, onEinreichen, onLernerfolg }: { w: Weiterbildung; onEinreichen: () => void; onLernerfolg: () => void }) {
  const s = maStatus(w);
  if (s === "abgeschlossen")
    return (
      <span className="wb-chip done">
        <img src={a.confirm} alt="" width={14} height={14} />
        Abgeschlossen
      </span>
    );
  if (s === "pruefung")
    return (
      <span className="wbm-plain">
        <Icon src={a.plausiCheck} size={16} />
        In Prüfung
      </span>
    );
  return (
    <span className="wb-status-stack">
      <span className="wb-chip wait">
        <img src={a.onhold} alt="" width={14} height={14} />
        Ausstehend
      </span>
      {w.status === "lernerfolg" ? (
        <button type="button" className="wb-pruefen" onClick={onLernerfolg}>
          Lernerfolgskontrolle
        </button>
      ) : hasIdd(w) ? (
        <button type="button" className="wb-pruefen" onClick={onEinreichen}>
          Einreichen
        </button>
      ) : null}
    </span>
  );
}

/** "Weiterbildung: Kalendereinträge": every Termin of the course, each opens its Terminansicht. */
export function KalendereintraegeModal({ w, onClose, onOpen }: { w: Weiterbildung; onClose: () => void; onOpen: (terminId: string) => void }) {
  const m = member(w.person);
  return createPortal(
    <div className="umw-modal wb-entries" role="dialog" aria-label="Weiterbildung: Kalendereinträge">
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="umw-body wb-entries-body">
        <header className="review-titlebar">
          <span className="review-titlebar-label">
            <Icon src={a.calendar} size={16} />
            Weiterbildung: Kalendereinträge
          </span>
          <button type="button" className="review-titlebar-close" aria-label="Schließen" onClick={onClose}>
            <Icon src={a.iconCloseDark} size={12} />
          </button>
        </header>
        <div className="wb-review-content">
          <div className="wb-person-box">
            <div className="wb-pb-head">
              <span className="hrm-person">
                {m?.photo ? <img src={m.photo} alt="" /> : <span className="hrm-person-blank" />}
                <span>
                  <strong>{w.person}</strong>
                  <small>{m?.role}</small>
                </span>
              </span>
            </div>
            <small className="wb-pb-label">Weiterbildung</small>
            <u className="wb-pb-title">{w.titel}</u>
          </div>
          <section className="wb-review-sec">
            <h3>Kalendereinträge ({w.termine.length})</h3>
            <div className="wb-entry-list">
              {w.termine.map((t) => (
                <div key={t.id} className="wb-entry">
                  <img src={a.calendar} alt="" width={16} height={16} />
                  <span>
                    <strong>{dmy(t.day)}</strong>
                    <small>
                      {t.ganztags ? "Ganztags" : `${t.von} - ${t.bis}`} · {t.ort}
                    </small>
                  </span>
                  <button type="button" className="wb-link" onClick={() => onOpen(t.id)}>
                    Anzeigen
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
        <footer className="wb-review-foot">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Schließen
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

/** The Einreichen overlay with its snackbars ("Änderungen wurden erfolgreich gespeichert." / "… erfolgreich eingereicht."). */
export function useEinreichen() {
  const [target, setTarget] = useState<Weiterbildung | null>(null);
  const [snack, setSnack] = useState<{ message: string; undo?: () => void } | null>(null);
  const node = (
    <>
      {target ? (
        <PruefenModal
          w={target}
          mode="einreichen"
          readOnly={target.status !== "angemeldet"}
          onClose={() => setTarget(null)}
          onSave={(hours, files) => {
            speichernEinreichung(target, hours, files);
            setTarget(null);
            setSnack({ message: "Änderungen wurden erfolgreich gespeichert." });
          }}
          onSubmit={(hours, files) => {
            const before = patchOf(target.id);
            const id = target.id;
            einreichen(target, hours, files);
            setTarget(null);
            setSnack({
              message: "Weiterbildung wurde erfolgreich eingereicht.",
              undo: () => {
                restorePatch(id, before);
                dropNotice(id);
              },
            });
          }}
        />
      ) : null}
      {snack ? (
        <Snackbar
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
    </>
  );
  return { open: setTarget, node, setSnack };
}

export function MeineWeiterbildungen({ person, onReisen, onOpenTermin }: { person: TeamMember; onReisen?: () => void; onOpenTermin: () => void }) {
  const [, setVersion] = useState(0);
  useEffect(() => onWeiterbildungChange(() => setVersion((v) => v + 1)), []);
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [hot, setHot] = useState<MaStatus | null>(null);
  const [filters, setFilters] = useState<Partial<Record<ColKey, string>>>({});
  const [iddOpen, setIddOpen] = useState(false);
  const [entries, setEntries] = useState<Weiterbildung | null>(null);
  const [details, setDetails] = useState<Weiterbildung | null>(null);
  const [anlegen, setAnlegen] = useState(false);
  const [ask, setAsk] = useState<Weiterbildung | null>(null);
  const ein = useEinreichen();

  const all = weiterbildungenOf(person).filter((w) => w.day.startsWith(String(year)));
  const cols = COLS.filter((c) => !c.fold || iddOpen);
  const shown = (w: Weiterbildung) => (!hot || maStatus(w) === hot) && cols.every((c) => !filters[c.key] || matchesFilter(filters[c.key], text[c.key](w)));
  const rows = all.filter(shown);
  const set = (key: ColKey) => (next: string) => setFilters((f) => ({ ...f, [key]: next }));
  const count = (s: MaStatus) => all.filter((w) => maStatus(w) === s).length;
  const angebot = year === thisYear ? offeneAngebote(person, year).length : 0;
  const termin = (w: Weiterbildung, terminId?: string, pill: "termin" | "lernerfolg" = "termin") => {
    const today = new Date().toISOString().slice(0, 10);
    const next = terminId ?? (w.termine.find((t) => t.day >= today) ?? w.termine[w.termine.length - 1])?.id;
    openWbTermin(w.id, next, pill);
    onOpenTermin();
  };

  const cells = (content: Partial<Record<ColKey, ReactNode>>) =>
    cols.map((c) => (
      <div key={c.key} className={`wb-c-${c.key}${c.key === "idd" || c.key === "zert" ? " hz-group" : ""}`}>
        {content[c.key] ?? null}
      </div>
    ));

  const runExport = () => {
    const lines = [cols.map((c) => c.label), ...rows.map((w) => cols.map((c) => text[c.key](w)))];
    const csv = lines.map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `Meine_Weiterbildungen_${year}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="wbm">
      <div className="wbm-top">
        <div className="wbm-head">
          <div className="wbm-title">
            <span className="wbm-title-icon">
              <Icon src={a.mbEducation} size={22} />
            </span>
            <span>
              <h1>Meine Weiterbildungen {year}</h1>
              <p>Deine angemeldeten und abgeschlossenen Weiterbildungen.</p>
            </span>
          </div>
          <label className="wbm-year">
            <span>Jahr:</span>
            <select value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Jahr">
              {[thisYear + 1, thisYear, thisYear - 1, thisYear - 2].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <Icon src={a.chevronDown} size={14} />
          </label>
          <div className="freigaben-stats hz-stats wbm-stats">
            {HOT.map((h) => {
              const active = hot === h.id;
              return (
                <button type="button" key={h.id} className={`stat-card clickable wb-stat ${h.id}${active ? " active" : ""}`} aria-pressed={active} onClick={() => setHot((c) => (c === h.id ? null : h.id))}>
                  <span className="stat-copy">
                    <small>{h.label}</small>
                    <strong>{String(count(h.id)).padStart(2, "0")}</strong>
                    <span>gesamt</span>
                  </span>
                  <span className="stat-icon">
                    <img src={h.icon} alt="" width={16} height={16} />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <IddCard person={person} year={year} />
      </div>

      {hot ? (
        <div className="mb-ant-filterbar hz-filterbar">
          <div className="mb-ant-bubbles">
            <button type="button" className="mb-ant-bubble" onClick={() => setHot(null)}>
              {MA_STATUS_LABEL[hot]}
              <img src={a.iconCloseDark} alt={`Filter ${MA_STATUS_LABEL[hot]} entfernen`} width={12} height={12} />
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

      {all.length === 0 ? (
        <section className="wbm-empty">
          <span className="wbm-empty-icon">
            <Icon src={a.mbEducation} size={40} />
          </span>
          <h2>Keine Weiterbildungen</h2>
          <p>Melde Weiterbildungen an um deine jährlichen 15 Stunden Pflicht Modul IDD Stunden zu erreichen.</p>
          <button type="button" className="btn-secondary wbm-anmelden" onClick={() => setAnlegen(true)}>
            <Icon src={a.plusCircle} size={18} />
            Weiterbildung anmelden
          </button>
        </section>
      ) : (
        <>
          <div className="wbm-export">
            <FilterSummary filters={filters} shown={rows.length} total={all.length} unit="Weiterbildungen" onReset={() => setFilters({})} />
            <button type="button" className="hd-export" onClick={runExport}>
              <Icon src={a.download} size={18} />
              Export
            </button>
          </div>
          <div className="hz-table wb-table wbm-table">
            <StickyScroll>
              <div className="hn-status-table dms-table" role="table" aria-label="Meine Weiterbildungen" style={{ ["--st-cols" as string]: cols.map((c) => c.width).join(" ") }}>
                <div className="hn-st-head" role="row">
                  {cols.map((c) => (
                    <div className={`hn-st-th${c.key === "idd" ? " hz-group has-tab" : c.key === "zert" ? " hz-group" : ""}${c.fold ? " wb-fold-in" : ""}`} role="columnheader" key={c.key}>
                      <span className="hn-st-label">
                        {c.label}
                        {c.info ? <InfoTip text={c.info} /> : null}
                        <ColumnFilter label={c.label} value={filters[c.key] ?? ""} samples={all.map(text[c.key])} onChange={set(c.key)} />
                      </span>
                      <input className="col-input" aria-label={`${c.label} filtern`} {...filterInputProps(filters[c.key], set(c.key))} />
                      {c.key === "idd" ? (
                        <button
                          type="button"
                          className={`hn-st-tab hz-tab${iddOpen ? " open" : ""}`}
                          aria-expanded={iddOpen}
                          aria-label={`IDD ${iddOpen ? "zuklappen" : "aufklappen"}`}
                          title={iddOpen ? "Zuklappen" : "IDD Modul 1, Modul 2 und Bildung ohne IDD aufklappen"}
                          onClick={() => setIddOpen((v) => !v)}
                        >
                          <img className="hn-st-tab-chevron" src={a.hnTblChevron18} alt="" width={18} height={18} />
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
                {rows.map((w) => {
                  const done = w.status === "abgeschlossen";
                  const handed = w.status !== "angemeldet";
                  const note = comment(w);
                  const by = note ? member(note.by) : undefined;
                  return (
                    <div key={w.id} className={`hn-st-row wb-row wbm-row${done ? " done" : ""}`} role="row">
                      {cells({
                        titel: (
                          <button type="button" className="wbm-titel" title="Weiterbildungsdetails ansehen" onClick={() => setDetails(w)}>
                            {w.titel}
                          </button>
                        ),
                        status: <MaStatusCell w={w} onEinreichen={() => ein.open(w)} onLernerfolg={() => termin(w, undefined, "lernerfolg")} />,
                        kommentar: note ? (
                          <span className={`wbm-comment${w.abgelehnt ? " rejected" : ""}`} title={note.text}>
                            <span className="wbm-comment-text">{note.text}</span>
                            <span className="wbm-comment-by">
                              <img className={by?.photo ? undefined : "blank"} src={by?.photo || a.winoIconLogo} alt="" width={16} height={16} />
                              {note.by}
                            </span>
                          </span>
                        ) : null,
                        idd: handed && hasIdd(w) ? <span>{hoursText((w.idd1 ?? 0) + (w.idd2 ?? 0))}</span> : null,
                        idd1: w.soll1 ? (handed ? hoursText(w.idd1 ?? 0) : missing(w) ? <Fehlt /> : null) : null,
                        idd2: w.soll2 ? (handed ? hoursText(w.idd2 ?? 0) : missing(w) ? <Fehlt /> : null) : null,
                        ohne: hasIdd(w) ? null : w.status === "lernerfolg" ? (
                          <span className="wb-ohne">Lernerfolgskontrolle ausstehend</span>
                        ) : done ? (
                          <span>{hoursText(ohneHours(w))}</span>
                        ) : null,
                        zert: w.zertifikate.length ? (
                          <button type="button" className="wb-clip" onClick={() => ein.open(w)} title="Zertifikate ansehen">
                            <img src={a.paperclip} alt="" width={14} height={14} />
                            {w.zertifikate.length}
                          </button>
                        ) : w.lernerfolg && done ? (
                          <button type="button" className="wb-link" onClick={() => termin(w, undefined, "lernerfolg")}>
                            Lernerfolgskontrolle
                          </button>
                        ) : missing(w) || w.status === "lernerfolg" ? (
                          <Fehlt />
                        ) : null,
                        datum: (
                          <span className="wbm-date">
                            <img src={a.calendar} alt="" width={13} height={12} />
                            {dateRange(w)}
                          </span>
                        ),
                        termine: (
                          <span className="wbm-links">
                            <button type="button" className="wb-link" onClick={() => setEntries(w)}>
                              <img src={a.calendar} alt="" width={12} height={12} />
                              {w.termine.length} {w.termine.length === 1 ? "Eintrag" : "Einträge"}
                            </button>
                            <button type="button" className="wb-link" onClick={() => termin(w)}>
                              <img src={a.kmCalendar} alt="" width={12} height={12} />
                              Terminansicht
                            </button>
                          </span>
                        ),
                        ort: (
                          <span className="wb-ort">
                            <u>{w.ort}</u>
                            <span>{w.art}</span>
                          </span>
                        ),
                        reise: (
                          <span className="wb-reise">
                            {w.reisen ? (
                              <button type="button" className="wb-reise-link" onClick={onReisen}>
                                <img src={a.mbCar} alt="" width={16} height={16} />
                                {w.reisen} {w.reisen === 1 ? "Reise" : "Reisen"}
                              </button>
                            ) : (
                              <span />
                            )}
                            <RowMenu
                              label={`Aktionen für ${w.titel}`}
                              items={[
                                { label: "Ansehen", icon: a.eye, onSelect: () => setDetails(w) },
                                ...(done || w.status === "eingereicht" ? [] : [{ label: "Abmelden", icon: a.trash, onSelect: () => setAsk(w) }]),
                              ]}
                            />
                          </span>
                        ),
                      })}
                    </div>
                  );
                })}
                {!rows.length ? <p className="dms-empty">Keine Weiterbildungen gefunden.</p> : null}
              </div>
            </StickyScroll>
          </div>
          <div className="wbm-foot">
            <span className={`wbm-offer${angebot ? "" : " none"}`}>
              <img src={a.info} alt="" width={14} height={14} />
              {angebot ? `${angebot} mögliche Weiterbildungen im Angebot` : "Derzeit keine Weiterbildungen im Angebot"}
            </span>
            <button type="button" className="btn-secondary wbm-anmelden" onClick={() => setAnlegen(true)}>
              <Icon src={a.plusCircle} size={18} />
              Weiterbildung anmelden
            </button>
          </div>
        </>
      )}

      {entries ? (
        <KalendereintraegeModal
          w={entries}
          onClose={() => setEntries(null)}
          onOpen={(id) => {
            const w = entries;
            setEntries(null);
            termin(w, id);
          }}
        />
      ) : null}
      {details ? <AngebotDetails w={details} onClose={() => setDetails(null)} /> : null}
      {anlegen ? (
        <WbAnlegenModal
          person={person.name}
          onClose={() => setAnlegen(false)}
          onSaved={(_w, entwurf) => {
            setAnlegen(false);
            ein.setSnack({ message: entwurf ? "Weiterbildung wurde als Entwurf gespeichert." : "Weiterbildung wurde erfolgreich angemeldet." });
          }}
        />
      ) : null}
      {ask ? (
        <div className="wmodal wb-ask" role="dialog" aria-label="Weiterbildung abmelden">
          <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={() => setAsk(null)} />
          <div className="wmodal-body wb-approve">
            <button type="button" className="wmodal-close" aria-label="Schließen" onClick={() => setAsk(null)}>
              <img src={a.iconCloseDark} alt="" width={16} height={16} />
            </button>
            <h2>Weiterbildung abmelden</h2>
            <p>
              Möchtest du dich von <b>{ask.titel}</b> abmelden? {ask.termine.length === 1 ? "Der Kalendereintrag wird" : `Die ${ask.termine.length} Kalendereinträge werden`} entfernt.
            </p>
            <footer className="wb-approve-foot">
              <button type="button" className="btn-secondary" onClick={() => setAsk(null)}>
                Abbrechen
              </button>
              <button
                type="button"
                className="btn-danger"
                onClick={() => {
                  const before = patchOf(ask.id);
                  const id = ask.id;
                  abmelden(ask);
                  setAsk(null);
                  ein.setSnack({ message: "Du wurdest von der Weiterbildung abgemeldet.", undo: () => restorePatch(id, before) });
                }}
              >
                Abmelden
              </button>
            </footer>
          </div>
        </div>
      ) : null}
      {ein.node}
    </div>
  );
}

