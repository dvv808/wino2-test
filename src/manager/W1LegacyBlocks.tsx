import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import * as a from "../assets/index";
import { DmsTable, RowMenu, type DmsColumn } from "../dms/ui";
import { ConfirmModal } from "../honorar/ui";
import { Field, Select, Text } from "../person/forms";
import { ContextMenu, Icon, Snackbar } from "../ui";
import {
  KONTAKT_TYPES,
  saveWino1Blocks,
  useWino1BlocksVersion,
  wino1BlocksOf,
  type W1Adresse,
  type W1ArbeitszeitRow,
  type W1Bank,
  type W1BerechtigungRow,
  type W1Blocks,
  type W1BlocksInput,
  type W1EreignisRow,
  type W1Fahrzeug,
  type W1Kontakt,
  type W1PersonalnummerRow,
  type W1System,
  type W1TableKey,
  type W1Token,
  type W1Vorgesetzter,
  type W1ZeitkontoRow,
} from "./wino1Legacy";

/**
 * Externe Quellen → Wino 1 Beschäftigungsdaten, the blocks of the former software in the new look: data cards
 * (notched card shape) for Systemdaten and Bankverbindung (⋮ Editieren turns the values into fields right in the card:
 * Abbrechen / Speichern), and standard tables for Fahrzeuge, Kontaktdaten, Adressen, Token & Schlüssel ("+ … hinzufügen"
 * adds a row, row ⋮ Editieren edits it in place, Löschen asks first). Every change gives a snackbar with Rückgängig.
 * Then the blocks of the second Wino 1 screen (Ereignisse, Urlaub und Zeitkontostand, Arbeitszeitmodelle,
 * Personalnummer, Berechtigungen, Vorgesetzter) and, outlined in violet, what HR needs from Wino 1 but it does not
 * hold yet (MISSING, to be clarified with Philip Winter).
 */

type Snack = { message: string; undo?: () => void };

