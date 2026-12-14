import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import * as a from "../assets/index";
import { DmsTable, RowMenu, type DmsColumn } from "../dms/ui";
import { ConfirmModal } from "../honorar/ui";
import { Field, Select, Text } from "../person/forms";
import { ContextMenu, Icon, Snackbar } from "../ui";
import {
  saveWino1Blocks,
  useWino1BlocksVersion,
  wino1BlocksOf,
  type W1ArbeitszeitRow,
  type W1Blocks,
  type W1BlocksInput,
  type W1Ueberstunden,
  type W1PersonalnummerRow,
  type W1System,
  type W1TableKey,
  type W1ZeitkontoRow,
} from "./wino1Legacy";

/**
 * Beschäftigungsdaten (from Wino 1), the blocks of the former software in the new look: data cards
 * (notched card shape) for Allgemeine Daten (Bankverbindung is in Stammdaten) (⋮ Editieren turns the values into fields right in the card:
 * Abbrechen / Speichern), and Überstundenpauschale (new), then tables (Adressen, Kontaktdaten and Bankverbindung are in Stammdaten; Fahrzeuge, Token & Schlüssel are gone) ("+ … hinzufügen"
 * adds a row, row ⋮ Editieren edits it in place, Löschen asks first). Every change gives a snackbar with Rückgängig.
 * Allgemeine Daten also holds Datum Eintritt / Austritt and a Kommentar (formerly Ereignisse; the Art is in the Organigramm).
 * Then the blocks of the second Wino 1 screen (Urlaub und Zeitkontostand, Arbeitszeitmodelle,
 * Personalnummer; Vorgesetzter and Berechtigungen are gone, the Organigramm covers them) and, outlined in violet, what HR needs from Wino 1 but it does not
 * hold yet (MISSING, to be clarified with Philip Winter).
 */

type Snack = { message: string; undo?: () => void };

/** Anchor of a block ("Token und Schlüssel" → ma-area-w1b-token-und-schluessel): the side nav scrolls to it. */
export const w1bAnchor = (title: string) =>
  `w1b-${title.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-")}`;

/** The blocks in page order: the sub items of Beschäftigungsdaten in the Profil side nav. */
export const W1_BLOCKS: { title: string; icon: string }[] = [
  { title: "Allgemeine Daten", icon: a.suitcaseWork },
  { title: "Überstundenpauschale", icon: a.mmClock },
  { title: "Urlaub und Zeitkontostand", icon: a.calendar },
  { title: "Arbeitszeitmodelle", icon: a.w1TimeRecord },
  { title: "Personalnummer", icon: a.w1Creator },
];

function Card({ title, icon, actions, children, wide }: { title: string; icon: string; actions?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <article id={`ma-area-${w1bAnchor(title)}`} className={`pp-card w1b-card${wide ? " wide" : ""}`}>
      <span className="pp-card-shape" aria-hidden="true" />
      <header className="pp-card-head">
        <span className="pp-card-title">
          <Icon src={icon} size={22} />
          {title}
        </span>
        <span className="pp-card-actions">{actions}</span>
      </header>
      <div className="w1b-body">{children}</div>
    </article>
  );
}

function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="w1b-switch">
      <span>{label}</span>
      <button type="button" role="switch" aria-checked={on} aria-label={label} className={on ? "sw-switch on" : "sw-switch"} onClick={() => onChange(!on)}>
        <span className="sw-switch-knob" />
      </button>
    </div>
  );
}

const show = (v: string) => (v.trim() ? v : "-");
const yesNo = (v: boolean) => (v ? "Ja" : "Nein");

// ---------------------------------------------------------------- Allgemeine Daten (one record)

type TextKey<T> = { [K in keyof T]: T[K] extends string ? K : never }[keyof T];

/**
 * Allgemeine Daten (first block): the Versicherungsnummern of the former Wino 1 Systemdaten. Kostenstelle, Kostenträger
 * and Homeoffice moved to Stammdaten → Systemdaten; the other Wino 1 Systemdaten fields are no longer used.
 */
