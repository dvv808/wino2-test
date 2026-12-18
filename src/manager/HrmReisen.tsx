import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import * as a from "../assets/index";
import audiLogo from "../assets/reisen/audi.svg";
import dotInfo from "../assets/reisen/dot-info.svg";
import dotInfoLine from "../assets/reisen/dot-info-line.svg";
import dotTermin from "../assets/reisen/dot-termin.svg";
import forwardIcon from "../assets/reisen/forward.svg";
import gaugeIcon from "../assets/reisen/gauge.svg";
import gaugeLight from "../assets/reisen/gauge-light.svg";
import skodaLogo from "../assets/reisen/skoda.svg";
import vwLogo from "../assets/reisen/vw.svg";
import warningYellow from "../assets/reisen/warning-yellow.svg";
import { ColumnFilter, FilterSummary, filterInputProps, matchesFilter } from "../honorar/ColumnFilter";
import { StickyScroll } from "../honorar/ui";
import { RowMenu } from "../dms/ui";
import { Icon } from "../ui";
import { useWorkflow } from "../workflow";
import { ABTEILUNGEN, TEAM, isEmployee, slugOf, type TeamMember } from "./hrmTeam";
import { AbteilungScope, inAuswahl, setSelected, useAuswahl, useAuswahlRaw } from "./mitarbeiterAuswahl";
import { KM_LIMIT, KM_RATE, KM_WARN, MONATE, STOP_LABEL, dauer, euro, kmText, reisenOf, type Brand, type PersonReisen, type Reise, type Stop } from "./reisen";

/**
 * HRM Listen → Reisen (Figma Wino 17628:35460): the standard table as a tree – Mitarbeiter → Jahr → Monat → Reise.
 * A Reise shows Jahr/Monat, Datum & Reisezeit, the car (Firmenauto / Privat), the route (Abfahrt, Termine,
 * Zwischenstopp, Ankunft), KM-An / KM-Ab, Reisestrecke, KM im Jahr with € / km, Kilometergeld, Diäten and the sum.
 * Hot cards: over the 30.000 km Kilometergeld limit, 20–30k, months whose Kilometerstand is not abgeglichen yet.
 */

const LOGO: Record<Brand, string> = { vw: vwLogo, skoda: skodaLogo, audi: audiLogo };
/** Each brand mark at its Figma size inside the 29px disc. */
const LOGO_SIZE: Record<Brand, [number, number]> = { vw: [19, 19], skoda: [25, 25], audi: [22, 7] };
const COLS = [
  { key: "person", label: "Mitarbeiter", width: "minmax(268px, 268fr)" },
  { key: "monat", label: "Jahr/ Monat", width: "minmax(88px, 88fr)" },
  { key: "datum", label: "Datum & Reisezeit", width: "minmax(174px, 174fr)" },
  { key: "fahrzeug", label: "KM Stand abgeg. / Fahrzeug", width: "minmax(158px, 158fr)" },
  { key: "route", label: "Grund & Route", width: "minmax(530px, 530fr)" },
  { key: "kmAnAb", label: "KM-An KM-Ab", width: "minmax(98px, 98fr)" },
  { key: "strecke", label: "KM Reise­strecke", width: "minmax(98px, 98fr)" },
  { key: "kmJahr", label: "KM-Jahr €/KM", width: "minmax(136px, 136fr)" },
  { key: "kmGeld", label: "KM Geld €", width: "minmax(96px, 96fr)" },
  { key: "diaeten", label: "Diäten €", width: "minmax(96px, 96fr)" },
  { key: "summe", label: "Summe €", width: "minmax(118px, 118fr)" },
] as const;
type ColKey = (typeof COLS)[number]["key"];

/** What each column's filter looks at for a trip. */
const tripText: Record<ColKey, (r: Reise) => string> = {
  person: () => "",
  monat: (r) => r.day.slice(0, 7).replace("-", "/"),
  datum: (r) => `${r.von} ${r.bis} ${r.datum}`,
  fahrzeug: (r) => `${r.fahrzeug.kennzeichen} ${r.fahrzeug.modell} ${r.fahrzeug.privat ? "Privat" : "Firmenauto"}`,
  route: (r) => r.stops.map((s) => `${STOP_LABEL[s.kind]} ${s.text}`).join(" "),
  kmAnAb: (r) => `${kmText(r.kmAn)} ${kmText(r.kmAb)}`,
  strecke: (r) => String(r.km),
  kmJahr: (r) => kmText(r.kmJahr),
  kmGeld: (r) => euro(r.kmGeld),
  diaeten: (r) => euro(r.diaeten),
  summe: (r) => euro(r.summe),
};

