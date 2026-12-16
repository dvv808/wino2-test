import { useEffect, useState, type ReactNode } from "react";
import * as a from "../assets/index";
import { Icon } from "../ui";
import { member } from "../manager/hrmTeam";
import { angebotOf, findWeiterbildung, hasIdd, hoursText, lernerfolgErgebnis, maStatus, MA_STATUS_LABEL, onWeiterbildungChange, type Weiterbildung } from "../manager/weiterbildung";
import { lernerfolgOf } from "../manager/wbStore";
import { closeWbTermin, setWbTab, wbTab, onWbTab } from "./wbTermin";
import { TerminView } from "../termine/TerminView";
import { wbSeries } from "../termine/wbTermine";
import { dateRange, useEinreichen } from "./MeineWeiterbildungen";

/**
 * Terminansicht of a Weiterbildung (Figma "Terminansicht" / "Lernerfolgskontrolle", Wino 18526:295214): pills Termin |
 * Lernerfolgskontrolle (only for courses with one). Termin = the date, place, description and status of this Termin
 * (not designed yet: built from the Kalender popover). Lernerfolgskontrolle on the dark panel: Start → 12 questions
 * (multiple answers) → Erfolgreich (≥ 75 % right; the course is Abgeschlossen and goes to HR) / Nicht erfolgreich
 * (Lernerfolg wiederholen). Questions set in HRM → Weiterbildungs-Manager (Fragen-Editor) replace the standard 12; such
 * a test opens only from its Freischaltung (Datum + Uhrzeit).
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
/** The answers of the last attempt per Weiterbildung (this session), for "Fragen und Antworten anzeigen". */
const lastAnswers = new Map<string, number[][]>();

/** The questions of this course: the Manager's Fragen-Editor if it has any, else the standard set. */
function testOf(angebotId: string): { questions: Q[]; ab?: Date } {
  const angebot = angebotOf(angebotId);
  const lk = angebot ? lernerfolgOf(angebot) : undefined;
  const own = (lk?.fragen ?? [])
    .map((f) => ({ frage: f.frage.trim(), antworten: f.antworten.filter((x) => x.text.trim()) }))
    .filter((f) => f.frage && f.antworten.some((x) => x.richtig))
    .map((f): Q => ({ q: f.frage, options: f.antworten.map((x) => x.text), right: f.antworten.flatMap((x, i) => (x.richtig ? [i] : [])) }));
  if (!lk || !own.length) return { questions: QUESTIONS };
  return { questions: own, ab: lk.ab ? new Date(`${lk.ab}T${lk.uhrzeit || "00:00"}`) : undefined };
}

/** Same picks as the right answers (Mehrfachantworten: all right ones and nothing else). */
const isRight = (q: Q, picks: number[] | undefined) => !!picks && q.right.length === picks.length && q.right.every((r) => picks.includes(r));

/**
 * The question sheet (Figma Wino 18526:296559): a notched white card with up to two cards peeking out below, one per
 * question still to come, so the test reads as a stack. Each new question slides up off the stack.
 */
function Sheet({ title, behind, children }: { title: string; behind: number; children: ReactNode }) {
  return (
    <div className="lek-stack">
      {behind > 1 ? <span className="lek-layer l3" aria-hidden /> : null}
      {behind > 0 ? <span className="lek-layer l2" aria-hidden /> : null}
      <div className="lek-sheet">
        <span className="lek-shape" aria-hidden />
        <header className="lek-sheet-head">
          <Icon src={a.plausiCheck} size={22} />
          Lernerfolgskontrolle: {title}
        </header>
        {children}
      </div>
    </div>
  );
}

function Progress({ at, of }: { at: number; of: number }) {
  return (
    <i className="lek-line">
      <i style={{ width: `${Math.max(7, ((at + 1) / of) * 100)}%` }} />
    </i>
  );
}

