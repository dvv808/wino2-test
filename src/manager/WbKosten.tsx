import { useState, type ReactNode } from "react";
import * as a from "../assets/index";
import { StickyScroll } from "../honorar/ui";
import { Icon } from "../ui";
import { member } from "./hrmTeam";
import { eur, splitKosten, summe, type KostenZeile, type WbKosten } from "./wbStore";

/**
 * Ausbildungskosten of the Weiterbildungs-Manager (Figma Wino 18526:291533 step 3 / step 5, Bildungsdetails 18526:290310):
 * the summary card (Kosten Gesamt, Rückerstattung, Kostenübernahme Winter, Kostenaufschlüsselung) and the wizard step
 * (Gesamtkosten Brutto, Kostenübernahme Winter in %, Rückerstattungsvereinbarung, Ausbildungskosten Individuell).
 */

const hash = (text: string) => [...text].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
/** Made-up but stable Personalnummer for the table (Figma "PN Nummer / Name"). */
export const pnOf = (name: string) => String(48000 + (hash(name) % 5000));
const num = (n: number) => n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const parse = (text: string) => {
  const n = Number(text.replace(/\./g, "").replace(",", ".").replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

export function KostenCard({ kosten, people, action }: { kosten: WbKosten; people: string[]; action?: ReactNode }) {
  const rows = splitKosten(kosten, people);
  const sum = summe(rows);
  return (
    <div className="wbc-card wissen wbmg-kosten-card">
      <header>
        <Icon src={a.wbKosten} size={18} />
        Ausbildungskosten
        {action}
      </header>
      <dl className="wbmg-kosten-facts">
        <div>
          <dt>Kosten Gesamt</dt>
          <dd>{kosten.brutto ? eur(kosten.brutto, 0) : "Kostenlos"}</dd>
        </div>
        <div>
          <dt>Rückerstattung</dt>
          <dd>{kosten.rueckerstattung ? "Ja" : "Nein"}</dd>
        </div>
        <div>
          <dt>Kostenübernahme Winter (Arbeitgeber)</dt>
          <dd>{kosten.agProzent}%</dd>
        </div>
      </dl>
      <i className="wbc-line" />
      <small className="wbc-cap">Kostenaufschlüsselung</small>
      {rows.length ? (
        <table className="wbmg-split">
          <thead>
            <tr>
              <th>Mitarbeiter</th>
              <th className="ag">Winter (€)</th>
              <th className="ma">Mitarbeiter (€)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <td>{r.name}</td>
                <td className="ag">{eur(r.winter)}</td>
                <td className="ma">{eur(r.ma)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>Gesamt</td>
              <td className="ag">{eur(sum.winter)}</td>
              <td className="ma">{eur(sum.ma)}</td>
            </tr>
          </tfoot>
        </table>
      ) : (
        <p className="wbmg-kosten-empty">Noch keine Teilnehmer: die Kosten werden aufgeteilt, sobald Teilnehmer feststehen.</p>
      )}
    </div>
  );
}

/** Euro / percent field in the workflow style with a fixed prefix or suffix. */
function Affix({ value, onChange, prefix, suffix, label, onFocus, onBlur }: { value: string; onChange: (v: string) => void; prefix?: string; suffix?: string; label: string; onFocus?: () => void; onBlur?: () => void }) {
  return (
    <span className={`text-field wbw-affix${prefix ? " pre" : ""}`}>
      {prefix ? <i>{prefix}</i> : null}
      <input aria-label={label} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} onFocus={onFocus} onBlur={onBlur} />
      {suffix ? <i>{suffix}</i> : null}
    </span>
  );
}

/** A money cell that keeps what is typed until the field is left (then it shows the formatted amount). */
function MoneyInput({ value, onCommit, label }: { value: number; onCommit: (n: number) => void; label: string }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input
      className="wbw-money"
      aria-label={label}
      inputMode="decimal"
      value={text ?? num(value)}
      onFocus={() => setText(num(value))}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        if (text !== null) onCommit(parse(text));
        setText(null);
      }}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
    />
  );
}