const HOT = [
  { id: "limit", label: "Kilomterst. 30k", note: "limit", badge: a.warningCircle, is: (p: PersonReisen) => (p.jahr?.km ?? 0) >= KM_LIMIT },
  { id: "warn", label: "Kilomterst. 20-30k", note: "limit", badge: warningYellow, is: (p: PersonReisen) => (p.jahr?.km ?? 0) >= KM_WARN && (p.jahr?.km ?? 0) < KM_LIMIT },
  { id: "offen", label: "Kilomterst. abgeglichen", note: "offen", badge: a.onhold, is: (p: PersonReisen) => (p.jahr?.offen ?? 0) > 0 },
] as const;
type HotId = (typeof HOT)[number]["id"];
const HOT_BUBBLE: Record<HotId, string> = { limit: "Kilometerstand 30k", warn: "Kilometerstand 20-30k", offen: "Kilometerstand nicht abgeglichen" };

const kmTone = (km: number) => (km >= KM_LIMIT ? "red" : km >= KM_WARN ? "yellow" : null);

function KmPill({ km }: { km: number }) {
  const tone = kmTone(km);
  const text = `${kmText(km)} km/Jahr`;
  return tone ? <span className={`hz-pill ${tone}`}>{text}</span> : <span className="hr-strong">{text}</span>;
}

function Chevron({ open, onClick, label }: { open: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" className={`hr-chev${open ? " open" : ""}`} aria-expanded={open} aria-label={`${label} ${open ? "zuklappen" : "aufklappen"}`} onClick={onClick}>
      <img src={a.hnTblChevron18} alt="" width={18} height={18} />
    </button>
  );
}

function StopLine({ stop }: { stop: Stop }) {
  const last = stop.kind === "ankunftHaus" || stop.kind === "ankunftBuero";
  const [name, ...rest] = stop.text.split(", ");
  return (
    <span className={`hr-stop ${stop.kind}`}>
      <span className="hr-stop-kind">
        {stop.kind === "termin" ? (
          <img src={dotTermin} alt="" width={10} height={10} />
        ) : stop.kind === "zwischenstopp" ? (
          <img src={forwardIcon} alt="" width={16} height={16} className="hr-fwd" />
        ) : (
          <span className="hr-dot-info">
            <img src={dotInfo} alt="" width={10} height={10} />
            <img src={dotInfoLine} alt="" className="line" />
          </span>
        )}
        {STOP_LABEL[stop.kind]}
      </span>
      <span className="hr-stop-text">
        {stop.kind === "termin" ? (
          <>
            <b>{name}</b>, {rest.join(", ")}
          </>
        ) : (
          stop.text
        )}
        {last ? null : (
          <>
            , <i>danach</i>
          </>
        )}
      </span>
    </span>
  );
}

/** `own`: the user's own trips (Mein Bereich → Listen → Reisen): only that person, open on the current year, no
 *  "open in the Mitarbeiter tab" (the prototype user is not in the HRM team). */
/** Renders its rows once they come within a screen of the viewport (a placeholder of about their height before);
    once drawn they stay. Keeps "Alle aufklappen" fast with thousands of trips. */
