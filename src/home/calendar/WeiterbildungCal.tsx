import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as a from "../../assets/index";
import { AuthorNote, Icon } from "../../ui";
import { useWorkflow } from "../../workflow";
import { member } from "../../manager/hrmTeam";
import {
  ANGEBOTE,
  angebotOf,
  hasIdd,
  kalenderWeiterbildungen,
  maStatus,
  terminAendern,
  terminEintragen,
  type Angebot,
  type WbTermin,
  type Weiterbildung,
} from "../../manager/weiterbildung";
import { adresseOf, internOf, mapsUrl, openWissenAngebot } from "../wissen";
import { ReiseFields, defaultReise, reiseErrors, type ReiseTermin } from "./ReiseFields";

/**
 * Weiterbildung in the Kalender (Figma Wino 18526:295214 "Weiterbildung anlegen (Via Kalender)" and "Cal Card", logic
 * 23191:151305 "User im Kalender"): Neuer Termin → Weiterbildung opens the overlay (Bildungsangebot, its details, Datum
 * inside the Zeitraum, Uhrzeit / Ganztags, Ort, Fahrzeug & Reise; Als Entwurf speichern / Speichern). Every Termin is a
 * yellow card in the week; its popover links "IDD Stunden eintragen" and "Terminoberfläche". The side panel lists the
 * Weiterbildungen (Ausstehend | Abgeschlossen) with HR's comments.
 */

const pad = (n: number) => String(n).padStart(2, "0");
const dmy = (day: string) => day.split("-").reverse().join(".");
const TIMES = Array.from({ length: (22 - 6) * 4 + 1 }, (_, i) => `${pad(6 + Math.floor(i / 4))}:${pad((i % 4) * 15)}`);
const WOCHENTAG = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const longDate = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return `${WOCHENTAG[date.getDay()]} ${d}. ${date.toLocaleDateString("de-AT", { month: "long" })} ${y}`;
};

/** "Modulstunden: Nicht abgeschlossen / Abgeschlossen" (Figma sticky): only on courses with Modulstunden. */
export function ModulMarker({ w }: { w: Weiterbildung }) {
  if (!hasIdd(w)) return null;
  const done = w.status === "abgeschlossen";
  const label = done ? "Modulstunden: Abgeschlossen" : "Modulstunden: Nicht abgeschlossen";
  return <img className="kal-status" src={done ? a.calDocApproved : a.calDocRejected} alt={label} title={label} />;
}

/* ---------- Weiterbildungsdetails (the Bildungsangebot snippet) ---------- */

/**
 * `wissen`: the Home → Wissen look (Figma Wino 18526:296985): title "Allgemein", wider, no Erstellt / IDD rows, the second
 * block captioned `place` ("Weitere Info" on the page, "Location" in the Anmelden overlay), address as a Maps link.
 */