const ALLGEMEIN_FIELDS: { key: TextKey<W1System>; label: string; wide?: boolean; full?: boolean }[] = [
  { key: "versicherungsnummer", label: "Versicherungsnummer" },
  { key: "versicherungsnummerLang", label: "Versicherungsnummer (vollständig)" },
  // From the former Ereignisse (the Art, i.e. the Abteilung, is in the Organigramm now). Austritt = Offboarding.
  { key: "eintritt", label: "Datum Eintritt" },
  { key: "austritt", label: "Datum Austritt" },
  { key: "eintrittKommentar", label: "Kommentar", full: true },
];

/** What HR needs from Wino 1 (Beschäftigungsdaten list) that the former software does not hold, or only in part. */
/** `comment`: Dave's decision per block (shown as a comment in the card). */
const MISSING: { title: string; text: string; comment?: string[] }[] = [
  { title: "Daten aus Dienstvertrag", text: "Nur Eintritt (Ereignisse) und Abteilung / Stelle (Berechtigungen). Es fehlen Position, Befristung, Probezeit, KV-Einstufung, Entgelt.", comment: ["Kommt später in Kooperationsvereinbarungen"] },
  { title: "Daten sonstige Vereinbarungen", text: "Kein Bereich für weitere Vereinbarungen zum Dienstverhältnis.", comment: ["Kommt später in Kooperationsvereinbarungen"] },
  { title: "Überträge in andere Perioden", text: "Nur die Summe „Urlaub Tage aus Vorjahr“ und das Zeitguthaben pro Jahr, keine einzelnen Übertrags-Buchungen.", comment: ["Mit Julia reden"] },
  { title: "Überträge wegen Änderungen in der Lage der Arbeitszeit", text: "Wird nirgends erfasst.", comment: ["Wird gelöscht"] },
  { title: "Home Office %", text: "In den Systemdaten gibt es nur den Schalter Homeoffice Ja / Nein, keinen Prozentsatz.", comment: ["Kommt später in Kooperationsvereinbarungen"] },
  { title: "Sonderurlaube (Heirat, Jubiläum …)", text: "Nur als Freitext in der Bemerkung von Urlaub und Zeitkontostand, kein eigenes Feld.", comment: ["Zeile hinzufügen: gültig ab / bis (gemacht)"] },
  { title: "Stichtag Urlaub 6 Wochen", text: "Wird nirgends erfasst.", comment: ["Mit Julia reden"] },
  {
    title: "Dokumentation Abwesenheiten",
    text: "Papamonat, Karenz, Präsenzdienst, unbezahlter Urlaub … mit Auswirkung auf den Urlaubsanspruch. Ereignisse hätten Art / von / bis, enthalten aber nur Eintritt und Außendienst.",
    comment: ["Mit Julia besprechen"],
  },
  { title: "Abrechnung bei Beendigung", text: "Wird in Wino 1 nicht erfasst (nur in Wino 2: Kooperation → Dienstverhältnis auflösen).", comment: ["Kommt später in Kooperationsvereinbarungen"] },
];

const UEBERSTUNDEN_FIELDS: { key: keyof W1Ueberstunden; label: string; full?: boolean }[] = [
  { key: "gueltigAb", label: "Gültig ab" },
  { key: "gueltigBis", label: "Gültig bis" },
  { key: "kommentar", label: "Kommentar", full: true },
];

