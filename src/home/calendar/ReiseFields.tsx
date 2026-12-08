import { useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import * as a from "../../assets/index";
import { Icon } from "../../ui";
import { HQ, euro, kmText, taggeld } from "../../manager/reisen";
import type { WbReise } from "../../manager/weiterbildung";

/**
 * Fahrzeug & Reise of a Kalender Termin (Figma Wino 16702:251087 empty, 16702:250228 filled out) and the Reisezeit
 * Assistent with its states (23294:568830): Empty State (Orte missing), Fehler (Abfahrt / Ankunft do not fit the
 * Termine), the route Abfahrt → Termine of the day → Zwischenstopps → Ankunft, then Reisezeit Gesamt, Kilometer,
 * Diäten, Fahrzeug. Same logic as the mobile Termin form; Diäten follow the Reiselisten rule (`taggeld`).
 */

export const REISE_ORTE = ["Zu Hause", "Büro Schladming", "Büro Kapfenberg"] as const;
const ANDERE = "Andere Adresse";
export const FAHRZEUGTYPEN: WbReise["fahrzeugtyp"][] = ["Firmen PKW", "Privater PKW", "Kein PKW (Zug oder mitgefahren)"];
export const FIRMEN_PKW = ["VW - GB 3312 AG", "Skoda - LI 204 WV", "Audi - BM 771 KS", "VW - GB 4120 BT"];
const BUERO: Record<string, string> = { "Büro Schladming": HQ, "Büro Kapfenberg": "Wiener Straße 45, 8605 Kapfenberg" };

const pad = (n: number) => String(n).padStart(2, "0");
export const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const toTime = (m: number) => `${pad(Math.floor(Math.max(0, Math.min(m, 24 * 60 - 15)) / 60))}:${pad(Math.max(0, m) % 60)}`;
const TIMES = Array.from({ length: 24 * 4 }, (_, i) => `${pad(Math.floor(i / 4))}:${pad((i % 4) * 15)}`);
const dmy = (day: string) => day.split("-").reverse().join(".");

/** A fresh Reise for a Termin from `von` to `bis`: leave an hour before, back an hour after, Orte still open. */
export const defaultReise = (von: string, bis: string): WbReise => ({
  abfahrt: toTime(toMin(von) - 60),
  abfahrtOrt: "",
  ankunft: toTime(toMin(bis) + 60),
  ankunftOrt: "",
  stops: [],
  diaeten: true,
  fahrzeugtyp: "Firmen PKW",
  fahrzeug: "",
});

/** What still blocks saving the Reise (empty = fine). */
export function reiseErrors(r: WbReise, von: string, bis: string) {
  const outside = r.stops.some((s) => toMin(s.zeit) < toMin(r.abfahrt) || toMin(s.zeit) > toMin(r.ankunft));
  return {
    abfahrt: !r.abfahrtOrt.trim() ? "Bitte einen Abfahrtsort wählen." : toMin(r.abfahrt) > toMin(von) ? "Die Abfahrt muss vor dem Termin liegen." : "",
    ankunft: !r.ankunftOrt.trim() ? "Bitte einen Ankunftsort wählen." : toMin(r.ankunft) < toMin(bis) ? "Die Ankunft muss nach dem Termin liegen." : "",
    stops: r.stops.some((s) => !s.ort.trim()) ? "Bitte für jeden Zwischenstopp eine Adresse angeben." : outside ? "Zwischenstopps müssen zwischen Abfahrt und Ankunft liegen." : "",
    fahrzeug: r.fahrzeugtyp === "Firmen PKW" && !r.fahrzeug ? "Bitte ein Firmenfahrzeug wählen." : "",
  };
}

function TimeSelect({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <span className="wbc-select">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {TIMES.map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
      <Icon src={a.chevronDown} size={14} />
    </span>
  );
}

/** Ort of the Abfahrt / Ankunft: Zu Hause, an office, or an own address (typed below). */
function OrtSelect({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const known = value === "" || (REISE_ORTE as readonly string[]).includes(value);
  const [own, setOwn] = useState(!known);
  return (
    <>
      <span className="wbc-select">
        <select
          aria-label={label}
          value={own ? ANDERE : value}
          onChange={(e) => {
            const v = e.target.value;
            setOwn(v === ANDERE);
            onChange(v === ANDERE ? "" : v);
          }}
        >
          <option value="" disabled hidden />
          {REISE_ORTE.map((o) => (
            <option key={o}>{o}</option>
          ))}
          <option>{ANDERE}</option>
        </select>
        <Icon src={a.chevronDown} size={14} />
      </span>
      {own ? <input className="wbc-input wbr-own" aria-label={`${label}: Adresse`} placeholder="Adresse eingeben" value={value} onChange={(e) => onChange(e.target.value)} /> : null}
    </>
  );
}

function Radios<T extends string>({ label, options, value, onChange }: { label: string; options: readonly T[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="wbr-radios" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <label key={o} className={o === value ? "on" : undefined}>
          <input type="radio" checked={o === value} onChange={() => onChange(o)} />
          <i />
          {o}
        </label>
      ))}
    </div>
  );
}

export function ReiseFields({
  value: r,
  onChange,
  day,
  termine,
  errors,
}: {
  value: WbReise;
  onChange: Dispatch<SetStateAction<WbReise>>;
  day: string;
  /** Termine of that day for the Reisezeit Assistent (this one marked `self`). */
  termine: ReiseTermin[];
  errors?: Partial<Record<keyof ReturnType<typeof reiseErrors>, string>>;
}) {
  const [pkw, setPkw] = useState(false);
  // Functional updates, so changes in the same tick never overwrite each other.
  const set = (patch: Partial<WbReise> | ((prev: WbReise) => Partial<WbReise>)) => onChange((prev) => ({ ...prev, ...(typeof patch === "function" ? patch(prev) : patch) }));
  const setStop = (i: number, patch: Partial<WbReise["stops"][number]>) => set((prev) => ({ stops: prev.stops.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
  const err = (text?: string) => (text ? <small className="wbc-err">{text}</small> : null);
  return (
    <div className="wbr">
      <div className="wbc-field">
        <span>Abfahrt*</span>
        <label className="wbc-time">
          <small>Uhrzeit</small>
          <TimeSelect label="Abfahrt Uhrzeit" value={r.abfahrt} onChange={(v) => set({ abfahrt: v })} />
        </label>
        <div className="wbc-time">
          <small>Ort</small>
          <span className="wbr-ort">
            <OrtSelect label="Abfahrt Ort" value={r.abfahrtOrt} onChange={(v) => set({ abfahrtOrt: v })} />
          </span>
        </div>
        {err(errors?.abfahrt)}
      </div>

      {r.stops.map((s, i) => (
        <div className="wbc-field" key={i}>
          <span className="wbc-row">
            Zwischenstopp {r.stops.length > 1 ? i + 1 : ""}
            <button type="button" className="wbr-remove" onClick={() => set((prev) => ({ stops: prev.stops.filter((_, j) => j !== i) }))}>
              Entfernen
            </button>
          </span>
          <label className="wbc-time">
            <small>Uhrzeit</small>
            <TimeSelect label="Zwischenstopp Uhrzeit" value={s.zeit} onChange={(v) => setStop(i, { zeit: v })} />
          </label>
          <label className="wbc-time">
            <small>Ort</small>
            <input className="wbc-input" aria-label="Zwischenstopp Ort" placeholder="Adresse eingeben" value={s.ort} onChange={(e) => setStop(i, { ort: e.target.value })} />
          </label>
        </div>
      ))}
      {errors?.stops ? err(errors.stops) : null}
      <button type="button" className="wbr-grey" onClick={() => set((prev) => ({ stops: [...prev.stops, { zeit: prev.ankunft, ort: "" }] }))}>
        <Icon src={a.plusCircle} size={18} />
        Zwischenstopp hinzufügen
      </button>

      <div className="wbc-field">
        <span>Ankunft*</span>
        <label className="wbc-time">
          <small>Uhrzeit</small>
          <TimeSelect label="Ankunft Uhrzeit" value={r.ankunft} onChange={(v) => set({ ankunft: v })} />
        </label>
        <div className="wbc-time">
          <small>Ort</small>
          <span className="wbr-ort">
            <OrtSelect label="Ankunft Ort" value={r.ankunftOrt} onChange={(v) => set({ ankunftOrt: v })} />
          </span>
        </div>
        {err(errors?.ankunft)}
      </div>

      <div className="wbc-field">
        <span>Diäten*</span>
        <Radios label="Diäten" options={["Ja", "Nein"] as const} value={r.diaeten ? "Ja" : "Nein"} onChange={(v) => set({ diaeten: v === "Ja" })} />
      </div>

      <div className="wbc-field">
        <span>Fahrzeugtyp*</span>
        <Radios label="Fahrzeugtyp" options={FAHRZEUGTYPEN} value={r.fahrzeugtyp} onChange={(v) => set((prev) => ({ fahrzeugtyp: v, fahrzeug: v === "Firmen PKW" ? prev.fahrzeug : "" }))} />
      </div>

      {r.fahrzeugtyp === "Firmen PKW" ? (
        <div className="wbc-field">
          <span>Fahrzeug wählen*</span>
          <div className="wbr-box">{r.fahrzeug ? <u>{r.fahrzeug}</u> : null}</div>
          <span className="wbr-pkw">
            <button type="button" className="wbr-grey" aria-expanded={pkw} onClick={() => setPkw(!pkw)}>
              Firmen PKW suchen
            </button>
            {pkw ? (
              <span className="wbr-pkw-menu" role="listbox" aria-label="Firmen PKW">
                {FIRMEN_PKW.map((f) => (
                  <button
                    key={f}
                    type="button"
                    role="option"
                    aria-selected={f === r.fahrzeug}
                    onClick={() => {
                      set({ fahrzeug: f });
                      setPkw(false);
                    }}
                  >
                    {f}
                  </button>
                ))}
              </span>
            ) : null}
          </span>
          {err(errors?.fahrzeug)}
        </div>
      ) : null}

      <ReiseAssistent reise={r} day={day} termine={termine} />
    </div>
  );
}

/* ---------- Reisezeit Assistent ---------- */

export type ReiseTermin = { von: string; bis: string; titel: string; ort?: string; self?: boolean };

const lines = (text: string) => text.split(", ").map((l, i) => <span key={i}>{l}</span>);
const ortName = (o: string) => (o === "Zu Hause" ? "zu Hause" : o);
const isOwn = (o: string) => o !== "" && !(REISE_ORTE as readonly string[]).includes(o);
const maps = (q: string, body: ReactNode) => (
  <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`} target="_blank" rel="noreferrer">
    {body}
  </a>
);
/** "Abfahrt zu Hause" / "Ankunft Büro Schladming" (link to the office), or the word plus the own address (Figma note). */
const endpoint = (word: string, ort: string) =>
  isOwn(ort) ? (
    <span className="wbr-stack">
      <span>{word}</span>
      {maps(ort, lines(ort))}
    </span>
  ) : BUERO[ort] ? (
    maps(BUERO[ort], `${word} ${ortName(ort)}`)
  ) : (
    <u>
      {word} {ortName(ort)}
    </u>
  );

/**
 * The route card. `termine` = the Termine of that day the trip covers (this one marked `self`); without both Orte it
 * shows the Empty State, if Abfahrt / Ankunft do not frame the Termine the Fehler state.
 */
export function ReiseAssistent({ reise: r, day, termine = [] }: { reise: WbReise; day: string; termine?: ReiseTermin[] }) {
  const self = termine.find((t) => t.self);
  if (!self || !r.abfahrtOrt.trim() || !r.ankunftOrt.trim())
    return (
      <section className="wbr-assist empty">
        <h3>Reisezeit Assistent</h3>
        <img src={a.reiseCarDisc} alt="" width={106} height={106} />
        <p>Sobald ein Termin und Reise erfasst wurden, wird hier automatisch die Reise für dich berechnet.</p>
      </section>
    );
  const ab = toMin(r.abfahrt);
  const an = toMin(r.ankunft);
  const covered = termine.filter((t) => toMin(t.von) >= ab && toMin(t.bis) <= an);
  if (an <= ab || !covered.some((t) => t.self))
    return (
      <section className="wbr-assist empty error">
        <h3>Keine Termine gefunden</h3>
        <img src={a.reiseAttentionDisc} alt="" width={106} height={106} />
        <p>Es konnten keine passenden Reisetermine gefunden werden. Bitte vergewissere dich, dass alle Angaben korrekt sind.</p>
      </section>
    );

  type Row = { at: number; dot: "end" | "self" | "other"; left: ReactNode; right: ReactNode };
  const rows: Row[] = [
    ...covered.map<Row>((t) =>
      t.self
        ? {
            at: toMin(t.von),
            dot: "self",
            left: (
              <span className="wbr-stack strong">
                <span>
                  {t.von} - {t.bis} Uhr
                </span>
                <small>Dieser Termin</small>
              </span>
            ),
            right: <span className="wbr-stack strong">{t.ort ? maps(t.ort, lines(t.ort)) : t.titel}</span>,
          }
        : {
            at: toMin(t.von),
            dot: "other",
            left: `${t.von} - ${t.bis} Uhr`,
            right: (
              <span className="wbr-stack">
                <u>{t.titel}</u>
                <span>{t.ort || "Kein Ort"}</span>
              </span>
            ),
          },
    ),
    ...r.stops
      .filter((s) => s.ort.trim())
      .map<Row>((s) => ({
        at: toMin(s.zeit),
        dot: "end",
        left: (
          <span className="wbr-stack">
            <span>{s.zeit} Uhr</span>
            <small>{dmy(day)}</small>
          </span>
        ),
        right: (
          <span className="wbr-stack">
            <span>Zwischenstopp</span>
            <span className="strong">{maps(s.ort, lines(s.ort))}</span>
          </span>
        ),
      })),
  ].sort((x, y) => x.at - y.at);
  const route: Row[] = [
    { at: ab, dot: "end", left: `${r.abfahrt} Uhr`, right: endpoint("Abfahrt", r.abfahrtOrt) },
    ...rows,
    { at: an, dot: "end", left: `${r.ankunft} Uhr`, right: endpoint("Ankunft", r.ankunftOrt) },
  ];

  const gesamt = an - ab;
  // Time spent at the Termine (overlapping ones counted once).
  let vorOrt = 0;
  let until = 0;
  for (const t of [...covered].sort((x, y) => toMin(x.von) - toMin(y.von))) {
    const from = Math.max(toMin(t.von), until);
    if (toMin(t.bis) > from) vorOrt += toMin(t.bis) - from;
    until = Math.max(until, toMin(t.bis));
  }
  // Demo figures: 75 km per hour on the road (time not spent at the Termine).
  const km = r.fahrzeugtyp.startsWith("Kein") ? 0 : Math.round((Math.max(gesamt - vorOrt, 0) / 60) * 75);
  const h = gesamt / 60;
  return (
    <section className="wbr-assist">
      <h3>Reisezeit Assistent</h3>
      <ol className="wbr-route">
        {route.map((row, i) => (
          <li key={i} className={row.dot}>
            <i className="wbr-dot" />
            <span className="wbr-left">{row.left}</span>
            <span className="wbr-right">{row.right}</span>
          </li>
        ))}
      </ol>
      <i className="wbc-line" />
      <dl>
        <div>
          <dt>Reisezeit Gesamt:</dt>
          <dd>
            {h.toLocaleString("de-DE", { maximumFractionDigits: 2 })} {h === 1 ? "Stunde" : "Stunden"}
          </dd>
        </div>
        <div>
          <dt>Kilometer:</dt>
          <dd>{km ? `${kmText(km)}km` : "-"}</dd>
        </div>
        <div>
          <dt>Diäten:</dt>
          <dd>{r.diaeten ? euro(taggeld(gesamt)).replace("€", "EUR") : "-"}</dd>
        </div>
        <div>
          <dt>Fahrzeug:</dt>
          <dd>{r.fahrzeugtyp === "Firmen PKW" ? r.fahrzeug || "-" : r.fahrzeugtyp === "Privater PKW" ? "Privater PKW" : "Kein PKW"}</dd>
        </div>
      </dl>
    </section>
  );
}