export function AngebotCard({ angebot, year, wissen, place = "Weitere Info" }: { angebot: Angebot; year: number; wissen?: boolean; place?: string }) {
  const [menu, setMenu] = useState(false);
  const { openHome } = useWorkflow();
  const rows: [string, React.ReactNode][] = [
    ...(wissen ? [] : ([["Erstellt von am", `${angebot.erstellt.by}, ${dmy(angebot.erstellt.at)}`]] as [string, React.ReactNode][])),
    ["Titel", angebot.titel],
    ["Art", `${internOf(angebot) ? "Intern" : "Extern"} — ${angebot.art.replace(" mit Lernerfolg", "")}`],
    ["Arbeitszeit", `Gilt als Arbeitszeit: ${angebot.arbeitszeit ? "Ja" : "Nein"}`],
    ["Anbieter", angebot.anbieter],
    ...(angebot.website
      ? ([
          [
            "Website",
            <a href={angebot.website} target="_blank" rel="noreferrer">
              {angebot.website}
            </a>,
          ],
        ] as [string, React.ReactNode][])
      : []),
    ["Qual. Anbieter", angebot.qualifiziert ? "Ja" : "Nein"],
    ...(wissen ? [] : ([[
      "IDD Stunden",
      hasIdd({ soll1: angebot.soll1, soll2: angebot.soll2 } as Weiterbildung)
        ? `Modul 1: ${angebot.soll1} h · Modul 2: ${angebot.soll2} h`
        : angebot.lernerfolg
          ? "Keine – Abschluss über Lernerfolgskontrolle"
          : "Keine",
    ]] as [string, React.ReactNode][])),
    [
      "Anhänge",
      <span className="wbc-file">
        <img src={a.kmPdf} alt="" width={14} height={16} />
        <u>infobroschuere.pdf</u>
      </span>,
    ],
  ];
  return (
    <div className={`wbc-card${wissen ? " wissen" : ""}`}>
      <header>
        <Icon src={a.mbEducation} size={wissen ? 22 : 18} />
        {wissen ? "Allgemein" : "Weiterbildungsdetails"}
        <span className="wbc-menu">
          <button type="button" aria-label="Weitere Aktionen" onClick={() => setMenu(!menu)}>
            <Icon src={a.contextMenu} size={wissen ? 22 : 18} />
          </button>
          {menu ? (
            <span className="wbc-menu-pop" role="menu">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(false);
                  openWissenAngebot(angebot.id);
                  openHome("Wissen", "Weiterbildungen");
                }}
              >
                Im Wissen öffnen
              </button>
            </span>
          ) : null}
        </span>
      </header>
      <small className="wbc-cap">Allgemeine Infos</small>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {angebot.beschreibung ? (
        <div className="wbc-desc">
          <small>Beschreibung</small>
          <p>{angebot.beschreibung}</p>
        </div>
      ) : null}
      <i className="wbc-line" />
      <small className="wbc-cap">{place}</small>
      <dl>
        <div>
          <dt>Datum</dt>
          <dd>{angebot.fix ? dmy(`${year}-${angebot.fix}`) : `${dmy(`${year}-${angebot.von}`)} - ${dmy(`${year}-${angebot.bis}`)}`}</dd>
        </div>
        <div>
          <dt>Adresse</dt>
          <dd>
            {wissen ? (
              <a href={mapsUrl(angebot)} target="_blank" rel="noreferrer">
                {adresseOf(angebot).join(", ")}
              </a>
            ) : (
              <u>{angebot.ort}</u>
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}

export function AngebotDetails({ w, onClose }: { w: Weiterbildung; onClose: () => void }) {
  const angebot = angebotOf(w.angebot);
  return createPortal(
    <div className="umw-modal wbc-modal" role="dialog" aria-label="Weiterbildungsdetails">
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="umw-body wbc-body">
        <header className="review-titlebar">
          <span className="review-titlebar-label">
            <i className="wbc-dot" />
            Weiterbildung
          </span>
          <button type="button" className="review-titlebar-close" aria-label="Schließen" onClick={onClose}>
            <Icon src={a.iconCloseDark} size={12} />
          </button>
        </header>
        <div className="wbc-content">{angebot ? <AngebotCard angebot={angebot} year={Number(w.day.slice(0, 4))} /> : <p>{w.titel}</p>}</div>
        <footer className="wb-review-foot centered">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Schließen
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

/* ---------- Weiterbildung anlegen (Neuer Termin → Weiterbildung) ---------- */

export function WbAnlegenModal({
  person,
  start,
  edit,
  onClose,
  onSaved,
}: {
  person: string;
  /** Day the overlay starts on (the Kalender's shown day). */
  start?: string;
  /** Bearbeiten of an existing Termin. */
  edit?: { w: Weiterbildung; termin: WbTermin };
  onClose: () => void;
  onSaved: (w: Weiterbildung, entwurf: boolean) => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [angebotId, setAngebotId] = useState(edit?.w.angebot ?? "");
  const angebot = angebotOf(angebotId);
  const firstDay = edit?.termin.day ?? start ?? today;
  const year = Number(firstDay.slice(0, 4));
  const [d, setD] = useState(firstDay.slice(8, 10));
  const [m, setM] = useState(firstDay.slice(5, 7));
  const [y, setY] = useState(firstDay.slice(0, 4));
  const [ganztags, setGanztags] = useState(edit?.termin.ganztags ?? false);
  const [von, setVon] = useState(edit?.termin.von ?? "08:00");
  const [bis, setBis] = useState(edit?.termin.bis ?? "12:00");
  const [ort, setOrt] = useState(edit?.termin.ort ?? "");
  const [reise, setReise] = useState(Boolean(edit?.termin.reise));
  const [route, setRoute] = useState(() => edit?.termin.reise ?? defaultReise(edit?.termin.von ?? "08:00", edit?.termin.bis ?? "12:00"));
  const [tried, setTried] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  // Picking a Bildungsangebot prefills Ort (and a fixed day, if it has only one).
  useEffect(() => {
    if (!angebot || edit) return;
    setOrt(angebot.ort);
    if (angebot.fix) {
      setD(angebot.fix.slice(3, 5));
      setM(angebot.fix.slice(0, 2));
      setY(String(year));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [angebotId]);

  const day = `${y.padStart(4, "0")}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const validDay = /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(new Date(day).getTime());
  const range = angebot ? { from: `${y}-${angebot.von}`, to: `${y}-${angebot.bis}` } : null;
  const errors = {
    angebot: !angebot ? "Bitte ein Bildungsangebot auswählen." : "",
    datum: !validDay ? "Bitte ein gültiges Datum eingeben." : range && (day < range.from || day > range.to) ? `Das Datum muss im Zeitraum ${dmy(range.from)} - ${dmy(range.to)} liegen.` : "",
    zeit: !ganztags && von >= bis ? "Das Ende muss nach dem Beginn liegen." : "",
    ort: !ort.trim() ? "Bitte einen Ort angeben." : "",
  };
  const tVon = ganztags ? "08:00" : von;
  const tBis = ganztags ? "17:00" : bis;
  const routeErrors = reise ? reiseErrors(route, tVon, tBis) : null;
  const ok = !Object.values(errors).some(Boolean) && !(routeErrors && Object.values(routeErrors).some(Boolean));
  // Reisezeit Assistent: this Termin plus the person's other Weiterbildung Termine that day.
  const sameDay: ReiseTermin[] = [
    ...kalenderWeiterbildungen(member(person)!)
      .flatMap((w) => w.termine.filter((t) => t.day === day && t.id !== edit?.termin.id).map((t) => ({ von: t.ganztags ? "08:00" : t.von, bis: t.ganztags ? "17:00" : t.bis, titel: w.titel, ort: t.ort }))),
    ...(angebot && validDay ? [{ von: tVon, bis: tBis, titel: angebot.titel, ort: ort.trim(), self: true }] : []),
  ].sort((x, y) => x.von.localeCompare(y.von));

  const save = (entwurf: boolean) => {
    setTried(true);
    if (!ok && !(entwurf && angebot)) return;
    const termin = { day: validDay ? day : today, von: tVon, bis: tBis, ort: ort.trim() || angebot!.ort, ganztags: ganztags || undefined, reise: reise ? route : undefined };
    if (edit) {
      terminAendern(edit.w, { ...edit.termin, ...termin }, entwurf);
      onSaved(edit.w, entwurf);
    } else onSaved(terminEintragen(person, angebotId, termin, entwurf), entwurf);
  };
  const err = (key: keyof typeof errors) => (tried && errors[key] ? <small className="wbc-err">{errors[key]}</small> : null);

  return createPortal(
    <div className="umw-modal wbc-modal" role="dialog" aria-label="Weiterbildung">
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="umw-body wbc-body">
        <header className="review-titlebar">
          <span className="review-titlebar-label">
            <i className="wbc-dot" />
            Weiterbildung
          </span>
          <button type="button" className="review-titlebar-close" aria-label="Schließen" onClick={onClose}>
            <Icon src={a.iconCloseDark} size={12} />
          </button>
        </header>
        <div className="wbc-content">
          <div className="wbc-form">
            <h2>Details</h2>
            <label className="wbc-field">
              <span>Bildungsangebot auswählen*</span>
              <span className="wbc-select">
                <select value={angebotId} disabled={Boolean(edit)} onChange={(e) => setAngebotId(e.target.value)}>
                  <option value="">Bitte auswählen</option>
                  {ANGEBOTE.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.titel}
                    </option>
                  ))}
                </select>
                <Icon src={a.chevronDown} size={14} />
              </span>
              {err("angebot")}
            </label>
          </div>
          {angebot ? <AngebotCard angebot={angebot} year={year} /> : null}
          <div className="wbc-form">
            <p className="wbc-hint">
              <img src={a.infoRing20} alt="" width={20} height={20} />
              Du kannst innerhalb des angegebenen Zeitraums Termine selbständig eintragen.
            </p>
            <div className="wbc-field">
              <span>Datum*</span>
              <div className="wbc-date">
                <small>Am</small>
                <input aria-label="Tag" inputMode="numeric" maxLength={2} value={d} onChange={(e) => setD(e.target.value.replace(/\D/g, ""))} />
                <input aria-label="Monat" inputMode="numeric" maxLength={2} value={m} onChange={(e) => setM(e.target.value.replace(/\D/g, ""))} />
                <input aria-label="Jahr" className="year" inputMode="numeric" maxLength={4} value={y} onChange={(e) => setY(e.target.value.replace(/\D/g, ""))} />
                <button type="button" className="wbc-cal" aria-label="Datum wählen" onClick={() => picker.current?.showPicker?.()}>
                  <Icon src={a.calendar} size={18} />
                </button>
                <input
                  ref={picker}
                  type="date"
                  className="wbc-picker"
                  tabIndex={-1}
                  aria-hidden
                  value={validDay ? day : ""}
                  min={range?.from}
                  max={range?.to}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (!v) return;
                    setY(v.slice(0, 4));
                    setM(v.slice(5, 7));
                    setD(v.slice(8, 10));
                  }}
                />
              </div>
              {err("datum")}
            </div>
            <div className="wbc-field">
              <span className="wbc-row">
                Uhrzeit*
                <span className="wbc-toggle">
                  Ganztags
                  <button type="button" role="switch" aria-checked={ganztags} aria-label="Ganztags" className={ganztags ? "sw-switch on" : "sw-switch"} onClick={() => setGanztags(!ganztags)}>
                    <span className="sw-switch-knob" />
                  </button>
                </span>
              </span>
              {ganztags ? null : (
                <>
                  <label className="wbc-time">
                    <small>Beginn</small>
                    <span className="wbc-select">
                      <select value={von} onChange={(e) => setVon(e.target.value)}>
                        {TIMES.map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </select>
                      <Icon src={a.chevronDown} size={14} />
                    </span>
                  </label>
                  <label className="wbc-time">
                    <small>Ende</small>
                    <span className="wbc-select">
                      <select value={bis} onChange={(e) => setBis(e.target.value)}>
                        {TIMES.map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </select>
                      <Icon src={a.chevronDown} size={14} />
                    </span>
                  </label>
                </>
              )}
              {err("zeit")}
            </div>
            <label className="wbc-field">
              <span className="wbc-row">
                Ort*
                <a className="wbc-maps" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ort)}`} target="_blank" rel="noreferrer">
                  Google Maps öffnen
                </a>
              </span>
              <input className="wbc-input" value={ort} onChange={(e) => setOrt(e.target.value)} placeholder="Adresse oder Raum" />
              {err("ort")}
            </label>
            <i className="wbc-line" />
            <div className="wbc-field">
              <span className="wbc-row big">
                Fahrzeug & Reise
                <button type="button" role="switch" aria-checked={reise} aria-label="Fahrzeug & Reise" className={reise ? "sw-switch on" : "sw-switch"} onClick={() => setReise(!reise)}>
                  <span className="sw-switch-knob" />
                </button>
              </span>
              {reise ? <ReiseFields value={route} onChange={setRoute} day={day} termine={sameDay} errors={tried ? routeErrors ?? undefined : undefined} /> : null}
            </div>
            <i className="wbc-line" />
          </div>
        </div>
        <footer className="wb-review-foot">
          <button type="button" className="btn-secondary" onClick={() => save(true)}>
            Als Entwurf speichern
          </button>
          <button type="button" className="btn-primary" onClick={() => save(false)}>
            Speichern
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

/* ---------- the yellow card's popover (Figma "Cal Card") ---------- */

export function WbPopover({
  w,
  termin,
  side,
  up,
  onClose,
  onEinreichen,
  onTermin,
  onEdit,
  onDelete,
}: {
  w: Weiterbildung;
  termin: WbTermin;
  side: "left" | "right";
  up: boolean;
  onClose: () => void;
  onEinreichen: () => void;
  onTermin: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const down = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onClose();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const t = window.setTimeout(() => document.addEventListener("mousedown", down), 0);
    document.addEventListener("keydown", key);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [onClose]);
  const angebot = angebotOf(w.angebot);
  return (
    <div ref={ref} className={`wbc-pop ${side}${up ? " up" : ""}`} role="dialog" aria-label={`Weiterbildung ${w.titel}`} onClick={(e) => e.stopPropagation()}>
      <header>
        <i className="wbc-dot" />
        <span>
          <strong>Weiterbildung{w.entwurf ? " (Entwurf)" : ""}</strong>
          <span>{w.titel}</span>
        </span>
      </header>
      <div className="wbc-pop-links">
        {hasIdd(w) && w.status === "angemeldet" ? (
          <button type="button" className="wb-link" onClick={onEinreichen}>
            IDD Stunden eintragen
          </button>
        ) : null}
        <button type="button" className="wb-link" onClick={onTermin}>
          Terminoberfläche
        </button>
      </div>
      {angebot?.beschreibung ? (
        <p className="wbc-pop-row desc">
          <img src={a.infoRing20} alt="" width={20} height={20} />
          <span>{angebot.beschreibung}</span>
        </p>
      ) : null}
      <p className="wbc-pop-row">
        <img src={a.calendar} alt="" width={18} height={18} />
        <span>
          {longDate(termin.day)}
          <br />
          {termin.ganztags ? "Ganztags" : `${termin.von} - ${termin.bis}`}
        </span>
      </p>
      <p className="wbc-pop-row">
        <img src={a.calPin} alt="" width={12} height={18} />
        <u>{termin.ort}</u>
      </p>
      <footer>
        <button type="button" onClick={onEdit}>
          <Icon src={a.edit} size={16} />
          Bearbeiten
        </button>
        <button type="button" className="danger" onClick={onDelete}>
          <Icon src={a.trash} size={16} />
          Löschen
        </button>
      </footer>
    </div>
  );
}

/** A jump from the widget ("Anzeigen") opens the Kalender on its Weiterbildung panel. */
let panelNext = false;
export const requestWbPanel = () => {
  panelNext = true;
};
export const takeWbPanel = () => {
  const next = panelNext;
  panelNext = false;
  return next;
};

/* ---------- Kalender side panel: Weiterbildung (Figma 23191:151305 "User im Kalender") ---------- */

export function wbCounts(person: string) {
  const m = member(person);
  const list = m ? kalenderWeiterbildungen(m).filter((w) => !w.entwurf && w.day.slice(0, 4) === String(new Date().getFullYear())) : [];
  return {
    ausstehend: list.filter((w) => maStatus(w) !== "abgeschlossen").length,
    abgeschlossen: list.filter((w) => maStatus(w) === "abgeschlossen").length,
    abgelehnt: list.filter((w) => w.abgelehnt).length,
    list,
  };
}

export function WbKalPanel({
  person,
  onBack,
  onEdit,
  onOpen,
  start = "ausstehend",
}: {
  person: string;
  onBack: () => void;
  /** "Weiterbildung editieren" on a rejected one: the Einreichen overlay. */
  onEdit: (w: Weiterbildung) => void;
  /** A card: its Terminansicht. */
  onOpen: (w: Weiterbildung) => void;
  start?: "ausstehend" | "abgeschlossen";
}) {
  const [tab, setTab] = useState(start);
  const { list } = wbCounts(person);
  const shown = useMemo(
    () =>
      list
        .filter((w) => (tab === "abgeschlossen" ? maStatus(w) === "abgeschlossen" : maStatus(w) !== "abgeschlossen"))
        .sort((x, y) => Number(Boolean(y.abgelehnt)) - Number(Boolean(x.abgelehnt)) || x.day.localeCompare(y.day)),
    [list, tab],
  );
  return (
    <div className="kal-akt">
      <button type="button" className="kal-akt-back" onClick={onBack}>
        <span>
          <Icon src={a.chevronDark} size={12} className="kal-prev" />
        </span>
        <u>Zurück</u>
      </button>
      <h2 className="kal-akt-title">
        <img src={a.mbEducation} alt="" width={18} height={18} />
        Weiterbildung
      </h2>
      <div className="kal-akt-tabs" role="tablist">
        {(["ausstehend", "abgeschlossen"] as const).map((t) => (
          <button type="button" role="tab" key={t} aria-selected={tab === t} className={tab === t ? "active" : undefined} onClick={() => setTab(t)}>
            {t === "ausstehend" ? "Ausstehend" : "Abgeschlossen"}
          </button>
        ))}
      </div>
      {shown.length === 0 ? <p className="kal-akt-empty">Keine {tab === "ausstehend" ? "ausstehenden" : "abgeschlossenen"} Weiterbildungen.</p> : null}
      {shown.map((w) => {
        const s = maStatus(w);
        return (
          <article key={w.id} className={`kal-akt-card clickable wbk-card${w.abgelehnt ? " info" : ""}`}>
            <div className="kal-akt-card-main" role="button" tabIndex={0} onClick={() => onOpen(w)}>
              <span className="kal-akt-ico">
                <i className="wbc-dot" />
              </span>
              <span className="kal-akt-text">
                <strong>{w.titel}</strong>
                <small>
                  {w.bisDay && w.bisDay !== w.day ? `${dmy(w.day)} - ${dmy(w.bisDay)}` : dmy(w.day)}
                  <br />
                  {w.termine.length} {w.termine.length === 1 ? "Termin" : "Termine"}
                </small>
              </span>
              <span className="kal-akt-state">
                {s === "abgeschlossen" ? (
                  <>
                    <img src={a.calDocApproved} alt="" width={18} height={18} />
                    Abgeschl.
                  </>
                ) : w.abgelehnt ? (
                  <>
                    <img src={a.calDocRejected} alt="" width={18} height={18} />
                    Abgelehnt
                  </>
                ) : s === "pruefung" ? (
                  <>
                    <img src={a.plausiCheck} alt="" width={18} height={18} />
                    In Prüfung
                  </>
                ) : (
                  <>
                    <img src={a.hoOnhold} alt="" width={18} height={18} />
                    {w.status === "lernerfolg" ? "Lernerfolg" : "Ausstehend"}
                  </>
                )}
              </span>
            </div>
            {w.abgelehnt ? (
              <div className="kal-akt-info">
                <AuthorNote className="kal-akt-note" text={w.abgelehnt.text} name={w.abgelehnt.by} photo={member(w.abgelehnt.by)?.photo} />
                <button type="button" onClick={() => onEdit(w)}>
                  Weiterbildung editieren
                </button>
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
