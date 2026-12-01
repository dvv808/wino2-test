import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import * as a from "../assets/index";
import { DmsTable, type DmsColumn } from "../dms/ui";
import { Icon } from "../ui";
import { useWorkflow } from "../workflow";
import { StatCard } from "./FreigabenPanel";
import { ABTEILUNGEN, HOMEOFFICE_GRENZE, TEAM, isEmployee, seeded, slugOf, todayIso, type TeamMember } from "./hrmTeam";
import { AbteilungScope, inAuswahl, setSelected, useAuswahl, useAuswahlRaw } from "./mitarbeiterAuswahl";

/**
 * HRM Listen → Zeitübersichten (Figma Wino 17601:156191): one row per employee with Resturlaub, Zeitkonto heute /
 * Vorjahr, Dienstverhinderung, Krankenstand, IDD Weiterbildung, Homeoffice, Monatsabschluss, Eintragungsqualität and
 * the current MA-Gespräch. Values over a limit get the red pill, close to it the yellow one. The eight cards on top
 * are hot filters (only the people with that issue). Resturlaub, DV, Krankenstand and IDD fold open into their parts
 * (chevron in the header, or "Ganze Tabelle aufklappen"). The figures come from `TEAM` (same as the HRM Dashboard);
 * Zeitkonto Vorjahr and IDD hours are made up per person.
 */

const IDD_SOLL = 15;
const LIMIT = { rest: 15, restWarn: 12, dv: 16, dvWarn: 12, krank: 12, krankWarn: 9, idd: 10, iddRed: 7, zeitOver: 20 };

type Tone = "red" | "yellow" | null;
type ZeitRow = {
  m: TeamMember;
  /** Resturlaub = Anspruch heuer + Anspruch Vorjahr − Verbrauch heuer. */
  rest: number;
  anspruch: number;
  vorjahr: number;
  verbraucht: number;
  unbezahlt: number;
  zeitHeute: number;
  zeitVorjahr: number;
  dv: number;
  dvSonst: number;
  dvArzt: number;
  krank: number;
  /** Krankenstand mit / ohne ärztliche Bestätigung; ÖGK = the days reported to the ÖGK. */
  mitBest: number;
  ohneBest: number;
  oegk: number;
  /** IDD hours (Modul 1 + 2) and Weiterbildung that does not count for IDD. */
  idd: number;
  idd1: number;
  idd2: number;
  ohneIdd: number;
  ho: number;
  hoPct: number;
  abschluss: boolean;
  fehler: number;
  gespraech: { status: "offen" | "abgeschlossen" | "fehlt"; datum: string };
};

const hash = (text: string) => [...text].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) >>> 0, 7);
const dmy = (iso: string) => iso.split("-").reverse().join(".");
const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};
const MONTHS = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
/** The Monatsabschluss is for last month. */
const lastMonth = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(0);
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
const hours = (h: number) => `${h > 0 ? "+" : ""}${h.toFixed(1)} h`;
const days = (n: number) => `${String(n).padStart(2, "0")} Tage`;
const h1 = (n: number) => `${n.toFixed(1)} h`;

export function zeitRowOf(m: TeamMember, today: string): ZeitRow {
  const random = seeded(hash(m.name));
  const between = (min: number, max: number) => Math.round(min + random() * (max - min));
  const dvArzt = Math.round(m.dv * (0.3 + random() * 0.5));
  const mitBest = Math.round(m.krank * (0.4 + random() * 0.5));
  const idd = between(50, 240) / 10;
  const idd1 = Math.round(idd * (0.35 + random() * 0.3) * 10) / 10;
  const vorjahr = random() < 0.6 ? between(0, 6) : 0;
  const g = m.gespraech;
  return {
    m,
    rest: m.urlaubAnspruch + vorjahr - m.urlaubVerbraucht,
    anspruch: m.urlaubAnspruch,
    vorjahr,
    verbraucht: m.urlaubVerbraucht,
    unbezahlt: random() < 0.1 ? between(1, 3) : 0,
    zeitHeute: Math.round((m.zeitkonto / 60) * 10) / 10,
    zeitVorjahr: between(-40, 220) / 10,
    dv: m.dv,
    dvSonst: m.dv - dvArzt,
    dvArzt,
    krank: m.krank,
    mitBest,
    ohneBest: m.krank - mitBest,
    oegk: mitBest,
    idd,
    idd1,
    idd2: Math.round((idd - idd1) * 10) / 10,
    ohneIdd: between(0, 120) / 10,
    ho: Math.round(m.homeoffice),
    hoPct: m.soll ? Math.round((m.homeoffice / m.soll) * 100) : 0,
    abschluss: m.abschluss,
    fehler: m.fehler,
    gespraech: g ? { status: g.status, datum: dmy(addDays(today, -g.vorTagen)) } : { status: "fehlt", datum: "" },
  };
}

