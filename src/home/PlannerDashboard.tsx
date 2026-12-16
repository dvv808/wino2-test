import { useEffect, useMemo, useRef, useState } from "react";
import * as a from "../assets/index";
import { contactOf } from "../manager/MitarbeiterCard";
import { stammOf, w1BlocksInputOf } from "../manager/MitarbeiterProfil";
import { useInfra } from "../manager/infrastruktur";
import { notesOf } from "../notes/notesStore";
import { getPartner, partnerKind, partnerKindText } from "../person/partners";
import { mePhoto } from "../photos";
import { IDD_SOLL, iddOf, iddStand, hasIdd, onWeiterbildungChange, weiterbildungenOf } from "../manager/weiterbildung";
import { ME_MEMBER } from "../mein-bereich/MeinProfil";
import { bigMoney, euro, premiumOf } from "../person/PartnerDashboardCards";
import { isDeleted, openTermin, terminForEntry, useTermine } from "../termine/termine";
import { useWorkflow } from "../workflow";
import { addDays, hhmm, placeInLanes, type CalendarEntry } from "./calendar/calendarData";
import { Icon } from "../ui";
import { seedKalenderWeek } from "./calendar/yearSeed";
import { vertraegeRows } from "./vertraegeData";

const ME = "Julia Atkinson";
const MONATE = ["Jänner", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const TAGE = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const isoToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const dmy = (iso: string) => iso.split("-").reverse().join(".");

/** Progress line of the Figma cards: track with end knobs, filled part up to `part` (0–1). */
function Track({ part, tone, from, to }: { part: number; tone: "green" | "yellow"; from: string; to: string }) {
  const p = Math.max(0, Math.min(1, part));
  return (
    <div className="pl-track">
      <div className="pl-track-line">
        <span className="pl-knob" />
        <span className={`pl-fill ${tone}`} style={{ width: `calc(${p * 100}% - 20px)` }} />
        <span className={`pl-dot ${tone}`} style={{ left: `calc(${p * 100}% - 10px)` }} />
        <span className="pl-knob end" />
      </div>
      <div className="pl-track-labels">
        <small>{from}</small>
        <small>{to}</small>
      </div>
    </div>
  );
}

/** Controlling: the Bestand the user looks after as Kundenberaterin (Prämie, Bestandszuwachs this year). */
function Controlling({ today }: { today: string }) {
  const { ashleyConverted } = useWorkflow();
  const { praemie, zuwachs, count } = useMemo(() => {
    const rows = vertraegeRows(ashleyConverted).filter((r) => r.berater === ME && r.status !== "Storniert");
    const sum = rows.reduce((n, r) => n + premiumOf(r.key, r.kunde.company), 0);
    // Zuwachs: the contracts due for renewal this year that were kept (Laufzeit ends this year or later).
    const year = +today.slice(0, 4);
    const kept = rows.filter((r) => +r.bis.slice(-4) === year);
    return { praemie: sum, zuwachs: kept.reduce((n, r) => n + premiumOf(r.key, r.kunde.company), 0), count: rows.length };
  }, [ashleyConverted, today]);
  const money = bigMoney(praemie);
  const start = `${today.slice(0, 4)}-01-01`;
  const part = (new Date(today).getTime() - new Date(start).getTime()) / (365 * 864e5);
  return (
    <section className="pd-card pl-card">
      <header className="pd-card-head">
        <h2>Controlling</h2>
        <span className="pl-sub">{count} Verträge im Bestand</span>
      </header>
      <div className="pl-ctrl">
        <div className="pd-stat left pl-praemie">
          <img className="pd-stat-lines" src={a.pdLinesLeft} alt="" />
          <img className="pd-stat-icon" src={a.pdAssets} alt="" width={49} height={49} />
          <strong className="pd-big">
            {money.value}
            <span>{money.unit}</span>
          </strong>
          <span>Prämie</span>
          <small>seit {dmy(start)}</small>
        </div>
      </div>
      <div className="pl-row">
        <span>Bestandszuwachs</span>
        <strong className="pl-amount green">€ {euro(zuwachs)}</strong>
      </div>
      <Track part={part} tone="green" from={dmy(start)} to={dmy(today)} />
    </section>
  );
}

/** Bildungsübersicht: this year's hours (Bildung intern, IDD Modul 1 / 2) against the IDD Soll. */
function Bildung({ today, onOpen }: { today: string; onOpen: () => void }) {
  const [, bump] = useState(0);
  useEffect(() => onWeiterbildungChange(() => bump((n) => n + 1)), []);
  const year = today.slice(0, 4);
  const items = weiterbildungenOf(ME_MEMBER).filter((w) => w.day.startsWith(year));
  const stand = iddStand(items);
  const intern = items
    .filter((w) => !hasIdd(w) && w.status === "abgeschlossen")
    .reduce((n, w) => {
      const [h1, m1] = w.von.split(":").map(Number);
      const [h2, m2] = w.bis.split(":").map(Number);
      return n + Math.max(0, (h2 * 60 + m2 - h1 * 60 - m1) / 60);
    }, 0);
  const total = stand.total + Math.round(intern);
  const done = items.filter((w) => iddOf(w) > 0).length;
  const h = (n: number) => `${Math.round(n * 10) / 10}`.replace(".", ",");
  return (
    <section className="pd-card pl-card">
      <header className="pd-card-head">
        <h2>Bildungsübersicht</h2>
        <button type="button" className="hn-link pl-link" onClick={onOpen}>
          Meine Weiterbildungen
        </button>
      </header>
      <div className="pl-row">
        <span>Stunden</span>
        <strong className="pl-amount yellow">
          {h(total)}
          <i>/</i>
          <small>
            {IDD_SOLL}
            <em>stunden</em>
          </small>
        </strong>
      </div>
      <Track part={total / IDD_SOLL} tone="yellow" from="0 Stunden" to={`${IDD_SOLL} Stunden (Soll)`} />
      <div className="pl-tiles">
        {[
          [intern, "Bildung intern", "Abgeschlossene Weiterbildungen ohne IDD-Stunden"],
          [stand.m1, "Modul 1", `IDD Modul 1: ${h(stand.m1)} von 5 Stunden`],
          [stand.m2, "Modul 2", `IDD Modul 2: ${h(stand.m2)} von 10 Stunden`],
        ].map(([n, label, tip]) => (
          <div className="pl-tile" key={label as string} title={tip as string}>
            <img className="pd-stat-lines" src={a.pdLinesLeft} alt="" />
            <strong className="pl-tile-num">{h(n as number)}h</strong>
            <span>
              {label}
              <img src={a.infoRing20} alt="" width={14} height={14} />
            </span>
          </div>
        ))}
      </div>
      <p className="pl-foot">
        {done} {done === 1 ? "Weiterbildung" : "Weiterbildungen"} mit IDD-Stunden {year}
      </p>
    </section>
  );
}

const FROM = 6 * 60;
const TO = 20 * 60;
const HOUR = 54;

/** Today in the user's Kalender (Figma 18413:112187): hours 06–19, now line, Termine open their Terminansicht. */
function Heute({ today, onKalender }: { today: string; onKalender: () => void }) {
  useTermine();
  const { openPartner, openHome } = useWorkflow();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  // ‹ Heute › as in the Kalender header: step through the days, Heute jumps back.
  const [day, setDay] = useState(today);
  const seed = useMemo(() => seedKalenderWeek(day, today, null), [day, today]);
  const mine = (e: { calendar: string; day: string }) => e.calendar === "lucy" && e.day === day;
  const entries = seed.entries.filter((e) => mine(e) && !isDeleted(e.id) && e.end > FROM && e.start < TO);
  const allDay = seed.allDay.filter(mine);
  const placed = placeInLanes(entries.filter((e) => e.kind !== "reise"));
  const scroller = useRef<HTMLDivElement>(null);
  // Opens at the current hour (or the first entry), as the Kalender does.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const first = placed[0]?.start ?? 8 * 60;
    const at = (day === today ? Math.min(minutes, first) : first) - 60;
    el.scrollTop = ((Math.max(FROM, at) - FROM) / 60) * HOUR;
  }, [day]);
  const d = new Date(`${day}T12:00:00`);
  const minutes = now.getHours() * 60 + now.getMinutes();
  const top = (m: number) => ((Math.max(FROM, Math.min(TO, m)) - FROM) / 60) * HOUR;

  const open = (e: CalendarEntry) => {
    if (e.kind !== "termin") return onKalender();
    const trip = entries.find((x) => x.kind === "reise" && x.start <= e.start && x.end >= e.end) ?? null;
    const t = terminForEntry(e, trip);
    openTermin(t, trip);
    if (t.partnerId) openPartner(t.partnerId);
    else openHome("Planner", "Kalender");
  };

  return (
    <section className="pd-card pl-day">
      <header className="pd-card-head">
        <h2>
          {TAGE[d.getDay()]} {String(d.getDate()).padStart(2, "0")}. {MONATE[d.getMonth()]} {d.getFullYear()}
        </h2>
        <button type="button" className="hn-link pl-link" onClick={onKalender}>
          Mein Kalender
        </button>
      </header>
      <div className="kal-nav pl-day-nav">
        <button type="button" aria-label="Zurück" onClick={() => setDay(addDays(day, -1))}>
          <Icon src={a.chevronDark} size={14} className="kal-prev" />
        </button>
        <button type="button" className={day === today ? "kal-today on" : "kal-today"} onClick={() => setDay(today)}>
          Heute
        </button>
        <button type="button" aria-label="Weiter" onClick={() => setDay(addDays(day, 1))}>
          <Icon src={a.chevronDark} size={14} className="kal-next" />
        </button>
      </div>
      {allDay.length ? (
        <div className="pl-allday">
          {allDay.map((x) => (
            <span key={x.id} className="pl-allday-item">
              {x.title}
            </span>
          ))}
        </div>
      ) : null}
      <div className="pl-grid-scroll" ref={scroller}>
        <div className="pl-grid" style={{ height: ((TO - FROM) / 60) * HOUR }}>
          {Array.from({ length: (TO - FROM) / 60 }, (_, i) => (
            <div className="pl-hour" key={i} style={{ top: i * HOUR }}>
              <small>{hhmm(FROM + i * 60)}</small>
            </div>
          ))}
          {entries.filter((e) => e.kind === "reise").map((e) => (
              <div className="pl-trip" key={e.id} style={{ top: top(e.start), height: top(e.end) - top(e.start) }}>
                <span className="pl-chip">
                  {e.abfahrt ?? "Abfahrt"} {hhmm(e.start)}
                </span>
                <span className="pl-chip end">
                  {e.ankunft ?? "Ankunft"} {hhmm(e.end)}
                </span>
              </div>
          ))}
          {placed.map((e) => (
              <button
                type="button"
                className={`pl-entry ${e.kind}${e.end - e.start <= 45 ? " short" : ""}`}
                key={e.id}
                style={{
                  top: top(e.start),
                  height: Math.max(26, top(e.end) - top(e.start) - 2),
                  left: `calc(10px + (100% - 18px) * ${e.lane / e.lanes})`,
                  width: `calc((100% - 18px) / ${e.lanes} - 4px)`,
                  right: "auto",
                }}
                onClick={() => open(e)}
              >
                <strong>{hhmm(e.start)}</strong>
                <span>{e.title}</span>
              </button>
          ))}
          {day === today && minutes >= FROM && minutes <= TO ? (
            <div className="pl-now" style={{ top: top(minutes) }}>
              <small>{hhmm(minutes)}</small>
            </div>
          ) : null}
          {!entries.length ? <p className="pl-free">{day === today ? "Heute keine Termine." : "Keine Termine."}</p> : null}
        </div>
      </div>
    </section>
  );
}


