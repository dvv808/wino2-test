import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import * as a from "../assets/index";
import calendarIcon from "../assets/termin/calendar.svg";
import docMissing from "../assets/termin/doc-missing.svg";
import groupExtern from "../assets/termin/group-extern.svg";
import groupWinter from "../assets/termin/group-winter.svg";
import inviteConfirm from "../assets/termin/invite-confirm.svg";
import inviteDeclined from "../assets/termin/invite-declined.svg";
import invitePending from "../assets/termin/invite-pending.svg";
import location from "../assets/termin/location.svg";
import video from "../assets/termin/video.svg";
import { hhmm, type CalendarEntry } from "../home/calendar/calendarData";
import { Field, Text } from "../person/forms";
import { Icon } from "../ui";
import { dokuStatus, longDay, timeRange, TYP, type InviteStatus, type Reise, type Termin, type Teilnehmer } from "./termine";

export const INVITE_ICON: Record<InviteStatus, string> = { zugesagt: inviteConfirm, offen: invitePending, abgesagt: inviteDeclined };
const INVITE_LABEL: Record<InviteStatus, string> = { zugesagt: "Zugesagt", offen: "Noch keine Antwort", abgesagt: "Abgesagt" };
export const TERMIN_ICONS = { calendarIcon, docMissing, groupExtern, groupWinter, location, video };

/** One invited person: status icon + name, coloured like Figma (green zugesagt, red abgesagt). */
export function InviteRow({ p }: { p: Teilnehmer }) {
  return (
    <li className={`tm-invite ${p.status}`} title={INVITE_LABEL[p.status]}>
      <img src={INVITE_ICON[p.status]} alt={INVITE_LABEL[p.status]} width={16} height={16} />
      {p.name}
      {p.host ? " (Host)" : ""}
    </li>
  );
}

/** Reisezeit Assistent (Figma): Abfahrt → dieser Termin → Ankunft, then Reisezeit, Kilometer, Diäten, Fahrzeug. */
export function ReiseAssistent({ t }: { t: Termin }) {
  const r = t.reise as Reise;
  const h = Math.floor(r.minuten / 60);
  const m = r.minuten % 60;
  return (
    <section className="tm-reise">
      <h3>Reisezeit Assistent</h3>
      <ol className="tm-route">
        <li>
          <i className="tm-route-dot" />
          <span>{hhmm(r.abfahrt)} Uhr</span>
          <u>{r.abfahrtOrt}</u>
        </li>
        <li className="this">
          <i className="tm-route-dot" />
          <span>
            <strong>{timeRange(t.entry)} Uhr</strong>
            <small>Dieser Termin</small>
          </span>
          <strong className="tm-route-place">
            <u>{t.kunde ?? t.title}</u>
            {t.ort ? <u>{t.ort}</u> : null}
          </strong>
        </li>
        <li>
          <i className="tm-route-dot" />
          <span>{hhmm(r.ankunft)} Uhr</span>
          <u>{r.ankunftOrt}</u>
        </li>
      </ol>
      <dl className="tm-reise-sum">
        <dt>Reisezeit Gesamt:</dt>
        <dd>{h ? `${h} ${h === 1 ? "Stunde" : "Stunden"}` : ""}{h && m ? " " : ""}{m ? `${m} Min.` : ""}</dd>
        <dt>Kilometer:</dt>
        <dd>{r.km}km</dd>
        <dt>Diäten:</dt>
        <dd>EUR {r.diaeten.toFixed(2).replace(".", ",")}</dd>
        <dt>Fahrzeug:</dt>
        <dd>{r.fahrzeug}</dd>
      </dl>
    </section>
  );
}

/**
 * Termin overlay in the Kalender (Figma Wino 19623:319209): Typ dot + label, Kunde link, "Beratungsoberfläche öffnen"
 * (only with a Wino partner), Termin-Info | Reisezeit (only with a Reise), Bearbeiten / Löschen (own calendar).
 */