const tones = {
  rest: (r: ZeitRow): Tone => (r.rest > LIMIT.rest ? "red" : r.rest >= LIMIT.restWarn ? "yellow" : null),
  zeit: (r: ZeitRow): Tone => (r.zeitHeute > LIMIT.zeitOver ? "red" : r.zeitHeute < 0 ? "yellow" : null),
  zeitVorjahr: (r: ZeitRow): Tone => (r.zeitVorjahr > LIMIT.zeitOver ? "red" : r.zeitVorjahr < 0 ? "yellow" : null),
  dv: (r: ZeitRow): Tone => (r.dv > LIMIT.dv ? "red" : r.dv >= LIMIT.dvWarn ? "yellow" : null),
  krank: (r: ZeitRow): Tone => (r.krank >= LIMIT.krank ? "red" : r.krank >= LIMIT.krankWarn ? "yellow" : null),
  idd: (r: ZeitRow): Tone => (r.idd < LIMIT.iddRed ? "red" : r.idd < LIMIT.idd ? "yellow" : null),
  ho: (r: ZeitRow): Tone => (r.hoPct > 30 ? "red" : r.hoPct >= HOMEOFFICE_GRENZE * 100 ? "yellow" : null),
};

/** The hot filter cards (Figma: Resturlaub … Eintragungsqualität), each with its rule. */
const HOT = [
  { id: "rest", label: "Resturlaub", note: `mehr als ${LIMIT.rest} Tage`, icon: a.mbHoliday, is: (r: ZeitRow) => r.rest > LIMIT.rest },
  { id: "zeit", label: "Zeitkonto", note: "negatives Zeitkonto", icon: a.aktClock, is: (r: ZeitRow) => r.zeitHeute < 0 },
  { id: "dv", label: "Dienstverh.", note: "über dem Limit", icon: a.mbBlocked, is: (r: ZeitRow) => r.dv > LIMIT.dv },
  { id: "krank", label: "Krankenst.", note: "über dem Limit", icon: a.mbSickness, is: (r: ZeitRow) => r.krank >= LIMIT.krank },
  { id: "idd", label: "Weiterbild.", note: `weniger als ${LIMIT.idd}h absolv.`, icon: a.mbEducation, is: (r: ZeitRow) => r.idd < LIMIT.idd },
  { id: "ho", label: "Homeoffice", note: "über 30% Gesamtstund.", icon: a.house, is: (r: ZeitRow) => r.hoPct > 30 },
  { id: "abschluss", label: "Monatsabsch.", note: "offen", icon: a.aktTimeConfirm, is: (r: ZeitRow) => !r.abschluss },
  { id: "fehler", label: "Eintragungsqualität", note: "fehler", icon: a.edit, is: (r: ZeitRow) => r.fehler > 0 },
] as const;
type HotId = (typeof HOT)[number]["id"];

type Fold = "rest" | "dv" | "krank" | "idd";
const FOLDS: Fold[] = ["rest", "dv", "krank", "idd"];
/** How long a group takes to open / close (matches the CSS transition). */
const FOLD_MS = 700;

function Pill({ tone, children, open }: { tone: Tone; children: ReactNode; open?: boolean }) {
  if (!tone) return <span className="hz-val">{children}</span>;
  return (
    <span className={`hz-pill ${tone}`}>
      {children}
      {open ? <img src={a.openTab} alt="" width={13} height={13} /> : null}
    </span>
  );
}

/** Info icon in a header (Figma Icon_InfoIconFull, the standard table's info dot) with its explanation as a white card on hover / focus. */
function InfoTip({ text }: { text: string }) {
  const [at, setAt] = useState<{ left: number; bottom: number } | null>(null);
  const show = (el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    setAt({ left: rect.left + rect.width / 2, bottom: window.innerHeight - rect.top + 6 });
  };
  return (
    <span
      className="hn-st-info-dot hz-info"
      tabIndex={0}
      aria-label={text}
      onMouseEnter={(event) => show(event.currentTarget)}
      onMouseLeave={() => setAt(null)}
      onFocus={(event) => show(event.currentTarget)}
      onBlur={() => setAt(null)}
    >
      <img className="ring" src={a.hnTblInfoRing} alt="" />
      <img className="glyph" src={a.hnTblInfoGlyph} alt="" />
      {at
        ? createPortal(
            <div className="hn-dates-tip hz-tip" role="tooltip" style={{ left: at.left, bottom: at.bottom }}>
              {text}
            </div>,
            document.body,
          )
        : null}
    </span>
  );
}