/** Planner profile card (Figma 18413:112187): the partner dashboard card for the logged-in user, with the employer
    address, Portal / Notizen / Dokumente tiles, Informationen (Position, Personalnummer) and the Firma contact folder. */
function PlannerProfile({ onPage }: { onPage: (page: string) => void }) {
  const { setHomeNav, ashleyConverted } = useWorkflow();
  useInfra();
  const person = ME_MEMBER;
  const { phone, mail } = contactOf(person);
  const stamm = stammOf(person);
  const privat = [...stamm.phones, ...stamm.mails].filter((c) => c.value && c.value.trim() && c.value.trim() !== "-").length;
  const kind = partnerKindText(partnerKind(getPartner("julia"), ashleyConverted));
  const notes = notesOf(`ma:${ME}`).length;
  const position = person.anstellung?.position || person.role;
  const short = person.role.match(/\(([^)]+)\)/)?.[1] ?? person.role.split(/\s+/)[0];
  return (
    <section className="pd-card pd-profile pl-profile">
      <div className="pd-identity">
        <h1 title={person.name}>{person.name}</h1>
        <span className="pl-chips">
          <span className="pd-chip type-kunde">Mitarbeiterin</span>
          <span className="pd-chip type-interessent">{kind === "Kunde" ? "Kundin" : kind === "Interessent" ? "Interessentin" : kind}</span>
        </span>
        <span className="pd-avatar pd-avatar-dark pl-avatar">
          <img className="pd-avatar-rings" src={a.pdAvatarRings} alt="" />
          <img className="pl-avatar-photo" src={mePhoto(person.photo || a.empLucy)} alt="" />
          <span className="ma-online" aria-label="Online">
            <img src={a.statusDot} alt="" />
          </span>
        </span>
        <p className="pd-meta">
          Winter Versicherungsmakler Ges.m.b.H.
          <br />
          Obere Klaus 244
          <br />
          A-8970 Schladming
        </p>
        <div className="pd-tiles">
          <button type="button" className="pd-tile" onClick={() => onPage("Profil")}>
            <Icon src={a.globe} size={22} />0 Portal
          </button>
          <button type="button" className="pd-tile" onClick={() => setHomeNav({ area: "Planner", page: "Notizblock" })}>
            <Icon src={a.notes} size={22} />
            {notes} Notizen
          </button>
          <button type="button" className="pd-tile" onClick={() => setHomeNav({ area: "Planner", page: "Meine Dateien" })}>
            <Icon src={a.folder} size={22} />
            Dokumente
          </button>
        </div>
      </div>
      <div className="pd-switch-wrap pl-info">
        <h3>Informationen</h3>
        <div className="pl-facts">
          <span>
            <small>Position</small>
            {position}
          </span>
          <span>
            <small>Personalnummer</small>
            {w1BlocksInputOf(person).personalnummer}
          </span>
        </div>
        <div className="pd-folder">
          <span className="pd-folder-tab pl-folder-tab">
            {stamm.titelVor ? `${stamm.titelVor} ${person.name}` : person.name} ({short})
          </span>
          <div className="pd-folder-body">
            <div className="pd-contact-row">
              <span className="pd-contact-icon">
                <Icon src={a.phone} size={18} />
              </span>
              Firma
              <strong>{phone}</strong>
            </div>
            <div className="pd-contact-row">
              <span className="pd-contact-icon">
                <Icon src={a.mail} size={18} />
              </span>
              Firma
              <strong>{mail}</strong>
            </div>
            <div className="pd-contact-row">
              <span className="pd-contact-icon">
                <Icon src={a.navChat} size={18} />
              </span>
              Firma
              <strong>Wino Chat</strong>
            </div>
          </div>
        </div>
        {privat > 0 ? (
          <button type="button" className="hn-link pd-more" onClick={() => onPage("Profil")}>
            +{privat} weitere {privat === 1 ? "Kontakt" : "Kontakte"}
          </button>
        ) : null}
      </div>
    </section>
  );
}

/** Home → Planner → Dashboard (Wino - Concepts 18413:112187): profile card, Controlling, Bildungsübersicht, today. */
export function PlannerDashboard() {
  const { setHomeNav, setMeinBereichNav, openMeinBereich } = useWorkflow();
  const today = isoToday();
  const meinBereich = (page: string) => {
    setMeinBereichNav({ area: "Mein Bereich", page });
    openMeinBereich();
  };
  return (
    <div className="content-shell pd-page pl-page">
      <PlannerProfile onPage={(page) => meinBereich(page)} />
      <div className="pd-column">
        <Controlling today={today} />
        <Bildung today={today} onOpen={() => meinBereich("Weiterbildung")} />
      </div>
      <Heute today={today} onKalender={() => setHomeNav({ area: "Planner", page: "Kalender" })} />
    </div>
  );
}