function Card({ title, icon, actions, children, wide }: { title: string; icon: string; actions?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <article className={`pp-card w1b-card${wide ? " wide" : ""}`}>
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

// ---------------------------------------------------------------- Systemdaten / Bankverbindung (one record)

type TextKey<T> = { [K in keyof T]: T[K] extends string ? K : never }[keyof T];
type BoolKey<T> = { [K in keyof T]: T[K] extends boolean ? K : never }[keyof T];

const SYSTEM_FIELDS: { key: TextKey<W1System>; label: string; wide?: boolean; full?: boolean }[] = [
  { key: "personalnummer", label: "Personalnummer" },
  { key: "kostenstelle", label: "Kostenstelle" },
  { key: "kostentraeger", label: "Kostenträger" },
  { key: "loginname", label: "Loginname" },
  { key: "winmaklerLogin", label: "Winmakler-Login" },
  { key: "winmaklerVermittler", label: "Winmakler-Vermittler" },
  { key: "versicherungsnummer", label: "Versicherungsnummer" },
  { key: "versicherungsnummerLang", label: "Versicherungsnummer (vollständig)" },
  { key: "dvNr", label: "DV-Nr" },
  { key: "stellenbezeichnung", label: "Stellenbezeichnung Visitenkarte", full: true },
  { key: "fussballkarteVon", label: "Fussballkarte von" },
  { key: "fussballkarteBis", label: "Fussballkarte bis" },
];
const SYSTEM_FLAGS: { key: BoolKey<W1System>; label: string }[] = [
  { key: "sichtbar", label: "Sichtbar" },
  { key: "loginAktiv", label: "Login aktiv" },
  { key: "dashboard", label: "Dashboard" },
  { key: "zaAlsUrlaub", label: "ZA als Urlaub" },
  { key: "homeoffice", label: "Homeoffice" },
  { key: "urlaubSelbst", label: "Urlaub selbst genehmigen" },
  { key: "freierTag", label: "Arbeitszeit freier Tag" },
];
const VORGESETZTER_FIELDS: { key: TextKey<W1Vorgesetzter>; label: string; wide?: boolean }[] = [{ key: "name", label: "Derzeitiger Vorgesetzter", wide: true }];
const VORGESETZTER_FLAGS: { key: BoolKey<W1Vorgesetzter>; label: string }[] = [{ key: "manuell", label: "Manuell definiert" }];

/** What HR needs from Wino 1 (Beschäftigungsdaten list) that the former software does not hold, or only in part. */
const MISSING: { title: string; text: string }[] = [
  { title: "Daten aus Dienstvertrag", text: "Nur Eintritt (Ereignisse) und Abteilung / Stelle (Berechtigungen). Es fehlen Position, Befristung, Probezeit, KV-Einstufung, Entgelt." },
  { title: "Daten sonstige Vereinbarungen", text: "Kein Bereich für weitere Vereinbarungen zum Dienstverhältnis." },
  { title: "Überträge in andere Perioden", text: "Nur die Summe „Urlaub Tage aus Vorjahr“ und das Zeitguthaben pro Jahr, keine einzelnen Übertrags-Buchungen." },
  { title: "Überträge wegen Änderungen in der Lage der Arbeitszeit", text: "Wird nirgends erfasst." },
  { title: "Home Office %", text: "In den Systemdaten gibt es nur den Schalter Homeoffice Ja / Nein, keinen Prozentsatz." },
  { title: "Überstundenpauschale", text: "Wird nirgends erfasst." },
  { title: "Sonderurlaube (Heirat, Jubiläum …)", text: "Nur als Freitext in der Bemerkung von Urlaub und Zeitkontostand, kein eigenes Feld." },
  { title: "Stichtag Urlaub 6 Wochen", text: "Wird nirgends erfasst." },
  {
    title: "Dokumentation Abwesenheiten",
    text: "Papamonat, Karenz, Präsenzdienst, unbezahlter Urlaub … mit Auswirkung auf den Urlaubsanspruch. Ereignisse hätten Art / von / bis, enthalten aber nur Eintritt und Außendienst.",
  },
  { title: "Abrechnung bei Beendigung", text: "Wird in Wino 1 nicht erfasst (nur in Wino 2: Kooperation → Dienstverhältnis auflösen)." },
];

const BANK_FIELDS: { key: keyof W1Bank; label: string; wide?: boolean }[] = [
  { key: "iban", label: "IBAN", wide: true },
  { key: "bic", label: "BIC" },
  { key: "institut", label: "Institut", wide: true },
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
  const record = <K extends "system" | "bank" | "vorgesetzter">(key: K) => (next: W1Blocks[K]) => {
    const before = data[key];
    save({ [key]: next } as Partial<W1Blocks>);
    setSnack({ message: "Änderungen gespeichert.", undo: () => save({ [key]: before } as Partial<W1Blocks>) });
  };

  return (
    <div className="w1b-list">
      <RecordCard title="Systemdaten" icon={a.systemRing} value={data.system} fields={SYSTEM_FIELDS} flags={SYSTEM_FLAGS} onSave={record("system")} />
      <RecordCard title="Bankverbindung" icon={a.bank} value={data.bank} fields={BANK_FIELDS} onSave={record("bank")} />
      <TableCard<W1Fahrzeug>
        title="Fahrzeuge"
        icon={a.car}
        noun="Fahrzeug"
        rows={data.fahrzeuge}
        cols={[
          { key: "marke", label: "Marke", width: "minmax(100px, 1fr)" },
          { key: "type", label: "Type", width: "minmax(100px, 1fr)" },
          { key: "kennzeichen", label: "Kennzeichen", width: "minmax(124px, 1fr)" },
          { key: "kmVorsteuer", label: "Km Vorsteuer", width: "minmax(108px, 0.8fr)", kind: "bool" },
          { key: "kmGeld", label: "Km Geld", width: "minmax(90px, 0.7fr)", kind: "bool" },
          { key: "firmenauto", label: "Firmenauto", width: "minmax(118px, 0.8fr)", kind: "bool" },
          { key: "gueltigBis", label: "Gültig bis", width: "minmax(104px, 1fr)", kind: "date" },
          { key: "erstzulassung", label: "Erstzulassung", width: "minmax(134px, 1fr)", kind: "date" },
        ]}
        blank={() => ({ id: newId("f"), marke: "", type: "", kennzeichen: "", kmVorsteuer: false, kmGeld: false, firmenauto: false, gueltigBis: "", erstzulassung: "" })}
        describe={(r) => [r.marke, r.type].filter(Boolean).join(" ") + (r.kennzeichen ? ` (${r.kennzeichen})` : "")}
        onChange={table("fahrzeuge")}
        toast={setSnack}
      />
      <TableCard<W1Kontakt>
        title="Kontaktdaten"
        icon={a.contacts}
        noun="Kontakt"
        rows={data.kontakte}
        cols={[
          { key: "bereich", label: "Firma / Privat", width: "minmax(110px, 0.8fr)", kind: "select", options: ["Firma", "Privat"] },
          { key: "type", label: "Type", width: "minmax(100px, 1fr)", kind: "select", options: KONTAKT_TYPES },
          { key: "nummer", label: "Nummer / Adresse", width: "minmax(220px, 1.6fr)" },
          { key: "anmerkung", label: "Anmerkung", width: "minmax(180px, 1.4fr)" },
        ]}
        blank={() => ({ id: newId("k"), bereich: "Firma", type: "Mobiltelefon", nummer: "", anmerkung: "" })}
        describe={(r) => `${r.type}: ${r.nummer || "-"}`}
        onChange={table("kontakte")}
        toast={setSnack}
      />
      <TableCard<W1Adresse>
        title="Adressen"
        icon={a.house}
        noun="Adresse"
        rows={data.adressen}
        cols={[
          { key: "plz", label: "PLZ", width: "minmax(90px, 0.6fr)" },
          { key: "ort", label: "Ort", width: "minmax(150px, 1fr)" },
          { key: "strasse", label: "Straße Hausnummer", width: "minmax(200px, 1.6fr)" },
          { key: "land", label: "Land", width: "minmax(120px, 0.9fr)" },
          { key: "gueltigBis", label: "Gültig bis", width: "minmax(104px, 1fr)", kind: "date" },
        ]}
        blank={() => ({ id: newId("a"), plz: "", ort: "", strasse: "", land: "Österreich", gueltigBis: "" })}
        describe={(r) => [r.strasse, [r.plz, r.ort].filter(Boolean).join(" ")].filter(Boolean).join(", ") || "Adresse"}
        onChange={table("adressen")}
        toast={setSnack}
      />
      <TableCard<W1Token>
        title="Token und Schlüssel"
        icon={a.key}
        noun="Token / Schlüssel"
        rows={data.tokens}
        cols={[
          { key: "nummer", label: "Nummer", width: "minmax(220px, 1.6fr)" },
          { key: "ausgehaendigt", label: "Ausgehändigt am", width: "minmax(150px, 1fr)", kind: "date" },
          { key: "rueckgabe", label: "Rückgabe am", width: "minmax(150px, 1fr)", kind: "date" },
        ]}
        blank={() => ({ id: newId("t"), nummer: "", ausgehaendigt: "", rueckgabe: "" })}
        describe={(r) => r.nummer || "Token / Schlüssel"}
        onChange={table("tokens")}
        toast={setSnack}
      />
      <TableCard<W1EreignisRow>
        title="Ereignisse"
        icon={a.w1Favourite}
        noun="Ereignis"
        rows={data.ereignisse}
        cols={[
          { key: "art", label: "Ereignis Art", width: "minmax(180px, 1.3fr)" },
          { key: "bemerkung", label: "Bemerkung", width: "minmax(200px, 1.5fr)" },
          { key: "von", label: "Ereignis von", width: "minmax(130px, 1fr)", kind: "date" },
          { key: "bis", label: "Ereignis bis", width: "minmax(130px, 1fr)", kind: "date" },
        ]}
        blank={() => ({ id: newId("e"), art: "", bemerkung: "", von: "", bis: "" })}
        describe={(r) => [r.art, r.von].filter(Boolean).join(" ab ") || "Ereignis"}
        onChange={table("ereignisse")}
        toast={setSnack}
      />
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
      <TableCard<W1BerechtigungRow>
        title="Berechtigungen"
        icon={a.w1Key}
        noun="Berechtigung"
        rows={data.berechtigungen}
        cols={[
          { key: "mandant", label: "Mandant", width: "minmax(120px, 1fr)" },
          { key: "abteilung", label: "Abteilung", width: "minmax(150px, 1.2fr)" },
          { key: "stelle", label: "Stelle", width: "minmax(130px, 1fr)" },
          { key: "von", label: "Gültig von", width: "minmax(120px, 0.9fr)", kind: "date" },
          { key: "bis", label: "Gültig bis", width: "minmax(120px, 0.9fr)", kind: "date" },
        ]}
        blank={() => ({ id: newId("b"), mandant: "WINTER", abteilung: "", stelle: "", von: "", bis: "" })}
        describe={(r) => [r.abteilung, r.stelle].filter(Boolean).join(", ") || "Berechtigung"}
        onChange={table("berechtigungen")}
        toast={setSnack}
      />
      <RecordCard
        title="Vorgesetzter"
        icon={a.w1Responsible}
        value={data.vorgesetzter}
        fields={VORGESETZTER_FIELDS}
        flags={VORGESETZTER_FLAGS}
        onSave={record("vorgesetzter")}
      />
      <section className="w1b-missing-list" aria-label="Fehlt in Wino 1">
        {MISSING.map((m) => (
          <article key={m.title} className="w1b-missing">
            <span className="w1b-missing-tag">MISSING @ Philip Winter</span>
            <h4>{m.title}</h4>
            <p>{m.text}</p>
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
