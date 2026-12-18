import { useMemo, useState } from "react";
import * as a from "../assets/index";
import { quarter, taperedArc } from "../manager/IddCard";
import { CountUp, useTween } from "../countUp";
import { hhmm } from "../home/calendar/calendarData";
import { kundenRows } from "../home/kundenData";
import { vertraegeRows } from "../home/vertraegeData";
import { mePhoto } from "../photos";
import { dokuStatus, openTerminTab, termineOfPartner, TYP, useTermine } from "../termine/termine";
import { Icon } from "../ui";
import { caseFlowsOf, type CaseFlow } from "./partnerFlows";
import type { PartnerId } from "./partners";
import type { StammdatenAreaId } from "./stammdaten";

const ME_CODE = "ATJU";
const dmy = (iso: string) => iso.split("-").reverse().join(".");

/** Stable made-up numbers per text. */
function seedOf(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** Made-up yearly Prämie of one contract (stable per contract key). */
export const premiumOf = (key: string, company: boolean) =>
  Math.round((company ? 2400 : 280) + seedOf(key) * (company ? 38000 : 2200)) + seedOf(`${key}c`);

export const euro = (n: number) => n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Big Prämie figure: "1.2 mio" from a million on, otherwise "48.210". */
export function bigMoney(n: number) {
  if (n >= 1_000_000) return { value: (n / 1_000_000).toFixed(1), unit: "mio" };
  if (n >= 10_000) return { value: `${Math.round(n / 1000)}`, unit: "tsd" };
  return { value: Math.round(n).toLocaleString("de-DE"), unit: "€" };
}

function Trend({ value, wide }: { value: string; wide?: boolean }) {
  return (
    <span className={wide ? "pd-trend wide" : "pd-trend"}>
      <img src={a.pdTrendUp} alt="" width={12} height={6} />
      <CountUp value={value} delay={750} />
    </span>
  );
}

/** Überblick (Figma 14997:193739): Verträge and Prämie tiles on the line pattern, plus the Abonnement row. */
export function Ueberblick({
  partnerId,
  company,
  kunde,
  ashleyConverted,
  included,
  onVertraege,
}: {
  partnerId: PartnerId;
  company: boolean;
  kunde: boolean;
  ashleyConverted: boolean;
  included: string[];
  onVertraege: () => void;
}) {
  const { count, praemie, newCount, newPraemie, unpaid } = useMemo(() => {
    const rows = vertraegeRows(ashleyConverted).filter((r) => r.kunde.id === partnerId && r.status !== "Storniert");
    const premium = (key: string) => premiumOf(key, company);
    const recent = rows.filter((r) => +r.von.slice(-4) >= 2023);
    const row = kundenRows(ashleyConverted).find((k) => k.id === partnerId);
    return {
      count: rows.length,
      praemie: rows.reduce((sum, r) => sum + premium(r.key), 0),
      newCount: recent.length,
      newPraemie: recent.reduce((sum, r) => sum + premium(r.key), 0),
      unpaid: !!row?.unpaid,
    };
  }, [partnerId, company, ashleyConverted]);
  const money = bigMoney(praemie);
  const s = seedOf(String(partnerId));
  const plan = company ? (s < 0.6 ? "Business (Jährlich)" : "Business Plus (Jährlich)") : s < 0.5 ? "Privat (Jährlich)" : "Familie (Monatlich)";
  const abo = company ? 1800 + Math.round(s * 32) * 100 : 120 + Math.round(s * 30) * 10;
  const honorare = 2 + Math.floor(s * 12);

  return (
    <section className="pd-card pd-ueberblick">
      <h2>Überblick</h2>
      <div className="pd-overview">
        <button type="button" className="pd-stat left" onClick={onVertraege}>
          <img className="pd-stat-lines" src={a.pdLinesLeft} alt="" />
          <img className="pd-stat-icon" src={a.pdFiles} alt="" width={39} height={39} />
          <strong className="pd-big">
            <CountUp value={count} />
          </strong>
          <span>Verträge</span>
          {newCount ? <Trend value={String(newCount)} /> : <span className="pd-trend-gap" />}
          <small>seit 01.01.2023</small>
        </button>
        <div className="pd-stat right">
          <img className="pd-stat-lines" src={a.pdLinesRight} alt="" />
          <img className="pd-stat-icon" src={a.pdAssets} alt="" width={49} height={49} />
          <strong className="pd-big">
            <CountUp value={money.value} delay={450} />
            <span>{money.unit}</span>
          </strong>
          <span>Prämie</span>
          {newPraemie ? <Trend value={euro(newPraemie)} wide /> : <span className="pd-trend-gap" />}
          <small>seit 01.01.2023</small>
        </div>
      </div>
      {kunde ? (
        <div className="pd-abo">
          <span className="pd-abo-disc">
            <img src={a.pdSubBusiness} alt="" width={34} height={34} />
          </span>
          <span className="pd-abo-copy">
            <strong>Abonnement: {plan}</strong>
            <span className="pd-abo-line">
              <span>Prämie: € {euro(abo)}</span>
              <i aria-hidden />
              <span>+{honorare} Honorare</span>
            </span>
            {included.length ? (
              <small>
                Inkludiert: {included[0]}
                {included.length > 1 ? ` +${included.length - 1} weitere` : ""}
              </small>
            ) : null}
          </span>
          {unpaid ? (
            <span className="pd-paid unpaid">nicht bezahlt</span>
          ) : (
            <span className="pd-paid">
              <img src={a.pdConfirm} alt="" width={16} height={16} />
              bezahlt
            </span>
          )}
        </div>
      ) : (
        <div className="pd-abo">
          <span className="pd-abo-disc">
            <img src={a.pdSubBusiness} alt="" width={34} height={34} />
          </span>
          <span className="pd-abo-copy">
            <strong>Kein Abonnement vorhanden</strong>
            <small>Ein Abonnement gibt es ab dem Partnertyp Kunde.</small>
          </span>
        </div>
      )}
    </section>
  );
}

/**
 * The progress ring of the Begleiteter Prozess, in the look of the Weiterbildung IDD rings (Mein Bereich →
 * Weiterbildung, `IddCard`): dark track, two faint dashed quarter arcs outside, the progress arc from the bottom
 * clockwise, thin at the start and swelling to a round end, white → light blue with a soft glow.
 */
function ProzessRing({ step, of }: { step: number; of: number }) {
  // Entry: the arc draws from the bottom and the step counts up with it.
  const grow = useTween(1, 500, 1300);
  const share = Math.max(0.04, Math.min(1, step / of)) * grow;
  const C = 100;
  const R = 70;
  return (
    <div className="pd-ring">
      <svg viewBox="0 0 200 200" width={200} height={200} aria-hidden>
        <defs>
          <linearGradient id="pd-ring-track" x1="100" y1="175" x2="100" y2="25" gradientUnits="userSpaceOnUse">
            <stop stopColor="#6C7A84" />
            <stop offset="1" stopColor="#444F56" />
          </linearGradient>
          <linearGradient id="pd-ring-bar" x1="50" y1="20" x2="155" y2="195" gradientUnits="userSpaceOnUse">
            <stop stopColor="#fff" />
            <stop offset="1" stopColor="#B3E6FF" />
          </linearGradient>
          <radialGradient id="pd-ring-core" cx="100" cy="100" r="62" gradientUnits="userSpaceOnUse">
            <stop stopColor="#313537" stopOpacity=".55" />
            <stop offset="1" stopColor="#313537" stopOpacity="0" />
          </radialGradient>
        </defs>
        <path className="wbm-ring-dash" d={quarter(180, 92, C)} />
        <path className="wbm-ring-dash" d={quarter(0, 92, C)} />
        <circle cx={C} cy={C} r={R} fill="none" strokeWidth={22} stroke="url(#pd-ring-track)" />
        <circle cx={C} cy={C} r={R - 11} fill="url(#pd-ring-core)" />
        {share > 0.005 ? <path className="wbm-ring-bar pd-ring-arc" d={taperedArc(share, 5, 12 + 14 * share, C, R)} fill="url(#pd-ring-bar)" /> : null}
      </svg>
      <strong className="pd-ring-text">
        {Math.max(grow > 0.02 ? 1 : 0, Math.round(step * grow))}/{of}
      </strong>
    </div>
  );
}

type PlausiEntry = { id: StammdatenAreaId; label: string; icon: string; done: boolean };

/** Dark card (Figma 14997:193799): Begleiteter Prozess | Plausibilitätscheck. */
export function ProzessPlausiCard({
  partnerId,
  company,
  plausi,
  onArea,
  onWorkflows,
  onProfil,
}: {
  partnerId: PartnerId;
  company: boolean;
  plausi: PlausiEntry[];
  onArea: (id: StammdatenAreaId) => void;
  onWorkflows: () => void;
  onProfil: () => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const cases = caseFlowsOf(partnerId, company, today);
  const [lead] = cases;
  // Open checks first; the card lists four.
  const ordered = [...plausi.filter((p) => !p.done), ...plausi.filter((p) => p.done)];
  const shown = ordered.slice(0, 4);
  return (
    <section className="pd-card pd-dark">
      <div className="pd-dark-col">
        <header className="pd-dark-head">
          <img src={a.pdGuidedTour} alt="" width={24} height={24} />
          Begleiteter Prozess
        </header>
        {lead ? (
          <>
            <p className="pd-dark-lead">
              Schritte bis zum Abschluss der{" "}
              <button type="button" className="hn-link" onClick={onWorkflows}>
                {lead.phase}
              </button>
            </p>
            <ProzessRing step={lead.stepNo} of={lead.steps} />
            <p className="pd-dark-step">{lead.title}: {lead.step}</p>
            {cases.length > 1 ? (
              <button type="button" className="hn-link pd-dark-more" onClick={onWorkflows}>
                +{cases.length - 1} weitere Prozesse
              </button>
            ) : null}
          </>
        ) : (
          <p className="pd-dark-lead">Kein begleiteter Prozess aktiv.</p>
        )}
      </div>
      <span className="pd-dark-divider" aria-hidden />
      <div className="pd-dark-col">
        <header className="pd-dark-head">
          <img className="invert" src={a.plausiCheck} alt="" width={24} height={24} />
          Plausibilitätscheck
        </header>
        <ul className="pd-checks">
          {shown.map((entry) => (
            <li key={entry.id}>
              <button type="button" onClick={() => onArea(entry.id)}>
                <span className="pd-check-disc">
                  <Icon src={entry.icon} size={18} />
                  <img className="pd-check-badge" src={entry.done ? a.checkGreen : a.onhold} alt="" width={16} height={16} />
                </span>
                <span className="pd-check-copy">
                  <strong>{entry.label}</strong>
                  <small>{entry.done ? "Geprüft" : "Daten erforderlich"}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {ordered.length > shown.length ? (
          <button type="button" className="hn-link pd-dark-more" onClick={onProfil}>
            +{ordered.length - shown.length} weitere Checks
          </button>
        ) : null}
      </div>
    </section>
  );
}

type Tab = "workflows" | "todos" | "termine";

/** Workflows | To-Dos | Termine (Figma 14997:199907): the partner's running cases, their To-Dos and Termine. */
export function WorkflowsCard({
  partnerId,
  company,
  onWorkflows,
}: {
  partnerId: PartnerId;
  company: boolean;
  onWorkflows: () => void;
}) {
  useTermine();
  const [tab, setTab] = useState<Tab>("workflows");
  const today = new Date().toISOString().slice(0, 10);
  const cases: CaseFlow[] = caseFlowsOf(partnerId, company, today);
  const termine = termineOfPartner(partnerId, today);
  const upcoming = termine.filter((t) => t.entry.day >= today);
  const termList = upcoming.length ? upcoming : [...termine].reverse();
  const photo = mePhoto(a.empLucy);
  const LIMIT = 4;

  const counts: Record<Tab, number> = { workflows: cases.length, todos: cases.length, termine: upcoming.length };
  const total = tab === "termine" ? termList.length : cases.length;
  const more = total - LIMIT;
  const who = (
    <span className="pd-wf-who">
      <img src={photo} alt="" width={20} height={20} />
      {ME_CODE}
    </span>
  );
  const offen = (
    <span className="pd-wf-state">
      <img src={a.onhold} alt="" width={14} height={14} />
      offen
    </span>
  );

  return (
    <section className="pd-card pd-wf">
      <div className="pd-wf-tabs" role="tablist">
        {(
          [
            ["workflows", "Workflows"],
            ["todos", "To-Dos"],
            ["termine", "Termine"],
          ] as [Tab, string][]
        ).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}>
            {label}
            <span className="pd-wf-count">{counts[id]}</span>
          </button>
        ))}
      </div>
      <div className="pd-wf-table" role="table">
        <div className="pd-wf-row head" role="row">
          <span>Titel</span>
          <span>Bearbeiter</span>
          <span>Status</span>
          <span>{tab === "workflows" ? "Schritt" : tab === "todos" ? "Fällig" : "Uhrzeit"}</span>
        </div>
        {tab === "termine"
          ? termList.slice(0, LIMIT).map((t) => {
              const doku = dokuStatus(t, today);
              const done = doku === "abgeschlossen" || t.entry.day < today;
              return (
                <button type="button" className="pd-wf-row" role="row" key={t.id} onClick={() => openTerminTab(partnerId, t.id)}>
                  <span className="pd-wf-title">
                    <Icon src={a.calendar} size={22} />
                    {TYP[t.typ].short} {dmy(t.entry.day).slice(0, 6)}
                  </span>
                  {who}
                  {done ? <span className="pd-wf-state done">erledigt</span> : <span className="pd-wf-state plan">geplant</span>}
                  <span className="pd-wf-step">
                    {hhmm(t.entry.start)} – {hhmm(t.entry.end)}
                  </span>
                </button>
              );
            })
          : cases.slice(0, LIMIT).map((c) => (
              <button type="button" className="pd-wf-row" role="row" key={c.id} onClick={onWorkflows}>
                <span className="pd-wf-title">
                  <Icon src={c.icon} size={22} />
                  {tab === "workflows" ? c.title : c.todo}
                </span>
                {who}
                {offen}
                <span className={c.due < today && tab === "todos" ? "pd-wf-step late" : "pd-wf-step"}>{tab === "workflows" ? c.step : dmy(c.due)}</span>
              </button>
            ))}
        {total === 0 ? <p className="pd-quiet">Keine Termine geplant.</p> : null}
      </div>
      {more > 0 ? (
        <button type="button" className="hn-link pd-wf-more" onClick={onWorkflows}>
          {more} {tab === "termine" ? (more === 1 ? "weiteren Termin" : "weitere Termine") : tab === "todos" ? (more === 1 ? "weiteres To-Do" : "weitere To-Dos") : more === 1 ? "weiteren Workflow" : "weitere Workflows"} anzeigen
        </button>
      ) : null}
    </section>
  );
}