function Lernerfolg({ w, onDone }: { w: Weiterbildung; onDone: () => void }) {
  const done = w.status === "abgeschlossen";
  const { questions: QUESTIONS, ab } = testOf(w.angebot);
  const locked = !done && ab !== undefined && ab > new Date();
  const [step, setStep] = useState<"start" | number | "ok" | "fail" | "review">(done ? "ok" : "start");
  const [answers, setAnswers] = useState<number[][]>(() => QUESTIONS.map(() => []));
  const short = w.titel.replace(/^Winter Schulung Intern:\s*/, "Winter Schulung Intern: ");
  const given = lastAnswers.get(w.id);
  const score = given ? QUESTIONS.filter((q, i) => isRight(q, given[i])).length : undefined;
  const finish = () => {
    const right = QUESTIONS.filter((q, i) => isRight(q, answers[i])).length;
    const ok = right / QUESTIONS.length >= PASS;
    lastAnswers.set(w.id, answers);
    lernerfolgErgebnis(w, ok);
    setStep(ok ? "ok" : "fail");
  };
  return (
    <div className="lek-stage">
      <img className="lek-waves tl" src={a.lekWaves} alt="" aria-hidden />
      <img className="lek-waves br" src={a.lekWaves} alt="" aria-hidden />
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
          {locked ? (
            <small className="lek-tries">
              Wird am {ab!.toLocaleDateString("de-AT", { day: "2-digit", month: "2-digit", year: "numeric" })} um{" "}
              {ab!.toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" })} Uhr freigeschaltet.
            </small>
          ) : null}
          <button type="button" className="btn-primary" disabled={locked} onClick={() => setStep(0)}>
            Lernerfolg starten
          </button>
        </div>
      ) : typeof step === "number" ? (
        <Sheet key={step} title={short} behind={QUESTIONS.length - 1 - step}>
          <Progress at={step} of={QUESTIONS.length} />
          <small className="lek-count">
            Frage {step + 1} von {QUESTIONS.length}
          </small>
          <h3 className="lek-q">{QUESTIONS[step].q}</h3>
          <div className="lek-ticks">
            {QUESTIONS[step].options.map((o, i) => {
              const on = answers[step].includes(i);
              return (
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  key={i}
                  className={on ? "lek-tick on" : "lek-tick"}
                  onClick={() => setAnswers((all) => all.map((x, k) => (k === step ? (on ? x.filter((v) => v !== i) : [...x, i]) : x)))}
                >
                  <span className="lek-box">{on ? <img src={a.tick} alt="" width={16} height={16} /> : null}</span>
                  <span>{o}</span>
                </button>
              );
            })}
          </div>
          <footer className="lek-sheet-foot">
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
        </Sheet>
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
          {score !== undefined ? (
            <p className="lek-score">
              <b>{score}</b> von {QUESTIONS.length} Fragen richtig beantwortet
            </p>
          ) : null}
          <p>Glückwunsch! Du hast die Lernerfolgskontrolle erfolgreich abgeschlossen.</p>
          <p>Die Weiterbildung wird nun als abgeschlossen markiert und an HR weitergeleitet.</p>
          <button type="button" className="btn-primary" onClick={onDone}>
            Meine Weiterbildungen
          </button>
          <button type="button" className="btn-secondary lek-review-btn" onClick={() => setStep("review")}>
            Fragen und Antworten anzeigen
          </button>
        </div>
      ) : step === "review" ? (
        <Review title={short} questions={QUESTIONS} answers={given} onBack={() => setStep("ok")} />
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
          {score !== undefined ? (
            <p className="lek-score">
              <b>{score}</b> von {QUESTIONS.length} Fragen richtig beantwortet
            </p>
          ) : null}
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

/**
 * After a passed test: the same stack of question cards, read only. Each card says Richtig / Falsch; your picks carry
 * "Deine Antwort" (green when right, red when wrong), right answers you missed are outlined green ("Richtige Antwort").
 * Without this session's attempt only the right answers are marked.
 */
function Review({ title, questions, answers, onBack }: { title: string; questions: Q[]; answers?: number[][]; onBack: () => void }) {
  const [at, setAt] = useState(0);
  const q = questions[at];
  const picks = answers?.[at] ?? [];
  const ok = answers ? isRight(q, answers[at]) : undefined;
  return (
    <Sheet key={at} title={title} behind={questions.length - 1 - at}>
      <Progress at={at} of={questions.length} />
      <div className="lek-count-row">
        <small className="lek-count">
          Frage {at + 1} von {questions.length}
        </small>
        {ok === undefined ? null : <span className={`lek-verdict ${ok ? "right" : "wrong"}`}>{ok ? "Richtig beantwortet" : "Falsch beantwortet"}</span>}
      </div>
      <h3 className="lek-q">{q.q}</h3>
      <div className="lek-ticks">
        {q.options.map((o, k) => {
          const right = q.right.includes(k);
          const picked = picks.includes(k);
          const cls = picked ? (right ? "picked right" : "picked wrong") : right ? (answers ? "missed" : "solution") : "";
          return (
            <div key={k} className={`lek-tick review ${cls}`}>
              <span className="lek-box">
                {picked && !right ? <img src={a.iconClose} alt="" width={10} height={10} /> : picked || right ? <img src={a.tick} alt="" width={16} height={16} /> : null}
              </span>
              <span>
                {o}
                {picked ? <em>{right ? "Deine Antwort · richtig" : "Deine Antwort · falsch"}</em> : right ? <em>Richtige Antwort</em> : null}
              </span>
            </div>
          );
        })}
      </div>
      <footer className="lek-sheet-foot">
        <button type="button" className="btn-secondary" onClick={onBack}>
          Zum Ergebnis
        </button>
        <span className="lek-foot-nav">
          {at > 0 ? (
            <button type="button" className="btn-secondary" onClick={() => setAt(at - 1)}>
              Zurück
            </button>
          ) : null}
          {at < questions.length - 1 ? (
            <button type="button" className="btn-primary" onClick={() => setAt(at + 1)}>
              Weiter
            </button>
          ) : (
            <button type="button" className="btn-primary" onClick={onBack}>
              Fertig
            </button>
          )}
        </span>
      </footer>
    </Sheet>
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
  // The Termin itself = the standard Terminoberfläche (as every other Termin); Weiterbildung extras in its side nav.
  const series = wbSeries(w);
  const current = series.find((x) => x.entry.terminId === tab.terminId) ?? series[0];
  if (pill === "termin" && current) {
    const s = maStatus(w);
    const item = (label: string, icon: string, onClick: () => void, status?: ReactNode) => (
      <button type="button" className="pp-area tm-side-item" onClick={onClick} key={label}>
        <span className="pp-area-label">
          <Icon src={icon} size={18} />
          {label}
        </span>
        {status}
      </button>
    );
    return (
      <>
        <TerminView
          key={current.id}
          tabKey="mb-wb"
          termin={current}
          series={series}
          onPick={(id) => setWbTab({ terminId: series.find((x) => x.id === id)?.entry.terminId, pill: "termin" })}
          onClose={closeWbTermin}
          noEdit
          extraSide={
            <>
              <p className="tm-side-caption">Weiterbildung · {MA_STATUS_LABEL[s]}</p>
              {hasIdd(w) && w.status === "angemeldet" ? item("IDD Stunden eintragen", a.plausiCheck, () => ein.open(w), <img src={a.onhold} alt="Offen" width={16} height={16} />) : null}
              {w.lernerfolg ? item("Lernerfolgskontrolle", a.plausiCheck, () => setWbTab({ pill: "lernerfolg" }), w.status === "lernerfolg" ? <img src={a.onhold} alt="Offen" width={16} height={16} /> : null) : null}
              {item("Meine Weiterbildungen", a.moduleFile, onWeiterbildungen)}
            </>
          }
        />
        {ein.node}
      </>
    );
  }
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