export function KostenStep({ kosten, people, onChange }: { kosten: WbKosten; people: string[]; onChange: (k: WbKosten) => void }) {
  const [q, setQ] = useState("");
  const [info, setInfo] = useState(false);
  // While typing, the Brutto field keeps the raw text (so "1250,50" can be typed); it is formatted again on leaving.
  const [bruttoText, setBruttoText] = useState<string | null>(null);
  const rows = splitKosten(kosten, people);
  const sum = summe(rows);
  const shown = rows.filter((r) => !q || `${pnOf(r.name)} ${r.name}`.toLocaleLowerCase("de-AT").includes(q.toLocaleLowerCase("de-AT")));
  const setWinter = (r: KostenZeile, winter: number) => onChange({ ...kosten, manuell: { ...kosten.manuell, [r.name]: Math.min(r.total, Math.max(0, winter)) } });
  const reset = (name: string) => {
    const manuell = { ...kosten.manuell };
    delete manuell[name];
    onChange({ ...kosten, manuell });
  };
  return (
    <>
      <div className="wbw-form">
        <h3>Ausbildungskosten Gesamt</h3>
        <label className="block">
          <span className="field-label">Gesamtkosten Brutto</span>
          <Affix
            label="Gesamtkosten Brutto"
            prefix="€"
            value={bruttoText ?? (kosten.brutto ? kosten.brutto.toLocaleString("de-DE", { maximumFractionDigits: 2 }) : "")}
            onFocus={() => setBruttoText(kosten.brutto ? kosten.brutto.toLocaleString("de-DE", { maximumFractionDigits: 2 }) : "")}
            onBlur={() => setBruttoText(null)}
            onChange={(v) => {
              setBruttoText(v);
              onChange({ ...kosten, brutto: Math.max(0, Math.round(parse(v) * 100) / 100) });
            }}
          />
        </label>
        <label className="block">
          <span className="field-label">Kostenübernahme Winter (AG: Arbeitgeber)</span>
          <Affix
            label="Kostenübernahme Winter in Prozent"
            suffix="%"
            value={String(kosten.agProzent)}
            // A new percentage applies to everyone again (hand-edited amounts are dropped).
            onChange={(v) => onChange({ ...kosten, agProzent: Math.min(100, Math.max(0, Math.round(parse(v)))), manuell: {} })}
          />
        </label>
        <div className="wbw-rueck">
          <strong>Rückerstattungsvereinbarung</strong>
          <span className="wbw-info" onMouseEnter={() => setInfo(true)} onMouseLeave={() => setInfo(false)}>
            <img src={a.infoRing20} alt="Info" width={18} height={18} />
            {info ? (
              <span className="wbw-info-card" role="tooltip">
                Klärt, wer was zahlt, wenn der Mitarbeiter die Fortbildung nicht macht oder aus der Firma austritt. Nicht immer nötig, z. B. bei Tagesausbildungen, die ganz von der Firma übernommen werden.
              </span>
            ) : null}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={kosten.rueckerstattung}
            aria-label="Rückerstattungsvereinbarung"
            className={kosten.rueckerstattung ? "sw-switch on" : "sw-switch"}
            onClick={() => onChange({ ...kosten, rueckerstattung: !kosten.rueckerstattung })}
          >
            <span className="sw-switch-knob" />
          </button>
        </div>
      </div>

      <section className="wbw-kosten">
        <h4>Ausbildungskosten Individuell</h4>
        {rows.length ? (
          <div className="hz-table">
            <StickyScroll>
              <div className="hn-status-table dms-table wbw-kosten-table" role="table" aria-label="Ausbildungskosten Individuell" style={{ ["--st-cols" as string]: "minmax(240px, 220fr) minmax(130px, 134fr) minmax(130px, 134fr) minmax(130px, 163fr)" }}>
                <div className="hn-st-head" role="row">
                  <div className="hn-st-th" role="columnheader">
                    <span className="hn-st-label">PN Nummer / Name</span>
                    <input className="col-input" aria-label="PN Nummer / Name filtern" value={q} onChange={(e) => setQ(e.target.value)} />
                  </div>
                  {["Winter (€)", "Mitarbeiter (€)", "Total Kosten"].map((label) => (
                    <div className="hn-st-th" role="columnheader" key={label}>
                      <span className="hn-st-label">{label}</span>
                      <input className="col-input" aria-label={`${label} filtern`} disabled />
                    </div>
                  ))}
                </div>
                <div className="hn-st-row wbw-kosten-sum" role="row">
                  <div>Alle Mitarbeiter</div>
                  {[sum.winter, sum.ma, sum.total].map((n, i) => (
                    <div key={i} className="wbw-sum-cell">
                      <strong>{num(n)}</strong>
                      <small>Summe Total</small>
                    </div>
                  ))}
                </div>
                {shown.map((r) => {
                  const m = member(r.name);
                  return (
                    <div className="hn-st-row wi-prow" role="row" key={r.name}>
                      <div>
                        <span className="hrm-person">
                          {m?.photo ? <img src={m.photo} alt="" /> : <span className="hrm-person-blank" />}
                          <span>
                            <small>{pnOf(r.name)}</small>
                            <strong>{r.name}</strong>
                          </span>
                        </span>
                      </div>
                      <div className="wbw-money-cell">
                        <MoneyInput label={`Winter (€) ${r.name}`} value={r.winter} onCommit={(n) => setWinter(r, n)} />
                        {r.manuell ? (
                          <button type="button" className="wbw-manuell" title="Auf die Kostenübernahme zurücksetzen" onClick={() => reset(r.name)}>
                            Manuell editiert
                          </button>
                        ) : null}
                      </div>
                      <div className="wbw-money-cell">
                        <MoneyInput label={`Mitarbeiter (€) ${r.name}`} value={r.ma} onCommit={(n) => setWinter(r, r.total - n)} />
                        {r.manuell ? (
                          <button type="button" className="wbw-manuell" title="Auf die Kostenübernahme zurücksetzen" onClick={() => reset(r.name)}>
                            Manuell editiert
                          </button>
                        ) : null}
                      </div>
                      <div className="wbw-money-cell">
                        <span className="wbw-money total">{num(r.total)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </StickyScroll>
          </div>
        ) : (
          <p className="wbw-hint">Noch keine Teilnehmer gewählt (Schritt Mitarbeiter / Teilnehmer): die Gesamtkosten werden gleichmäßig auf die Teilnehmer aufgeteilt.</p>
        )}
        <small className="wbw-hint">
          Die Gesamtkosten werden gleichmäßig auf die Teilnehmer aufgeteilt und nach der Kostenübernahme in Winter (AG) und Mitarbeiter geteilt. Ein Betrag kann pro Person angepasst werden („Manuell editiert“, Klick setzt ihn zurück).
        </small>
      </section>
    </>
  );
}
