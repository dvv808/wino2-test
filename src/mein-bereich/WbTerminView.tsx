import { useEffect, useState } from "react";
import * as a from "../assets/index";
import { Icon } from "../ui";
import { member } from "../manager/hrmTeam";
import { angebotOf, findWeiterbildung, hasIdd, hoursText, lernerfolgErgebnis, maStatus, MA_STATUS_LABEL, onWeiterbildungChange, type Weiterbildung } from "../manager/weiterbildung";
import { setWbTab, wbTab, onWbTab } from "./wbTermin";
import { dateRange, useEinreichen } from "./MeineWeiterbildungen";

/**
 * Terminansicht of a Weiterbildung (Figma "Terminansicht" / "Lernerfolgskontrolle", Wino 18526:295214): pills Termin |
 * Lernerfolgskontrolle (only for courses with one). Termin = the date, place, description and status of this Termin
 * (not designed yet: built from the Kalender popover). Lernerfolgskontrolle on the dark panel: Start → 12 questions
 * (multiple answers) → Erfolgreich (≥ 75 % right; the course is Abgeschlossen and goes to HR) / Nicht erfolgreich
 * (Lernerfolg wiederholen).
 */

type Q = { q: string; options: string[]; right: number[] };
const QUESTIONS: Q[] = [
  {
    q: "Welche Änderung brachte die IDD-Richtlinie (Insurance Distribution Directive) für Versicherungsmakler in Österreich & der EU?",
    options: [
      "Makler sind verpflichtet, mindestens 15 IDD-Stunden Weiterbildung pro Jahr nachzuweisen.",
      "Makler dürfen seit der IDD-Richtlinie keine Provisionen mehr von Versicherern erhalten.",
      "Die IDD-Richtlinie verpflichtet Makler ausschließlich zur digitalen Dokumentation aller Kundenberatungen.",
      "Makler benötigen seit der IDD-Richtlinie eine jährliche Zertifizierung durch die Wirtschaftskammer Österreich.",
    ],
    right: [0],
  },
  {
    q: "Was muss vor dem Abschluss eines Versicherungsvertrags dokumentiert werden?",
    options: ["Die Wünsche und Bedürfnisse des Kunden.", "Die Begründung für den erteilten Rat.", "Der Kontostand des Kunden.", "Die Anzahl der bisherigen Schadenfälle aller Familienmitglieder."],
    right: [0, 1],
  },
  {
    q: "Welche Angaben enthält das standardisierte Informationsblatt zum Versicherungsprodukt (IPID)?",
    options: ["Die Art der Versicherung.", "Was versichert ist und was nicht (Ausschlüsse).", "Den Namen des zuständigen Sachbearbeiters beim Versicherer.", "Die Pflichten des Kunden, z. B. bei der Prämienzahlung."],
    right: [0, 1, 3],
  },
  {
    q: "Was bedeutet der Grundsatz „Best Advice“ im Maklergesetz?",
    options: [
      "Der Makler empfiehlt aus einer ausreichenden Zahl von Angeboten die für den Kunden geeignetste Deckung.",
      "Der Makler muss immer das Produkt mit der niedrigsten Prämie empfehlen.",
      "Der Makler empfiehlt nur Produkte eines einzigen Versicherers.",
      "Best Advice gilt nur für Lebensversicherungen.",
    ],
    right: [0],
  },
  {
    q: "Welche Rechte haben Kundinnen und Kunden nach der DSGVO?",
    options: ["Recht auf Auskunft über ihre gespeicherten Daten.", "Recht auf Löschung, wenn keine Aufbewahrungspflicht besteht.", "Recht auf eine kostenlose Versicherung.", "Recht auf Berichtigung falscher Daten."],
    right: [0, 1, 3],
  },
  {
    q: "Wann liegt ein Interessenkonflikt vor, der offengelegt werden muss?",
    options: [
      "Wenn der Makler an einem Versicherer beteiligt ist.",
      "Wenn eine Vergütung die Empfehlung zum Nachteil des Kunden beeinflussen könnte.",
      "Wenn der Kunde mehrere Verträge abschließt.",
      "Wenn der Termin außerhalb der Bürozeiten stattfindet.",
    ],
    right: [0, 1],
  },
  {
    q: "Welche Weiterbildungsformen können als IDD-Stunden anerkannt werden?",
    options: ["Präsenzseminare mit Teilnahmebestätigung.", "Webinare mit Nachweis der Teilnahme.", "Das Lesen von Fachartikeln ohne Nachweis.", "Interne Teambesprechungen ohne Lerninhalte."],
    right: [0, 1],
  },
  {
    q: "Wo sind Versicherungsvermittler in Österreich eingetragen?",
    options: ["Im Gewerbeinformationssystem Austria (GISA).", "Im Grundbuch.", "Im Firmenbuch, unabhängig von der Rechtsform.", "Bei der Österreichischen Gesundheitskasse."],
    right: [0],
  },
  {
    q: "Was muss bei Versicherungsanlageprodukten zusätzlich geprüft werden?",
    options: ["Die Geeignetheit bzw. Angemessenheit für den Kunden.", "Die Nachhaltigkeitspräferenzen des Kunden.", "Das Sternzeichen des Kunden.", "Der Arbeitgeber des Kunden."],
    right: [0, 1],
  },
  {
    q: "Was gilt für die Vergütung des Maklers gegenüber dem Kunden?",
    options: ["Die Art der Vergütung (z. B. Provision, Honorar) muss offengelegt werden.", "Der Makler darf seine Vergütung grundsätzlich verschweigen.", "Die Vergütung ist immer vom Kunden direkt zu bezahlen.", "Eine Vergütung ist gesetzlich verboten."],
    right: [0],
  },
  {
    q: "Welche Pflichten hat der Makler nach dem Vertragsabschluss?",
    options: ["Die laufende Betreuung des Vertrags.", "Unterstützung des Kunden im Schadenfall.", "Keine – die Pflichten enden mit der Unterschrift.", "Die jährliche Kündigung aller Verträge."],
    right: [0, 1],
  },
  {
    q: "Was regelt das Versicherungsaufsichtsgesetz (VAG) 2016 in Bezug auf die Beratungspflicht von Versicherungsmaklern gegenüber ihren Kunden?",
    options: [
      "Makler sind verpflichtet, ihren Kunden mindestens drei verschiedene Versicherungsangebote vorzulegen, bevor ein Vertrag abgeschlossen werden darf.",
      "Makler müssen ihre Kunden vor Vertragsabschluss schriftlich über Kosten, Risiken und Eigenschaften des Produkts informieren und dies dokumentieren.",
      "Das VAG 2016 schreibt vor, dass Makler ausschließlich Produkte von Versicherern vermitteln dürfen, mit denen ein schriftlicher Kooperationsvertrag besteht.",
      "Makler sind seit dem VAG 2016 verpflichtet, jeden Kundenkontakt innerhalb von 24 Stunden der Finanzmarktaufsicht (FMA) zu melden.",
    ],
    right: [1],
  },
];
const PASS = 0.75;

