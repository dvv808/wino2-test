import { usePendingAction } from "../../search/commands";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { mePhoto } from "../../photos";
import * as a from "../../assets/index";
import { Icon, ShelveToggleIcon } from "../../ui";
import {
  DEFAULT_RANGE,
  FULL_RANGE,
  HOUR_PX,
  KALENDER,
  MONTHS,
  WEEKDAYS_SHORT,
  addDays,
  duration,
  headerDate,
  hhmm,
  iso,
  isoWeek,
  parseIso,
  placeBoxes,
  placeDay,
  seedWeek,
  type KalenderOwner,
  topOf,
  weekDays,
  weekStart,
  type CalendarEntry,
} from "./calendarData";
import { AktivitaetenPanel, BeantragungenPanel, counts } from "./Aktivitaeten";
import { HomeofficeModal, HomeofficePopover } from "./HomeofficeUI";
import { MiniMonth } from "./MiniMonth";
import { MonthGrid, YearGrid, useDays } from "./MonthYear";
import { ArbeitszeitModal } from "./ArbeitszeitUI";
import { defaultBlocks, loadArbeitszeiten, onArbeitszeitenChange, saveArbeitszeiten, type Arbeitszeiten } from "./arbeitszeit";
import { subtract, withoutHomeoffice, workMinutes } from "./overlap";
import { ownWorked, seedKalenderWeek, type PersonAbwesenheit } from "./yearSeed";
import { HISTORY } from "../../manager/hrmAntraege";
import { decide, inCalendar, loadAntraege, sollzeit, onFocus, takeFocus, onAntraegeChange, remove, saveAntraege, saveDay, type HomeofficeAntrag } from "./homeoffice";
import { readDayParam, writeDayParam } from "../../mobile/dayParam";
import { useWorkflow } from "../../workflow";
import { Snackbar } from "../../ui";
import { member } from "../../manager/hrmTeam";
import { ME } from "../../chat/chatStore";
import { findWeiterbildung, hasIdd, kalenderWeiterbildungen, onWeiterbildungChange, patchOf, restorePatch, terminLoeschen, type WbTermin, type Weiterbildung } from "../../manager/weiterbildung";
import { ModulMarker, WbAnlegenModal, WbKalPanel, takeWbPanel } from "./WeiterbildungCal";
import { terminOfWb } from "../../termine/wbTermine";
import { useEinreichen } from "../../mein-bereich/MeineWeiterbildungen";
import { openWbTermin } from "../../mein-bereich/wbTermin";
import { useGoToTermin } from "../../termine/TerminView";
import { deleteTermin, editedEntries, editedOf, editTermin, isDeleted, restoreTermin, terminForEntry, useTermine } from "../../termine/termine";
import { TerminEditModal, TerminPopover } from "../../termine/TerminUI";

/** Home → Planner → Kalender: "Mein Kalender", Ansicht Woche (Figma 16702:185207). Tag/Monat/Jahr follow. */

type View = "Tag" | "Woche" | "Monat" | "Jahr";
const VIEWS: View[] = ["Tag", "Woche", "Monat", "Jahr"];

const PHOTO: Record<string, string> = {
  get lucy() { return mePhoto(a.empLucy); },
  caleb: a.empAlexander,
  lucymaria: a.empJasmin,
  andrea: a.empChristine,
};

/**
 * Whose calendar is shown. Default: Lucy (the prototype user, with her calendars and shared ones). In the
 * Mitarbeiter tab → Planner it is that person's own calendar: read only, their seeded week, no Homeoffice / Arbeitszeit.
 */
const OwnerCtx = createContext<KalenderOwner | null>(null);
const useOwner = () => useContext(OwnerCtx);
const OWN = "lucy";
const ownId = (owner: KalenderOwner | null) => owner?.id ?? OWN;
const calendarsOf = (owner: KalenderOwner | null) => (owner ? [{ id: owner.id, name: owner.name, owner: "ich" as const }] : KALENDER);
/** Seeded year (yearSeed.ts): the shown week of the own calendars, or of the Mitarbeiter with their HRM Anträge. */
const personAbw = (owner: KalenderOwner): PersonAbwesenheit[] =>
  HISTORY.filter((x) => x.person.name === owner.name).map((x) => ({ art: x.art, von: x.day, bis: x.bis ?? x.day, status: x.status }));
const weekSeed = (day: string, today: string, owner: KalenderOwner | null) => seedKalenderWeek(day, today, owner, owner ? personAbw(owner) : []);

const SETTINGS_KEY = "wino.kalender.24h";

