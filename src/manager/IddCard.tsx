import { useState } from "react";
import { createPortal } from "react-dom";
import * as a from "../assets/index";
import { Icon } from "../ui";
import { CountUp, useTween } from "../countUp";
import type { TeamMember } from "./hrmTeam";
import { IDD_M1, IDD_M2, hasIdd, iddOf, weiterbildungenOf, type Weiterbildung } from "./weiterbildung";

const minutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
/** Hours of a course without IDD: the time of its Termine. */
export const ohneHours = (w: Weiterbildung) => Math.round((w.termine.reduce((n, t) => n + minutes(t.bis) - minutes(t.von), 0) / 60) * 2) / 2;

/**
 * IDD Stunden Gesamt (Figma Wino 20053:154199): dark track ring with two faint dashed quarter arcs outside (top left,
 * bottom right). The progress arc starts at the bottom, runs clockwise and swells from a thin start to a thick, round
 * end (white → light blue, soft glow). Reached: the full ring in white → mint, stronger glow, green check in the middle.
 */
const RING_C = 40;
const RING_R = 30.4;
/** Filled outline of the tapered arc: centreline radius `r` round `c`, width growing from `w0` to `w1`, round end cap. */
export function taperedArc(share: number, w0: number, w1: number, RING_C = 40, RING_R = 30.4) {
  const steps = Math.max(8, Math.round(share * 96));
  const outer: string[] = [];
  const inner: string[] = [];
  const at = (t: number) => {
    const angle = Math.PI / 2 + t * share * 2 * Math.PI; // bottom, clockwise (y points down)
    const w = w0 + (w1 - w0) * t;
    return { cos: Math.cos(angle), sin: Math.sin(angle), w };
  };
  for (let i = 0; i <= steps; i++) {
    const { cos, sin, w } = at(i / steps);
    outer.push(`${(RING_C + (RING_R + w / 2) * cos).toFixed(2)} ${(RING_C + (RING_R + w / 2) * sin).toFixed(2)}`);
    inner.push(`${(RING_C + (RING_R - w / 2) * cos).toFixed(2)} ${(RING_C + (RING_R - w / 2) * sin).toFixed(2)}`);
  }
  const start = at(0);
  const end = at(1);
  return [
    `M ${outer[0]}`,
    ...outer.slice(1).map((pt) => `L ${pt}`),
    `A ${end.w / 2} ${end.w / 2} 0 0 1 ${inner[inner.length - 1]}`,
    ...inner.slice(0, -1).reverse().map((pt) => `L ${pt}`),
    `A ${start.w / 2} ${start.w / 2} 0 0 1 ${outer[0]}`,
    "Z",
  ].join(" ");
}
/** A dashed quarter arc outside the ring, from angle `from` (degrees, 0 = right, clockwise) over 90°. */
export function quarter(from: number, r = 46, RING_C = 40) {
  const p = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    return `${(RING_C + r * Math.cos(rad)).toFixed(2)} ${(RING_C + r * Math.sin(rad)).toFixed(2)}`;
  };
  return `M ${p(from)} A ${r} ${r} 0 0 1 ${p(from + 90)}`;
}

function Ring({ value, goal, label, delay = 400 }: { value: number; goal: number; label: string; delay?: number }) {
  // Entry: the arc draws from the bottom while the hours count up; a reached ring turns green once it is full.
  const grow = useTween(1, delay, 1300);
  const share = Math.min(1, value / goal) * grow;
  const done = value >= goal && grow > 0.98;
  const id = label.replace(/\W/g, "");
  return (
    <div className={`wbm-ring${done ? " done" : ""}`}>
      <svg width={80} height={80} viewBox="0 0 80 80" aria-hidden>
        <defs>
          <linearGradient id={`${id}-track`} x1="40" y1="70" x2="40" y2="10" gradientUnits="userSpaceOnUse">
            <stop stopColor="#6C7A84" />
            <stop offset="1" stopColor="#444F56" />
          </linearGradient>
          <linearGradient id={`${id}-bar`} x1="20" y1="8" x2="62" y2="78" gradientUnits="userSpaceOnUse">
            <stop stopColor="#fff" />
            <stop offset="1" stopColor={done ? "#BFECD1" : "#B3E6FF"} />
          </linearGradient>
          <radialGradient id={`${id}-core`} cx="40" cy="40" r="26" gradientUnits="userSpaceOnUse">
            <stop stopColor="#313537" stopOpacity=".55" />
            <stop offset="1" stopColor="#313537" stopOpacity="0" />
          </radialGradient>
        </defs>
        <path className="wbm-ring-dash" d={quarter(180)} />
        <path className="wbm-ring-dash" d={quarter(0)} />
        <circle cx={RING_C} cy={RING_C} r={RING_R} fill="none" strokeWidth={10} stroke={`url(#${id}-track)`} />
        <circle cx={RING_C} cy={RING_C} r={RING_R - 5} fill={`url(#${id}-core)`} />
        {share > 0.005 ? <path className="wbm-ring-bar" d={taperedArc(share, 2.5, 6 + 7 * share)} fill={`url(#${id}-bar)`} /> : null}
      </svg>
      {done ? <img className="wbm-ring-check" src={a.wbmIddConfirm} alt="Erreicht" width={19} height={19} /> : null}
      <span className="wbm-ring-copy">
        <small>{label}</small>
        <strong>
          <CountUp value={value} delay={delay} />
          <i>/{goal}h</i>
        </strong>
      </span>
    </div>
  );
}

