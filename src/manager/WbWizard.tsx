import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as a from "../assets/index";
import { StickyScroll } from "../honorar/ui";
import { DmsUpload } from "../dms/upload";
import { LeaveConfirm } from "../person/LeaveConfirm";
import { Field, Select, Text } from "../person/forms";
import { Icon } from "../ui";
import { abteilungNamen } from "./hrmTeam";
import { angebotOf, type Angebot } from "./weiterbildung";
import { DOCS_ROOT, employees, missingLk, missingOf, saveDraft, type WbDoc, type WbDraft, type WbFolder } from "./wbStore";
import { KostenCard, KostenStep } from "./WbKosten";
import { LernerfolgStep } from "./WbLernerfolg";
import { WbDocTable, WbFolderTree } from "./WbManager";

/**
 * "Weiterbildung anlegen" (Figma Wino 18526:291533), on the Partner anlegen modal (dark title bar, numbered steps,
 * footer Als Entwurf speichern | Zurück · Weiter / Speichern): 1 Allgemein, [Lernerfolgskontrolle: Intern + toggle],
 * Mitarbeiter / Teilnehmer, Ausbildungskosten, Dokumente, Zusammenfassung & Abschliessen.
 */

export type WizardStep = "allgemein" | "lernerfolg" | "mitarbeiter" | "kosten" | "dokumente" | "summary";
const stepsOf = (d: WbDraft): { id: WizardStep; label: string }[] => [
  { id: "allgemein", label: "Allgemein" },
  ...(d.intern && d.lernerfolg ? [{ id: "lernerfolg" as const, label: "Lernerfolgskontrolle" }] : []),
  { id: "mitarbeiter", label: "Mitarbeiter / Teilnehmer" },
  { id: "kosten", label: "Ausbildungskosten" },
  { id: "dokumente", label: "Dokumente" },
  { id: "summary", label: "Zusammenfassung & Abschliessen" },
];
const UPLOAD = { source: "hrm.weiterbildung" as const, entityType: null, entityId: null, slot: "dokument", knownMetadata: {} };

