import { useMemo, type ReactNode } from "react";
import * as a from "../../assets/index";
import { MONTHS, WEEKDAYS_SHORT, addDays, duration, hhmm, iso, monthGrid, parseIso, weekStart, type AllDayItem, type CalendarEntry } from "./calendarData";
import { inCalendar, sollzeit, type HomeofficeAntrag } from "./homeoffice";
import { workMinutes } from "./overlap";
import { inSeedRange } from "./yearSeed";
import type { Arbeitszeiten } from "./arbeitszeit";

/** What one day needs in the month / year views. */
export type DayInfo = {
  entries: CalendarEntry[];
  allDay: AllDayItem[];
  worked: { start: number; end: number }[];
  holiday: boolean;
  credited: boolean;
};

type Seed = {
  entries: CalendarEntry[];
  allDay: AllDayItem[];
  worked: { calendar: string; day: string; start: number; end: number }[];
  holidays: Set<string>;
  credited: Set<string>;
};

/** Collects the seeded weeks from `from` to `to` per day (one seed call per week). */
export function useDays(from: string, to: string, seedOf: (monday: string) => Seed, visible: Set<string>, me: string) {
  return useMemo(() => {
    const out = new Map<string, DayInfo>();
    for (let monday = weekStart(from); monday <= to; monday = addDays(monday, 7)) {
      const seed = seedOf(monday);
      for (let i = 0; i < 7; i += 1) {
        const d = addDays(monday, i);
        out.set(d, {
          entries: seed.entries.filter((e) => e.day === d && visible.has(e.calendar)),
          allDay: seed.allDay.filter((e) => e.day === d && visible.has(e.calendar)),
          worked: seed.worked.filter((w) => w.day === d && w.calendar === me),
          holiday: seed.holidays.has(d),
          credited: seed.credited.has(d),
        });
      }
    }
    return out;
  }, [from, to, seedOf, visible, me]);
}

const weekend = (d: string) => {
  const w = parseIso(d).getDay();
  return w === 0 || w === 6;
};

/** Istzeit of a day: saved Arbeitszeit (else the seeded one) plus Homeoffice; credited days count as done. */
function istOf(d: string, info: DayInfo | undefined, arbeitszeiten: Arbeitszeiten, homeoffice: HomeofficeAntrag[]) {
  const soll = info?.holiday ? 0 : sollzeit(d);
  if (!inSeedRange(d)) return { soll, ist: soll };
  if (info?.credited && !arbeitszeiten[d]) return { soll, ist: soll };
  return { soll, ist: workMinutes([...(arbeitszeiten[d] ?? info?.worked ?? []), ...inCalendar(homeoffice, d)]) };
}

// ---------------------------------------------------------------- Monat (Figma Wino 16702:185746)

const BAR_FROM = 6 * 60;
const BAR_TO = 20 * 60;
const pct = (m: number) => `${(((Math.min(BAR_TO, Math.max(BAR_FROM, m)) - BAR_FROM) / (BAR_TO - BAR_FROM)) * 100).toFixed(2)}%`;

/** The 6px time bar at the bottom of a day: worked green, Homeoffice yellow, abwesend red hatched, missing red. */
function DayBar({ d, today, info, arbeitszeiten, homeoffice }: { d: string; today: string; info?: DayInfo; arbeitszeiten: Arbeitszeiten; homeoffice: HomeofficeAntrag[] }) {
  if (weekend(d) || info?.holiday) return null;
  if (info?.credited) return <span className="kal-mbar abw" />;
  if (d >= today) return <span className="kal-mbar" />;
  if (!inSeedRange(d)) return <span className="kal-mbar"><i className="w" style={{ left: pct(8 * 60), width: `calc(${pct(16 * 60 + 30)} - ${pct(8 * 60)})` }} /></span>;
  const work = arbeitszeiten[d] ?? info?.worked ?? [];
  const ho = inCalendar(homeoffice, d);
  if (!work.length && !ho.length) return <span className="kal-mbar missing" title="Keine Arbeitszeit erfasst" />;
  const seg = (b: { start: number; end: number }, cls: string, k: string) => (
    <i key={k} className={cls} style={{ left: pct(b.start), width: `calc(${pct(b.end)} - ${pct(b.start)})` }} />
  );
  return (
    <span className="kal-mbar">
      {work.map((b, i) => seg(b, "w", `w${i}`))}
      {ho.map((b, i) => seg(b, "ho", `h${i}`))}
    </span>
  );
}