function ModulInfoModal({ onClose }: { onClose: () => void }) {
  return createPortal(
    <div className="umw-modal wb-modul" role="dialog" aria-label="Modul-Weiterbildungspflicht Übersicht">
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="umw-body wb-modul-body">
        <header className="review-titlebar">
          <span className="review-titlebar-label">Modul-Weiterbildungspflicht Übersicht</span>
          <button type="button" className="review-titlebar-close" aria-label="Schließen" onClick={onClose}>
            <Icon src={a.iconCloseDark} size={12} />
          </button>
        </header>
        <div className="wb-modul-content">
          <section>
            <h3>Modul 1 – Rechtskompetenz und Berufsrecht</h3>
            <p>Umfasst rechtliche Rahmenbedingungen, Standesregeln, Verbraucherschutz, Datenschutz (DSGVO) und Compliance-Themen.</p>
            <span className="wb-modul-goal">mind. 5 Stunden / Jahr</span>
          </section>
          <section>
            <h3>Modul 2 – Fach- und Spartenkompetenz</h3>
            <p>Umfasst das Fachwissen zu Versicherungsprodukten und Sparten: Sach, Haftpflicht, KFZ, Personen, Vorsorge, Schaden und Leistung.</p>
            <span className="wb-modul-goal">mind. 10 Stunden / Jahr</span>
          </section>
          <section className="wb-modul-sum">
            <h3>15 Stunden / Jahr</h3>
            <p>Versicherungsvermittler müssen jedes Kalenderjahr mindestens 15 Stunden IDD-Weiterbildung nachweisen (§ 137b GewO). Bildung ohne IDD zählt nicht dazu.</p>
          </section>
          <p className="wb-modul-warn">
            <img src={a.warningCircle} alt="" width={16} height={16} />
            Nicht nachgewiesene Stunden können nicht ins nächste Jahr übertragen werden. Reiche deine Zertifikate rechtzeitig ein.
          </p>
        </div>
        <footer className="wb-review-foot centered">
          <button type="button" className="btn-primary" onClick={onClose}>
            Okay
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

/**
 * The IDD Stunden Gesamt card of one person for a year (counted IDD hours per Modul, rings) and "Weiterbildung ohne IDD
 * Gesamt" under it. Mein Bereich → Weiterbildung and the Mitarbeiter tab → Module → Weiterbildung.
 */
export function IddCard({ person, year }: { person: TeamMember; year: number }) {
  const [modulInfo, setModulInfo] = useState(false);
  const all = weiterbildungenOf(person).filter((w) => w.day.startsWith(String(year)));
  const m1 = all.reduce((n, w) => n + (iddOf(w) ? w.idd1 ?? 0 : 0), 0);
  const m2 = all.reduce((n, w) => n + (iddOf(w) ? w.idd2 ?? 0 : 0), 0);
  const ohne = all.filter((w) => !hasIdd(w) && w.status === "abgeschlossen").reduce((n, w) => n + ohneHours(w), 0);
  return (
    <div className="wbm-idd-wrap">
      <div className="wbm-idd">
        <img className="wbm-idd-bg" src={a.wbmIddBg} alt="" />
        <span className="wbm-idd-pattern" aria-hidden>
          <img src={a.wbmIddPattern} alt="" />
        </span>
        <span className="wbm-idd-head">
          IDD Stunden Gesamt
          <button type="button" className="wbm-idd-info" aria-label="Modul-Weiterbildungspflicht Übersicht" onClick={() => setModulInfo(true)}>
            <img src={a.wbmIddInfo} alt="" width={16} height={16} />
          </button>
        </span>
        <div className="wbm-rings">
          <Ring value={m1} goal={5} label="IDD Modul 1" />
          <i className="wbm-ring-div" />
          <Ring value={m2} goal={10} label="IDD Modul 2" delay={550} />
        </div>
      </div>
      <p className="wbm-ohne">
        Weiterbildung ohne IDD Gesamt <b><CountUp value={ohne} delay={700} />h</b>
      </p>
      {modulInfo ? <ModulInfoModal onClose={() => setModulInfo(false)} /> : null}
    </div>
  );
}

const hText = (n: number) => `${String(n).replace(".", ",")} h`;
/**
 * IDD Gesamt of a person: both Module reached (Modul 1 ≥ 5 h, Modul 2 ≥ 10 h) → green pill with tick and
 * "Pflicht erfüllt"; otherwise red / yellow as before, and yellow when 15 h are there but a Modul is still short.
 */
export function IddSum({ total, m1, m2, tone }: { total: number; m1: number; m2: number; tone: "red" | "yellow" | null }) {
  const erfuellt = m1 >= IDD_M1 && m2 >= IDD_M2;
  const title = `IDD Modul 1: ${hText(m1)} von ${IDD_M1} h · Modul 2: ${hText(m2)} von ${IDD_M2} h${erfuellt ? " · Pflicht erfüllt" : ""}`;
  if (erfuellt)
    return (
      <span className="hz-two" title={title}>
        <span className="hz-pill green">
          <img src={a.checkGreen} alt="" width={12} height={12} />
          {hText(total)}
        </span>
        <small>Pflicht erfüllt</small>
      </span>
    );
  const shown = tone ?? "yellow";
  return (
    <span className="hz-two" title={title}>
      <span className={`hz-pill ${shown}`}>{hText(total)}</span>
      <small>Gesamt</small>
    </span>
  );
}
/** Modul 1 / Modul 2 sum of a person: a green tick once the Modul's yearly hours are reached. */
export function ModulSum({ value, goal }: { value: number; goal: number }) {
  const done = value >= goal;
  return (
    <span className="hz-two" title={`${hText(value)} von ${goal} h${done ? " · erreicht" : ""}`}>
      <span className="hz-val wb-modul-sum">
        {hText(value)}
        {done ? <img src={a.checkGreen} alt="erreicht" width={12} height={12} /> : null}
      </span>
      <small>{done ? "erreicht" : `von ${goal} h`}</small>
    </span>
  );
}