export function WbWizard({
  initial,
  step: startStep,
  onClose,
  onSaved,
}: {
  initial: WbDraft;
  step: WizardStep;
  onClose: () => void;
  onSaved: (c: Angebot, entwurf: boolean) => void;
}) {
  const [draft, setDraft] = useState<WbDraft>(initial);
  const [step, setStep] = useState<WizardStep>(startStep);
  const mainRef = useRef<HTMLDivElement>(null);
  // Every step starts at the top.
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [step]);
  const [tried, setTried] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const patch = (fields: Partial<WbDraft>) => setDraft((d) => ({ ...d, ...fields }));
  const STEPS = stepsOf(draft);
  const index = Math.max(0, STEPS.findIndex((s) => s.id === step));
  const missing = missingOf(draft);
  const lkMissing = draft.intern && draft.lernerfolg ? missingLk(draft) : [];
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const editing = Boolean(initial.id);

  const lkAt = STEPS.findIndex((s) => s.id === "lernerfolg");
  const goto = (target: WizardStep) => {
    const to = STEPS.findIndex((s) => s.id === target);
    // Step 1 (and the Lernerfolgskontrolle) have to be complete before anything after them.
    if (to > 0 && missing.length) {
      setTried(true);
      setStep("allgemein");
      return;
    }
    if (lkAt >= 0 && to > lkAt && lkMissing.length) {
      setTried(true);
      setStep("lernerfolg");
      return;
    }
    setStep(target);
  };
  const finish = (entwurf: boolean) => {
    if (!entwurf && missing.length) {
      setTried(true);
      setStep("allgemein");
      return;
    }
    if (!entwurf && lkMissing.length) {
      setTried(true);
      setStep("lernerfolg");
      return;
    }
    onSaved(saveDraft(draft, entwurf), entwurf);
  };
  const leave = () => (dirty ? setLeaving(true) : onClose());

  return (
    <div className="umw-modal pa-modal wbw-modal" role="dialog" aria-label={editing ? "Weiterbildung bearbeiten" : "Weiterbildung anlegen"}>
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={leave} />
      <div className="umw-body pa-body wbw-body">
        <header className="review-titlebar">
          <span className="review-titlebar-label">{editing ? "Weiterbildung bearbeiten" : "Weiterbildung anlegen"}</span>
          <button type="button" className="review-titlebar-close" aria-label="Schließen" onClick={leave}>
            <Icon src={a.iconCloseDark} size={12} />
          </button>
        </header>

        <nav className="pa-steps" aria-label="Schritte">
          {STEPS.map((entry, i) => {
            const current = entry.id === step;
            const done = index > i;
            return (
              <button type="button" className={current ? "pa-step active" : done ? "pa-step done" : "pa-step"} key={entry.id} onClick={() => goto(entry.id)}>
                <span className="pa-step-num">{done ? <img src={a.snackConfirm} alt="" width={34} height={34} /> : i + 1}</span>
                <span>{entry.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="pa-main wbw-main" ref={mainRef}>
          {step === "allgemein" ? <StepAllgemein draft={draft} patch={patch} errors={tried ? missing : []} /> : null}
          {step === "lernerfolg" ? <LernerfolgStep lk={draft.lk} onChange={(lk) => patch({ lk })} DateRow={DateRow} errors={tried ? lkMissing : []} /> : null}
          {step === "mitarbeiter" ? <StepMitarbeiter draft={draft} patch={patch} /> : null}
          {step === "kosten" ? <KostenStep kosten={draft.kosten} people={draft.teilnehmer} onChange={(kosten) => patch({ kosten })} /> : null}
          {step === "dokumente" ? <StepDokumente draft={draft} patch={patch} /> : null}
          {step === "summary" ? <StepSummary draft={draft} onEdit={setStep} /> : null}
        </div>

        <footer className="pa-foot">
          <button type="button" className="btn-secondary" onClick={() => finish(true)}>
            Als Entwurf speichern
          </button>
          <span className="pa-foot-right">
            {index > 0 ? (
              <button type="button" className="btn-secondary" onClick={() => setStep(STEPS[index - 1].id)}>
                Zurück
              </button>
            ) : null}
            <button type="button" className="btn-primary" onClick={() => (step === "summary" ? finish(false) : goto(STEPS[index + 1].id))}>
              {step === "summary" ? "Speichern" : "Weiter"}
            </button>
          </span>
        </footer>
      </div>
      {leaving ? <LeaveConfirm onStay={() => setLeaving(false)} onLeave={onClose} onDraft={() => finish(true)} /> : null}
    </div>
  );
}

/* ---------- 1 Allgemein ---------- */

function Toggle({ label, text, on, onChange }: { label: string; text: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="wbw-toggle box">
      <span>
        <strong>{label}</strong>
        <small>{text}</small>
      </span>
      <button type="button" role="switch" aria-checked={on} aria-label={label} className={on ? "sw-switch on" : "sw-switch"} onClick={() => onChange(!on)}>
        <span className="sw-switch-knob" />
      </button>
    </div>
  );
}

/** Datum T / M / J with the calendar picker (as in the Kalender Weiterbildung overlay); value = ISO or "". */
function DateRow({ prefix, value, onChange }: { prefix: string; value: string; onChange: (iso: string) => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const [y0, m0, d0] = value ? value.split("-") : ["", "", ""];
  const [parts, setParts] = useState({ d: d0, m: m0, y: y0 });
  const put = (next: { d: string; m: string; y: string }) => {
    setParts(next);
    const ok = /^\d{1,2}$/.test(next.d) && /^\d{1,2}$/.test(next.m) && /^\d{4}$/.test(next.y);
    const iso = ok ? `${next.y}-${next.m.padStart(2, "0")}-${next.d.padStart(2, "0")}` : "";
    onChange(iso && !Number.isNaN(new Date(iso).getTime()) ? iso : "");
  };
  return (
    <div className="wbc-date wbw-date">
      <small>{prefix}</small>
      <input aria-label={`${prefix}: Tag`} inputMode="numeric" maxLength={2} placeholder="TT" value={parts.d} onChange={(e) => put({ ...parts, d: e.target.value.replace(/\D/g, "") })} />
      <input aria-label={`${prefix}: Monat`} inputMode="numeric" maxLength={2} placeholder="MM" value={parts.m} onChange={(e) => put({ ...parts, m: e.target.value.replace(/\D/g, "") })} />
      <input aria-label={`${prefix}: Jahr`} className="year" inputMode="numeric" maxLength={4} placeholder="JJJJ" value={parts.y} onChange={(e) => put({ ...parts, y: e.target.value.replace(/\D/g, "") })} />
      <button type="button" className="wbc-cal" aria-label={`${prefix}: Datum wählen`} onClick={() => picker.current?.showPicker?.()}>
        <Icon src={a.calendar} size={18} />
      </button>
      <input
        ref={picker}
        type="date"
        className="wbc-picker"
        tabIndex={-1}
        aria-hidden
        value={value}
        onChange={(e) => {
          const v = e.target.value;
          if (v) put({ y: v.slice(0, 4), m: v.slice(5, 7), d: v.slice(8, 10) });
        }}
      />
    </div>
  );
}

const Err = ({ show, children }: { show: boolean; children: ReactNode }) => (show ? <small className="wbw-err">{children}</small> : null);

function StepAllgemein({ draft, patch, errors }: { draft: WbDraft; patch: (f: Partial<WbDraft>) => void; errors: string[] }) {
  const has = (key: string) => errors.some((e) => e.startsWith(key));
  const webinar = draft.format === "Webinar";
  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(draft.ort)}`;
  return (
    <div className="wbw-form">
      <h3>Allgemein</h3>
      <Field label="Titel" required>
        <Text value={draft.titel} onChange={(titel) => patch({ titel })} placeholder="z.B. DSGVO Grundlagen" />
      </Field>
      <Err show={has("Titel")}>Bitte einen Titel eingeben.</Err>
      <Field label="Anbieter" required={!draft.intern}>
        <Text value={draft.intern ? "Winter (intern)" : draft.anbieter} onChange={(anbieter) => patch({ anbieter })} placeholder="z.B. Wifi, BFI, Winter..." />
      </Field>
      <Err show={has("Anbieter")}>Bitte den Anbieter eingeben.</Err>
      <Field label="Website">
        <Text value={draft.website} onChange={(website) => patch({ website })} placeholder="https:// ..." />
      </Field>
      <div className="block">
        <span className="field-label">Dokumente zur Weiterbildung (Broschüren, Infoblätter)</span>
        <DmsUpload context={UPLOAD} className="wb-drop wbw-drop" note={false} defer onFiles={(files) => patch({ dateien: [...draft.dateien, ...files.map((f) => f.name)] })}>
          <img src={a.upload} alt="" width={36} height={36} />
          <span>Dateien hier hinziehen</span>
          <small>oder</small>
          <span className="btn-secondary wb-drop-btn">Datei auswählen</span>
        </DmsUpload>
        <FileChips names={draft.dateien} onRemove={(name) => patch({ dateien: draft.dateien.filter((n) => n !== name) })} />
      </div>
      <Field label="Beschreibung">
        <textarea className="text-field wbw-textarea" value={draft.beschreibung} placeholder="Kurze Beschreibung..." onChange={(e) => patch({ beschreibung: e.target.value })} />
      </Field>

      <i className="wbw-line" />
      <h3>Spezifikation</h3>
      <Field label="Art" required>
        <Select value={draft.intern ? "Intern" : "Extern"} options={["Extern", "Intern"]} onChange={(v) => patch({ intern: v === "Intern" })} />
      </Field>
      <Field label="Format" required>
        <Select value={draft.format} options={["Webinar", "Präsenz"]} placeholder="Format wählen" onChange={(v) => patch({ format: v as WbDraft["format"] })} />
      </Field>
      <Err show={has("Format")}>Bitte das Format wählen.</Err>
      {draft.intern ? <Toggle label="Lernerfolgskontrolle" text="Es gibt eine Lernerfolgskontrolle." on={draft.lernerfolg} onChange={(lernerfolg) => patch({ lernerfolg })} /> : null}
      <Toggle label="IDD Stunden" text="Ist diese Weiterbildung IDD-stundentauglich?" on={draft.idd} onChange={(idd) => patch({ idd, ...(idd ? {} : { qualifiziert: false }) })} />
      {draft.idd ? (
        <>
          <div className="wbw-hours">
            <Field label="IDD Modul 1 (Stunden)">
              <input className="text-field" inputMode="decimal" value={draft.soll1 || ""} placeholder="0" onChange={(e) => patch({ soll1: Number(e.target.value.replace(",", ".")) || 0 })} />
            </Field>
            <Field label="IDD Modul 2 (Stunden)">
              <input className="text-field" inputMode="decimal" value={draft.soll2 || ""} placeholder="0" onChange={(e) => patch({ soll2: Number(e.target.value.replace(",", ".")) || 0 })} />
            </Field>
          </div>
          <Toggle label="Qualifizierter Anbieter" text="Nur relevant für Führungskräfte." on={draft.qualifiziert} onChange={(qualifiziert) => patch({ qualifiziert })} />
        </>
      ) : null}
      <Toggle label="Arbeitszeit" text="Wird gewertet als Arbeitszeit." on={draft.arbeitszeit} onChange={(arbeitszeit) => patch({ arbeitszeit })} />

      <i className="wbw-line" />
      <h3>Datum & Location</h3>
      <div className="block">
        <span className="field-label">
          Datum<span className="field-required"> *</span>
        </span>
        <DateRow prefix="Von" value={draft.von} onChange={(von) => patch({ von })} />
        <DateRow prefix="Bis" value={draft.bis} onChange={(bis) => patch({ bis })} />
        <Err show={has("Datum")}>{errors.find((e) => e.startsWith("Datum"))?.replace(/^Datum \((.*)\)$/, "$1").replace(/^Datum$/, "Bitte Von und Bis eingeben.")}</Err>
        <small className="wbw-hint">Geht eine Bildung über den Jahreswechsel, wird im Folgejahr eine 2. Weiterbildung angelegt, damit beide Jahre richtig abgerechnet werden.</small>
      </div>
      {webinar ? null : (
        <div className="block">
          <span className="field-label wbw-ort-head">
            <span>
              Ort<span className="field-required"> *</span>
            </span>
            <span className="wbc-toggle">
              Online
              <button type="button" role="switch" aria-checked={draft.online} aria-label="Online" className={draft.online ? "sw-switch on" : "sw-switch"} onClick={() => patch({ online: !draft.online })}>
                <span className="sw-switch-knob" />
              </button>
            </span>
          </span>
          {draft.online ? null : (
            <>
              <Text value={draft.ort} onChange={(ort) => patch({ ort })} placeholder="Straße, PLZ Ort" />
              {draft.ort.trim() ? (
                <a className="wbw-maps" href={maps} target="_blank" rel="noreferrer">
                  Google Maps öffnen
                </a>
              ) : null}
            </>
          )}
          <Err show={has("Ort")}>Bitte den Ort eingeben.</Err>
        </div>
      )}
    </div>
  );
}

function FileChips({ names, onRemove }: { names: string[]; onRemove: (name: string) => void }) {
  if (!names.length) return null;
  return (
    <div className="wbw-chips">
      {names.map((name) => (
        <span key={name} className="wbw-chip">
          <img src={a.kmPdf} alt="" width={14} height={16} />
          {name}
          <button type="button" aria-label={`${name} entfernen`} onClick={() => onRemove(name)}>
            <img src={a.iconCloseDark} alt="" width={10} height={10} />
          </button>
        </span>
      ))}
    </div>
  );
}

/* ---------- 2 Mitarbeiter / Teilnehmer ---------- */

/**
 * Eingeladen = may see and book it (Wissen, Kalender). Teilnehmer = booked for them (Mein Bereich, Kalender
 * notifications); ticking Teilnehmer also ticks Eingeladen (Figma notes).
 */
function StepMitarbeiter({ draft, patch }: { draft: WbDraft; patch: (f: Partial<WbDraft>) => void }) {
  const [abt, setAbt] = useState("");
  const [q, setQ] = useState("");
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const people = employees();
  const groups = useMemo(
    () =>
      [...abteilungNamen(), "Ohne Abteilung"]
        .filter((name) => !abt || name === abt)
        .map((name) => ({
          name,
          people: people.filter((m) => (m.abteilung && abteilungNamen().includes(m.abteilung) ? m.abteilung : "Ohne Abteilung") === name).filter((m) => !q || `${m.name} ${m.role}`.toLocaleLowerCase("de-AT").includes(q.toLocaleLowerCase("de-AT"))),
        }))
        .filter((g) => g.people.length),
    [abt, q, people],
  );
  const inv = new Set(draft.eingeladen);
  const tln = new Set(draft.teilnehmer);
  const set = (names: string[], kind: "eingeladen" | "teilnehmer", on: boolean) => {
    const e = new Set(inv);
    const t = new Set(tln);
    names.forEach((n) => {
      if (kind === "teilnehmer") {
        if (on) {
          t.add(n);
          e.add(n);
        } else t.delete(n);
      } else if (on) e.add(n);
      else {
        e.delete(n);
        t.delete(n);
      }
    });
    patch({ eingeladen: [...e], teilnehmer: [...t] });
  };
  const Box = ({ names, kind }: { names: string[]; kind: "eingeladen" | "teilnehmer" }) => {
    const pool = kind === "eingeladen" ? inv : tln;
    const all = names.length > 0 && names.every((n) => pool.has(n));
    const some = names.some((n) => pool.has(n));
    return (
      <button type="button" role="checkbox" aria-checked={all ? true : some ? "mixed" : false} className={`wbw-check${all ? " on" : some ? " some" : ""}`} aria-label={kind === "eingeladen" ? "Eingeladen" : "Teilnehmer"} onClick={() => set(names, kind, !all)}>
        {all ? <img src={a.tick} alt="" width={14} height={14} /> : some ? <i /> : null}
      </button>
    );
  };
  return (
    <div className="wbw-people">
      <div className="wbw-people-tools">
        <span className="sw-select wbw-abt">
          <select className="text-field" value={abt} onChange={(e) => setAbt(e.target.value)} aria-label="Abteilung">
            <option value="">Alle Mitarbeiter & Abteilungen</option>
            {abteilungNamen().map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          <Icon src={a.selectCaret} size={16} />
        </span>
        <span className="wbw-counts">
          {inv.size} eingeladen · {tln.size} Teilnehmer
        </span>
        {/* Figma: always there, right of the toolbar. */}
        <button
          type="button"
          className="mb-ant-reset wbw-reset"
          disabled={!abt && !q}
          onClick={() => {
            setAbt("");
            setQ("");
          }}
        >
          <img src={a.antRefresh} alt="" width={16} height={16} />
          Alle Filter zurücksetzen
        </button>
      </div>
      <div className="hz-table wbw-table">
        <StickyScroll>
          <div className="hn-status-table dms-table" role="table" aria-label="Mitarbeiter / Teilnehmer" style={{ ["--st-cols" as string]: "minmax(300px, 308fr) minmax(150px, 168fr) minmax(150px, 168fr)" }}>
            <div className="hn-st-head" role="row">
              <div className="hn-st-th" role="columnheader">
                <span className="hn-st-label">Mitarbeiter / Abteilung</span>
                <input className="col-input" aria-label="Mitarbeiter suchen" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              <div className="hn-st-th wbw-th-center" role="columnheader">
                <span className="hn-st-label">Eingeladen</span>
                <Box names={groups.flatMap((g) => g.people.map((m) => m.name))} kind="eingeladen" />
              </div>
              <div className="hn-st-th wbw-th-center" role="columnheader">
                <span className="hn-st-label">Teilnehmer</span>
                <Box names={groups.flatMap((g) => g.people.map((m) => m.name))} kind="teilnehmer" />
              </div>
            </div>
            {groups.map((g) => {
              const open = !closed.has(g.name);
              const names = g.people.map((m) => m.name);
              return (
                <div key={g.name} className="wbw-group" role="rowgroup">
                  <div className="hn-st-row wbw-group-row" role="row">
                    <div>
                      <button
                        type="button"
                        className="wbw-group-toggle"
                        aria-expanded={open}
                        onClick={() =>
                          setClosed((prev) => {
                            const next = new Set(prev);
                            if (next.has(g.name)) next.delete(g.name);
                            else next.add(g.name);
                            return next;
                          })
                        }
                      >
                        <Icon src={a.chevronDown} size={14} className={open ? "" : "wbw-closed"} />
                        {g.name}
                        <small>({g.people.length})</small>
                      </button>
                    </div>
                    <div className="wbw-cell-center">
                      <Box names={names} kind="eingeladen" />
                    </div>
                    <div className="wbw-cell-center">
                      <Box names={names} kind="teilnehmer" />
                    </div>
                  </div>
                  {open
                    ? g.people.map((m) => (
                        <div key={m.name} className="hn-st-row wi-prow" role="row">
                          <div>
                            <span className="hrm-person">
                              {m.photo ? <img src={m.photo} alt="" /> : <span className="hrm-person-blank" />}
                              <span>
                                <strong>{m.name}</strong>
                                <small>{m.role}</small>
                              </span>
                            </span>
                          </div>
                          <div className="wbw-cell-center">
                            <Box names={[m.name]} kind="eingeladen" />
                          </div>
                          <div className="wbw-cell-center">
                            <Box names={[m.name]} kind="teilnehmer" />
                          </div>
                        </div>
                      ))
                    : null}
                </div>
              );
            })}
            {!groups.length ? <p className="dms-empty">Keine Mitarbeiter gefunden.</p> : null}
          </div>
        </StickyScroll>
      </div>
      <aside className="wbw-legend">
        <p>
          <strong>Eingeladen:</strong> sieht die Weiterbildung im Wissen und in der Auswahl beim Eintragen im Kalender.
        </p>
        <p>
          <strong>Teilnehmer:</strong> bekommt die Weiterbildung automatisch in Mein Bereich eingetragen und im Kalender unter Benachrichtigungen – Weiterbildung (ist damit auch eingeladen).
        </p>
      </aside>
    </div>
  );
}

/* ---------- 3 Dokumente ---------- */

function draftFolders(d: WbDraft): WbFolder {
  const mk = (path: string[], children: WbFolder[] = [], files: WbDoc[] = []): WbFolder => ({ key: path.join("/"), name: path[path.length - 1], path, children, files });
  const now = new Date().toISOString();
  const people = d.teilnehmer.map((name) => {
    const base = [DOCS_ROOT, "Mitarbeiter", name];
    return mk(base, d.idd ? [mk([...base, "Zertifikate"])] : []);
  });
  const info = [DOCS_ROOT, "Dokumente zur Bildung", "Informationen"];
  return mk([DOCS_ROOT], [
    mk([DOCS_ROOT, "Mitarbeiter"], people),
    mk([DOCS_ROOT, "Dokumente zur Bildung"], [
      ...(d.kosten.rueckerstattung ? [mk([DOCS_ROOT, "Dokumente zur Bildung", "Rückerstattung"])] : []),
      mk(info, [], d.dateien.map((name, i) => ({ id: `draft-${i}`, folder: info, name, at: now, by: "" }))),
    ]),
  ]);
}

function StepDokumente({ draft, patch }: { draft: WbDraft; patch: (f: Partial<WbDraft>) => void }) {
  const root = draftFolders(draft);
  const info = root.children[1].children[root.children[1].children.length - 1];
  const [selected, setSelected] = useState(info.key);
  const find = (f: WbFolder): WbFolder | null => (f.key === selected ? f : f.children.map(find).find(Boolean) ?? null);
  const folder = find(root) ?? info;
  return (
    <div className="wbw-docs">
      <section>
        <h4>Folder</h4>
        <div className="dms-panel dms-tree wbw-tree">
          <WbFolderTree root={root} selected={folder.key} onSelect={(f) => setSelected(f.key)} />
        </div>
        <small className="wbw-hint">
          {draft.idd ? "Mit IDD Stunden bekommt jeder Teilnehmer einen Ordner „Zertifikate“. " : ""}
          {draft.kosten.rueckerstattung ? "Mit Rückerstattungsvereinbarung gibt es den Ordner „Rückerstattung“. " : ""}Die Ordner der Teilnehmer entstehen mit dem Speichern.
        </small>
      </section>
      <section>
        <h4>Dateien</h4>
        <WbDocTable folder={folder} onPick={() => undefined} picked={null} />
        {folder.key === info.key ? (
          <>
            <DmsUpload context={UPLOAD} className="wb-drop wbw-drop" note={false} defer onFiles={(files) => patch({ dateien: [...draft.dateien, ...files.map((f) => f.name)] })}>
              <img src={a.upload} alt="" width={36} height={36} />
              <span>Dateien hier hinziehen</span>
              <small>oder</small>
              <span className="btn-secondary wb-drop-btn">Datei auswählen</span>
            </DmsUpload>
            <FileChips names={draft.dateien} onRemove={(name) => patch({ dateien: draft.dateien.filter((n) => n !== name) })} />
          </>
        ) : (
          <small className="wbw-hint">{folder.name === "Rückerstattung" ? "Die Rückerstattungsvereinbarung kommt nach dem Speichern hier hinein." : "Zertifikate laden die Teilnehmer beim Einreichen hoch."}</small>
        )}
      </section>
    </div>
  );
}

/* ---------- 4 Zusammenfassung & Abschliessen ---------- */

function StepSummary({ draft, onEdit }: { draft: WbDraft; onEdit: (s: WizardStep) => void }) {
  const dmy = (iso: string) => (iso ? iso.split("-").reverse().join(".") : "-");
  const datum = draft.von === draft.bis ? dmy(draft.von) : `${dmy(draft.von)} - ${dmy(draft.bis)}`;
  const rows: [string, string][] = [
    ["Titel", draft.titel || "-"],
    ["Art", `${draft.intern ? "Intern" : "Extern"} — ${draft.format || "-"}`],
    ["Arbeitszeit", `Gilt als Arbeitszeit: ${draft.arbeitszeit ? "Ja" : "Nein"}`],
    ["Anbieter", draft.intern ? "Winter (intern)" : draft.anbieter || "-"],
    ["Website", draft.website || "-"],
    ["IDD Stunden", draft.idd ? `Modul 1: ${draft.soll1} h · Modul 2: ${draft.soll2} h` : "Keine"],
    ...(draft.idd ? ([["Qual. Anbieter", draft.qualifiziert ? "Ja" : "Nein"]] as [string, string][]) : []),
    // The brochure of an existing Weiterbildung is listed too (as in Bildungsdetails → Allgemein).
    ["Anhänge", [...(draft.id && angebotOf(draft.id)?.file ? [`${angebotOf(draft.id)!.file}.pdf`] : []), ...draft.dateien].join(", ") || "-"],
  ];
  const card = (title: string, icon: string, target: WizardStep, body: ReactNode) => (
    <div className="wbc-card wissen wbw-sum-card">
      <header>
        <Icon src={icon} size={18} />
        {title}
        <button type="button" className="wbw-sum-edit" aria-label={`${title} bearbeiten`} onClick={() => onEdit(target)}>
          <Icon src={a.menuEdit} size={16} />
        </button>
      </header>
      {body}
    </div>
  );
  return (
    <div className="wbw-summary">
      {card(
        "Allgemein",
        a.mbEducation,
        "allgemein",
        <>
          <small className="wbc-cap">Allgemeine Infos</small>
          <dl>
            {rows.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {draft.beschreibung ? (
            <div className="wbc-desc">
              <small>Beschreibung</small>
              <p>{draft.beschreibung}</p>
            </div>
          ) : null}
          <i className="wbc-line" />
          <small className="wbc-cap">Location</small>
          <dl>
            <div>
              <dt>Datum</dt>
              <dd>{datum}</dd>
            </div>
            <div>
              <dt>Adresse</dt>
              <dd>{draft.format === "Webinar" || draft.online ? "Online" : draft.ort || "-"}</dd>
            </div>
          </dl>
        </>,
      )}
      <KostenCard
        kosten={draft.kosten}
        people={draft.teilnehmer}
        action={
          <button type="button" className="wbw-sum-edit" aria-label="Ausbildungskosten bearbeiten" onClick={() => onEdit("kosten")}>
            <Icon src={a.menuEdit} size={16} />
          </button>
        }
      />
      {draft.intern && draft.lernerfolg
        ? card(
            "Lernerfolgskontrolle",
            a.wbFragen,
            "lernerfolg",
            <dl>
              <div>
                <dt>Freischaltung</dt>
                <dd>
                  {dmy(draft.lk.ab)}
                  {draft.lk.uhrzeit ? `, ${draft.lk.uhrzeit} Uhr` : ""}
                </dd>
              </div>
              <div>
                <dt>Fragen</dt>
                <dd>{draft.lk.fragen.filter((f) => f.frage.trim()).length}</dd>
              </div>
            </dl>,
          )
        : null}
      <small className="wbw-hint wbw-sum-hint">
        {draft.eingeladen.length} eingeladen · {draft.teilnehmer.length} Teilnehmer. Mit Speichern bekommen die Teilnehmer die Weiterbildung in Mein Bereich und im Kalender (Benachrichtigungen – Weiterbildung).
      </small>
    </div>
  );
}