function Chip({ cls, title, right, lock }: { cls: string; title: string; right: string; lock?: boolean }) {
  return (
    <span className={`kal-mchip ${cls}`} title={`${title} · ${right}`}>
      {lock ? <img src={a.hnLock} alt="" width={11} height={11} /> : null}
      <span>{title}</span>
      <strong>{right}</strong>
    </span>
  );
}

export function MonthGrid({
  day,
  today,
  days,
  arbeitszeiten,
  homeoffice,
  onOpenDay,
}: {
  day: string;
  today: string;
  days: Map<string, DayInfo>;
  arbeitszeiten: Arbeitszeiten;
  homeoffice: HomeofficeAntrag[];
  onOpenDay: (d: string) => void;
}) {
  const d0 = parseIso(day);
  const rows = monthGrid(d0.getFullYear(), d0.getMonth());
  return (
    <div className="kal-month">
      <div className="kal-month-head">
        {WEEKDAYS_SHORT.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="kal-month-body">
        {rows.map((row) => (
          <div key={row.kw} className="kal-month-row">
            {row.days.map(({ day: d, inMonth }) => {
              const info = days.get(d);
              const chips: ReactNode[] = [];
              for (const x of info?.allDay ?? []) chips.push(<Chip key={x.id} cls={x.office ? "office" : "allday"} title={x.title} right="Ganztag" />);
              const timed = (info?.entries ?? []).filter((e) => e.kind !== "urlaub").sort((p, q) => p.start - q.start);
              for (const e of timed) {
                if (e.kind === "reise") {
                  chips.push(<Chip key={`${e.id}-a`} cls="reise" title={!e.abfahrt ? "Abfahrt" : /^abfahrt/i.test(e.abfahrt) ? e.abfahrt : `Abfahrt ${e.abfahrt}`} right={hhmm(e.start)} />);
                } else {
                  chips.push(<Chip key={e.id} cls={e.kind} title={e.kind === "privat" ? "Privat" : e.title} right={hhmm(e.start)} lock={e.kind === "privat"} />);
                }
              }
              const more = chips.length - 3;
              const off = !inMonth || weekend(d) || info?.holiday;
              return (
                <button
                  type="button"
                  key={d}
                  className={`kal-month-cell${off ? " off" : ""}${inMonth ? "" : " other"}${d === today ? " today" : ""}`}
                  onClick={() => onOpenDay(d)}
                  title="Tagesansicht öffnen"
                >
                  <span className="kal-month-num">{String(parseIso(d).getDate()).padStart(2, "0")}</span>
                  <span className="kal-month-chips">
                    {chips.slice(0, 3)}
                    {more > 0 ? <small>+{more} {more === 1 ? "weiterer Eintrag" : "weitere Einträge"}</small> : null}
                  </span>
                  {inMonth ? <DayBar d={d} today={today} info={info} arbeitszeiten={arbeitszeiten} homeoffice={homeoffice} /> : null}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Jahr (Figma Wino 16702:194120)

/** Dark green = the worked blocks across the day (07:00–18:00); days before the seed get a stable made-up split. */
function WorkStripes({ d, work, fill }: { d: string; work: { start: number; end: number }[]; fill: number }) {
  const from = 7 * 60;
  const span = 11 * 60;
  const blocks = inSeedRange(d)
    ? work
    : (() => {
        const n = [...d].reduce((x, c) => (x * 31 + c.charCodeAt(0)) % 997, 7);
        const start = from + (n % 5) * 60;
        return n % 3 === 0 ? [] : [{ start, end: start + 120 + (n % 4) * 60 }];
      })();
  if (fill < 1 && !blocks.length) return <i style={{ left: 0, width: `${Math.round(fill * 100)}%` }} />;
  return (
    <>
      {blocks.map((b, k) => {
        const l = Math.max(0, (b.start - from) / span);
        const r = Math.min(1, (b.end - from) / span);
        return r > l ? <i key={k} style={{ left: `${(l * 100).toFixed(1)}%`, width: `${((r - l) * 100).toFixed(1)}%` }} /> : null;
      })}
    </>
  );
}

const MONTHS_3 = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];

export function YearGrid({
  day,
  today,
  days,
  arbeitszeiten,
  homeoffice,
  onOpenDay,
}: {
  day: string;
  today: string;
  days: Map<string, DayInfo>;
  arbeitszeiten: Arbeitszeiten;
  homeoffice: HomeofficeAntrag[];
  onOpenDay: (d: string) => void;
}) {
  const year = parseIso(day).getFullYear();
  const todayD = parseIso(today);
  const todayCol = todayD.getFullYear() === year ? todayD.getDate() : 0;
  return (
    <div className="kal-year">
      <div className="kal-year-row head">
        <span className="kal-year-status">Status</span>
        <span />
        {Array.from({ length: 31 }, (_, i) => (
          <span key={i} className={`kal-year-col${i + 1 === todayCol ? " today" : ""}`}>
            {String(i + 1).padStart(2, "0")}
          </span>
        ))}
      </div>
      {MONTHS_3.map((label, m) => {
        const len = new Date(year, m + 1, 0).getDate();
        const monthDays = Array.from({ length: len }, (_, i) => iso(new Date(year, m, i + 1)));
        const lastDay = monthDays[len - 1];
        const current = todayD.getFullYear() === year && todayD.getMonth() === m;
        // Status: finished months with every workday covered = Abgeschlossen; a short day = offen; future = nothing.
        const short = monthDays.some((d) => {
          if (d >= today || weekend(d)) return false;
          const { soll, ist } = istOf(d, days.get(d), arbeitszeiten, homeoffice);
          return ist < soll - 30;
        });
        const status = monthDays[0] > today ? null : lastDay < today && !short ? "ok" : short && lastDay < today ? "cancel" : "open";
        return (
          <div key={m} className={`kal-year-row${current ? " current" : ""}`}>
            <span className="kal-year-status">
              {status === "ok" ? <img src={a.checkGreen} alt="Abgeschlossen" title="Monat abgeschlossen" width={18} height={18} /> : null}
              {status === "open" ? <img src={a.onhold} alt="Offen" title="Monat noch offen" width={18} height={18} /> : null}
              {status === "cancel" ? <img src={a.hnTblCancelled} alt="Fehlzeiten" title="Fehlende Arbeitszeit" width={18} height={18} /> : null}
            </span>
            <span className="kal-year-month">{label}</span>
            {Array.from({ length: 31 }, (_, i) => {
              const d = monthDays[i];
              if (!d) return <span key={i} className="kal-year-cell none" />;
              const info = days.get(d);
              const we = weekend(d);
              const wd = parseIso(d).getDay();
              const tag = we ? (wd === 6 ? "SA" : "SO") : info?.holiday ? "FE" : "";
              const { soll, ist } = istOf(d, info, arbeitszeiten, homeoffice);
              const past = d < today;
              let cls = "future";
              let fill = 0;
              if (tag) cls = "free";
              else if (info?.credited) cls = "abw";
              else if (past) {
                fill = soll ? Math.min(1, ist / soll) : 1;
                cls = ist === 0 ? "missing" : ist < soll - 30 ? "short" : "done";
              }
              const ho = inCalendar(homeoffice, d).length > 0 || info?.allDay.some((x) => x.title === "Homeoffice");
              return (
                <button
                  type="button"
                  key={i}
                  className={`kal-year-cell ${cls}${i + 1 === todayCol && current ? " today" : ""}`}
                  onClick={() => onOpenDay(d)}
                  title={`${parseIso(d).getDate()}. ${MONTHS[m]}: Soll ${duration(soll)}, Ist ${duration(ist)}`}
                >
                  <small>{tag ? "" : duration(soll)}</small>
                  <span className="kal-year-block">
                    {tag ? tag : null}
                    {cls === "done" || cls === "short" ? <WorkStripes d={d} work={arbeitszeiten[d] ?? info?.worked ?? []} fill={fill} /> : null}
                    {cls === "missing" ? "0:00" : null}
                    {ho && !tag ? <b className="kal-year-ho" title="Homeoffice" /> : null}
                  </span>
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
