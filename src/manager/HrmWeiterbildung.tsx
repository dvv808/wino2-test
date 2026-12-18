import { useContext, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import * as a from "../assets/index";
import { ColumnFilter, FilterSummary, filterInputProps, matchesFilter } from "../honorar/ColumnFilter";
import { StickyScroll } from "../honorar/ui";
import { RowMenu } from "../dms/ui";
import { DmsUpload } from "../dms/upload";
import type { UploadContext } from "../types/dms";
import { Icon, Snackbar } from "../ui";
import { useWorkflow } from "../workflow";
import { ME } from "../chat/chatStore";
import { ABTEILUNGEN, TEAM, isEmployee, member, slugOf, type TeamMember } from "./hrmTeam";
import { InfoTip } from "./HrmZeit";
import { IddCard, IddSum, ModulSum } from "./IddCard";
import { AbteilungScope, inAuswahl, inZeitpunkt, setSelected, useAuswahl, useAuswahlRaw } from "./mitarbeiterAuswahl";
import {
  WB_STATUS_LABEL,
  ablehnen,
  dateText,
  dauerText,
  dropNotice,
  genehmigen,
  hasIdd,
  hoursText,
  iddOf,
  iddTone,
  iddStand,
  IDD_M1,
  IDD_M2,
  missing,
  onWeiterbildungChange,
  patchOf,
  restorePatch,
  weiterbildungenOf,
  type WbStatus,
  type Weiterbildung,
} from "./weiterbildung";

/**
 * HRM Listen → Weiterbildung (Figma Wino 18526:294247, logic 23191:151305): the standard table as a tree,
 * Mitarbeiter → their Weiterbildungen. IDD Gesamt opens into IDD Modul 1, IDD Modul 2 and Bildung ohne IDD.
 * Eingereicht ones carry "Prüfen": the Einreichung prüfen overlay (IDD hours, Zertifikate with preview, upload) with
 * Ablehnen (comment, back to Angemeldet + "abgelehnt") and Genehmigen (Abgeschlossen), both with Rückgängig.
 */

type ColKey = "person" | "titel" | "status" | "idd" | "idd1" | "idd2" | "ohne" | "zert" | "datum" | "ort" | "reise";
const COLS: { key: ColKey; label: string; width: string; info?: string; fold?: boolean }[] = [
  { key: "person", label: "Mitarbeiter", width: "minmax(268px, 268fr)" },
  { key: "titel", label: "Titel", width: "minmax(300px, 300fr)" },
  { key: "status", label: "Status", width: "minmax(150px, 150fr)" },
  { key: "idd", label: "IDD Gesamt", width: "minmax(156px, 156fr)" },
  { key: "idd1", label: "IDD Modul 1", width: "minmax(128px, 128fr)", info: "IDD Modul 1: Versicherungs- und Maklerrecht, Produktwissen (Allgemein).", fold: true },
  { key: "idd2", label: "IDD Modul 2", width: "minmax(128px, 128fr)", info: "IDD Modul 2: Fachwissen je Sparte (z. B. Schaden, Vorsorge, KFZ).", fold: true },
  { key: "ohne", label: "Bildung ohne IDD", width: "minmax(140px, 140fr)", info: "Bildung ohne IDD: interne Schulungen, teils mit Lernerfolgskontrolle in Wino.", fold: true },
  { key: "zert", label: "Zertifikat", width: "minmax(128px, 128fr)" },
  { key: "datum", label: "Datum & Uhrzeit", width: "minmax(168px, 168fr)" },
  { key: "ort", label: "Ort & Art", width: "minmax(160px, 160fr)" },
  { key: "reise", label: "Reise", width: "minmax(140px, 140fr)" },
];

const text: Record<ColKey, (w: Weiterbildung) => string> = {
  person: () => "",
  titel: (w) => w.titel,
  status: (w) => `${WB_STATUS_LABEL[w.status]}${w.abgelehnt ? " abgelehnt" : ""}`,
  idd: (w) => (w.idd1 ?? 0) + (w.idd2 ?? 0) + " Stunden",
  idd1: (w) => (w.idd1 ? `${w.idd1} Stunden` : ""),
  idd2: (w) => (w.idd2 ? `${w.idd2} Stunden` : ""),
  ohne: (w) => (hasIdd(w) ? "" : w.status === "lernerfolg" ? "Lernerfolgskontrolle ausstehend" : "Bildung ohne IDD"),
  zert: (w) => `${w.zertifikate.length} Zertifikat`,
  datum: (w) => `${w.von} ${w.bis} ${dateText(w.day)}`,
  ort: (w) => `${w.ort} ${w.art}`,
  reise: (w) => (w.reisen ? `${w.reisen} Reisen` : ""),
};

const HOT: { id: WbStatus; label: string; icon: string }[] = [
  { id: "angemeldet", label: "Angemeldet", icon: a.mbEducation },
  { id: "eingereicht", label: "Eingereicht", icon: a.onhold },
  { id: "abgeschlossen", label: "Abgeschl.", icon: a.confirm },
];

type PersonWb = { m: TeamMember; items: Weiterbildung[] };

function Chevron({ open, onClick, label }: { open: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" className={`hr-chev${open ? " open" : ""}`} aria-expanded={open} aria-label={`${label} ${open ? "zuklappen" : "aufklappen"}`} onClick={onClick}>
      <img src={a.hnTblChevron18} alt="" width={18} height={18} />
    </button>
  );
}

const Fehlt = () => (
  <span className="wb-fehlt">
    <img src={a.warningCircle} alt="" width={14} height={14} />
    Fehlt
  </span>
);

export function StatusCell({ w, onPruefen, onComment }: { w: Weiterbildung; onPruefen?: () => void; onComment: () => void }) {
  if (w.status === "abgeschlossen")
    return (
      <span className="wb-chip done">
        <img src={a.confirm} alt="" width={14} height={14} />
        Abgeschlossen
      </span>
    );
  if (w.status === "eingereicht")
    return (
      <span className="wb-status-stack">
        <span className="wb-chip sent">
          <img src={a.onhold} alt="" width={14} height={14} />
          Eingereicht
        </span>
        {onPruefen ? (
          <button type="button" className="wb-pruefen" onClick={onPruefen}>
            Prüfen
          </button>
        ) : null}
      </span>
    );
  if (w.status === "lernerfolg") return <span className="wb-plain">Lernerfolgs&shy;kontrolle</span>;
  return (
    <span className="wb-status-stack">
      <span className="wb-plain">
        <Icon src={a.mbEducation} size={16} />
        Angemeldet
      </span>
      {w.abgelehnt ? (
        <button type="button" className="wb-rejected" onClick={onComment} title="Kommentar anzeigen">
          abgelehnt
          <Icon src={a.comment} size={13} />
        </button>
      ) : null}
    </span>
  );
}

/** Zertifikate in the Einreichung (the one DMS upload; the files stay with the Weiterbildung). */
const ZERT_UPLOAD: UploadContext = { source: "hrm.weiterbildung", entityType: null, entityId: null, slot: "zertifikat", knownMetadata: {} };

/** `own`: Mein Bereich → the user's own Weiterbildungen (no Prüfen, no "open Mitarbeiter"). */
export function HrmWeiterbildung({ own, onReisen }: { own?: TeamMember; onReisen?: () => void } = {}) {
  const { openMitarbeiter } = useWorkflow();
  const [, setVersion] = useState(0);
  useEffect(() => onWeiterbildungChange(() => setVersion((v) => v + 1)), []);
  const [hot, setHot] = useState<WbStatus | null>(null);
  const [filters, setFilters] = useState<Partial<Record<ColKey, string>>>({});
  const [iddOpen, setIddOpen] = useState(false);
  const [review, setReview] = useState<Weiterbildung | null>(null);
  const [comment, setComment] = useState<Weiterbildung | null>(null);
  const [snack, setSnack] = useState<{ message: string; undo: () => void } | null>(null);
  const { selected, zeitpunkt } = useAuswahl();
  const raw = useAuswahlRaw().selected;
  const scope = useContext(AbteilungScope);
  const single = Boolean(own) || scope?.length === 1;
  const ticked = scope ? raw.filter((name) => scope.includes(name)) : raw;
  const fullDepts = ABTEILUNGEN.filter((dept) => dept.people.length > 1 && dept.people.every((name) => ticked.includes(name)));
  const selectionBubbles = [
    ...fullDepts.map((dept) => ({ key: dept.name, label: dept.name, names: dept.people })),
    ...ticked.filter((name) => !fullDepts.some((dept) => dept.people.includes(name))).map((name) => ({ key: name, label: name, names: [name] })),
  ];

  const people = own ? [own] : TEAM.filter((m) => isEmployee(m) && inAuswahl(selected, m.name));
  const cardOf = !own && scope?.length === 1 ? TEAM.find((m) => m.name === scope[0]) : undefined;
  const all: PersonWb[] = people.map((m) => ({ m, items: weiterbildungenOf(m).filter((w) => inZeitpunkt(zeitpunkt, w.day)) }));
  const [open, setOpen] = useState<Set<string>>(() => (single && all[0] ? new Set([all[0].m.name]) : new Set()));
  const toggle = (key: string) =>
    setOpen((set) => {
      const next = new Set(set);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const cols = COLS.filter((c) => !c.fold || iddOpen);
  const itemShown = (w: Weiterbildung) => (!hot || w.status === hot) && cols.every((c) => c.key === "person" || !filters[c.key] || matchesFilter(filters[c.key], text[c.key](w)));
  const rows = all
    .filter((p) => !filters.person || matchesFilter(filters.person, `${p.m.name} ${p.m.role}`))
    .filter((p) => (!hot && !Object.keys(filters).some((k) => k !== "person" && filters[k as ColKey])) || p.items.some(itemShown));
  const set = (key: ColKey) => (next: string) => setFilters((f) => ({ ...f, [key]: next }));
  const samples = (key: ColKey) => (key === "person" ? all.map((p) => p.m.name) : all.slice(0, 20).flatMap((p) => p.items.map(text[key])));
  const countHot = (s: WbStatus) => all.reduce((n, p) => n + p.items.filter((w) => w.status === s).length, 0);

  const cells = (content: Partial<Record<ColKey, ReactNode>>, spans: Partial<Record<ColKey, number>> = {}) => {
    const out: ReactNode[] = [];
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      const span = Math.min(spans[c.key] ?? 1, cols.length - i);
      out.push(
        <div key={c.key} className={`wb-c-${c.key}${c.key === "idd" || c.key === "zert" ? " hz-group" : ""}`} style={span > 1 ? { gridColumn: `span ${span}` } : undefined}>
          {content[c.key] ?? null}
        </div>,
      );
      i += span - 1;
    }
    return out;
  };

  const runExport = () => {
    const shown = cols.filter((c) => c.key !== "person");
    const lines = [["Mitarbeiter", ...shown.map((c) => c.label)]];
    for (const p of rows) for (const w of p.items.filter(itemShown)) lines.push([p.m.name, ...shown.map((c) => text[c.key](w))]);
    const csv = lines.map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "Weiterbildung.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const decide = (w: Weiterbildung, run: () => void, message: string) => {
    const before = patchOf(w.id);
    run();
    setReview(null);
    setSnack({
      message,
      undo: () => {
        restorePatch(w.id, before);
        dropNotice(w.id);
      },
    });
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
        {/* One person (Mitarbeiter tab): their IDD Stunden Gesamt card, as in Mein Bereich, with Export under it. */}
        {cardOf ? (
          <div className="wb-statbar-side">
            <IddCard person={cardOf} year={new Date().getFullYear()} />
            <button type="button" className="hd-export" onClick={runExport}>
              <Icon src={a.download} size={18} />
              Export
            </button>
          </div>
        ) : (
          <button type="button" className="hd-export" onClick={runExport}>
            <Icon src={a.download} size={18} />
            Export
          </button>
        )}
      </div>
      {hot || selectionBubbles.length ? (
        <div className="mb-ant-filterbar hz-filterbar">
          <div className="mb-ant-bubbles">
            {hot ? (
              <button type="button" className="mb-ant-bubble" onClick={() => setHot(null)}>
                {WB_STATUS_LABEL[hot]}
                <img src={a.iconCloseDark} alt={`Filter ${WB_STATUS_LABEL[hot]} entfernen`} width={12} height={12} />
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
              setSelected(scope ? raw.filter((name) => !scope.includes(name)) : []);
            }}
          >
            <img src={a.antRefresh} alt="" width={16} height={16} />
            Alle Filter zurücksetzen
          </button>
        </div>
      ) : null}
      {/* One button opens / closes every Mitarbeiter at once instead of clicking each chevron. */}
      <div className="hz-expand-bar">
        {(() => {
          const keys = rows.map((p) => p.m.name);
          const allOpen = keys.length > 0 && keys.every((k) => open.has(k));
          return (
            <button type="button" className="mb-ant-reset" onClick={() => setOpen(allOpen ? new Set() : new Set(keys))}>
              <img src={a.shelveToggle} alt="" width={16} height={16} className={allOpen ? "hz-shelve flip" : "hz-shelve"} />
              {allOpen ? "Alle zuklappen" : "Alle aufklappen"}
            </button>
          );
        })()}
      </div>
      <FilterSummary filters={filters} shown={rows.length} total={all.length} unit="Mitarbeiter" onReset={() => setFilters({})} />
      <div className="hz-table wb-table">
        <StickyScroll>
          <div className="hn-status-table dms-table" role="table" aria-label="Weiterbildung" style={{ ["--st-cols" as string]: cols.map((c) => c.width).join(" ") }}>
            <div className="hn-st-head" role="row">
              {cols.map((c) => (
                <div className={`hn-st-th${c.key === "idd" ? " hz-group has-tab" : c.key === "zert" ? " hz-group" : ""}${c.fold ? " wb-fold-in" : ""}`} role="columnheader" key={c.key}>
                  <span className="hn-st-label">
                    {c.label}
                    {c.info ? <InfoTip text={c.info} /> : null}
                    <ColumnFilter label={c.label} value={filters[c.key] ?? ""} samples={samples(c.key)} onChange={set(c.key)} />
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
            {rows.map((p) => {
              const pOpen = open.has(p.m.name);
              const counted = p.items.reduce((n, w) => n + iddOf(w), 0);
              const stand = iddStand(p.items);
              const tone = iddTone(counted);
              const reisen = p.items.reduce((n, w) => n + w.reisen, 0);
              const shown = p.items.filter(itemShown);
              return (
                <div key={p.m.name} className={`hr-group${pOpen ? " open" : ""}`}>
                  <div className="hn-st-row hr-row wb-row person" role="row">
                    {cells(
                      {
                        person: (
                          <span className="hr-person">
                            <Chevron open={pOpen} onClick={() => toggle(p.m.name)} label={p.m.name} />
                            <span className="hrm-person">
                              {p.m.photo ? <img src={p.m.photo} alt="" /> : <span className="hrm-person-blank" />}
                              <span>
                                <strong>{p.m.name}</strong>
                                <small>{p.m.role}</small>
                              </span>
                            </span>
                            {own ? null : (
                              <button type="button" className="hz-open" aria-label={`${p.m.name} öffnen`} title="Im Mitarbeiter öffnen" onClick={() => openMitarbeiter(slugOf(p.m.name))}>
                                <img src={a.openTab} alt="" width={15} height={15} />
                              </button>
                            )}
                          </span>
                        ),
                        titel: (
                          <button type="button" className="wb-count" onClick={() => toggle(p.m.name)}>
                            {p.items.length} {p.items.length === 1 ? "Weiterbildung" : "Weiterbildungen"}
                          </button>
                        ),
                        idd: (
                          <IddSum total={counted} m1={stand.m1} m2={stand.m2} tone={tone} />
                        ),
                        idd1: stand.m1 ? <ModulSum value={stand.m1} goal={IDD_M1} /> : null,
                        idd2: stand.m2 ? <ModulSum value={stand.m2} goal={IDD_M2} /> : null,
                        reise: reisen ? (
                          <span className="wb-reise-sum">
                            <strong>{reisen} {reisen === 1 ? "Reise" : "Reisen"}</strong>
                            <small>Gesamt</small>
                          </span>
                        ) : null,
                      },
                      { titel: 2 },
                    )}
                  </div>
                  {pOpen
                    ? shown.map((w, i) => {
                        const done = w.status === "abgeschlossen";
                        const handed = w.status !== "angemeldet";
                        return (
                          <div key={w.id} className={`hn-st-row hr-row wb-row item${done ? " done" : ""}${i === 0 ? " first" : ""}${i === shown.length - 1 ? " last" : ""}`} role="row">
                            {cells({
                              person: <span className="wb-elbow" aria-hidden />,
                              titel: <span className="wb-titel" title={w.titel}>{w.titel}</span>,
                              status: <StatusCell w={w} onPruefen={own ? undefined : () => setReview(w)} onComment={() => setComment(w)} />,
                              idd: handed && hasIdd(w) ? (
                                <span className="hz-two">
                                  <span>{hoursText((w.idd1 ?? 0) + (w.idd2 ?? 0))}</span>
                                  <small>Gesamt</small>
                                </span>
                              ) : missing(w) ? (
                                <Fehlt />
                              ) : null,
                              idd1: w.soll1 ? (handed ? hoursText(w.idd1 ?? 0) : missing(w) ? <Fehlt /> : null) : null,
                              idd2: w.soll2 ? (handed ? hoursText(w.idd2 ?? 0) : missing(w) ? <Fehlt /> : null) : null,
                              ohne: hasIdd(w) ? null : w.status === "lernerfolg" ? (
                                <span className="wb-ohne">Lernerfolgskontrolle ausstehend</span>
                              ) : done ? (
                                <span className="wb-ohne">{w.lernerfolg ? "Lernerfolg bestanden" : w.auto ? "Teilgenommen" : "Abgeschlossen"}</span>
                              ) : null,
                              zert: w.zertifikate.length ? (
                                <button type="button" className="wb-clip" onClick={() => (own ? undefined : setReview(w))} title="Zertifikate ansehen">
                                  <img src={a.paperclip} alt="" width={14} height={14} />
                                  {w.zertifikate.length}
                                </button>
                              ) : missing(w) ? (
                                <Fehlt />
                              ) : null,
                              datum: (
                                <span className="hr-when">
                                  <span>
                                    <img src={a.aktClock} alt="" width={13} height={13} />
                                    {w.von} - {w.bis} ({dauerText(w.von, w.bis)})
                                  </span>
                                  <span>
                                    <img src={a.calendar} alt="" width={13} height={12} />
                                    {dateText(w.day)}
                                  </span>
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
                                      ...(w.status === "eingereicht" && !own ? [{ label: "Einreichung prüfen", icon: a.eye, onSelect: () => setReview(w) }] : []),
                                      ...(w.abgelehnt ? [{ label: "Kommentar anzeigen", icon: a.comment, onSelect: () => setComment(w) }] : []),
                                      ...(own ? [] : [{ label: "Mitarbeiter öffnen", icon: a.openTab, onSelect: () => openMitarbeiter(slugOf(p.m.name)) }]),
                                    ]}
                                  />
                                </span>
                              ),
                            })}
                          </div>
                        );
                      })
                    : null}
                  {pOpen && !shown.length ? (
                    <div className="hn-st-row hr-row wb-row item first last" role="row">
                      {cells({ person: <span className="wb-elbow" aria-hidden />, titel: <span className="wb-titel muted">Keine Weiterbildungen im Zeitraum.</span> }, { titel: cols.length - 1 })}
                    </div>
                  ) : null}
                </div>
              );
            })}
            {!rows.length ? <p className="dms-empty">Keine Weiterbildungen gefunden.</p> : null}
          </div>
        </StickyScroll>
      </div>

      {review ? (
        <PruefenModal
          w={review}
          onClose={() => setReview(null)}
          onReject={(note) => decide(review, () => ablehnen(review, ME, note), "Weiterbildung wurde abgelehnt und auf angemeldet zurückgesetzt.")}
          onApprove={(hours, files) => decide(review, () => genehmigen(review, ME, hours, files), "Weiterbildung wurde erfolgreich genehmigt")}
          readOnly={review.status !== "eingereicht"}
        />
      ) : null}
      {comment?.abgelehnt ? <CommentModal w={comment} onClose={() => setComment(null)} /> : null}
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

/* ---------- Einreichung prüfen ---------- */

export function PersonBox({ w }: { w: Weiterbildung }) {
  const { openMitarbeiter } = useWorkflow();
  const m = member(w.person);
  return (
    <div className="wb-person-box">
      <div className="wb-pb-head">
        <span className="hrm-person">
          {m?.photo ? <img src={m.photo} alt="" /> : <span className="hrm-person-blank" />}
          <span>
            <strong>{w.person}</strong>
            <small>{m?.role}</small>
          </span>
        </span>
        <button type="button" className="hz-open" aria-label={`${w.person} öffnen`} title="Im Mitarbeiter öffnen" onClick={() => openMitarbeiter(slugOf(w.person))}>
          <img src={a.openTab} alt="" width={15} height={15} />
        </button>
      </div>
      <small className="wb-pb-label">Weiterbildung</small>
      <u className="wb-pb-title">{w.titel}</u>
    </div>
  );
}

type Hours = { idd1?: number; idd2?: number };
/**
 * One overlay for both sides: HRM "Einreichung prüfen" (Ablehnen / Genehmigen) and the employee's "Einreichen"
 * (Figma "Einreichen Overlay": Zertifikat ⋮ Name ändern / Löschen, Speichern, Einreichen → Einreichung bestätigen).
 */
export function PruefenModal({
  w,
  onClose,
  onReject,
  onApprove,
  readOnly,
  mode = "pruefen",
  onSave,
  onSubmit,
}: {
  w: Weiterbildung;
  onClose: () => void;
  onReject?: (note: string) => void;
  onApprove?: (hours: Hours, files: string[]) => void;
  readOnly: boolean;
  mode?: "pruefen" | "einreichen";
  onSave?: (hours: Hours, files: string[]) => void;
  onSubmit?: (hours: Hours, files: string[]) => void;
}) {
  const einreichen = mode === "einreichen";
  const [rename, setRename] = useState<{ i: number; name: string } | null>(null);
  const [idd1, setIdd1] = useState(w.idd1 ?? w.soll1);
  const [idd2, setIdd2] = useState(w.idd2 ?? w.soll2);
  const [files, setFiles] = useState(w.zertifikate);
  const [preview, setPreview] = useState<string | null>(null);
  const [ask, setAsk] = useState<"reject" | "approve" | null>(null);
  const [note, setNote] = useState("");
  const add = (list: File[]) => setFiles((f) => [...f, ...list.map((file) => file.name)]);
  const short = w.titel.length > 42 ? `${w.titel.slice(0, 42).trim()} ....` : w.titel;
  const hoursOut = (): Hours => ({ idd1: w.soll1 ? idd1 : undefined, idd2: w.soll2 ? idd2 : undefined });
  const label = einreichen ? "Einreichen" : "Einreichung prüfen";

  return createPortal(
    <div className={`umw-modal wb-review${preview ? " with-preview" : ""}`} role="dialog" aria-label={label}>
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="umw-body wb-review-body">
        <header className="review-titlebar">
          <span className="review-titlebar-label">
            <Icon src={a.plausiCheck} size={16} />
            {label}
          </span>
          <button type="button" className="review-titlebar-close" aria-label="Schließen" onClick={onClose}>
            <Icon src={a.iconCloseDark} size={12} />
          </button>
        </header>
        <div className="wb-review-content">
          <div className="wb-review-title">
            <span className="wb-review-icon">
              <Icon src={a.mbEducation} size={20} />
            </span>
            <span>
              <strong>{label}:</strong>
              <span>{short}</span>
            </span>
          </div>
          <PersonBox w={w} />

          {w.soll1 || w.soll2 ? (
            <section className="wb-review-sec">
              <h3>IDD Stunden</h3>
              <div className="wb-hours">
                {w.soll1 ? (
                  <label className="wb-hour">
                    <span className="wb-hour-field">
                      <input type="number" min={0} step={0.5} value={idd1} disabled={readOnly} onChange={(e) => setIdd1(Math.max(0, Number(e.target.value)))} aria-label="IDD Modul 1 Stunden" />
                      H
                    </span>
                    <strong>Modul 1</strong>
                    <small>Gesamt</small>
                  </label>
                ) : null}
                {w.soll2 ? (
                  <label className="wb-hour">
                    <span className="wb-hour-field">
                      <input type="number" min={0} step={0.5} value={idd2} disabled={readOnly} onChange={(e) => setIdd2(Math.max(0, Number(e.target.value)))} aria-label="IDD Modul 2 Stunden" />
                      H
                    </span>
                    <strong>Modul 2</strong>
                    <small>Gesamt</small>
                  </label>
                ) : null}
              </div>
            </section>
          ) : null}

          <section className="wb-review-sec">
            <div className="wb-zert-head">
              <h3>Zertifikate ({String(files.length).padStart(2, "0")})</h3>
              {files.length ? (
                <button type="button" className="wb-link" onClick={() => files.forEach((f) => downloadCertificate(f, w))}>
                  Alle herunterladen
                </button>
              ) : null}
            </div>
            {files.map((f, i) => (
              <div key={`${f}-${i}`} className="wb-zert">
                <small>{String(i + 1).padStart(2, "0")} Zertifikat</small>
                <div className={`wb-file${preview === f ? " active" : ""}`}>
                  <img src={a.kmPdf} alt="" width={30} height={34} />
                  <span>
                    <strong>{f}</strong>
                    <small>PDF</small>
                  </span>
                  <button type="button" className="wb-file-btn eye" aria-label={`${f} ansehen`} onClick={() => setPreview(preview === f ? null : f)}>
                    <Icon src={a.eye} size={20} />
                  </button>
                  <button type="button" className="wb-file-btn" aria-label={`${f} herunterladen`} onClick={() => downloadCertificate(f, w)}>
                    <Icon src={a.download} size={20} />
                  </button>
                  {readOnly ? null : (
                    <RowMenu
                      label={`Aktionen für ${f}`}
                      items={
                        einreichen
                          ? [
                              { label: "Name ändern", icon: a.edit, onSelect: () => setRename({ i, name: f.replace(/\.pdf$/i, "") }) },
                              { label: "Löschen", icon: a.trash, onSelect: () => setFiles((list) => list.filter((_, k) => k !== i)) },
                            ]
                          : [{ label: "Entfernen", icon: a.trash, onSelect: () => setFiles((list) => list.filter((_, k) => k !== i)) }]
                      }
                    />
                  )}
                </div>
              </div>
            ))}
            {readOnly ? null : (
              <DmsUpload context={ZERT_UPLOAD} className="wb-drop" accept=".pdf,image/*" note={false} defer onFiles={add}>
                <img src={a.upload} alt="" width={36} height={36} />
                <span>Dateien hier hinziehen</span>
                <small>oder</small>
                <span className="btn-secondary wb-drop-btn">Datei auswählen</span>
              </DmsUpload>
            )}
          </section>
        </div>
        <footer className="wb-review-foot">
          <button type="button" className="btn-secondary" onClick={onClose}>
            {readOnly ? "Schließen" : "Abbrechen"}
          </button>
          {readOnly ? null : einreichen ? (
            <span className="wb-review-actions">
              <button type="button" className="btn-secondary" onClick={() => onSave?.(hoursOut(), files)}>
                Speichern
              </button>
              <button type="button" className="btn-primary" onClick={() => setAsk("approve")}>
                Einreichen
              </button>
            </span>
          ) : (
            <span className="wb-review-actions">
              <button type="button" className="btn-danger" onClick={() => setAsk("reject")}>
                Ablehnen ...
              </button>
              <button type="button" className="btn-primary" onClick={() => setAsk("approve")}>
                Genehmigen ...
              </button>
            </span>
          )}
        </footer>
      </div>
      {preview ? <CertificatePreview file={preview} w={w} hours={(w.soll1 ? idd1 : 0) + (w.soll2 ? idd2 : 0)} onClose={() => setPreview(null)} /> : null}

      {ask === "reject" ? (
        <div className="wmodal wb-ask" role="dialog" aria-label="Weiterbildung ablehnen">
          <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={() => setAsk(null)} />
          <div className="umw-body wb-ask-body">
            <header className="review-titlebar">
              <span className="review-titlebar-label">Weiterbildung ablehnen</span>
              <button type="button" className="review-titlebar-close" aria-label="Schließen" onClick={() => setAsk(null)}>
                <Icon src={a.iconCloseDark} size={12} />
              </button>
            </header>
            <div className="wb-ask-content">
              <PersonBox w={w} />
              <label className="wb-ask-label">
                Kommentar
                <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Begründung oder Hinweis hinzufügen..." rows={3} autoFocus />
              </label>
            </div>
            <footer className="wb-review-foot">
              <button type="button" className="btn-secondary" onClick={() => setAsk(null)}>
                Abbrechen
              </button>
              <button type="button" className="btn-danger" onClick={() => onReject?.(note.trim() || "Abgelehnt – keine Begründung angegeben.")}>
                Ablehnen
              </button>
            </footer>
          </div>
        </div>
      ) : null}
      {rename ? (
        <div className="wmodal wb-ask" role="dialog" aria-label="Name ändern">
          <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={() => setRename(null)} />
          <div className="wmodal-body wb-approve">
            <button type="button" className="wmodal-close" aria-label="Schließen" onClick={() => setRename(null)}>
              <img src={a.iconCloseDark} alt="" width={16} height={16} />
            </button>
            <h2>Name ändern</h2>
            <label className="wb-ask-label">
              Dateiname
              <input value={rename.name} autoFocus onChange={(e) => setRename({ ...rename, name: e.target.value })} />
            </label>
            <footer className="wb-approve-foot">
              <button type="button" className="btn-secondary" onClick={() => setRename(null)}>
                Abbrechen
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={!rename.name.trim()}
                onClick={() => {
                  setFiles((list) => list.map((f, k) => (k === rename.i ? `${rename.name.trim()}.pdf` : f)));
                  setRename(null);
                }}
              >
                Speichern
              </button>
            </footer>
          </div>
        </div>
      ) : null}
      {ask === "approve" && einreichen ? (
        <div className="wmodal wb-ask" role="dialog" aria-label="Einreichung bestätigen">
          <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={() => setAsk(null)} />
          <div className="wmodal-body wb-approve">
            <button type="button" className="wmodal-close" aria-label="Schließen" onClick={() => setAsk(null)}>
              <img src={a.iconCloseDark} alt="" width={16} height={16} />
            </button>
            <h2>Einreichung bestätigen</h2>
            <p>Bitte überprüfe deine Angaben sorgfältig, bevor du die Weiterbildung einreichst:</p>
            <ul>
              <li>Alle Zertifikate vollständig hochgeladen?</li>
              <li>Absolvierte Stunden korrekt eingetragen?</li>
            </ul>
            <strong>Was passiert als nächstes?</strong>
            <p>
              Nach deiner Einreichung wird die Weiterbildung vom HR-Team geprüft und freigegeben. Du erhältst eine Benachrichtigung, sobald die Prüfung
              abgeschlossen ist.
            </p>
            <footer className="wb-approve-foot">
              <button type="button" className="btn-secondary" onClick={() => setAsk(null)}>
                Abbrechen
              </button>
              <button type="button" className="btn-primary" onClick={() => onSubmit?.(hoursOut(), files)}>
                Einreichen
              </button>
            </footer>
          </div>
        </div>
      ) : null}
      {ask === "approve" && !einreichen ? (
        <div className="wmodal wb-ask" role="dialog" aria-label="Einreichung genehmigen">
          <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={() => setAsk(null)} />
          <div className="wmodal-body wb-approve">
            <button type="button" className="wmodal-close" aria-label="Schließen" onClick={() => setAsk(null)}>
              <img src={a.iconCloseDark} alt="" width={16} height={16} />
            </button>
            <h2>Einreichung genehmigen</h2>
            <p>Bitte überprüfe die Angaben sorgfältig, bevor du die Weiterbildung genehmigst:</p>
            <ul>
              <li>Alle Zertifikate vollständig hochgeladen?</li>
              <li>Absolvierte Stunden korrekt eingetragen?</li>
            </ul>
            <strong>Was passiert als nächstes?</strong>
            <p>
              Nach deiner Freigabe wird die Weiterbildung als abgeschlossen markiert. Der Mitarbeiter erhält automatisch eine Benachrichtigung über die
              erfolgreiche Genehmigung.
            </p>
            <footer className="wb-approve-foot">
              <button type="button" className="btn-secondary" onClick={() => setAsk(null)}>
                Abbrechen
              </button>
              <button type="button" className="btn-primary" onClick={() => onApprove?.(hoursOut(), files)}>
                Genehmigen
              </button>
            </footer>
          </div>
        </div>
      ) : null}
    </div>,
    document.body,
  );
}

/** Zertifikat open (Figma "+ Zertifikat Open"): the PDF viewer panel next to the review overlay. */
function CertificatePreview({ file, w, hours, onClose }: { file: string; w: Weiterbildung; hours: number; onClose: () => void }) {
  const [zoom, setZoom] = useState(100);
  return (
    <aside className="wb-viewer" aria-label={`Vorschau ${file}`}>
      <header className="wb-viewer-bar">
        <span className="wb-viewer-name">
          <strong>{file}</strong>
          <small>PDF · {(10 + (file.length % 7) + 0.22).toFixed(2).replace(".", ",")} KB</small>
        </span>
        <span className="wb-viewer-zoom">
          <button type="button" aria-label="Verkleinern" onClick={() => setZoom((z) => Math.max(50, z - 10))}>
            −
          </button>
          <b>{zoom}%</b>
          <button type="button" aria-label="Vergrößern" onClick={() => setZoom((z) => Math.min(160, z + 10))}>
            +
          </button>
        </span>
        <button type="button" className="wb-viewer-btn" onClick={() => downloadCertificate(file, w)}>
          <Icon src={a.download} size={16} />
          Herunterladen
        </button>
        <button type="button" className="wb-viewer-close" aria-label="Vorschau schließen" onClick={onClose}>
          <Icon src={a.iconCloseDark} size={12} />
        </button>
      </header>
      <div className="wb-viewer-pages">
        <div className="wb-cert" style={{ width: `${(zoom / 100) * 420}px` }}>
          <Certificate w={w} hours={hours} />
        </div>
      </div>
    </aside>
  );
}

function Certificate({ w, hours }: { w: Weiterbildung; hours: number }) {
  const [y, m, d] = w.day.split("-");
  return (
    <div className="wb-cert-page">
      <div className="wb-cert-frame">
        <span className="wb-cert-kicker">Zertifikat</span>
        <span className="wb-cert-band">{hasIdd(w) ? "IDD Stunden Nachweis" : "Teilnahmebestätigung"}</span>
        <span className="wb-cert-name">{w.person}</span>
        <span className="wb-cert-text">hat erfolgreich an der Weiterbildung</span>
        <strong className="wb-cert-course">{w.titel}</strong>
        {hasIdd(w) ? (
          <span className="wb-cert-hours">
            {String(hours).replace(".", ",")} h <i>IDD</i>
          </span>
        ) : null}
        <span className="wb-cert-seal">
          <b>{hasIdd(w) ? hours : "✓"}</b>
          <small>{hasIdd(w) ? "IDD Stunden" : "bestanden"}</small>
        </span>
        <span className="wb-cert-date">
          {w.ort}, {d}.{m}.{y}
        </span>
      </div>
    </div>
  );
}

export function CommentModal({ w, onClose }: { w: Weiterbildung; onClose: () => void }) {
  const by = w.abgelehnt ? member(w.abgelehnt.by) : undefined;
  return createPortal(
    <div className="wmodal" role="dialog" aria-label="Kommentar zur Ablehnung">
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="wmodal-body hrm-comment-modal">
        <button type="button" className="wmodal-close" aria-label="Schließen" onClick={onClose}>
          <img src={a.iconCloseDark} alt="" width={16} height={16} />
        </button>
        <h2>Weiterbildung abgelehnt</h2>
        <PersonBox w={w} />
        <blockquote className="hrm-cm-text">
          <Icon src={a.comment} size={16} />
          {w.abgelehnt?.text}
        </blockquote>
        <p className="wb-cm-by">
          {by?.photo ? <img src={by.photo} alt="" /> : null}
          <b>{w.abgelehnt?.by}</b>
          {w.abgelehnt ? ` · ${new Date(w.abgelehnt.at).toLocaleDateString("de-AT")}` : ""}
        </p>
        <footer className="wmodal-foot centered">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Schließen
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

/* ---------- a small real PDF for "Herunterladen" ---------- */

export function downloadCertificate(file: string, w: Weiterbildung) {
  const ascii = (s: string) =>
    s
      .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue").replace(/ß/g, "ss")
      .replace(/[^\x20-\x7e]/g, "")
      .replace(/[()\\]/g, "\\$&");
  const lines = [
    ["ZERTIFIKAT", 28, 720],
    [hasIdd(w) ? "IDD Stunden Nachweis" : "Teilnahmebestaetigung", 14, 690],
    [w.person, 24, 620],
    ["hat erfolgreich teilgenommen an:", 12, 585],
    [w.titel.slice(0, 70), 12, 565],
    [hasIdd(w) ? `${(w.idd1 ?? w.soll1) + (w.idd2 ?? w.soll2)} IDD-Stunden` : "", 16, 520],
    [`${w.ort}, ${dateText(w.day)}`, 11, 470],
  ] as const;
  const stream = lines
    .filter(([t]) => t)
    .map(([t, size, y]) => `BT /F1 ${size} Tf 72 ${y} Td (${ascii(t)}) Tj ET`)
    .join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  const url = URL.createObjectURL(new Blob([pdf], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = file;
  link.click();
  URL.revokeObjectURL(url);
}