function Lernerfolg({ w, onDone }: { w: Weiterbildung; onDone: () => void }) {
  const done = w.status === "abgeschlossen";
  const [step, setStep] = useState<"start" | number | "ok" | "fail">(done ? "ok" : "start");
  const [answers, setAnswers] = useState<number[][]>(() => QUESTIONS.map(() => []));
  const short = w.titel.replace(/^Winter Schulung Intern:\s*/, "Winter Schulung Intern: ");
  const finish = () => {
    const right = QUESTIONS.filter((q, i) => q.right.length === answers[i].length && q.right.every((r) => answers[i].includes(r))).length;
    const ok = right / QUESTIONS.length >= PASS;
    lernerfolgErgebnis(w, ok);
    setStep(ok ? "ok" : "fail");
  };
  return (
    <div className="lek-stage">
      {step === "start" ? (
        <div className="lek-card center">
          <span className="lek-badge">
            <Icon src={a.plausiCheck} size={26} />
          </span>
          <h2>
            Lernerfolgskontrolle:
            <br />
            <b>{w.titel}</b>
          </h2>
          <p>
            Beantworte die folgenden Fragen und bestätige deine Eingaben am Ende, um deine persönliche Auswertung zu erhalten. Es sind <b>Mehrfachantworten möglich</b>.
          </p>
          {w.versuche ? <small className="lek-tries">Bisherige Versuche: {w.versuche}</small> : null}
          <button type="button" className="btn-primary" onClick={() => setStep(0)}>
            Lernerfolg starten
          </button>
        </div>
      ) : typeof step === "number" ? (
        <div className="lek-card quiz">
          <header>
            <Icon src={a.plausiCheck} size={16} />
            Lernerfolgskontrolle: {short}
          </header>
          <i className="lek-progress">
            <i style={{ width: `${((step + 1) / QUESTIONS.length) * 100}%` }} />
          </i>
          <small>
            Frage {step + 1} von {QUESTIONS.length}
          </small>
          <h3>{QUESTIONS[step].q}</h3>
          <div className="lek-options">
            {QUESTIONS[step].options.map((o, i) => {
              const on = answers[step].includes(i);
              return (
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  key={o}
                  className={on ? "on" : undefined}
                  onClick={() => setAnswers((all) => all.map((x, k) => (k === step ? (on ? x.filter((v) => v !== i) : [...x, i]) : x)))}
                >
                  <span className="lek-check">{on ? <Icon src={a.tick} size={12} /> : null}</span>
                  {o}
                </button>
              );
            })}
          </div>
          <footer>
            {step > 0 ? (
              <button type="button" className="btn-secondary" onClick={() => setStep(step - 1)}>
                Zurück
              </button>
            ) : (
              <span />
            )}
            {step < QUESTIONS.length - 1 ? (
              <button type="button" className="btn-primary" disabled={!answers[step].length} onClick={() => setStep(step + 1)}>
                Weiter
              </button>
            ) : (
              <button type="button" className="btn-primary" disabled={!answers[step].length} onClick={finish}>
                Abschließen
              </button>
            )}
          </footer>
        </div>
      ) : step === "ok" ? (
        <div className="lek-card center result">
          <span className="lek-burst" aria-hidden />
          <span className="lek-result ok">
            <img src={a.tick} alt="" width={16} height={16} />
          </span>
          <h2>
            Lernerfolgskontrolle
            <br />
            <b>Erfolgreich</b>
          </h2>
          <p>Glückwunsch! Du hast die Lernerfolgskontrolle erfolgreich abgeschlossen.</p>
          <p>Die Weiterbildung wird nun als abgeschlossen markiert und an HR weitergeleitet.</p>
          <button type="button" className="btn-primary" onClick={onDone}>
            Meine Weiterbildungen
          </button>
        </div>
      ) : (
        <div className="lek-card center result">
          <span className="lek-result fail">
            <img src={a.iconClose} alt="" width={14} height={14} />
          </span>
          <h2>
            Lernerfolgskontrolle
            <br />
            <b>Nicht erfolgreich</b>
          </h2>
          <p>Du hast die Lernerfolgskontrolle leider nicht bestanden. Bitte wiederhole die Kontrolle, um die Weiterbildung abzuschließen.</p>
          <p>Ohne bestandene Lernerfolgskontrolle kann die Weiterbildung nicht als abgeschlossen gewertet werden.</p>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              setAnswers(QUESTIONS.map(() => []));
              setStep(0);
            }}
          >
            Lernerfolg wiederholen
          </button>
        </div>
      )}
    </div>
  );
}