function RecordCard<T extends Record<string, string | boolean>>({
  title,
  icon,
  value,
  fields,
  flags = [],
  onSave,
}: {
  title: string;
  icon: string;
  value: T;
  fields: { key: keyof T; label: string; wide?: boolean; full?: boolean }[];
  flags?: { key: keyof T; label: string }[];
  onSave: (next: T) => void;
}) {
  const [draft, setDraft] = useState<T | null>(null);
  const set = (key: keyof T, v: string | boolean) => setDraft((d) => (d ? { ...d, [key]: v } : d));
  return (
    <Card
      title={title}
      icon={icon}
      wide
      actions={draft ? null : <ContextMenu items={[{ label: "Editieren", icon: a.menuEdit, onSelect: () => setDraft({ ...value }) }]} />}
    >
      {draft ? (
        <form
          className="w1b-form"
          onSubmit={(event) => {
            event.preventDefault();
            onSave(draft);
            setDraft(null);
          }}
        >
          <div className="w1b-grid">
            {fields.map((f) => (
              <div key={String(f.key)} className={f.full ? "span3" : f.wide ? "span2" : undefined}>
                <Field label={f.label}>
                  <Text value={String(draft[f.key] ?? "")} onChange={(v) => set(f.key, v)} />
                </Field>
              </div>
            ))}
          </div>
          {flags.length ? (
            <div className="w1b-grid flags">
              {flags.map((f) => (
                <Switch key={String(f.key)} label={f.label} on={Boolean(draft[f.key])} onChange={(v) => set(f.key, v)} />
              ))}
            </div>
          ) : null}
          <footer className="w1b-foot">
            <button type="button" className="btn-secondary" onClick={() => setDraft(null)}>
              Abbrechen
            </button>
            <button type="submit" className="btn-primary">
              Speichern
            </button>
          </footer>
        </form>
      ) : (
        <>
          <dl className="w1b-grid view">
            {fields.map((f) => (
              <div key={String(f.key)} className={f.full ? "span3" : f.wide ? "span2" : undefined}>
                <dt>{f.label}</dt>
                <dd>{show(String(value[f.key] ?? ""))}</dd>
              </div>
            ))}
          </dl>
          {flags.length ? (
            <dl className="w1b-grid view flags">
              {flags.map((f) => (
                <div key={String(f.key)} className={value[f.key] ? "on" : "off"}>
                  <dt>{f.label}</dt>
                  <dd>
                    {value[f.key] ? <img src={a.tick} alt="" width={14} height={14} /> : null}
                    {yesNo(Boolean(value[f.key]))}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------- tables

type Col<R> = {
  key: keyof R & string;
  label: string;
  width: string;
  kind?: "text" | "bool" | "date" | "select";
  options?: string[];
};

function TableCard<R extends { id: string }>({
  title,
  icon,
  noun,
  rows,
  cols,
  blank,
  describe,
  onChange,
  toast,
}: {
  title: string;
  icon: string;
  /** "Fahrzeug": "+ Fahrzeug hinzufügen", "Fahrzeug wirklich löschen?" */
  noun: string;
  rows: R[];
  cols: Col<R>[];
  blank: () => R;
  describe: (row: R) => string;
  onChange: (rows: R[]) => void;
  toast: (snack: Snack) => void;
}) {
  // The row being edited (a copy) and whether it is new; only one row at a time.
  const [edit, setEdit] = useState<{ row: R; isNew: boolean } | null>(null);
  const [remove, setRemove] = useState<R | null>(null);
  const shown = edit?.isNew ? [...rows, edit.row] : rows;
  const set = (key: keyof R, v: string | boolean) => setEdit((e) => (e ? { ...e, row: { ...e.row, [key]: v } } : e));
  const filled = edit ? cols.some((c) => c.kind !== "bool" && String(edit.row[c.key] ?? "").trim()) : false;
  const save = () => {
    if (!edit || !filled) return;
    const before = rows;
    onChange(edit.isNew ? [...rows, edit.row] : rows.map((r) => (r.id === edit.row.id ? edit.row : r)));
    toast({ message: edit.isNew ? `${noun} hinzugefügt.` : "Änderungen gespeichert.", undo: () => onChange(before) });
    setEdit(null);
  };

  const columns: DmsColumn<R>[] = cols.map((c) => ({
    key: c.key,
    label: c.label,
    width: c.width,
    text: (row) => (c.kind === "bool" ? yesNo(Boolean(row[c.key])) : String(row[c.key] ?? "")),
    render: (row) => {
      const editing = edit?.row.id === row.id;
      const v = editing ? edit!.row[c.key] : row[c.key];
      if (editing) {
        if (c.kind === "bool")
          return (
            <button type="button" role="switch" aria-checked={Boolean(v)} aria-label={c.label} className={v ? "sw-switch on" : "sw-switch"} onClick={() => set(c.key, !v)}>
              <span className="sw-switch-knob" />
            </button>
          );
        if (c.kind === "select") return <Select value={String(v ?? "")} options={c.options ?? []} onChange={(x) => set(c.key, x)} />;
        return (
          <span className="w1b-cell-input" onKeyDown={(event) => (event.key === "Enter" ? save() : event.key === "Escape" ? setEdit(null) : undefined)}>
            <Text value={String(v ?? "")} placeholder={c.kind === "date" ? "TT.MM.JJJJ" : c.label} onChange={(x) => set(c.key, x)} />
          </span>
        );
      }
      if (c.kind === "bool") return v ? <img className="w1b-tick" src={a.tick} alt="Ja" width={14} height={14} /> : <span className="w1b-no">–</span>;
      return String(v ?? "") || "–";
    },
  }));

  return (
    <Card
      title={title}
      icon={icon}
      wide
      actions={
        <button type="button" className="btn-primary pp-edit w1b-add" disabled={!!edit} onClick={() => setEdit({ row: blank(), isNew: true })}>
          <img src={a.plusCircle} alt="" width={18} height={18} />
          {noun} hinzufügen
        </button>
      }
    >
      <div className="w1b-table">
        <DmsTable
          rows={shown}
          columns={columns}
          rowKey={(row) => row.id}
          label={title}
          rowClass={(row) => (edit?.row.id === row.id ? "w1b-editing" : "")}
          actions={(row) =>
            edit?.row.id === row.id ? (
              <span className="w1b-row-actions">
                <button type="button" className="w1b-icon-btn ok" aria-label="Speichern" title="Speichern" disabled={!filled} onClick={save}>
                  <img src={a.tick} alt="" width={14} height={14} />
                </button>
                <button type="button" className="w1b-icon-btn" aria-label="Abbrechen" title="Abbrechen" onClick={() => setEdit(null)}>
                  <img src={a.iconCloseDark} alt="" width={9} height={9} />
                </button>
              </span>
            ) : edit ? null : (
              <RowMenu
                label={`${describe(row)}: Aktionen`}
                items={[
                  { label: "Editieren", icon: a.menuEdit, onSelect: () => setEdit({ row: { ...row }, isNew: false }) },
                  { label: "Löschen", icon: a.trash, onSelect: () => setRemove(row) },
                ]}
              />
            )
          }
          empty={<p className="dms-empty">Noch keine Einträge. Mit „{noun} hinzufügen“ legst du einen an.</p>}
        />
      </div>
      {/* On the page body: the card isolates its layers, so the dialog would sit under the next cards. */}
      {remove ? createPortal(
        <ConfirmModal
          title={`${noun} wirklich löschen?`}
          text={`„${describe(remove)}“ wird aus den Wino 1 Daten entfernt.`}
          confirmLabel="Löschen"
          onCancel={() => setRemove(null)}
          onConfirm={() => {
            const before = rows;
            onChange(rows.filter((r) => r.id !== remove.id));
            toast({ message: `${noun} wurde gelöscht.`, undo: () => onChange(before) });
            setRemove(null);
          }}
        />,
        document.body,
      ) : null}
    </Card>
  );
}

const newId = (prefix: string) => `${prefix}${Date.now().toString(36)}`;

// ---------------------------------------------------------------- page

export function Wino1Blocks({ input }: { input: W1BlocksInput }) {
  useWino1BlocksVersion();
  const [snack, setSnack] = useState<Snack | null>(null);
  const data = wino1BlocksOf(input);
  const save = (part: Partial<W1Blocks>) => saveWino1Blocks(input.name, part);
  const table = <K extends W1TableKey>(key: K) => (rows: W1Blocks[K]) => save({ [key]: rows } as Partial<W1Blocks>);
  const record = <K extends "system" | "ueberstunden">(key: K) => (next: W1Blocks[K]) => {
    const before = data[key];
    save({ [key]: next } as Partial<W1Blocks>);
    setSnack({ message: "Änderungen gespeichert.", undo: () => save({ [key]: before } as Partial<W1Blocks>) });
  };

  return (
    <div className="w1b-list">
      <RecordCard title="Allgemeine Daten" icon={a.suitcaseWork} value={data.system} fields={ALLGEMEIN_FIELDS} onSave={record("system")} />
      <RecordCard title="Überstundenpauschale" icon={a.mmClock} value={data.ueberstunden} fields={UEBERSTUNDEN_FIELDS} onSave={record("ueberstunden")} />
      <TableCard<W1ZeitkontoRow>
        title="Urlaub und Zeitkontostand"
        icon={a.calendar}
        noun="Jahr"
        rows={data.zeitkonto}
        cols={[
          { key: "jahr", label: "Jahr", width: "minmax(80px, 0.6fr)" },
          { key: "anspruch", label: "Urlaub Tage Anspruch", width: "minmax(120px, 0.9fr)" },
          { key: "vorjahr", label: "Urlaub Tage aus Vorjahr", width: "minmax(120px, 0.9fr)" },
          { key: "stunden", label: "Zeitguthaben Stunden", width: "minmax(120px, 0.9fr)" },
          { key: "minuten", label: "Zeitguthaben Minuten", width: "minmax(120px, 0.9fr)" },
          { key: "bemerkung", label: "Bemerkung", width: "minmax(220px, 1.6fr)" },
        ]}
        blank={() => ({ id: newId("z"), jahr: "", anspruch: "", vorjahr: "", stunden: "0", minuten: "0", bemerkung: "" })}
        describe={(r) => `Jahr ${r.jahr || "-"}`}
        onChange={table("zeitkonto")}
        toast={setSnack}
      />
      <TableCard<W1ArbeitszeitRow>
        title="Arbeitszeitmodelle"
        icon={a.w1TimeRecord}
        noun="Arbeitszeitmodell"
        rows={data.arbeitszeit}
        cols={[
          { key: "bis", label: "Bis", width: "minmax(104px, 0.9fr)", kind: "date" },
          { key: "mo", label: "Mo", width: "minmax(64px, 0.5fr)" },
          { key: "di", label: "Di", width: "minmax(64px, 0.5fr)" },
          { key: "mi", label: "Mi", width: "minmax(64px, 0.5fr)" },
          { key: "do", label: "Do", width: "minmax(64px, 0.5fr)" },
          { key: "fr", label: "Fr", width: "minmax(64px, 0.5fr)" },
          { key: "woche", label: "Wochenarbeitszeit", width: "minmax(110px, 0.8fr)" },
          { key: "vza", label: "Vollzeit-Äquivalent", width: "minmax(110px, 0.8fr)" },
          { key: "urlaub", label: "Urlaubsanspruch", width: "minmax(110px, 0.8fr)" },
          { key: "modell", label: "Arbeitszeitmodell", width: "minmax(150px, 1fr)" },
          { key: "zeitrahmen", label: "Zeitrahmen", width: "minmax(110px, 0.8fr)" },
          { key: "druck", label: "Zeitaufzeichnung Druck Modell", width: "minmax(140px, 1fr)" },
        ]}
        blank={() => ({ id: newId("az"), bis: "", mo: "", di: "", mi: "", do: "", fr: "", woche: "", vza: "", urlaub: "", modell: "Fünf_Tage_Woche", zeitrahmen: "Default", druck: "Default" })}
        describe={(r) => `${r.modell || "Arbeitszeitmodell"}${r.woche ? `, ${r.woche} h` : ""}`}
        onChange={table("arbeitszeit")}
        toast={setSnack}
      />
      <TableCard<W1PersonalnummerRow>
        title="Personalnummer"
        icon={a.w1Creator}
        noun="Personalnummer"
        rows={data.personalnummern}
        cols={[
          { key: "gueltigBis", label: "Gültig bis", width: "minmax(130px, 1fr)", kind: "date" },
          { key: "nummer", label: "Nummer", width: "minmax(130px, 1fr)" },
          { key: "kommentar", label: "Kommentar", width: "minmax(240px, 2fr)" },
        ]}
        blank={() => ({ id: newId("p"), gueltigBis: "", nummer: "", kommentar: "" })}
        describe={(r) => `Personalnummer ${r.nummer || "-"}`}
        onChange={table("personalnummern")}
        toast={setSnack}
      />
      <section className="w1b-missing-list" aria-label="Fehlt in Wino 1">
        {MISSING.map((m) => (
          <article key={m.title} className="w1b-missing">
            <span className="w1b-missing-tag">MISSING @ Philip Winter</span>
            <h4>{m.title}</h4>
            <p>{m.text}</p>
            {m.comment?.map((c) => (
              <p key={c} className="w1b-missing-comment">
                <Icon src={a.commentAntrag} size={16} />
                {c}
              </p>
            ))}
          </article>
        ))}
      </section>
      {snack ? (
        <Snackbar
          message={snack.message}
          onUndo={
            snack.undo
              ? () => {
                  snack.undo!();
                  setSnack(null);
                }
              : undefined
          }
          onClose={() => setSnack(null)}
        />
      ) : null}
    </div>
  );
}
