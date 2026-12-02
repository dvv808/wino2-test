import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import * as a from "../assets/index";
import { ColumnFilter, FilterSummary, filterInputProps, matchesFilter } from "../honorar/ColumnFilter";
import { StickyScroll } from "../honorar/ui";
import { RowMenu } from "../dms/ui";
import { Icon, Snackbar } from "../ui";
import { useWorkflow } from "../workflow";
import { ME } from "../chat/chatStore";
import { slugOf, type TeamMember } from "../manager/hrmTeam";
import { ANGEBOTE, abmelden, anmelden, angebotOf, buchungOf, onWeiterbildungChange, teilnehmerOf, type Angebot } from "../manager/weiterbildung";
import { AngebotCard } from "./calendar/WeiterbildungCal";
import { adresseOf, anbieterOf, artOf, closeWissenAngebot, internOf, onWissenDetail, openWissenAngebot, setWissenPill, wissenDetail } from "./wissen";

/**
 * Home → Wissen → Weiterbildungen (Figma Wino 18526:296985): every Bildungsangebot (the same `ANGEBOTE` the Kalender and
 * Mein Bereich book from) as the standard table; a row opens its page with Bildungsdetails | Teilnehmer.
 * "Zu dieser Weiterbildung anmelden" → overlay → Bestätigen books it for the user (Mein Bereich → Weiterbildung,
 * Ausstehend) and the page shows "Du bist zu dieser Weiterbildung angemeldet". Entering a Termin in the Kalender books
 * it too.
 */

const YEAR = new Date().getFullYear();
const dmy = (day: string) => day.split("-").reverse().join(".");
const datumOf = (c: Angebot) => (c.fix ? dmy(`${YEAR}-${c.fix}`) : `${dmy(`${YEAR}-${c.von}`)} - ${dmy(`${YEAR}-${c.bis}`)}`);
const iddOf = (c: Angebot) => c.soll1 + c.soll2 > 0;
const hotMatch = (h: Hot, c: Angebot) => (h === "mine" ? Boolean(buchungOf(ME, c.id)) : (h === "idd") === iddOf(c));

type ColKey = "titel" | "anbieter" | "art" | "datum" | "adresse" | "teilnehmer";
const COLS: { key: ColKey; label: string; width: string }[] = [
  { key: "titel", label: "Titel", width: "minmax(340px, 340fr)" },
  { key: "anbieter", label: "Anbieter", width: "minmax(176px, 176fr)" },
  { key: "art", label: "Art", width: "minmax(256px, 256fr)" },
  { key: "datum", label: "Datum", width: "minmax(254px, 254fr)" },
  { key: "adresse", label: "Adresse", width: "minmax(224px, 224fr)" },
  { key: "teilnehmer", label: "Teilnehmer", width: "minmax(142px, 142fr)" },
];
const text: Record<ColKey, (c: Angebot) => string> = {
  titel: (c) => `${c.titel} ${c.beschreibung}`,
  anbieter: anbieterOf,
  art: (c) => `${artOf(c)}${iddOf(c) ? " IDD" : ""}${c.arbeitszeit ? " AZ" : ""}`,
  datum: datumOf,
  adresse: (c) => adresseOf(c).join(" "),
  teilnehmer: (c) => teilnehmerOf(c.id).map((m) => m.name).join(" "),
};

type Hot = "idd" | "ohne" | "mine";
const HOT: { id: Hot; label: string; icon: string }[] = [
  { id: "idd", label: "IDD anerkannt", icon: a.wissenIddBadge },
  { id: "ohne", label: "Ohne IDD Stunden", icon: a.wissenAddLess },
  // The user's own bookings (same mark as the rows).
  { id: "mine", label: "Angemeldet", icon: a.mbEducation },
];

export function ArtChips({ c }: { c: Angebot }) {
  return (
    <span className="wi-chips">
      <span className={`wi-chip ${internOf(c) ? "intern" : "extern"}`}>{artOf(c)}</span>
      {iddOf(c) ? <span className="wi-chip idd">IDD</span> : null}
      {c.arbeitszeit ? (
        <span className="wi-chip az" title="Gilt als Arbeitszeit">
          AZ
        </span>
      ) : null}
    </span>
  );
}