function readFull24() {
  try {
    return localStorage.getItem(SETTINGS_KEY) === "1";
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- side nav

function Tick({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} aria-label={label} className={`kal-tick${on ? " on" : ""}`} onClick={onChange}>
      {on ? <Icon src={a.tick} size={12} /> : null}
    </button>
  );
}

type SidePanel = "kalender" | "aktivitaeten" | "beantragungen" | "weiterbildung";

export type { SidePanel };
export function SideNav({
  day,
  today,
  onPick,
  visible,
  toggle,
  panel,
  setPanel,
  highlight,
  antraege,
  onOpenAntrag,
  onEditAntrag,
  onWbEdit,
  onWbOpen,
}: {
  onWbEdit?: (w: Weiterbildung) => void;
  onWbOpen?: (w: Weiterbildung) => void;
  day: string;
  today: string;
  onPick: (d: string) => void;
  visible: Set<string>;
  toggle: (id: string) => void;
  panel: SidePanel;
  setPanel: (p: SidePanel) => void;
  highlight: string | null;
  antraege: HomeofficeAntrag[];
  onOpenAntrag: (x: HomeofficeAntrag) => void;
  onEditAntrag: (x: HomeofficeAntrag) => void;
}) {
  const [mineOpen, setMineOpen] = useState(true);
  const [sharedOpen, setSharedOpen] = useState(true);
  const [legend, setLegend] = useState(false);
  const owner = useOwner();
  const mine = calendarsOf(owner).filter((k) => k.owner === "ich");
  const shared = calendarsOf(owner).filter((k) => k.owner === "geteilt");
  const aktivitaeten = counts(antraege, today).aktivitaeten;
  return (
    <aside className="kal-side">
      <header className="kal-side-head">
        <img src={owner ? owner.photo || a.clientBlank : mePhoto(a.empLucy) || a.clientBlank} alt="" className="kal-side-avatar" />
        <span>
          <strong>{owner ? `Kalender (${mine.length})` : `Mein Kalender (${mine.length})`}</strong>
          <small>{owner ? owner.name : "Julia Atkinson (Ich)"}</small>
        </span>
        <Icon src={a.chevronDown} size={12} />
      </header>
      {panel === "aktivitaeten" ? (
        <div className="kal-side-body">
          <AktivitaetenPanel
            antraege={antraege}
            today={today}
            shared={shared.length}
            onBack={() => setPanel("kalender")}
            onBeantragungen={() => setPanel("beantragungen")}
            onWeiterbildung={() => setPanel("weiterbildung")}
          />
        </div>
      ) : panel === "weiterbildung" ? (
        <div className="kal-side-body">
          <WbKalPanel person={ME} onBack={() => setPanel("aktivitaeten")} onEdit={(w) => onWbEdit?.(w)} onOpen={(w) => onWbOpen?.(w)} />
        </div>
      ) : panel === "beantragungen" ? (
        <div className="kal-side-body">
          <BeantragungenPanel
            key={highlight ?? "list"}
            highlight={highlight}
            antraege={antraege}
            today={today}
            onBack={() => setPanel("aktivitaeten")}
            onOpen={onOpenAntrag}
            onEdit={onEditAntrag}
          />
        </div>
      ) : (
      <div className="kal-side-body">
        {owner ? null : (
        <button type="button" className="kal-activities" onClick={() => setPanel("aktivitaeten")}>
          <span className="kal-activities-ico">
            <Icon src={a.calBell} size={20} />
          </span>
          {aktivitaeten > 0 ? <span className="kal-akt-badge">{aktivitaeten}</span> : null}
          Kalender Aktivitäten
        </button>
        )}

        <MiniMonth day={day} today={today} onPick={onPick} />

        <button type="button" className="kal-group-head" aria-expanded={mineOpen} onClick={() => setMineOpen(!mineOpen)}>
          {owner ? "Kalender" : "Mein Kalender"} ({mine.length})
          <Icon src={a.chevronDown} size={18} className={mineOpen ? undefined : "kal-closed"} />
        </button>
        {mineOpen ? (
          <div className="kal-cals">
            {mine.map((k) => (
              <div key={k.id} className={`kal-cal${k.parent ? " child" : " root"}`}>
                <Tick on={visible.has(k.id)} onChange={() => toggle(k.id)} label={k.name} />
                {k.parent ? <span className="kal-dot icloud" /> : <img src={owner ? owner.photo || a.clientBlank : PHOTO[k.id]} alt="" className="kal-cal-photo" />}
                <span>{k.name}</span>
              </div>
            ))}
          </div>
        ) : null}

        {shared.length ? (
        <button type="button" className="kal-group-head" aria-expanded={sharedOpen} onClick={() => setSharedOpen(!sharedOpen)}>
          Geteilte Kalender ({shared.length})
          <Icon src={a.chevronDown} size={18} className={sharedOpen ? undefined : "kal-closed"} />
        </button>
        ) : null}
        {sharedOpen ? (
          <div className="kal-cals">
            {shared.map((k) => (
              <div key={k.id} className="kal-cal">
                <Tick on={visible.has(k.id)} onChange={() => toggle(k.id)} label={k.name} />
                <img src={PHOTO[k.id]} alt="" className="kal-cal-photo" />
                <span>{k.name}</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
      )}
      {panel === "kalender" ? (
      <footer className="kal-legend">
        <button type="button" className="kal-group-head" aria-expanded={legend} onClick={() => setLegend(!legend)}>
          Legende zum Kalender
          <Icon src={a.plusCircle} size={18} />
        </button>
        {legend ? (
          <ul>
            <li>
              <i className="kal-key termin" /> Termin
            </li>
            <li>
              <i className="kal-key worked" /> Erfasste Arbeitszeit
            </li>
            <li>
              <i className="kal-key urlaub" /> Urlaub
            </li>
            <li>
              <i className="kal-key reise" /> Reise (Abfahrt / Ankunft)
            </li>
            <li>
              <i className="kal-key privat" /> Privat – zählt nicht als Arbeitszeit
            </li>
            <li>
              <i className="kal-key office" /> Anderes Büro (z. B. Kapfenberg)
            </li>
            <li>
              <i className="kal-key homeoffice" /> Homeoffice
            </li>
            <li>
              <i className="kal-key weiterbildung" /> Weiterbildung
            </li>
          </ul>
        ) : null}
      </footer>
      ) : null}
    </aside>
  );
}

// ---------------------------------------------------------------- week grid

function StatusIcon({ entry }: { entry: CalendarEntry }) {
  if (!entry.status) return null;
  const src =
    entry.kind === "urlaub"
      ? entry.status === "abgelehnt"
        ? a.calUrlaubRejected
        : a.calUrlaubPending
      : entry.status === "abgelehnt"
        ? a.calDocRejected
        : entry.status === "genehmigt"
          ? a.calDocApproved
          : null;
  const label = { offen: "Antrag offen", genehmigt: "Genehmigt", abgelehnt: "Abgelehnt" }[entry.status];
  return src ? <img className="kal-status" src={src} alt={label} title={label} /> : null;
}

function EntryCard({
  entry,
  from,
  left,
  width,
  depth = 0,
  selected,
  onSelect,
}: {
  entry: CalendarEntry;
  from: number;
  left: string;
  width: string;
  /** Day view: nested inside an earlier Termin (drawn on top, a little darker). */
  depth?: number;
  selected: boolean;
  onSelect: () => void;
}) {
  // Every entry starts 1px below its line, so two entries that touch (10:00–11:00, 11:00–12:00) keep a 1px gap.
  const height = Math.max(18, topOf(entry.end, from) - topOf(entry.start, from) - 1);
  const compact = height < 40;
  const shared = calendarsOf(useOwner()).find((k) => k.id === entry.calendar)?.owner === "geteilt";
  const tooltip = [`${hhmm(entry.start)}–${hhmm(entry.end)} ${entry.title}`, entry.ort, entry.teams ? "MS Teams" : ""].filter(Boolean).join(" · ");
  // Text that does not fit fades out (class "cut") instead of ending in a half line.
  const cardRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const mark = () => {
      // Too little room for time + title on two lines: keep them on one line (fading out at the right) so the title shows.
      card.classList.remove("tight");
      const text = card.querySelector<HTMLElement>(".kal-entry-text");
      if (text && !card.classList.contains("compact") && text.scrollHeight > text.clientHeight + 1 && text.clientHeight < 34) card.classList.add("tight");
      card.querySelectorAll<HTMLElement>(".kal-entry-text, .kal-entry-meta > span").forEach((el) => {
        el.classList.toggle("cut", el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1);
      });
    };
    mark();
    const ro = new ResizeObserver(mark);
    ro.observe(card);
    return () => ro.disconnect();
  }, [entry.title, entry.ort, entry.teams, height, compact]);
  return (
    <button
      ref={cardRef}
      type="button"
      className={`kal-entry ${entry.kind}${entry.kind === "weiterbildung" && entry.status === "offen" ? " entwurf" : ""}${compact ? " compact" : ""}${selected ? " selected" : ""}${shared ? " shared" : ""}${depth ? " nested" : ""}`}
      style={{ top: topOf(entry.start, from) + 1, height, left, width, zIndex: depth ? 1 + depth : undefined }}
      title={tooltip}
      onClick={(event) => {
        event.stopPropagation();
        onSelect();
      }}
    >
      {entry.kind !== "privat" ? <i className={`kal-bar ${entry.kind}`} /> : null}
      <span className="kal-entry-text">
        <strong>{hhmm(entry.start)}</strong> {entry.kind === "privat" && compact ? "Privat" : entry.title}
        {entry.kind === "weiterbildung" && !compact ? <span className="kal-wb-kind">Weiterbildung</span> : null}
      </span>
      {entry.kind === "privat" ? (
        <img className="kal-lock" src={a.hnLock} alt="Privat" title="Privat: nur für dich sichtbar" />
      ) : entry.kind === "weiterbildung" ? (
        <WbMarker id={entry.wbId} />
      ) : (
        <StatusIcon entry={entry} />
      )}
      {shared ? <img className="kal-entry-photo" src={PHOTO[entry.calendar]} alt="" /> : null}
      {!compact && (entry.teams || entry.ort) ? (
        <span className="kal-entry-meta">
          {entry.teams ? (
            <span className="kal-teams">
              <img src={a.calTeams} alt="" width={12} height={7} />
              <u>MS Teams</u>
            </span>
          ) : null}
          {entry.ort ? (
            <span>
              <img src={a.calPin} alt="" width={7} height={12} />
              {entry.ort}
            </span>
          ) : null}
        </span>
      ) : null}
    </button>
  );
}

function WbMarker({ id }: { id?: string }) {
  const w = id ? findWeiterbildung(id) : undefined;
  return w ? <ModulMarker w={w} /> : null;
}

/** Weiterbildung Termine of the calendar's person, as yellow cards (Figma "Cal Card"). Entwürfe are hatched. */
function wbEntries(person: string, calendar: string): CalendarEntry[] {
  const m = member(person);
  if (!m) return [];
  const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return kalenderWeiterbildungen(m).flatMap((w) =>
    w.termine.flatMap((t) => [
      // Fahrzeug & Reise of the Termin: Abfahrt / Ankunft chips with the dashed trip bar.
      ...(t.reise
        ? [
            {
              id: `wb-trip-${t.id}`,
              calendar,
              day: t.day,
              start: mins(t.reise.abfahrt),
              end: mins(t.reise.ankunft),
              kind: "reise" as const,
              title: `Reise: ${w.titel}`,
              abfahrt: `Abfahrt ${t.reise.abfahrtOrt === "Zu Hause" ? "zu Hause" : t.reise.abfahrtOrt}`,
              ankunft: `Ankunft ${t.reise.ankunftOrt === "Zu Hause" ? "zu Hause" : t.reise.ankunftOrt}`,
            },
          ]
        : []),
      {
      id: `wb-${t.id}`,
      calendar,
      day: t.day,
      start: t.ganztags ? 8 * 60 : mins(t.von),
      end: t.ganztags ? 17 * 60 : mins(t.bis),
      kind: "weiterbildung" as const,
      title: w.titel,
      ort: t.ort,
      wbId: w.id,
      terminId: t.id,
      status: w.entwurf ? ("offen" as const) : undefined,
      },
    ]),
  );
}

/** Reise: Abfahrt and Ankunft as small blue chips, the trip as a dashed blue bar between them. */
function TripCard({ entry, from }: { entry: CalendarEntry; from: number }) {
  const top = topOf(entry.start, from);
  const bottom = topOf(entry.end, from) + 20;
  return (
    <>
      <i className="kal-trip-bar" style={{ top, height: bottom - top }} />
      <span className="kal-trip-chip" style={{ top }} title={`${hhmm(entry.start)} ${entry.abfahrt ?? "Abfahrt"}`}>
        <strong>{hhmm(entry.start)}</strong> {entry.abfahrt ?? "Abfahrt"}
      </span>
      <span className="kal-trip-chip" style={{ top: topOf(entry.end, from) }} title={`${hhmm(entry.end)} ${entry.ankunft ?? "Ankunft"}`}>
        <strong>{hhmm(entry.end)}</strong> {entry.ankunft ?? "Ankunft"}
      </span>
    </>
  );
}

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

/** Working hours Mo–Fr: white in the week grid. */
const WORK_FROM = 8 * 60;
const WORK_TO = 17 * 60;

function WeekGrid({
  single = false,
  day,
  today,
  visible,
  full24,
  onOpenDay,
  homeoffice,
  openId,
  onOpenAntrag,
  onEditAntrag,
  onDeleteAntrag,
  onDecideAntrag,
  onShowRequest,
  arbeitszeiten,
  onOpenArbeitszeit,
  wb,
}: {
  /** Weiterbildung popover actions (own calendar only). */
  wb?: {
    onEinreichen: (w: Weiterbildung) => void;
    onTermin: (w: Weiterbildung, termin: WbTermin) => void;
    onEdit: (w: Weiterbildung, termin: WbTermin) => void;
    onDelete: (w: Weiterbildung, termin: WbTermin) => void;
  };
  /** Tagesansicht: only `day`, one wide column (Figma Wino 16702:185567). */
  single?: boolean;
  day: string;
  today: string;
  visible: Set<string>;
  full24: boolean;
  onOpenDay: (d: string) => void;
  homeoffice: HomeofficeAntrag[];
  openId: string | null;
  onOpenAntrag: (id: string | null) => void;
  onEditAntrag: (x: HomeofficeAntrag) => void;
  onDeleteAntrag: (id: string) => void;
  onDecideAntrag: (id: string, status: "genehmigt" | "zurueckgesetzt") => void;
  onShowRequest: (id: string) => void;
  /** Saved Arbeitszeit per day; such a day shows these bars instead of the demo ones. */
  arbeitszeiten: Arbeitszeiten;
  onOpenArbeitszeit: (day: string) => void;
}) {
  const days = single ? [day] : weekDays(day);
  const owner = useOwner();
  const me = ownId(owner);
  const monday = weekStart(day);
  const seed = useMemo(() => weekSeed(monday, today, owner), [monday, today, owner]);
  const showHomeoffice = visible.has(me);
  const { from, to } = full24 ? FULL_RANGE : DEFAULT_RANGE;
  const hours = Array.from({ length: (to - from) / 60 }, (_, i) => from + i * 60);
  const height = ((to - from) / 60) * HOUR_PX;
  const now = useNow();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const showNow = days.includes(today) && nowMin >= from && nowMin <= to;
  const [selected, setSelected] = useState<string | null>(null);
  const body = useRef<HTMLDivElement>(null);

  // An opened Homeoffice popover (e.g. coming from Mein Bereich → Anträge) is scrolled into sight.
  useEffect(() => {
    if (!openId) return;
    const frame = requestAnimationFrame(() => body.current?.querySelector(".kal-hop")?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    return () => cancelAnimationFrame(frame);
  }, [openId]);

  // Opens at 06:00 (24 h view) so the working day is in sight.
  useEffect(() => {
    if (body.current) body.current.scrollTop = full24 ? topOf(6 * 60, 0) : 0;
  }, [full24]);

  const [, setWbVersion] = useState(0);
  useEffect(() => onWeiterbildungChange(() => setWbVersion((v) => v + 1)), []);
  const wbList = wbEntries(owner ? owner.name : ME, me);
  // Seeded Termine give way to Weiterbildung Termine (and their Reise) of the same time.
  useTermine();
  const { openPartner } = useWorkflow();
  const goToTermin = useGoToTermin();
  const [terminEdit, setTerminEdit] = useState<CalendarEntry | null>(null);
  const [terminSnack, setTerminSnack] = useState<{ message: string; undo?: () => void } | null>(null);
  // Termine the user deleted or edited (termine.ts): edited ones show at their new time / day.
  const seeded = seed.entries
    .filter((e) => !wbList.some((w) => w.day === e.day && w.calendar === e.calendar && w.start < e.end && e.start < w.end))
    .filter((e) => !isDeleted(e.id) && !editedOf(e.id));
  const moved = editedEntries().filter((e) => days.includes(e.day) && !isDeleted(e.id));
  const entries = [...seeded, ...moved, ...wbList].filter((e) => visible.has(e.calendar));
  const allDay = seed.allDay.filter((e) => visible.has(e.calendar));
  const showOwn = visible.has(me);
  // Seeded Arbeitszeit of past days: replaced by saved Arbeitszeit, Homeoffice cut out (the request is the time).
  const worked = seed.worked
    .filter((w) => visible.has(w.calendar) && !(w.calendar === me && arbeitszeiten[w.day]))
    .flatMap((w) => subtract(w, inCalendar(homeoffice, w.day)).map((p) => ({ ...w, ...p })));
  const workedOf = (d: string) => [
    ...worked.filter((w) => w.day === d),
    ...(showOwn
      ? withoutHomeoffice(arbeitszeiten[d] ?? [], homeoffice, d).map((b) => ({ day: d, start: b.start, end: b.end, kommentar: b.kommentar }))
      : []),
  ];

  return (
    <div className={single ? "kal-week day" : "kal-week"} onClick={() => setSelected(null)}>
      <div className="kal-week-head">
        <span />
        {days.map((d) => (
          <button
            type="button"
            key={d}
            className={`kal-dayhead${d === today ? " today" : ""}`}
            title="Tagesansicht öffnen"
            onClick={() => onOpenDay(d)}
          >
            {WEEKDAYS_SHORT[(parseIso(d).getDay() + 6) % 7]} {parseIso(d).getDate()}
          </button>
        ))}
      </div>
      <div className="kal-allday">
        <span />
        {days.map((d) => {
          const items = allDay.filter((x) => x.day === d);
          const shown = single ? items : items.slice(0, 2);
          return (
            <div key={d} className={`kal-allday-cell${d === today ? " today" : ""}`}>
              {shown.map((x) => (
                <span key={x.id} className={`kal-allday-chip${x.office ? " office" : ""}${items.length === 1 ? " wide" : ""}`} title={x.title}>
                  {x.title}
                </span>
              ))}
              {items.length > 2 ? (
                <span className="kal-allday-chip more" title={items.slice(2).map((x) => x.title).join(", ")}>
                  +{items.length - 2}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="kal-body" ref={body}>
        <div className="kal-body-inner" style={{ height }}>
          <div className="kal-gutter">
            {hours.map((m) => (
              <span key={m} style={{ top: topOf(m, from) }}>
                {hhmm(m)}
              </span>
            ))}
            {showNow ? (
              <span className="kal-now-label" style={{ top: topOf(nowMin, from) }}>
                {hhmm(nowMin)}
              </span>
            ) : null}
          </div>
          {days.map((d, i) => {
            const weekend = [0, 6].includes(parseIso(d).getDay());
            // Popovers open towards the room: left in the last columns of the week; in the day view by the card's side.
            const sideOf = (e: { lane: number; lanes: number }) => (single ? ((e.lane + 1) / e.lanes > 0.6 ? "left" : "right") : i >= 4 ? "left" : "right");
            const holiday = seed.holidays.has(d);
            const dayEntries = entries.filter((e) => e.day === d);
            const trips = dayEntries.filter((e) => e.kind === "reise");
            const placed = (single ? placeDay : placeBoxes)(dayEntries.filter((e) => e.kind !== "reise"));
            return (
              <div key={d} className={`kal-col${d === today ? " today" : ""}${holiday ? " holiday" : ""}`}>
                {hours.map((m) => (
                  <i key={m} className="kal-line" style={{ top: topOf(m, from) }} />
                ))}
                {/* Mo–Fr 08:00–17:00 is white, the rest of the day shaded. Weekends fully. Holidays have their own look. */}
                {holiday ? null : weekend ? (
                  <i className="kal-off" style={{ top: 0, height }} />
                ) : (
                  <>
                    <i className="kal-off" style={{ top: 0, height: Math.max(0, topOf(WORK_FROM, from)) }} />
                    <i className="kal-off" style={{ top: topOf(WORK_TO, from), height: Math.max(0, height - topOf(WORK_TO, from)) }} />
                  </>
                )}
                {/* Erfasste Arbeitszeit: green strokes; a click opens the Arbeitszeit overlay on this week. */}
                {workedOf(d).map((w) => (
                  <button
                    type="button"
                    key={`${w.start}`}
                    className={`kal-worked${d === today ? " today" : ""}`}
                    style={{ top: topOf(w.start, from), height: topOf(w.end, from) - topOf(w.start, from) }}
                    title={`Erfasste Arbeitszeit ${hhmm(w.start)}–${hhmm(w.end)}${"kommentar" in w && w.kommentar ? ` · ${w.kommentar}` : ""}`}
                    aria-label={`Arbeitszeit ${hhmm(w.start)}–${hhmm(w.end)} bearbeiten`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpenArbeitszeit(d);
                    }}
                  />
                ))}
                {/* Homeoffice: a green bar on the left edge for each time block; hatched while the request is open. */}
                {(showHomeoffice ? inCalendar(homeoffice, d) : []).map((x) => (
                  <div key={x.id} className="kal-ho-slot" style={{ top: topOf(x.start, from), height: topOf(x.end, from) - topOf(x.start, from) }}>
                    <button
                      type="button"
                      className={`kal-ho-bar ${x.status}${openId === x.id ? " active" : ""}`}
                      aria-label={`Homeoffice ${hhmm(x.start)}–${hhmm(x.end)}`}
                      title={`Homeoffice ${hhmm(x.start)}–${hhmm(x.end)}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onOpenAntrag(openId === x.id ? null : x.id);
                      }}
                    />
                    {openId === x.id ? (
                      <HomeofficePopover
                        antrag={x}
                        side={i >= 4 ? "left" : "right"}
                        up={x.start >= 12 * 60}
                        onClose={() => onOpenAntrag(null)}
                        onEdit={() => onEditAntrag(x)}
                        onDelete={() => onDeleteAntrag(x.id)}
                        onDecide={(status) => onDecideAntrag(x.id, status)}
                        onStatus={() => onShowRequest(x.id)}
                      />
                    ) : null}
                  </div>
                ))}
                {trips.map((t) => (
                  <TripCard key={t.id} entry={t} from={from} />
                ))}
                {placed.map((e) => (
                  <EntryCard
                    key={e.id}
                    entry={e}
                    from={from}
                    left={e.left}
                    width={e.width}
                    depth={e.depth}
                    selected={selected === e.id}
                    onSelect={() => setSelected(e.id)}
                  />
                ))}
                {(() => {
                  // Termin overlay (Figma Wino 19623:319209).
                  const e = placed.find((x) => x.id === selected && x.kind === "termin");
                  if (!e) return null;
                  const trip = trips.find((x) => x.start <= e.start && x.end >= e.end) ?? null;
                  const t = terminForEntry(e, trip, owner ? owner.name : undefined);
                  const own = !owner && e.calendar === me;
                  return (
                    <div className="kal-wb-slot" style={{ top: topOf(e.start, from), left: sideOf(e) === "left" ? `calc(${e.left} + 2px)` : `calc(${e.left} + ${e.width} - 2px)` }}>
                      <TerminPopover
                        t={t}
                        today={today}
                        side={sideOf(e)}
                        up={e.start >= 12 * 60}
                        readOnly={!own}
                        onClose={() => setSelected(null)}
                        onOpenKunde={() => t.partnerId && openPartner(t.partnerId)}
                        onOpenView={() => {
                          setSelected(null);
                          goToTermin(t, trip, owner ? owner.name : undefined);
                        }}
                        onEdit={() => {
                          setSelected(null);
                          setTerminEdit(e);
                        }}
                        onDelete={() => {
                          setSelected(null);
                          deleteTermin(e.id);
                          setTerminSnack({ message: `Termin „${e.title}“ wurde gelöscht.`, undo: () => restoreTermin(e.id) });
                        }}
                      />
                    </div>
                  );
                })()}
                {(() => {
                  const e = wb ? placed.find((x) => x.id === selected && x.kind === "weiterbildung") : undefined;
                  const w = e?.wbId ? findWeiterbildung(e.wbId) : undefined;
                  const t = w?.termine.find((x) => x.id === e?.terminId);
                  if (!e || !w || !t || !wb) return null;
                  return (
                    <div className="kal-wb-slot" style={{ top: topOf(e.start, from), left: sideOf(e) === "left" ? `calc(${e.left} + 2px)` : `calc(${e.left} + ${e.width} - 2px)` }}>
                      {/* Same popover as every Termin; IDD Stunden eintragen as an extra link. */}
                      <TerminPopover
                        t={terminOfWb(w, t)}
                        today={today}
                        side={sideOf(e)}
                        up={e.start >= 12 * 60}
                        onClose={() => setSelected(null)}
                        extra={
                          hasIdd(w) && w.status === "angemeldet" ? (
                            <button
                              type="button"
                              className="tm-link tm-pop-open"
                              onClick={() => {
                                setSelected(null);
                                wb.onEinreichen(w);
                              }}
                            >
                              IDD Stunden eintragen
                            </button>
                          ) : null
                        }
                        onOpenKunde={() => undefined}
                        onOpenView={() => {
                          setSelected(null);
                          wb.onTermin(w, t);
                        }}
                        onEdit={() => {
                          setSelected(null);
                          wb.onEdit(w, t);
                        }}
                        onDelete={() => {
                          setSelected(null);
                          wb.onDelete(w, t);
                        }}
                      />
                    </div>
                  );
                })()}
              </div>
            );
          })}
          {showNow ? (
            <div className="kal-now" style={{ top: topOf(nowMin, from) }}>
              <i style={{ left: `calc(100% / ${days.length} * ${days.indexOf(today)})` }} />
            </div>
          ) : null}
        </div>
      </div>
      <div className="kal-foot">
        <span />
        {/* Every week, every day: Sollzeit from the work schedule (0:00 on weekends and holidays). Istzeit counts
            erfasste Arbeitszeit and Homeoffice, each minute once. Homeoffice is labeled on the calendar. */}
        {days.map((d) => {
          const soll = seed.holidays.has(d) ? 0 : sollzeit(d);
          const seededWork = seed.worked.filter((w) => w.calendar === me && w.day === d);
          // Urlaub, Krankenstand, Pflegeurlaub: the Sollzeit counts as done.
          const ist = seed.credited.has(d) && !arbeitszeiten[d] ? soll : workMinutes([...(arbeitszeiten[d] ?? seededWork), ...inCalendar(homeoffice, d)]);
          return (
            <div key={d} className={`kal-foot-cell${d === today ? " today" : ""}`}>
              <dl>
                <dt>Sollzeit:</dt>
                <dd>{duration(soll)}</dd>
                <dt>Istzeit:</dt>
                <dd>{duration(ist)}</dd>
              </dl>
            </div>
          );
        })}
      </div>
      {terminEdit ? (
        <TerminEditModal
          entry={terminEdit}
          onClose={() => setTerminEdit(null)}
          onSave={(next) => {
            const before = editedOf(terminEdit.id);
            const original = terminEdit;
            editTermin(next, original);
            setTerminEdit(null);
            setTerminSnack({ message: "Termin wurde gespeichert.", undo: () => editTermin(before ?? original, original) });
          }}
        />
      ) : null}
      {terminSnack ? <Snackbar message={terminSnack.message} tone={terminSnack.message.includes("gelöscht") ? "error" : "ok"} onUndo={terminSnack.undo} onClose={() => setTerminSnack(null)} /> : null}
    </div>
  );
}

// ---------------------------------------------------------------- top bar, menu, settings

function SettingsModal({ full24, onClose, onSave }: { full24: boolean; onClose: () => void; onSave: (v: boolean) => void }) {
  const [on, setOn] = useState(full24);
  return (
    <div className="prompt-modal" role="dialog" aria-label="Einstellungen">
      <button type="button" className="prompt-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="prompt-body kal-settings">
        <header className="review-titlebar">
          <span className="review-titlebar-label">
            <Icon src={a.settings} size={16} /> Einstellungen
          </span>
          <button type="button" className="review-titlebar-close" aria-label="Schließen" onClick={onClose}>
            <img src={a.iconCloseDark} alt="" width={12} height={12} />
          </button>
        </header>
        <div className="prompt-main">
          <div className="kal-setting">
            <div>
              <strong>24 Stunden Kalenderansicht</strong>
              <p>Standard werden die Kalender Zeiten von 06:00 bis 22:00 angezeigt.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={on}
              aria-label="24 Stunden Kalenderansicht"
              className={on ? "sw-switch on" : "sw-switch"}
              onClick={() => setOn(!on)}
            >
              <span className="sw-switch-knob" />
            </button>
          </div>
        </div>
        <footer className="prompt-foot">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn-primary" onClick={() => onSave(on)}>
            Speichern
          </button>
        </footer>
      </div>
    </div>
  );
}

/** Zeiterfassung: what is being recorded (Figma "Dropdown_Arbeitszeit", 16702:176459). */
const ERFASSUNG = [
  { label: "Arbeitszeit", marker: a.zeitArbeitszeit },
  { label: "Homeoffice", marker: a.hoDot },
  { label: "Urlaub", marker: a.zeitUrlaub },
  { label: "Unbezahlter Urlaub/Papamonat", marker: a.zeitUrlaub },
  { label: "Zeitausgleich", marker: a.zeitZeitausgleich },
  { label: "Krank", marker: a.zeitAbwesend },
  { label: "DV Arzt", marker: a.zeitAbwesend },
  { label: "DV Sonstiges", marker: a.zeitAbwesend },
  { label: "Pflegeurlaub", marker: a.zeitAbwesend },
];

/** Closes a popover on a click outside of it or on Escape. */
/** Below this page width (without padding) the header needs the side nav's room: the side nav shelves itself. */
const KAL_NARROW = 1260;

function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

function ZeiterfassungMenu({ onHomeoffice, onArbeitszeit }: { onHomeoffice: () => void; onArbeitszeit: () => void }) {
  const [open, setOpen] = useState(false);
  const [art, setArt] = useState("Arbeitszeit");
  const ref = useDismiss(open, () => setOpen(false));
  return (
    <div className="kal-menu-wrap" ref={ref}>
      <button type="button" className="kal-action" title="Zeiterfassung" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <img src={a.calZeiterfassung} alt="" width={22} height={25} />
        <span>
          Zeit-
          <br />
          erfassung
        </span>
        <Icon src={a.chevronDown} size={10} className={open ? "kal-open" : undefined} />
      </button>
      {open ? (
        <div className="kal-zeit-menu" role="menu" aria-label="Zeiterfassung">
          {ERFASSUNG.map((item) => (
            <button
              type="button"
              role="menuitemradio"
              aria-checked={art === item.label}
              key={item.label}
              className={art === item.label ? "active" : undefined}
              onClick={() => {
                setOpen(false);
                // Homeoffice needs approval: it opens the request instead of switching what is recorded.
                if (item.label === "Homeoffice") onHomeoffice();
                else {
                  setArt(item.label);
                  // Arbeitszeit opens the overlay to enter the times of the week (Figma 21495:97817).
                  if (item.label === "Arbeitszeit") onArbeitszeit();
                }
              }}
            >
              <img src={item.marker} alt="" width={10} height={10} />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}


export function KalenderPage({ owner = null }: { owner?: KalenderOwner | null } = {}) {
  return (
    <OwnerCtx.Provider value={owner}>
      <KalenderBody key={owner?.id ?? OWN} owner={owner} />
    </OwnerCtx.Provider>
  );
}

function KalenderBody({ owner }: { owner: KalenderOwner | null }) {
  const today = iso(new Date());
  // Opened from Mein Bereich → Anträge: that request's day, with its popover open.
  const [focused] = useState(() => {
    const id = owner ? null : takeFocus();
    return id ? loadAntraege().find((x) => x.id === id) ?? null : null;
  });
  const [day, setDay] = useState(focused?.day ?? readDayParam() ?? today);
  // The shown day is part of the link (?tag=YYYY-MM-DD), so it can be shared.
  useEffect(() => writeDayParam(day), [day]);
  const [view, setView] = useState<View>("Woche");
  const [visible, setVisible] = useState<Set<string>>(() => new Set(owner ? [owner.id] : ["lucy", "icloud"]));
  const [full24, setFull24] = useState(readFull24);
  const [menu, setMenu] = useState(false);
  const [settings, setSettings] = useState(false);
  const menuRef = useDismiss(menu, () => setMenu(false));
  /*
   * Side nav: the shelve toggle before the date hides it. When the page gets too narrow for the header (e.g. the
   * widget bar is open) it shelves itself; shelved, the date opens it as a dropdown.
   */
  const pageRef = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  const [shelf, setShelf] = useState<boolean | null>(null);
  const [sideDrop, setSideDrop] = useState(false);
  /** The dropdown is fixed (the calendar panel clips its overflow): placed under the date when it opens. */
  const [dropAt, setDropAt] = useState({ top: 0, left: 0 });
  const dropRef = useDismiss(sideDrop, () => setSideDrop(false));
  useEffect(() => {
    const el = pageRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setNarrow(entry.contentRect.width < KAL_NARROW));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    setShelf(null);
    setSideDrop(false);
  }, [narrow]);
  const shelved = shelf ?? narrow;
  // Someone else's calendar: no Homeoffice requests or erfasste Arbeitszeit of Lucy's.
  const [antraege, setAntraegeState] = useState<HomeofficeAntrag[]>(() => (owner ? [] : loadAntraege()));
  /** The day the Homeoffice modal is open on, or null. */
  const [hoModal, setHoModal] = useState<string | null>(null);
  /** The modal was opened by Bearbeiten: stay on that day. */
  const [hoExact, setHoExact] = useState(false);
  // Bearbeiten of one request: only that one can be changed in the modal.
  const [hoEdit, setHoEdit] = useState<string | undefined>(undefined);
  /** Arbeitszeit overlay: the day it opens on (its week), or null. Saved days draw the green strokes. */
  const [azModal, setAzModal] = useState<string | null>(null);
  const [arbeitszeiten, setArbeitszeitenState] = useState<Arbeitszeiten>(() => (owner ? {} : loadArbeitszeiten()));
  useEffect(() => (owner ? undefined : onArbeitszeitenChange(setArbeitszeitenState)), [owner]);
  const [hoOpen, setHoOpen] = useState<string | null>(focused && focused.status !== "zurueckgesetzt" ? focused.id : null);
  // A reset request has no bar in the calendar: show its notice in Beantragungen instead.
  const [panel, setPanel] = useState<SidePanel>(() => (!owner && takeWbPanel() ? "weiterbildung" : focused?.status === "zurueckgesetzt" ? "beantragungen" : "kalender"));
  /** The request highlighted in Beantragungen (opened from the status in the calendar popover). */
  const [highlight, setHighlight] = useState<string | null>(null);
  const setAntraege = (next: HomeofficeAntrag[]) => {
    setAntraegeState(next);
    saveAntraege(next);
  };
  // A jump from the widget while the Kalender is already open.
  useEffect(
    () =>
      owner ? undefined : onFocus(() => {
        const id = takeFocus();
        const x = id ? loadAntraege().find((y) => y.id === id) : undefined;
        if (!x) return;
        setDay(x.day);
        setView("Woche");
        setVisible((prev) => new Set(prev).add("lucy"));
        setHoOpen(x.status === "zurueckgesetzt" ? null : x.id);
        if (x.status === "zurueckgesetzt") setPanel("beantragungen");
      }),
    [],
  );
  // Decisions made in Bestand → Freigaben reach the calendar right away.
  useEffect(() => (owner ? undefined : onAntraegeChange(setAntraegeState)), [owner]);
  const holidays = useMemo(() => seedWeek(today).holidays, [today]);
  // Weiterbildung (own calendar): anlegen / bearbeiten, IDD Stunden eintragen, Terminoberfläche, Löschen.
  const { openMeinBereich, setMeinBereichNav } = useWorkflow();
  const [wbModal, setWbModal] = useState<{ edit?: { w: Weiterbildung; termin: WbTermin } } | null>(null);
  const [newMenu, setNewMenu] = useState(false);
  // Schnellsuche: "kalender morgen", "arbeitszeit montag", "homeoffice freitag", "termin weiterbildung".
  usePendingAction(
    "kalender",
    (action) => {
      const target = action.day ?? today;
      setDay(target);
      if (action.open === "arbeitszeit") setAzModal(target);
      else if (action.open === "homeoffice") setHoModal(target < today ? today : target);
      else if (action.open === "weiterbildung") setWbModal({});
    },
    !owner,
  );
  const newRef = useDismiss(newMenu, () => setNewMenu(false));
  const [wbSnack, setWbSnack] = useState<{ message: string; undo?: () => void } | null>(null);
  const ein = useEinreichen();
  const openTermin = (w: Weiterbildung, terminId?: string) => {
    openWbTermin(w.id, terminId ?? w.termine[0]?.id);
    setMeinBereichNav({ area: "Mein Bereich", page: "Weiterbildung" });
    openMeinBereich();
  };
  const wbActions = {
    onEinreichen: (w: Weiterbildung) => ein.open(w),
    onTermin: (w: Weiterbildung, t: WbTermin) => openTermin(w, t.id),
    onEdit: (w: Weiterbildung, t: WbTermin) => setWbModal({ edit: { w, termin: t } }),
    onDelete: (w: Weiterbildung, t: WbTermin) => {
      const before = patchOf(w.id);
      terminLoeschen(w, t.id);
      setWbSnack({ message: "Kalendereintrag wurde gelöscht.", undo: () => restorePatch(w.id, before) });
    },
  };
  const showAntrag = (x: HomeofficeAntrag) => {
    setDay(x.day);
    setView("Woche");
    setVisible((prev) => new Set(prev).add("lucy"));
    setHoOpen(x.id);
  };
  const editAntrag = (x: HomeofficeAntrag) => {
    setHoOpen(null);
    setHoExact(true);
    setHoEdit(x.id);
    setHoModal(x.day);
  };

  const toggle = (id: string) =>
    setVisible((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const step = (n: number) =>
    setDay((d) => {
      if (view === "Tag") return addDays(d, n);
      if (view === "Woche") return addDays(d, 7 * n);
      const x = parseIso(d);
      return view === "Monat" ? iso(new Date(x.getFullYear(), x.getMonth() + n, 1)) : iso(new Date(x.getFullYear() + n, x.getMonth(), 1));
    });
  // Monat / Jahr: the seeded weeks of the shown range.
  const seedOf = useCallback((monday: string) => weekSeed(monday, today, owner), [today, owner]);
  const range = useMemo(() => {
    const x = parseIso(day);
    if (view === "Jahr") return { from: `${x.getFullYear()}-01-01`, to: `${x.getFullYear()}-12-31` };
    if (view === "Monat") return { from: iso(new Date(x.getFullYear(), x.getMonth(), 1)), to: iso(new Date(x.getFullYear(), x.getMonth() + 1, 7)) };
    return { from: day, to: day };
  }, [view, day]);
  const rangeDays = useDays(range.from, range.to, seedOf, visible, ownId(owner));

  const sideNav = (
    <SideNav
        day={day}
        today={today}
        onPick={(d) => {
        setDay(d);
        setSideDrop(false);
      }}
        visible={visible}
        toggle={toggle}
        panel={panel}
        setPanel={(p) => {
          setPanel(p);
          setHighlight(null);
        }}
        highlight={highlight}
        antraege={antraege}
        onOpenAntrag={showAntrag}
        onEditAntrag={editAntrag}
        onWbEdit={(w) => ein.open(w)}
        onWbOpen={(w) => {
          const t = w.termine[0];
          if (t) setDay(t.day);
          setView("Woche");
        }}
      />
  );

  return (
    <div className={shelved ? "content-shell kal-page shelved" : "content-shell kal-page"} ref={pageRef}>
      {shelved ? null : sideNav}
      <section className="kal-main">
        <header className="kal-top">
          <div className="kal-date-wrap" ref={dropRef}>
            <button
              type="button"
              className="hn-shelve"
              aria-label={shelved ? "Navigation einblenden" : "Navigation ausblenden"}
              title={shelved ? "Navigation einblenden" : "Navigation ausblenden"}
              onClick={() => {
                setShelf(!shelved);
                setSideDrop(false);
              }}
            >
              <ShelveToggleIcon collapsed={shelved} />
            </button>
            <button
              type="button"
              className={sideDrop ? "kal-date open" : "kal-date"}
              title={shelved ? "Kalender-Navigation öffnen" : "Datum wählen"}
              aria-expanded={shelved ? sideDrop : undefined}
              onClick={(event) => {
                if (!shelved) return;
                const rect = event.currentTarget.getBoundingClientRect();
                setDropAt({ top: rect.bottom + 16, left: Math.max(16, rect.left - 34) });
                setSideDrop(!sideDrop);
              }}
            >
              {view === "Jahr" ? (
                parseIso(day).getFullYear()
              ) : view === "Monat" ? (
                `${MONTHS[parseIso(day).getMonth()]} ${parseIso(day).getFullYear()}`
              ) : (
                <>
                  {headerDate(day)} <small>(KW {isoWeek(day)})</small>
                </>
              )}
              <Icon src={a.chevronDown} size={14} />
            </button>
            {shelved && sideDrop ? (
              <div className="kal-side-drop" style={{ top: dropAt.top, left: dropAt.left }}>
                {sideNav}
              </div>
            ) : null}
          </div>
          <div className="kal-nav">
            <button type="button" aria-label="Zurück" onClick={() => step(-1)}>
              <Icon src={a.chevronDark} size={14} className="kal-prev" />
              {/* Narrow panel: the nav is the dark mobile pill and uses the mobile chevron. */}
              <img className="kal-pill-chev" src={a.mChevronLeft} alt="" width={8} height={14} />
            </button>
            <button type="button" className="kal-today" onClick={() => setDay(today)}>
              Heute
            </button>
            <button type="button" aria-label="Weiter" onClick={() => step(1)}>
              <Icon src={a.chevronDark} size={14} className="kal-next" />
              <img className="kal-pill-chev flip" src={a.mChevronLeft} alt="" width={8} height={14} />
            </button>
          </div>
          <div className="kal-switch" role="tablist" aria-label="Ansicht">
            {VIEWS.map((v) => (
              <button type="button" role="tab" key={v} aria-selected={view === v} className={view === v ? "active" : ""} onClick={() => setView(v)}>
                {v}
              </button>
            ))}
          </div>
          {owner ? null : (
          <div className="kal-actions">
            <ZeiterfassungMenu onHomeoffice={() => setHoModal(day < today ? today : day)} onArbeitszeit={() => setAzModal(day)} />
            <div className="kal-menu-wrap" ref={newRef}>
              <button type="button" className="kal-action" title="Neuer Termin" aria-haspopup="menu" aria-expanded={newMenu} onClick={() => setNewMenu(!newMenu)}>
                <img src={a.calNeuerTermin} alt="" width={22} height={25} />
                <span>
                  Neuer
                  <br />
                  Termin
                </span>
                <Icon src={a.chevronDown} size={10} className={newMenu ? "kal-open" : undefined} />
              </button>
              {newMenu ? (
                <div className="kal-zeit-menu" role="menu" aria-label="Neuer Termin">
                  <button type="button" role="menuitem" disabled title="Folgt">
                    <img src={a.zeitArbeitszeit} alt="" width={10} height={10} />
                    <span>Termin (folgt)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setNewMenu(false);
                      setWbModal({});
                    }}
                  >
                    <i className="wbc-dot" />
                    <span>Weiterbildung</span>
                  </button>
                </div>
              ) : null}
            </div>
          </div>
          )}
          <i className="kal-divider" />
          <button type="button" className="kal-round" aria-label="Suche">
            <Icon src={a.searchDark} size={20} />
          </button>
          <div className="kal-menu-wrap" ref={menuRef}>
            <button type="button" className="kal-round" aria-label="Mehr" aria-expanded={menu} onClick={() => setMenu(!menu)}>
              <Icon src={a.contextMenu} size={20} />
            </button>
            {menu ? (
              <div className="kal-menu" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(false);
                    setSettings(true);
                  }}
                >
                  <Icon src={a.settings} size={20} /> Einstellungen
                </button>
                {owner ? null : (
                  <>
                    <button type="button" role="menuitem" onClick={() => setMenu(false)}>
                      <img src={a.calSharing} alt="" width={20} height={20} /> Meinen Kalender teilen
                    </button>
                    <button type="button" role="menuitem" onClick={() => setMenu(false)}>
                      <img src={a.calShared} alt="" width={20} height={20} /> Mit mir geteilte Kalender
                    </button>
                  </>
                )}
              </div>
            ) : null}
          </div>
        </header>
        {view === "Woche" || view === "Tag" ? (
          <WeekGrid
            key={view}
            single={view === "Tag"}
            day={day}
            today={today}
            visible={visible}
            full24={full24}
            onOpenDay={(d) => {
              setDay(d);
              setView("Tag");
            }}
            homeoffice={antraege}
            openId={hoOpen}
            onOpenAntrag={setHoOpen}
            onEditAntrag={editAntrag}
            onDeleteAntrag={(id) => {
              setAntraege(remove(antraege, id));
              setHoOpen(null);
            }}
            onDecideAntrag={(id, status) => setAntraege(decide(antraege, id, status, new Date().toISOString()))}
            onShowRequest={(id) => {
              setHoOpen(null);
              setHighlight(id);
              setPanel("beantragungen");
            }}
            arbeitszeiten={arbeitszeiten}
            onOpenArbeitszeit={setAzModal}
            wb={owner ? undefined : wbActions}
          />
        ) : view === "Monat" ? (
          <MonthGrid
            day={day}
            today={today}
            days={rangeDays}
            arbeitszeiten={owner ? {} : arbeitszeiten}
            homeoffice={owner ? [] : antraege}
            onOpenDay={(d) => {
              setDay(d);
              setView("Tag");
            }}
          />
        ) : (
          <YearGrid
            day={day}
            today={today}
            days={rangeDays}
            arbeitszeiten={owner ? {} : arbeitszeiten}
            homeoffice={owner ? [] : antraege}
            onOpenDay={(d) => {
              setDay(d);
              setView("Tag");
            }}
          />
        )}
      </section>
      {azModal ? (
        <ArbeitszeitModal
          today={today}
          start={azModal}
          holidays={holidays}
          blocksFor={(d) => {
            // Saved Arbeitszeit the Homeoffice modal kept ("bleibt erfasst") counts as Homeoffice there: leave it out, as for the demo times.
            if (arbeitszeiten[d]) {
              const ho = inCalendar(antraege, d);
              return arbeitszeiten[d].flatMap((w) => subtract(w, ho).map((piece) => ({ ...w, start: piece.start, end: piece.end })));
            }
            const demo = ownWorked(d, today).flatMap((w) => subtract(w, inCalendar(antraege, d)));
            if (demo.length) return demo.map((w) => ({ start: w.start, end: w.end }));
            return defaultBlocks(d);
          }}
          homeoffice={antraege}
          onClose={() => setAzModal(null)}
          onSave={(days) => {
            const next = { ...arbeitszeiten, ...days };
            setArbeitszeitenState(next);
            saveArbeitszeiten(next);
            setAzModal(null);
            setVisible((prev) => new Set(prev).add("lucy"));
          }}
        />
      ) : null}
      {hoModal ? (
        <HomeofficeModal
          today={today}
          start={hoModal}
          exact={hoExact}
          editId={hoEdit}
          antraege={antraege}
          holidays={holidays}
          arbeitszeiten={arbeitszeiten}
          onClose={() => {
            setHoModal(null);
            setHoExact(false);
            setHoEdit(undefined);
          }}
          onSave={(d, blocks) => {
            setHoExact(false);
            setHoEdit(undefined);
            const next = saveDay(antraege, d, blocks, new Date().toISOString(), hoEdit);
            setAntraege(next);
            setHoModal(null);
            setDay(d);
            setView("Woche");
            setVisible((prev) => new Set(prev).add("lucy"));
          }}
        />
      ) : null}
      {wbModal ? (
        <WbAnlegenModal
          person={ME}
          start={day < today ? today : day}
          edit={wbModal.edit}
          onClose={() => setWbModal(null)}
          onSaved={(w, entwurf) => {
            const t = w.termine[w.termine.length - 1];
            setWbModal(null);
            if (t && !wbModal.edit) setDay(t.day);
            setView("Woche");
            setVisible((prev) => new Set(prev).add("lucy"));
            setWbSnack({ message: wbModal.edit ? "Änderungen wurden erfolgreich gespeichert." : entwurf ? "Weiterbildung wurde als Entwurf gespeichert." : "Weiterbildung wurde im Kalender eingetragen." });
          }}
        />
      ) : null}
      {ein.node}
      {wbSnack ? (
        <Snackbar
          message={wbSnack.message}
          onUndo={
            wbSnack.undo
              ? () => {
                  wbSnack.undo?.();
                  setWbSnack(null);
                }
              : undefined
          }
          onClose={() => setWbSnack(null)}
        />
      ) : null}
      {settings ? (
        <SettingsModal
          full24={full24}
          onClose={() => setSettings(false)}
          onSave={(v) => {
            setFull24(v);
            try {
              localStorage.setItem(SETTINGS_KEY, v ? "1" : "0");
            } catch {
              // Not saved: the setting holds until reload.
            }
            setSettings(false);
          }}
        />
      ) : null}
    </div>
  );
}