/** A value with a small line under it (Homeoffice %, Monatsabschluss month, Gespräch date). */
const Two = ({ top, sub }: { top: ReactNode; sub?: string }) => (
  <span className="hz-two">
    {top}
    {sub ? <small>{sub}</small> : null}
  </span>
);

export function HrmZeit() {
  const { openMitarbeiter } = useWorkflow();
  const today = todayIso();
  const monat = lastMonth(today);
  const [hot, setHot] = useState<HotId | null>(null);
  /** Groups whose sub-columns are in the grid (`shown`) and at full width (`open`): they grow from 0 and shrink back. */
  const [open, setOpen] = useState<Fold[]>([]);
  const [shown, setShown] = useState<Fold[]>([]);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);
  const [tableKey, setTableKey] = useState(0);
  const { selected } = useAuswahl();
  const raw = useAuswahlRaw().selected;
  const scope = useContext(AbteilungScope);
  const ticked = scope ? raw.filter((name) => scope.includes(name)) : raw;
  const fullDepts = ABTEILUNGEN.filter((dept) => dept.people.length > 1 && dept.people.every((name) => ticked.includes(name)));
  const selectionBubbles = [
    ...fullDepts.map((dept) => ({ key: dept.name, label: dept.name, names: dept.people })),
    ...ticked.filter((name) => !fullDepts.some((dept) => dept.people.includes(name))).map((name) => ({ key: name, label: name, names: [name] })),
  ];

  const all = TEAM.filter((m) => isEmployee(m) && inAuswahl(selected, m.name)).map((m) => zeitRowOf(m, today));
  const hotRule = HOT.find((h) => h.id === hot);
  const rows = hotRule ? all.filter(hotRule.is) : all;
  const isOpen = (f: Fold) => open.includes(f);
  const allOpen = FOLDS.every(isOpen);
  /** Opens / closes groups slowly: add at width 0, grow on the next frames; shrink first, then take them out. */
  const setFolds = (next: Fold[]) => {
    const opening = next.filter((f) => !open.includes(f));
    const closing = open.filter((f) => !next.includes(f));
    if (opening.length) {
      setShown((list) => [...new Set([...list, ...opening])]);
      requestAnimationFrame(() => requestAnimationFrame(() => setOpen((list) => [...new Set([...list.filter((f) => !closing.includes(f)), ...opening])])));
    }
    if (closing.length) {
      setOpen((list) => list.filter((f) => !closing.includes(f)));
      timers.current.push(window.setTimeout(() => setShown((list) => list.filter((f) => !closing.includes(f) || openRef.current.includes(f))), FOLD_MS));
    }
  };
  const openRef = useRef(open);
  openRef.current = open;
  const toggle = (f: Fold) => setFolds(isOpen(f) ? open.filter((x) => x !== f) : [...open, f]);
  /** Sub-columns of a group: in the grid while shown, 0 wide until open. */
  const subs = (f: Fold, cols: DmsColumn<ZeitRow>[]): DmsColumn<ZeitRow>[] =>
    shown.includes(f) || isOpen(f)
      ? cols.map((c) => ({ ...c, width: isOpen(f) ? c.width : "minmax(0px, 0fr)", className: isOpen(f) ? "hz-sub" : "hz-sub hz-closed", headClass: isOpen(f) ? "hz-sub" : "hz-sub hz-closed" }))
      : [];

  /** The fold strip at the right edge of a group's header (Figma 17601:158776, the standard table's tab): ">" closed, "∨" open. */
  const fold = (f: Fold, label: string) => (
    <button
      type="button"
      className={`hn-st-tab hz-tab${isOpen(f) ? " open" : ""}`}
      aria-expanded={isOpen(f)}
      aria-label={`${label} ${isOpen(f) ? "zuklappen" : "aufklappen"}`}
      title={isOpen(f) ? "Zuklappen" : "Aufklappen"}
      onClick={() => toggle(f)}
    >
      <img className="hn-st-tab-chevron" src={a.hnTblChevron18} alt="" width={18} height={18} />
    </button>
  );
  /** First column of a group: the dark 2px divider before it (as in Status zu Rechnungen). */
  const start = (col: DmsColumn<ZeitRow>): DmsColumn<ZeitRow> => ({ ...col, className: "hz-group", headClass: "hz-group" });
  const head = (col: DmsColumn<ZeitRow>, f: Fold): DmsColumn<ZeitRow> => ({ ...col, className: "hz-group", headClass: "hz-group has-tab", headExtra: fold(f, col.label) });
  const W = "minmax(118px, 118fr)";

  const columns: DmsColumn<ZeitRow>[] = [
    {
      key: "person",
      label: "Mitarbeiter",
      width: "minmax(236px, 236fr)",
      text: (r) => `${r.m.name} ${r.m.role}`,
      render: (r) => (
        <span className="hz-person">
          <span className="hrm-person">
            {r.m.photo ? <img src={r.m.photo} alt="" /> : <span className="hrm-person-blank" />}
            <span>
              <strong>{r.m.name}</strong>
              <small>{r.m.role}</small>
            </span>
          </span>
          <button type="button" className="hz-open" aria-label={`${r.m.name} öffnen`} title="Im Mitarbeiter öffnen" onClick={() => openMitarbeiter(slugOf(r.m.name))}>
            <img src={a.openTab} alt="" width={15} height={15} />
          </button>
        </span>
      ),
    },
    head({ key: "rest", label: "Resturlaub", width: "minmax(150px, 150fr)", text: (r) => days(r.rest), render: (r) => <Pill tone={tones.rest(r)}>{days(r.rest)}</Pill> }, "rest"),
    ...subs("rest", [
          { key: "anspruch", label: "Anspruch heuer", width: W, text: (r: ZeitRow) => days(r.anspruch) },
          { key: "vorjahr", label: "Anspruch Vorjahr", width: W, text: (r: ZeitRow) => days(r.vorjahr) },
          { key: "verbraucht", label: "Verbrauch heuer", width: W, text: (r: ZeitRow) => days(r.verbraucht) },
          { key: "unbezahlt", label: "Unbezahlt", width: W, text: (r: ZeitRow) => days(r.unbezahlt) },
        ]),
    start({ key: "zeitHeute", label: "Zeitkonto heute", width: W, text: (r) => hours(r.zeitHeute), render: (r) => <Pill tone={tones.zeit(r)}>{hours(r.zeitHeute)}</Pill> }),
    { key: "zeitVorjahr", label: "Zeitkonto Vorjahr", width: W, text: (r) => hours(r.zeitVorjahr), render: (r) => <Pill tone={tones.zeitVorjahr(r)}>{hours(r.zeitVorjahr)}</Pill> },
    head({ key: "dv", label: "DV Gesamt", width: "minmax(150px, 150fr)", text: (r) => `${r.dv} h`, render: (r) => <Pill tone={tones.dv(r)}>{r.dv} h</Pill> }, "dv"),
    ...subs("dv", [
          { key: "dvSonst", label: "DV Sonstiges", width: W, text: (r: ZeitRow) => `${r.dvSonst} h` },
          { key: "dvArzt", label: "DV Arzt", width: W, text: (r: ZeitRow) => `${r.dvArzt} h` },
        ]),
    head({ key: "krank", label: "Krankenst. Gesamt", width: "minmax(150px, 150fr)", text: (r) => days(r.krank), render: (r) => <Pill tone={tones.krank(r)}>{days(r.krank)}</Pill> }, "krank"),
    ...subs("krank", [
          { key: "mitBest", label: "Mit Best.", width: W, text: (r: ZeitRow) => days(r.mitBest) },
          { key: "ohneBest", label: "ohne Best.", width: W, text: (r: ZeitRow) => days(r.ohneBest) },
          { key: "oegk", label: "ÖGK", width: W, text: (r: ZeitRow) => days(r.oegk) },
        ]),
    head({ key: "idd", label: "IDD Gesamt", width: "minmax(150px, 150fr)", text: (r) => h1(r.idd), render: (r) => <Pill tone={tones.idd(r)}>{h1(r.idd)}</Pill> }, "idd"),
    ...subs("idd", [
          { key: "idd1", label: "IDD Modul 1", width: "minmax(140px, 140fr)", headExtra: <InfoTip text="IDD-Weiterbildung Modul 1: absolvierte Stunden in diesem Jahr." />, text: (r: ZeitRow) => h1(r.idd1) },
          { key: "idd2", label: "IDD Modul 2", width: "minmax(140px, 140fr)", headExtra: <InfoTip text="IDD-Weiterbildung Modul 2: absolvierte Stunden in diesem Jahr." />, text: (r: ZeitRow) => h1(r.idd2) },
          {
            key: "ohneIdd",
            label: "Bildung ohne IDD",
            width: "minmax(150px, 150fr)",
            headExtra: <InfoTip text={`Weiterbildungen, die nicht für die IDD-Pflicht (${IDD_SOLL} h pro Jahr) angerechnet werden.`} />,
            text: (r: ZeitRow) => h1(r.ohneIdd),
          },
        ]),
    start({
      key: "ho",
      label: "Home\u00adoffice",
      width: "minmax(150px, 150fr)",
      headExtra: <InfoTip text="Homeoffice-Stunden in diesem Jahr; darunter der Anteil an der Sollzeit. Grenze: 30 %." />,
      text: (r) => `${r.ho} h ${r.hoPct}%`,
      render: (r) => <Two top={<Pill tone={tones.ho(r)}>{r.ho} h</Pill>} sub={`${r.hoPct}%`} />,
    }),
    {
      key: "abschluss",
      label: "Monats\u00adabschluss",
      width: W,
      text: (r) => (r.abschluss ? "fertig" : "offen"),
      render: (r) => <Two top={r.abschluss ? <span className="hz-val">fertig</span> : <Pill tone="yellow">offen</Pill>} sub={monat} />,
    },
    {
      key: "fehler",
      label: "Eintrag.-Qualität",
      width: W,
      text: (r) => (r.fehler ? `${r.fehler} Fehler` : "Gut"),
      render: (r) => (r.fehler ? <Pill tone="red">{r.fehler} Fehler</Pill> : <span className="hz-val">Gut</span>),
    },
    {
      key: "gespraech",
      label: "Aktuelles MA-Gespräch",
      width: "minmax(140px, 140fr)",
      text: (r) => (r.gespraech.status === "fehlt" ? "nicht vorh." : `${r.gespraech.status} ${r.gespraech.datum}`),
      render: (r) =>
        r.gespraech.status === "fehlt" ? (
          <Pill tone="red">nicht vorh.</Pill>
        ) : (
          <Two top={r.gespraech.status === "offen" ? <Pill tone="yellow" open>offen</Pill> : <span className="hz-val">abgeschlossen</span>} sub={r.gespraech.datum} />
        ),
    },
  ];

  const runExport = () => {
    const cols = columns.filter((c) => c.key !== "person" && !c.className?.includes("hz-closed"));
    const lines = [["Mitarbeiter", ...cols.map((c) => c.label.replace(/­/g, ""))], ...rows.map((r) => [r.m.name, ...cols.map((c) => c.text(r))])];
    const csv = lines.map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `Zeitübersichten ${dmy(today)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className="freigaben-statbar hz-statbar">
        <div className="freigaben-stats hz-stats">
          {HOT.map((h) => (
            <StatCard key={h.id} label={h.label} value={all.filter(h.is).length} icon={h.icon} unit={h.note} active={hot === h.id} onClick={() => setHot((c) => (c === h.id ? null : h.id))} />
          ))}
        </div>
        <button type="button" className="hd-export" onClick={runExport}>
          <Icon src={a.download} size={18} />
          Export
        </button>
      </div>
      <div className="mb-ant-filterbar hz-filterbar">
        <div className="mb-ant-bubbles">
          {hotRule ? (
            <button type="button" className="mb-ant-bubble" onClick={() => setHot(null)}>
              {hotRule.label}
              <img src={a.iconCloseDark} alt={`Filter ${hotRule.label} entfernen`} width={12} height={12} />
            </button>
          ) : null}
          {selectionBubbles.map((bubble) => (
            <button type="button" key={bubble.key} className="mb-ant-bubble" onClick={() => setSelected(raw.filter((name) => !bubble.names.includes(name)))}>
              {bubble.label}
              <img src={a.iconCloseDark} alt={`Filter ${bubble.label} entfernen`} width={12} height={12} />
            </button>
          ))}
        </div>
        <span className="hz-actions">
          <button type="button" className="mb-ant-reset" onClick={() => setFolds(allOpen ? [] : [...FOLDS])}>
            <img src={a.shelveToggle} alt="" width={16} height={16} className="hz-shelve" />
            {allOpen ? "Ganze Tabelle zuklappen" : "Ganze Tabelle aufklappen"}
          </button>
          {hotRule || selectionBubbles.length ? (
            <button
              type="button"
              className="mb-ant-reset"
              onClick={() => {
                setHot(null);
                setSelected(scope ? raw.filter((name) => !scope.includes(name)) : []);
                setTableKey((key) => key + 1);
              }}
            >
              <img src={a.antRefresh} alt="" width={16} height={16} />
              Alle Filter zurücksetzen
            </button>
          ) : null}
        </span>
      </div>
      <div className="hz-table">
      <DmsTable key={tableKey} rows={rows} columns={columns} rowKey={(r) => r.m.name} label="Zeitübersichten" unit="Mitarbeiter" rowClass={() => "hz-row"} />
      </div>
    </>
  );
}