function Avatars({ people }: { people: TeamMember[] }) {
  const shown = people.slice(0, 3);
  const rest = people.length - shown.length;
  if (!people.length) return <span className="wi-none">Noch keine</span>;
  return (
    <span className="wi-avatars" title={people.map((m) => m.name).join(", ")}>
      {shown.map((m) => (m.photo ? <img key={m.name} src={m.photo} alt={m.name} /> : <span key={m.name} className="hrm-person-blank" />))}
      {rest > 0 ? <span className="wi-more">+{rest}</span> : null}
    </span>
  );
}

export function WissenWeiterbildungen() {
  const [, setVersion] = useState(0);
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    const offA = onWissenDetail(bump);
    const offB = onWeiterbildungChange(bump);
    return () => {
      offA();
      offB();
    };
  }, []);
  const detail = wissenDetail();
  const angebot = detail ? angebotOf(detail.id) : undefined;
  return angebot && detail ? <Detail angebot={angebot} pill={detail.pill} /> : <List />;
}

function List() {
  const { setMeinBereichNav, openMeinBereich } = useWorkflow();
  const [hot, setHot] = useState<Hot | null>(null);
  const [filters, setFilters] = useState<Partial<Record<ColKey, string>>>({});
  const all = ANGEBOTE;
  const rows = all.filter((c) => (!hot || hotMatch(hot, c)) && COLS.every((col) => !filters[col.key] || matchesFilter(filters[col.key], text[col.key](c))));
  const set = (key: ColKey) => (next: string) => setFilters((f) => ({ ...f, [key]: next }));
  const samples = (key: ColKey) => [...new Set(all.map(key === "titel" ? (c: Angebot) => c.titel : text[key]))];

  const runExport = () => {
    const lines = [["Titel", "Beschreibung", "Anbieter", "Art", "IDD", "Arbeitszeit", "Datum", "Adresse", "Teilnehmer"]];
    for (const c of rows)
      lines.push([c.titel, c.beschreibung, anbieterOf(c), artOf(c), iddOf(c) ? `Modul 1: ${c.soll1} h, Modul 2: ${c.soll2} h` : "", c.arbeitszeit ? "Ja" : "Nein", datumOf(c), adresseOf(c).join(", "), String(teilnehmerOf(c.id).length)]);
    const csv = lines.map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "Weiterbildungen.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="wi-page">
      <header className="wi-head">
        <span className="wi-head-icon">
          <Icon src={a.mbEducation} size={24} />
        </span>
        <span>
          <h1>Weiterbildungen</h1>
          <p>Übersicht aller verfügbaren Weiterbildungen, Schulungen und Zertifizierungen.</p>
        </span>
        <button
          type="button"
          className="btn-secondary wi-mine"
          onClick={() => {
            setMeinBereichNav({ area: "Mein Bereich", page: "Weiterbildung" });
            openMeinBereich();
          }}
        >
          <Icon src={a.mbEducation} size={16} />
          Zu meinen Weiterbildungen
        </button>
      </header>
      <div className="freigaben-statbar wi-statbar">
        <div className="freigaben-stats">
          {HOT.map((h) => {
            const active = hot === h.id;
            const n = all.filter((c) => hotMatch(h.id, c)).length;
            return (
              <button type="button" key={h.id} className={`stat-card clickable wb-stat ${h.id}${active ? " active" : ""}`} aria-pressed={active} onClick={() => setHot((c) => (c === h.id ? null : h.id))}>
                <span className="stat-copy">
                  <small>{h.label}</small>
                  <strong>{String(n).padStart(2, "0")}</strong>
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
      {hot ? (
        <div className="mb-ant-filterbar hz-filterbar">
          <div className="mb-ant-bubbles">
            <button type="button" className="mb-ant-bubble" onClick={() => setHot(null)}>
              {HOT.find((h) => h.id === hot)!.label}
              <img src={a.iconCloseDark} alt="Filter entfernen" width={12} height={12} />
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
      <FilterSummary filters={filters} shown={rows.length} total={all.length} unit="Weiterbildungen" onReset={() => setFilters({})} />
      <div className="hz-table wi-table">
        <StickyScroll>
          <div className="hn-status-table dms-table" role="table" aria-label="Weiterbildungen" style={{ ["--st-cols" as string]: COLS.map((c) => c.width).join(" ") }}>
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
            {rows.map((c) => {
              const [line1, line2] = adresseOf(c);
              const mine = Boolean(buchungOf(ME, c.id));
              return (
                <div
                  key={c.id}
                  className={`hn-st-row wi-row${mine ? " mine" : ""}`}
                  role="row"
                  tabIndex={0}
                  onClick={() => openWissenAngebot(c.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") openWissenAngebot(c.id);
                  }}
                >
                  <div className="wi-c-titel">
                    <span className="wi-title-line">
                      <strong title={c.titel}>{c.titel}</strong>
                      {mine ? (
                        <span className="wi-mine-chip" title="Du bist zu dieser Weiterbildung angemeldet">
                          <img src={a.checkGreen} alt="" width={12} height={12} />
                          Angemeldet
                        </span>
                      ) : null}
                    </span>
                    <small>{c.beschreibung}</small>
                  </div>
                  <div className="wi-c-anbieter">
                    {internOf(c) ? <img src={a.mbIconWinter} alt="" width={14} height={14} /> : null}
                    {anbieterOf(c)}
                  </div>
                  <div>
                    <ArtChips c={c} />
                  </div>
                  <div className="wi-c-datum">
                    <img src={a.calendar} alt="" width={13} height={12} />
                    {datumOf(c)}
                  </div>
                  <div className="wi-c-adresse">
                    <img src={a.mOvLocation} alt="" width={16} height={16} />
                    <span>
                      {line1}
                      <br />
                      {line2}
                    </span>
                  </div>
                  <div>
                    <Avatars people={teilnehmerOf(c.id)} />
                  </div>
                </div>
              );
            })}
            {!rows.length ? <p className="dms-empty">Keine Weiterbildungen gefunden.</p> : null}
          </div>
        </StickyScroll>
      </div>
    </section>
  );
}

function Detail({ angebot, pill }: { angebot: Angebot; pill: "details" | "teilnehmer" }) {
  const { setMeinBereichNav, openMeinBereich, openMitarbeiter } = useWorkflow();
  const [confirm, setConfirm] = useState(false);
  const [snack, setSnack] = useState<{ message: string; undo: () => void } | null>(null);
  const [filters, setFilters] = useState<{ name?: string; abt?: string }>({});
  const booked = buchungOf(ME, angebot.id);
  const people = teilnehmerOf(angebot.id);
  const shown = people.filter((m) => (!filters.name || matchesFilter(filters.name, `${m.name} ${m.role}`)) && (!filters.abt || matchesFilter(filters.abt, m.abteilung ?? "")));
  const mine = () => {
    setMeinBereichNav({ area: "Mein Bereich", page: "Weiterbildung" });
    openMeinBereich();
  };

  return (
    <section className="wi-page wi-detail">
      <button type="button" className="kal-akt-back wi-back" onClick={closeWissenAngebot}>
        <span>
          <Icon src={a.chevronDark} size={12} className="kal-prev" />
        </span>
        <u>Zurück</u>
      </button>
      <header className="wi-detail-head">
        <h1>{angebot.titel}</h1>
        {booked ? (
          <span className="wi-booked" role="status">
            <img src={a.checkGreen} alt="" width={14} height={14} />
            <span>
              Du bist zu dieser Weiterbildung angemeldet
              <button type="button" onClick={mine}>
                Meine Weiterbildungen anzeigen
              </button>
            </span>
          </span>
        ) : (
          <button type="button" className="btn-primary wi-anmelden" onClick={() => setConfirm(true)}>
            <img src={a.plusCircle} alt="" width={16} height={16} />
            Zu dieser Weiterbildung anmelden
          </button>
        )}
      </header>
      <div className="wi-pills">
        <button type="button" className={`wi-pill${pill === "details" ? " active" : ""}`} onClick={() => setWissenPill("details")}>
          <Icon src={a.mbEducation} size={20} />
          Bildungsdetails
        </button>
        <button type="button" className={`wi-pill${pill === "teilnehmer" ? " active" : ""}`} onClick={() => setWissenPill("teilnehmer")}>
          <Icon src={a.mOvGroup} size={20} />
          Teilnehmer
        </button>
      </div>
      {pill === "details" ? (
        <div className="wi-card-wrap">
          <AngebotCard angebot={angebot} year={YEAR} wissen />
        </div>
      ) : (
        <div className="hz-table wi-people">
          <StickyScroll>
            <div className="hn-status-table dms-table" role="table" aria-label="Teilnehmer" style={{ ["--st-cols" as string]: "minmax(320px, 636fr) minmax(320px, 754fr)" }}>
              <div className="hn-st-head" role="row">
                {(
                  [
                    ["name", "Mitarbeiter"],
                    ["abt", "Abteilung"],
                  ] as const
                ).map(([key, label]) => (
                  <div className="hn-st-th" role="columnheader" key={key}>
                    <span className="hn-st-label">
                      {label}
                      <ColumnFilter
                        label={label}
                        value={filters[key] ?? ""}
                        samples={[...new Set(people.map((m) => (key === "name" ? m.name : m.abteilung)))]}
                        onChange={(v) => setFilters((f) => ({ ...f, [key]: v }))}
                      />
                    </span>
                    <input className="col-input" aria-label={`${label} filtern`} {...filterInputProps(filters[key], (v) => setFilters((f) => ({ ...f, [key]: v })))} />
                  </div>
                ))}
              </div>
              {shown.map((m) => (
                <div key={m.name} className="hn-st-row wi-prow" role="row">
                  <div>
                    <span className="hr-person">
                      <span className="hrm-person">
                        {m.photo ? <img src={m.photo} alt="" /> : <span className="hrm-person-blank" />}
                        <span>
                          <strong>{m.name}</strong>
                          <small>{m.role}</small>
                        </span>
                      </span>
                      <button type="button" className="hz-open" aria-label={`${m.name} öffnen`} title="Im Mitarbeiter öffnen" onClick={() => openMitarbeiter(slugOf(m.name))}>
                        <img src={a.openTab} alt="" width={15} height={15} />
                      </button>
                    </span>
                  </div>
                  <div className="wi-abt">
                    <span>{m.abteilung}</span>
                    <RowMenu label={`Aktionen für ${m.name}`} items={[{ label: "Mitarbeiter öffnen", icon: a.openTab, onSelect: () => openMitarbeiter(slugOf(m.name)) }]} />
                  </div>
                </div>
              ))}
              {!shown.length ? <p className="dms-empty">{people.length ? "Keine Teilnehmer gefunden." : "Noch niemand zu dieser Weiterbildung angemeldet."}</p> : null}
            </div>
          </StickyScroll>
        </div>
      )}
      {confirm ? (
        <AnmeldenModal
          angebot={angebot}
          onClose={() => setConfirm(false)}
          onConfirm={() => {
            const w = anmelden(ME, angebot.id);
            setConfirm(false);
            setSnack({ message: "Du wurdest erfolgreich zur Weiterbildung angemeldet.", undo: () => abmelden(w) });
          }}
        />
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
    </section>
  );
}

/** Figma "Anmelden Overlay": the Bildungsangebot card (Location), Abbrechen / Bestätigen. */
function AnmeldenModal({ angebot, onClose, onConfirm }: { angebot: Angebot; onClose: () => void; onConfirm: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return createPortal(
    <div className="umw-modal wi-modal" role="dialog" aria-label="Weiterbildung anmelden">
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="umw-body wi-modal-body">
        <header className="review-titlebar">
          <span className="review-titlebar-label">
            <img src={a.plusCircle} alt="" width={14} height={14} className="wi-white" />
            Weiterbildung anmelden
          </span>
          <button type="button" className="review-titlebar-close" aria-label="Schließen" onClick={onClose}>
            <Icon src={a.iconCloseDark} size={12} />
          </button>
        </header>
        <div className="wi-modal-content">
          <div className="wi-modal-title">
            <span className="wi-modal-icon">
              <img src={a.plusCircle} alt="" width={18} height={18} />
            </span>
            <span>
              <strong>Weiterbildung anmelden</strong>
              <span>{angebot.titel}</span>
            </span>
          </div>
          <AngebotCard angebot={angebot} year={YEAR} wissen place="Location" />
        </div>
        <footer className="wb-review-foot">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn-primary" onClick={onConfirm}>
            Bestätigen
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