function TerminDetails({ w, terminId, onEinreichen }: { w: Weiterbildung; terminId?: string; onEinreichen: () => void }) {
  const termin = w.termine.find((t) => t.id === terminId) ?? w.termine[0];
  const angebot = angebotOf(w.angebot);
  const s = maStatus(w);
  const by = w.abgelehnt ? member(w.abgelehnt.by) : undefined;
  return (
    <div className="wbt-page">
      <section className="wbt-main">
        <header className="wbt-head">
          <span className="wbm-title-icon">
            <Icon src={a.mbEducation} size={22} />
          </span>
          <span>
            <small>
              <i className="wbc-dot" /> Weiterbildung{w.entwurf ? " · Entwurf" : ""}
            </small>
            <h1>{w.titel}</h1>
          </span>
          <span className={`wb-chip ${s === "abgeschlossen" ? "done" : s === "pruefung" ? "sent" : "wait"}`}>
            <img src={s === "abgeschlossen" ? a.confirm : s === "pruefung" ? a.plausiCheck : a.onhold} alt="" width={14} height={14} />
            {MA_STATUS_LABEL[s]}
          </span>
        </header>
        {termin ? (
          <div className="wbt-rows">
            <p className="wbc-pop-row">
              <img src={a.calendar} alt="" width={18} height={18} />
              <span>
                <b>Termin: {termin.day.split("-").reverse().join(".")}</b>
                <br />
                {termin.ganztags ? "Ganztags" : `${termin.von} - ${termin.bis} Uhr`}
              </span>
            </p>
            <p className="wbc-pop-row">
              <img src={a.calPin} alt="" width={12} height={18} />
              <span>
                <u>{termin.ort}</u>
                <br />
                <a className="wbc-maps" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(termin.ort)}`} target="_blank" rel="noreferrer">
                  Google Maps öffnen
                </a>
              </span>
            </p>
            {angebot?.beschreibung ? (
              <p className="wbc-pop-row desc full">
                <img src={a.info} alt="" width={18} height={18} />
                <span>{angebot.beschreibung}</span>
              </p>
            ) : null}
          </div>
        ) : null}
        {w.abgelehnt ? (
          <div className="wbt-reject">
            <strong>Von HR abgelehnt</strong>
            <p>{w.abgelehnt.text}</p>
            <span className="wbm-comment-by">
              {by?.photo ? <img src={by.photo} alt="" width={16} height={16} /> : null}
              {w.abgelehnt.by}
            </span>
          </div>
        ) : null}
        <dl className="wbt-facts">
          <div>
            <dt>Zeitraum</dt>
            <dd>{dateRange(w)}</dd>
          </div>
          <div>
            <dt>Art</dt>
            <dd>{w.art}</dd>
          </div>
          {angebot ? (
            <div>
              <dt>Anbieter</dt>
              <dd>{angebot.anbieter}</dd>
            </div>
          ) : null}
          <div>
            <dt>{hasIdd(w) ? "IDD Stunden" : "Abschluss"}</dt>
            <dd>
              {hasIdd(w)
                ? `Modul 1: ${hoursText(w.idd1 ?? w.soll1)} · Modul 2: ${hoursText(w.idd2 ?? w.soll2)}`
                : w.lernerfolg
                  ? "Über die Lernerfolgskontrolle"
                  : "Automatisch nach dem letzten Termin"}
            </dd>
          </div>
        </dl>
        {hasIdd(w) && w.status === "angemeldet" ? (
          <button type="button" className="btn-primary wbt-action" onClick={onEinreichen}>
            IDD Stunden eintragen
          </button>
        ) : w.lernerfolg && w.status === "lernerfolg" ? (
          <button type="button" className="btn-primary wbt-action" onClick={() => setWbTab({ pill: "lernerfolg" })}>
            Zur Lernerfolgskontrolle
          </button>
        ) : null}
      </section>
      <aside className="wbt-side">
        <h3>Alle Termine ({w.termine.length})</h3>
        {w.termine.map((t) => (
          <button type="button" key={t.id} className={`wb-entry${t.id === termin?.id ? " active" : ""}`} onClick={() => setWbTab({ terminId: t.id, pill: "termin" })}>
            <img src={a.calendar} alt="" width={16} height={16} />
            <span>
              <strong>{t.day.split("-").reverse().join(".")}</strong>
              <small>{t.ganztags ? "Ganztags" : `${t.von} - ${t.bis}`}</small>
            </span>
          </button>
        ))}
      </aside>
    </div>
  );
}

export function WbTerminView({ onWeiterbildungen }: { onWeiterbildungen: () => void }) {
  const [, setVersion] = useState(0);
  useEffect(() => onWeiterbildungChange(() => setVersion((v) => v + 1)), []);
  useEffect(() => onWbTab(() => setVersion((v) => v + 1)), []);
  const tab = wbTab();
  const w = tab ? findWeiterbildung(tab.wbId) : undefined;
  const ein = useEinreichen();
  if (!tab || !w) return <div className="content-shell mb-body" />;
  const pill = w.lernerfolg ? tab.pill : "termin";
  return (
    <>
      <div className="module-nav">
        <button type="button" className={pill === "termin" ? "module-pill active" : "module-pill"} onClick={() => setWbTab({ pill: "termin" })}>
          <Icon src={a.calendarNav} size={24} />
          Termin
        </button>
        {w.lernerfolg ? (
          <button type="button" className={pill === "lernerfolg" ? "module-pill active" : "module-pill"} onClick={() => setWbTab({ pill: "lernerfolg" })}>
            <Icon src={a.plausiCheck} size={24} />
            Lernerfolgskontrolle
          </button>
        ) : null}
      </div>
      <div className="content-shell wbt-body">
        {pill === "lernerfolg" ? <Lernerfolg key={w.id} w={w} onDone={onWeiterbildungen} /> : <TerminDetails w={w} terminId={tab.terminId} onEinreichen={() => ein.open(w)} />}
      </div>
      {ein.node}
    </>
  );
}