export function TerminPopover({
  t,
  today,
  side,
  up,
  readOnly,
  onClose,
  onOpenView,
  onOpenKunde,
  onEdit,
  onDelete,
  extra,
}: {
  t: Termin;
  today: string;
  side: "left" | "right";
  up: boolean;
  readOnly?: boolean;
  /** More links under the Terminoberfläche link (Weiterbildung: IDD Stunden eintragen). */
  extra?: ReactNode;
  onClose: () => void;
  onOpenView: () => void;
  onOpenKunde: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLSpanElement>(null);
  const [tab, setTab] = useState<"info" | "reise">("info");
  // Fixed layer next to the entry, kept inside the viewport (the week scrolls, so it follows it).
  const [pos, setPos] = useState<{ left: number; top: number; arrow: number; side: "left" | "right" } | null>(null);
  useLayoutEffect(() => {
    const place = () => {
      const at = anchor.current?.getBoundingClientRect();
      const card = ref.current;
      if (!at || !card) return;
      const w = card.offsetWidth;
      const h = card.offsetHeight;
      let s = side;
      if (s === "right" && at.left + 12 + w > window.innerWidth - 8) s = "left";
      if (s === "left" && at.left - 12 - w < 8) s = "right";
      const left = s === "right" ? at.left + 12 : at.left - 12 - w;
      const want = up ? at.top - h + 60 : at.top - 10;
      const top = Math.max(8, Math.min(want, window.innerHeight - h - 8));
      const arrow = Math.max(18, Math.min(at.top + 14 - top, h - 34));
      setPos({ left, top, arrow, side: s });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [side, up, tab]);
  useEffect(() => {
    const down = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onClose();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const timer = window.setTimeout(() => document.addEventListener("mousedown", down), 0);
    document.addEventListener("keydown", key);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [onClose]);
  const typ = TYP[t.typ];
  const doku = dokuStatus(t, today);
  return (
    <>
    <span ref={anchor} className="tm-pop-anchor" />
    {createPortal(
    <div
      ref={ref}
      className={`tm-pop ${pos?.side ?? side}`}
      style={pos ? ({ left: pos.left, top: pos.top, "--tm-arrow": `${pos.arrow}px` } as CSSProperties) : { visibility: "hidden" }}
      role="dialog" aria-label={`${typ.label} ${t.kunde ?? t.title}`} onClick={(e) => e.stopPropagation()}>
      <header className="tm-pop-head">
        <i className="tm-dot" style={{ background: typ.dot }} />
        <span>
          <strong>{typ.label}</strong>
          {t.kunde ? (
            t.partnerId ? (
              <button type="button" className="tm-link" onClick={onOpenKunde}>
                {t.kunde}
              </button>
            ) : (
              <span>{t.kunde}</span>
            )
          ) : (
            <span>{t.title}</span>
          )}
        </span>
      </header>
      {/* Every Termin has its Oberfläche (Kundentermine in the partner file, the rest in Home → Planner). */}
      <button type="button" className="tm-link tm-pop-open" onClick={onOpenView}>
        {typ.oberflaeche}
      </button>
      {extra}
      <div className="tm-pop-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "info"} className={tab === "info" ? "active" : ""} onClick={() => setTab("info")}>
          Termin-Info
        </button>
        <button type="button" role="tab" aria-selected={tab === "reise"} className={tab === "reise" ? "active" : ""} disabled={!t.reise} title={t.reise ? undefined : "Keine Reise zu diesem Termin"} onClick={() => setTab("reise")}>
          Reisezeit
        </button>
      </div>
      {tab === "reise" && t.reise ? (
        <ReiseAssistent t={t} />
      ) : (
        <div className="tm-pop-rows">
          <p className="tm-row">
            <img src={calendarIcon} alt="" width={26} height={26} />
            <span>
              {longDay(t.entry.day)}
              <br />
              {timeRange(t.entry)}
            </span>
          </p>
          {doku === "offen" ? (
            <button type="button" className="tm-row alert" onClick={onOpenView}>
              <img src={docMissing} alt="" width={26} height={26} />
              <u>Status: Dokum. nicht abgeschlossen</u>
            </button>
          ) : doku === "abgeschlossen" ? (
            <p className="tm-row done">
              <img src={inviteConfirm} alt="" width={20} height={20} />
              <span>Status: Dokumentation abgeschlossen</span>
            </p>
          ) : null}
          {t.ort ? (
            <p className="tm-row">
              <img src={location} alt="" width={26} height={26} />
              <u title={t.ort}>{t.ort}</u>
            </p>
          ) : null}
          {t.teams ? (
            <p className="tm-row">
              <img src={video} alt="" width={26} height={26} />
              <u>{t.teams}</u>
            </p>
          ) : null}
          <div className="tm-row group">
            <img src={groupWinter} alt="" width={26} height={26} />
            <div>
              <strong>Teilnehmer Winter</strong>
              <ul>
                {t.winter.map((p) => (
                  <InviteRow key={p.name} p={p} />
                ))}
              </ul>
            </div>
          </div>
          {t.extern.length ? (
            <div className="tm-row group">
              <img src={groupExtern} alt="" width={26} height={26} />
              <div>
                <strong>Teilnehmer Extern</strong>
                <ul>
                  {t.extern.map((p) => (
                    <InviteRow key={p.name} p={p} />
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
        </div>
      )}
      {readOnly ? null : (
        <footer className="tm-pop-foot">
          <button type="button" onClick={onEdit}>
            <Icon src={a.edit} size={16} />
            Bearbeiten
          </button>
          <button type="button" className="danger" onClick={onDelete}>
            <Icon src={a.trash} size={16} />
            Löschen
          </button>
        </footer>
      )}
    </div>,
    document.body,
    )}
    </>
  );
}

const toMin = (v: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};

/** "Termin bearbeiten": Titel, Datum, Von / Bis, Ort, Teams (workflow input style). */
export function TerminEditModal({ entry, onClose, onSave }: { entry: CalendarEntry; onClose: () => void; onSave: (e: CalendarEntry) => void }) {
  const [title, setTitle] = useState(entry.title);
  const [day, setDay] = useState(entry.day);
  const [von, setVon] = useState(hhmm(entry.start));
  const [bis, setBis] = useState(hhmm(entry.end));
  const [ort, setOrt] = useState(entry.ort ?? "");
  const [teams, setTeams] = useState(!!entry.teams);
  const start = toMin(von);
  const end = toMin(bis);
  const error = Number.isNaN(start) || Number.isNaN(end) ? "Bitte Uhrzeit wie 08:30 eingeben." : start >= end ? "Die Endzeit muss nach der Startzeit liegen." : !day ? "Bitte ein Datum wählen." : "";
  return (
    <div className="wmodal" role="dialog" aria-label="Termin bearbeiten">
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="wmodal-body tm-edit">
        <button type="button" className="wmodal-close" aria-label="Schließen" onClick={onClose}>
          <img src={a.iconCloseDark} alt="" width={16} height={16} />
        </button>
        <h2>Termin bearbeiten</h2>
        <Field label="Titel">
          <Text value={title} onChange={setTitle} />
        </Field>
        <Field label="Datum">
          <input className="text-field" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        </Field>
        <div className="tm-edit-times">
          <Field label="Von">
            <Text value={von} onChange={setVon} placeholder="08:00" />
          </Field>
          <Field label="Bis">
            <Text value={bis} onChange={setBis} placeholder="09:00" />
          </Field>
        </div>
        <Field label="Ort">
          <Text value={ort} onChange={setOrt} placeholder="Ohne Ort (online)" />
        </Field>
        <label className="tm-edit-check">
          <input type="checkbox" checked={teams} onChange={(e) => setTeams(e.target.checked)} />
          Teams-Besprechung
        </label>
        {error ? <p className="tm-edit-error">{error}</p> : null}
        <footer className="wmodal-foot centered">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={!!error || !title.trim()}
            onClick={() => onSave({ ...entry, title: title.trim(), day, start, end, ort: ort.trim() || undefined, teams: teams || undefined })}
          >
            Speichern
          </button>
        </footer>
      </div>
    </div>
  );
}