function LazyRows({ estimate, children }: { estimate: number; children: () => ReactNode }) {
  const [shown, setShown] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (shown || !el) return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setShown(true), { rootMargin: "800px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [shown]);
  return shown ? <>{children()}</> : <div ref={ref} style={{ height: estimate }} aria-hidden />;
}

export function HrmReisen({ own }: { own?: TeamMember } = {}) {
  const { openMitarbeiter } = useWorkflow();
  const [hot, setHot] = useState<HotId | null>(null);
  const [filters, setFilters] = useState<Partial<Record<ColKey, string>>>({});
  const { selected } = useAuswahl();
  const raw = useAuswahlRaw().selected;
  const scope = useContext(AbteilungScope);
  const single = Boolean(own) || scope?.length === 1;
  const ticked = scope ? raw.filter((name) => scope.includes(name)) : raw;
  const fullDepts = ABTEILUNGEN.filter((dept) => dept.people.length > 1 && dept.people.every((name) => ticked.includes(name)));
  const selectionBubbles = [
    ...fullDepts.map((dept) => ({ key: dept.name, label: dept.name, names: dept.people })),
    ...ticked.filter((name) => !fullDepts.some((dept) => dept.people.includes(name))).map((name) => ({ key: name, label: name, names: [name] })),
  ];

  const all = own ? [reisenOf(own)] : TEAM.filter((m) => isEmployee(m) && inAuswahl(selected, m.name)).map(reisenOf);
  const thisYear = all[0]?.jahr?.year ?? new Date().getFullYear();
  // Open rows: Mitarbeiter, "name|year", "name|year|month". In a Mitarbeiter's own tab the current year starts open.
  const [open, setOpen] = useState<Set<string>>(() => (single && all[0] ? new Set([all[0].m.name, `${all[0].m.name}|${thisYear}`]) : new Set()));
  const toggle = (key: string) =>
    setOpen((set) => {
      const next = new Set(set);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const trips = (p: PersonReisen) => p.years.flatMap((y) => y.months.flatMap((m) => m.reisen));
  const hotRule = HOT.find((h) => h.id === hot);
  const matches = (p: PersonReisen) =>
    COLS.every((c) => {
      const f = filters[c.key];
      if (!f) return true;
      if (c.key === "person") return matchesFilter(f, `${p.m.name} ${p.m.role}`);
      return trips(p).some((r) => matchesFilter(f, tripText[c.key](r)));
    });
  const rows = all.filter((p) => (!hotRule || hotRule.is(p)) && matches(p));
  const tripShown = (r: Reise) => COLS.every((c) => c.key === "person" || !filters[c.key] || matchesFilter(filters[c.key], tripText[c.key](r)));
  const set = (key: ColKey) => (next: string) => setFilters((f) => ({ ...f, [key]: next }));
  const samples = (key: ColKey) => (key === "person" ? all.map((p) => p.m.name) : all.slice(0, 12).flatMap((p) => trips(p).slice(0, 20).map(tripText[key])));

  /** One row's cells; `spans` merges a cell with the next ones (Figma: summary rows have fewer dividers). */
  const cells = (content: Partial<Record<ColKey, ReactNode>>, spans: Partial<Record<ColKey, number>> = {}) => {
    const out: ReactNode[] = [];
    for (let i = 0; i < COLS.length; i++) {
      const c = COLS[i];
      const span = spans[c.key] ?? 1;
      out.push(
        <div key={c.key} className={`hr-c-${c.key}`} style={span > 1 ? { gridColumn: `span ${span}` } : undefined}>
          {content[c.key] ?? null}
        </div>,
      );
      i += span - 1;
    }
    return out;
  };
  /** Person row: Jahr … Fahrzeug, KM-An + Strecke and KM Geld + Diäten are one cell each. */
  const PERSON_SPANS = { monat: 3, kmAnAb: 2, kmGeld: 2 } as const;
  /** Jahr / Monat rows: Jahr/Monat + Datum, KM-An + Strecke, KM Geld + Diäten. */
  const GROUP_SPANS = { monat: 2, kmAnAb: 2, kmGeld: 2 } as const;

  const runExport = () => {
    const lines = [["Mitarbeiter", ...COLS.slice(1).map((c) => c.label.replace(/­/g, ""))]];
    for (const p of rows) for (const r of trips(p).filter(tripShown)) lines.push([p.m.name, ...COLS.slice(1).map((c) => tripText[c.key](r))]);
    const csv = lines.map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "Reisen.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className="freigaben-statbar hz-statbar">
        <div className="freigaben-stats hz-stats">
          {HOT.map((h) => {
            const active = hot === h.id;
            return (
              <button type="button" key={h.id} className={`stat-card clickable hr-stat${active ? " active" : ""}`} aria-pressed={active} onClick={() => setHot((c) => (c === h.id ? null : h.id))}>
                <span className="stat-copy">
                  <small>{h.label}</small>
                  <strong>{String(all.filter(h.is).length).padStart(2, "0")}</strong>
                  <span>{h.note}</span>
                </span>
                <span className="stat-icon hr-stat-icon" aria-hidden>
                  <img src={active ? gaugeLight : gaugeIcon} alt="" className="gauge" width={14} height={8} />
                  <img src={h.badge} alt="" className="hr-badge" width={12} height={12} />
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
      {hotRule || selectionBubbles.length ? (
        <div className="mb-ant-filterbar hz-filterbar">
          <div className="mb-ant-bubbles">
            {hotRule ? (
              <button type="button" className="mb-ant-bubble" onClick={() => setHot(null)}>
                {HOT_BUBBLE[hotRule.id]}
                <img src={a.iconCloseDark} alt={`Filter ${HOT_BUBBLE[hotRule.id]} entfernen`} width={12} height={12} />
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
      {/* One button opens / closes every Mitarbeiter, Jahr and Monat at once instead of clicking each chevron (the trips of a month
          are drawn once it scrolls near the screen, LazyRows, so thousands of rows open without a hang). */}
      <div className="hz-expand-bar">
        {(() => {
          const keys = rows.flatMap((p) => [p.m.name, ...p.years.flatMap((y) => [`${p.m.name}|${y.year}`, ...y.months.map((mo) => `${p.m.name}|${y.year}|${mo.month}`)])]);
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
      <div className="hz-table hr-table">
        <StickyScroll>
          <div className="hn-status-table dms-table" role="table" aria-label="Reisen" style={{ ["--st-cols" as string]: COLS.map((c) => c.width).join(" ") }}>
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
            {rows.map((p) => {
              const pOpen = open.has(p.m.name);
              return (
                <div key={p.m.name} className="hr-group">
                  <div className="hn-st-row hr-row person" role="row">
                    {cells({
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
                      route: <span className="hr-count">{p.jahr?.reisen ?? 0} Reisen</span>,
                      kmJahr: (
                        <span className="hz-two">
                          <KmPill km={p.jahr?.km ?? 0} />
                          <small>{thisYear}</small>
                        </span>
                      ),
                      summe: <span className="hr-strong">{euro(p.jahr?.summe ?? 0)}</span>,
                    }, PERSON_SPANS)}
                  </div>
                  {pOpen ? (
                    <LazyRows estimate={p.years.reduce((h, y) => h + 56 + (open.has(`${p.m.name}|${y.year}`) ? y.months.length * 56 : 0), 0)}>
                    {() => p.years.map((y) => {
                        const yKey = `${p.m.name}|${y.year}`;
                        const yOpen = open.has(yKey);
                        return (
                          <div key={yKey} className="hr-sub">
                            <div className="hn-st-row hr-row year" role="row">
                              {cells({
                                person: (
                                  <span className="hr-level l1">
                                    <Chevron open={yOpen} onClick={() => toggle(yKey)} label={String(y.year)} />
                                    <img src={a.calendar} alt="" width={13} height={12} />
                                    {y.year}
                                  </span>
                                ),
                                fahrzeug: y.reisen ? `${y.offen} offen / ${y.abgeglichen} Abgegl.` : "",
                                route: <span className="hr-count">{y.reisen} Reisen</span>,
                                kmJahr: `${kmText(y.km)} km/Jahr`,
                                summe: euro(y.summe),
                              }, GROUP_SPANS)}
                            </div>
                            {yOpen
                              ? y.months.map((mo) => {
                                  const mKey = `${yKey}|${mo.month}`;
                                  const mOpen = open.has(mKey);
                                  const shown = mo.reisen.filter(tripShown);
                                  return (
                                    <div key={mKey} className="hr-sub">
                                      <div className="hn-st-row hr-row month" role="row">
                                        {cells({
                                          person: (
                                            <span className="hr-level l2">
                                              <Chevron open={mOpen} onClick={() => toggle(mKey)} label={MONATE[mo.month - 1]} />
                                              <img src={a.calendar} alt="" width={13} height={12} />
                                              {MONATE[mo.month - 1]}
                                            </span>
                                          ),
                                          fahrzeug: (
                                            <span className={`hr-status${mo.abgeglichen ? " ok" : ""}`}>
                                              <img src={mo.abgeglichen ? a.confirm : a.onhold} alt="" width={16} height={16} />
                                              {mo.abgeglichen ? "Abgeglichen" : "Offen"}
                                            </span>
                                          ),
                                          route: <span className="hr-count">{mo.reisen.length} Reisen</span>,
                                          kmJahr: `${kmText(mo.km)} km`,
                                          summe: euro(mo.summe),
                                        }, GROUP_SPANS)}
                                      </div>
                                      {mOpen ? (
                                        <LazyRows estimate={shown.length * 72 + 48}>
                                        {() => (<>{shown.map((r, i) => (
                                            <div key={r.id} className={`hn-st-row hr-row trip${i === 0 ? " first" : ""}${i === shown.length - 1 ? " last" : ""}`} role="row">
                                              {cells({
                                                // One tall Jahr/Monat cell for the whole month (Figma): the label only on the first trip.
                                                monat: i === 0 ? `${mo.year}/${String(mo.month).padStart(2, "0")}` : null,
                                                datum: (
                                                  <span className="hr-when">
                                                    <span>
                                                      <img src={a.aktClock} alt="" width={14} height={14} />
                                                      {r.von} - {r.bis} ({dauer(r.minuten)})
                                                    </span>
                                                    <span>
                                                      <img src={a.calendar} alt="" width={13} height={12} />
                                                      {r.datum}
                                                    </span>
                                                  </span>
                                                ),
                                                fahrzeug: (
                                                  <span className="hr-car">
                                                    <span className="hr-logo">
                                                      <img src={LOGO[r.fahrzeug.brand]} alt={r.fahrzeug.brand.toUpperCase()} width={LOGO_SIZE[r.fahrzeug.brand][0]} height={LOGO_SIZE[r.fahrzeug.brand][1]} />
                                                    </span>
                                                    <b>
                                                      {r.fahrzeug.kennzeichen} - {r.fahrzeug.modell}
                                                    </b>
                                                    <span>{r.fahrzeug.privat ? "Privat" : "Firmenauto"}</span>
                                                  </span>
                                                ),
                                                route: (
                                                  <span className="hr-route">
                                                    {r.stops.map((s, i) => (
                                                      <StopLine key={i} stop={s} />
                                                    ))}
                                                  </span>
                                                ),
                                                kmAnAb: (
                                                  <span className="hr-anab">
                                                    <span>{kmText(r.kmAn)}</span>
                                                    <span>{kmText(r.kmAb)}</span>
                                                  </span>
                                                ),
                                                strecke: r.km,
                                                kmJahr: (
                                                  <span className="hz-two">
                                                    <span>{kmText(r.kmJahr)}</span>
                                                    <small>{r.fahrzeug.privat ? euro(KM_RATE) : "Firmenauto"}</small>
                                                  </span>
                                                ),
                                                kmGeld: r.fahrzeug.privat ? euro(r.kmGeld).replace("€ ", "") : "–",
                                                diaeten: r.diaeten ? euro(r.diaeten).replace("€ ", "") : "–",
                                                summe: (
                                                  <span className="hr-sum-cell">
                                                    {euro(r.summe)}
                                                    <RowMenu
                                                      label={`Aktionen für die Reise am ${r.datum}`}
                                                      items={[
                                                        { label: "Route kopieren", icon: a.hnCopy, onSelect: () => void navigator.clipboard?.writeText(r.stops.map((x) => `${STOP_LABEL[x.kind]}: ${x.text}`).join("\n")) },
                                                        ...(own ? [] : [{ label: "Mitarbeiter öffnen", icon: a.openTab, onSelect: () => openMitarbeiter(slugOf(p.m.name)) }]),
                                                      ]}
                                                    />
                                                  </span>
                                                ),
                                              })}
                                            </div>
                                          ))}
                                      {shown.length ? (
                                        // Sum of the month (Figma: gradient cards under the number columns).
                                        <div className="hn-st-row hr-row total" role="row">
                                          {cells({
                                            kmAnAb: kmText(shown[shown.length - 1].kmAb),
                                            strecke: kmText(shown.reduce((sum, r) => sum + r.km, 0)),
                                            kmJahr: (
                                              <span className="hz-two">
                                                <span>{kmText(shown.reduce((sum, r) => sum + r.km, 0))} km</span>
                                                <span>{euro(shown.reduce((sum, r) => sum + r.summe, 0))}</span>
                                              </span>
                                            ),
                                            kmGeld: euro(shown.reduce((sum, r) => sum + r.kmGeld, 0)),
                                            diaeten: euro(shown.reduce((sum, r) => sum + r.diaeten, 0)),
                                            summe: euro(shown.reduce((sum, r) => sum + r.summe, 0)),
                                          })}
                                        </div>
                                      ) : null}</>)}
                                        </LazyRows>
                                      ) : null}
                                    </div>
                                  );
                                })
                              : null}
                          </div>
                        );
                      })}
                    </LazyRows>
                  ) : null}
                </div>
              );
            })}
          </div>
        </StickyScroll>
      </div>
      {rows.length === 0 ? <p className="dms-empty">Keine Treffer für diese Filter.</p> : null}
    </>
  );
}
