import { NotizenPage } from "../notes/NotizenPage";
import { DokumentePage } from "../dms/DokumentePage";
import { useState } from "react";
import * as a from "../assets/index";
import { DmsTable, type DmsColumn } from "../dms/ui";
import { HnKicker } from "../honorar/ui";
import { Field, Select, Text } from "../person/forms";
import { Icon, Snackbar } from "../ui";
import { ModulePick } from "./ModuleMenuGroups";
import { ConstructionArt } from "../mein-bereich/MeinBereichView";
import { setPhoto } from "../photos";
import { DmsUpload } from "../dms/upload";
import { useWorkflow } from "../workflow";
import { MAIL_DOMAIN as DOMAIN, PHONE_BASE, TEAM, isEmployee, slugOf, type TeamMember } from "./hrmTeam";
import { ASSET_KATEGORIEN, KEY_TYPEN, STATUS, ausgabeOptions, blankItem, hrmOf, inventarOf, saveInventar, type InvItem, type InvStatus } from "./inventar";
import { setNextView } from "./MitarbeiterProfil";
import {
  GERAETE,
  KEINE_LIZENZ,
  LIZENZEN,
  durchwahlOf,
  nextDurchwahl,
  postfachOf,
  saveDurchwahl,
  savePostfach,
  sharedMailboxes,
  suggestMail,
  useInfra,
  type Durchwahl,
  type Postfach,
} from "./infrastruktur";

export type InfraTab = "mail" | "telefonie" | "tokens" | "hardware" | "marketing";
export const INFRA_TABS: { id: InfraTab; label: string; icon: string }[] = [
  { id: "mail", label: "Mail", icon: a.navMail },
  { id: "telefonie", label: "Telefonie", icon: a.phoneNav },
  { id: "tokens", label: "Tokens & Schlüssel", icon: a.keyNav },
  { id: "hardware", label: "Hardware & Software", icon: a.inventoryNav },
  // Megaphone, as Wissen → Neuigkeiten.
  { id: "marketing", label: "Marketing", icon: a.wissenNews },
];

/** Dokumente · Notizen · Mail · Workflows: the shared group of every area nav (as in HRM). */
const NAV_GROUP = [
  { label: "Dokumente", icon: a.navFolder },
  { label: "Notizen", icon: a.navNotes },
  { label: "Mail", icon: a.navMail },
  { label: "Workflows", icon: a.moduleWorkflow },
];
/** Shorter pill names so the fixed-width Module pill never cuts them. */
const INFRA_SHORT: Partial<Record<InfraTab, string>> = { tokens: "Tokens", hardware: "Hardware" };

/**
 * Management → Organisation third nav, built like the HRM one: Dashboard, Module ▾ (Mail, Telefonie,
 * Tokens & Schlüssel, Hardware & Software, Marketing), Dokumente · Notizen · Mail · Workflows.
 */
export function InfraNav({ tab, onTab }: { tab: InfraTab | "dashboard" | "notizen" | "dokumente"; onTab: (tab: InfraTab | "dashboard" | "notizen" | "dokumente") => void }) {
  const current = INFRA_TABS.find((t) => t.id === tab);
  return (
    <div className="module-nav">
      <button type="button" className={tab === "dashboard" ? "module-pill active" : "module-pill"} onClick={() => onTab("dashboard")}>
        <Icon src={a.dashboard} size={24} />
        Dashboard
      </button>

      <ModulePick title="Organisation" items={INFRA_TABS.map((t) => ({ ...t, short: INFRA_SHORT[t.id] }))} active={current?.id} onPick={onTab} />

      <div className="module-group">
        {NAV_GROUP.map((m) => (
          <button type="button" className={(m.label === "Notizen" && tab === "notizen") || (m.label === "Dokumente" && tab === "dokumente") ? "module-pill ghost active" : "module-pill ghost"} key={m.label} onClick={m.label === "Notizen" ? () => onTab("notizen") : m.label === "Dokumente" ? () => onTab("dokumente") : undefined}>
            <Icon src={m.icon} size={24} />
            {m.label}
          </button>
        ))}
      </div>

      <button type="button" className="module-pill ghost module-history">
        <Icon src={a.navVerlauf} size={24} />
        Verlauf
      </button>
    </div>
  );
}

const staff = () => TEAM.filter(isEmployee);

/** The Mitarbeiter cell of every Organisation table: photo, name, role and the open-in-tab button (Mitarbeiter tab). */
function Who({ person, open = true }: { person: TeamMember; open?: boolean }) {
  const { openMitarbeiter } = useWorkflow();
  return (
    <span className="hz-person">
      <span className="infra-who">
        <span className="og-avatar">
          <img className={person.photo ? undefined : "blank"} src={person.photo || a.clientBlank} alt="" />
        </span>
        <span className="og-person-name">
          <strong>{person.name}</strong>
          <small>{person.role}</small>
        </span>
      </span>
      {open ? (
        <button
          type="button"
          className="hz-open"
          aria-label={`${person.name} öffnen`}
          title="Im Mitarbeiter öffnen"
          onClick={(event) => {
            event.stopPropagation();
            openMitarbeiter(slugOf(person.name));
          }}
        >
          <img src={a.openTab} alt="" width={15} height={15} />
        </button>
      ) : null}
    </span>
  );
}

function Status({ ok, text }: { ok: boolean; text: string }) {
  return <span className={`status-pill ${ok ? "done" : "open"}`}>{text}</span>;
}

export function InfrastrukturView({ tab }: { tab: InfraTab | "dashboard" | "notizen" | "dokumente" }) {
  useInfra();
  if (tab === "notizen") return <NotizenPage key="org-notes" book="organisation" owner="Organisation" />;
  if (tab === "dokumente") return <DokumentePage key="org-docs" title="Dokumente Organisation" />;
  if (tab === "dashboard")
    return (
      <div className="content-shell mb-body">
        <section className="mb-empty">
          <ConstructionArt />
          <h1>Seite noch im Aufbau</h1>
          <p>Diese Seite wird noch erstellt und wird veröffentlicht sobald sie fertig entwickelt wurde.</p>
        </section>
      </div>
    );
  const meta = INFRA_TABS.find((t) => t.id === tab) ?? INFRA_TABS[0];
  return (
    <div className="content-shell bestand-body">
      <section className="freigaben infra">
        <HnKicker>Organisation · {meta.label}</HnKicker>
        {tab === "mail" ? <MailTab /> : tab === "telefonie" ? <TelefonTab /> : tab === "marketing" ? <MarketingTab /> : <InventarTab kind={tab === "tokens" ? "key" : "asset"} />}
      </section>
    </div>
  );
}

/* ---------------------------------------------------------------- Mail */

function MailTab() {
  const [edit, setEdit] = useState<Postfach | null>(null);
  type Row = { p: Postfach; person?: TeamMember };
  const rows: Row[] = [...staff().map((m) => ({ p: postfachOf(m), person: m })), ...sharedMailboxes().map((p) => ({ p }))];
  const open = rows.filter((r) => r.p.status !== "Aktiv").length;
  const columns: DmsColumn<Row>[] = [
    { key: "wer", label: "Mitarbeiter / Postfach", width: "minmax(260px, 260fr)", text: (r) => r.person?.name ?? r.p.anzeigename, render: (r) => (r.person ? <Who person={r.person} /> : <strong>{r.p.anzeigename}</strong>) },
    { key: "abt", label: "Abteilung", width: "minmax(200px, 200fr)", text: (r) => r.person?.abteilung ?? "–" },
    { key: "mail", label: "E-Mail-Adresse", width: "minmax(280px, 280fr)", text: (r) => r.p.adresse || "–" },
    { key: "typ", label: "Typ", width: "minmax(120px, 120fr)", text: (r) => r.p.typ },
    { key: "lizenz", label: "Lizenz", width: "minmax(230px, 230fr)", text: (r) => r.p.lizenz },
    { key: "alias", label: "Aliase / Weiterleitung", width: "minmax(220px, 220fr)", text: (r) => [r.p.aliase, r.p.weiterleitung && `→ ${r.p.weiterleitung}`].filter(Boolean).join(" · ") || "–" },
    { key: "status", label: "Status", width: "minmax(160px, 160fr)", text: (r) => r.p.status, render: (r) => <Status ok={r.p.status === "Aktiv"} text={r.p.status} /> },
    {
      key: "aktion",
      label: "Aktion",
      width: "minmax(170px, 170fr)",
      text: () => "",
      render: (r) => (
        <button type="button" className={r.p.status === "Aktiv" ? "btn-secondary infra-btn" : "btn-primary infra-btn"} onClick={() => setEdit({ ...r.p, adresse: r.p.adresse || suggestMail(r.p.person) })}>
          {r.p.status === "Aktiv" ? "Bearbeiten" : "Postfach einrichten"}
        </button>
      ),
    },
  ];
  return (
    <>
      <div className="infra-head">
        <p>
          {rows.length} Postfächer · {open ? <strong>{open} nicht eingerichtet</strong> : "alle eingerichtet"} · Domain @{DOMAIN}
        </p>
        <button type="button" className="btn-secondary infra-btn" onClick={() => setEdit({ person: "", adresse: "", anzeigename: "", typ: "Gemeinsam", lizenz: LIZENZEN[2], aliase: "", weiterleitung: "", status: "Nicht eingerichtet" })}>
          <Icon src={a.plusCircle} size={16} />
          Gemeinsames Postfach anlegen
        </button>
      </div>
      <DmsTable rows={rows} columns={columns} rowKey={(r) => r.p.person || r.p.adresse} label="Postfächer" unit="Postfächer" />
      {edit ? <PostfachModal value={edit} onClose={() => setEdit(null)} /> : null}
    </>
  );
}

function PostfachModal({ value, onClose }: { value: Postfach; onClose: () => void }) {
  const [p, setP] = useState(value);
  const set = (f: Partial<Postfach>) => setP((x) => ({ ...x, ...f }));
  const valid = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(p.adresse) && (p.person || p.anzeigename.trim());
  return (
    <div className="wmodal" role="dialog" aria-label="Postfach">
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="wmodal-body infra-modal">
        <button type="button" className="wmodal-close" aria-label="Schließen" onClick={onClose}>
          <img src={a.iconCloseDark} alt="" width={16} height={16} />
        </button>
        <h2>{value.status === "Aktiv" ? "Postfach bearbeiten" : p.person ? `Postfach für ${p.person} einrichten` : "Gemeinsames Postfach anlegen"}</h2>
        {p.person ? null : (
          <Field label="Anzeigename">
            <Text value={p.anzeigename} onChange={(v) => set({ anzeigename: v })} />
          </Field>
        )}
        <Field label="E-Mail-Adresse">
          <Text value={p.adresse} onChange={(v) => set({ adresse: v.trim() })} />
        </Field>
        <Field label="Lizenz">
          <Select value={p.lizenz} onChange={(v) => set({ lizenz: v })} options={p.person ? [...LIZENZEN, KEINE_LIZENZ] : LIZENZEN} />
        </Field>
        <Field label="Aliase (optional)">
          <Text value={p.aliase} onChange={(v) => set({ aliase: v })} />
        </Field>
        <Field label="Weiterleitung an (optional)">
          <Text value={p.weiterleitung} onChange={(v) => set({ weiterleitung: v })} />
        </Field>
        <footer className="wmodal-foot centered">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={!valid}
            onClick={() => {
              savePostfach({ ...p, status: "Aktiv" });
              onClose();
            }}
          >
            {value.status === "Aktiv" ? "Speichern" : "Einrichten"}
          </button>
        </footer>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Telefonie */

function TelefonTab() {
  const [edit, setEdit] = useState<Durchwahl | null>(null);
  type Row = { d: Durchwahl; person: TeamMember; mobil: string };
  const rows: Row[] = staff().map((m) => ({ d: durchwahlOf(m), person: m, mobil: inventarOf(m).find((i) => i.kind === "asset" && i.kategorie === "Mobilgerät" && i.status === "Aktiv")?.name ?? "" }));
  const open = rows.filter((r) => r.d.status !== "Aktiv").length;
  const columns: DmsColumn<Row>[] = [
    { key: "wer", label: "Mitarbeiter", width: "minmax(260px, 260fr)", text: (r) => r.person.name, render: (r) => <Who person={r.person} /> },
    { key: "abt", label: "Abteilung", width: "minmax(200px, 200fr)", text: (r) => r.person.abteilung },
    { key: "nr", label: "Durchwahl", width: "minmax(200px, 200fr)", text: (r) => r.d.nummer || "–" },
    { key: "ort", label: "Standort", width: "minmax(140px, 140fr)", text: (r) => r.d.standort },
    { key: "geraet", label: "Endgerät", width: "minmax(220px, 220fr)", text: (r) => r.d.geraet },
    { key: "mobil", label: "Firmenhandy", width: "minmax(200px, 200fr)", text: (r) => r.mobil || "–" },
    { key: "status", label: "Status", width: "minmax(150px, 150fr)", text: (r) => r.d.status, render: (r) => <Status ok={r.d.status === "Aktiv"} text={r.d.status} /> },
    {
      key: "aktion",
      label: "Aktion",
      width: "minmax(170px, 170fr)",
      text: () => "",
      render: (r) => (
        <button type="button" className={r.d.status === "Aktiv" ? "btn-secondary infra-btn" : "btn-primary infra-btn"} onClick={() => setEdit({ ...r.d, nummer: r.d.nummer || nextDurchwahl() })}>
          {r.d.status === "Aktiv" ? "Bearbeiten" : "Durchwahl vergeben"}
        </button>
      ),
    },
  ];
  return (
    <>
      <div className="infra-head">
        <p>
          {rows.length} Mitarbeiter · {open ? <strong>{open} ohne Durchwahl</strong> : "alle mit Durchwahl"} · Zentrale {PHONE_BASE}
        </p>
      </div>
      <DmsTable rows={rows} columns={columns} rowKey={(r) => r.person.name} label="Durchwahlen" unit="Durchwahlen" />
      {edit ? (
        <div className="wmodal" role="dialog" aria-label="Durchwahl">
          <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={() => setEdit(null)} />
          <div className="wmodal-body infra-modal">
            <button type="button" className="wmodal-close" aria-label="Schließen" onClick={() => setEdit(null)}>
              <img src={a.iconCloseDark} alt="" width={16} height={16} />
            </button>
            <h2>Durchwahl für {edit.person}</h2>
            <Field label="Durchwahl">
              <Text value={edit.nummer} onChange={(v) => setEdit({ ...edit, nummer: v })} />
            </Field>
            <Field label="Standort">
              <Select value={edit.standort} onChange={(v) => setEdit({ ...edit, standort: v })} options={["Schladming", "Kapfenberg"]} />
            </Field>
            <Field label="Endgerät">
              <Select value={edit.geraet} onChange={(v) => setEdit({ ...edit, geraet: v })} options={GERAETE} />
            </Field>
            <footer className="wmodal-foot centered">
              <button type="button" className="btn-secondary" onClick={() => setEdit(null)}>
                Abbrechen
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={!/\d{3}$/.test(edit.nummer.trim())}
                onClick={() => {
                  saveDurchwahl({ ...edit, status: "Aktiv" });
                  setEdit(null);
                }}
              >
                Speichern
              </button>
            </footer>
          </div>
        </div>
      ) : null}
    </>
  );
}

/* ---------------------------------------------------------------- Tokens & Schlüssel / Hardware & Software */

function InventarTab({ kind }: { kind: "key" | "asset" }) {
  const { openMitarbeiter } = useWorkflow();
  // The inventar store has no listeners: bump after a save so the table re-reads it.
  const [, setVersion] = useState(0);
  const [edit, setEdit] = useState<{ item: InvItem; person: TeamMember | null; isNew: boolean } | null>(null);
  type Row = { item: InvItem; person: TeamMember };
  const rows: Row[] = staff().flatMap((m) => inventarOf(m).filter((i) => i.kind === kind).map((item) => ({ item, person: m })));
  const area = kind === "key" ? "schluessel" : "inventar";
  const openPerson = (person: TeamMember) => {
    setNextView(slugOf(person.name), { page: "Profil", edit: area });
    openMitarbeiter(slugOf(person.name));
  };
  const columns: DmsColumn<Row>[] = [
    { key: "wer", label: "Mitarbeiter", width: "minmax(260px, 260fr)", text: (r) => r.person.name, render: (r) => <Who person={r.person} /> },
    { key: "kat", label: kind === "key" ? "Typ" : "Kategorie", width: "minmax(160px, 160fr)", text: (r) => r.item.kategorie },
    { key: "name", label: "Bezeichnung", width: "minmax(240px, 240fr)", text: (r) => r.item.name },
    { key: "nr", label: kind === "key" ? "Nummer" : "Inventar- / Seriennummer", width: "minmax(190px, 190fr)", text: (r) => r.item.nummer || "–" },
    ...(kind === "key" ? [{ key: "bereich", label: "Gebäude / Bereich", width: "minmax(200px, 200fr)", text: (r: Row) => r.item.beschreibung || "–" }] : []),
    { key: "seit", label: "Ausgegeben am", width: "minmax(150px, 150fr)", text: (r) => r.item.datum || "–" },
    { key: "von", label: "Ausgegeben von", width: "minmax(190px, 190fr)", text: (r) => r.item.ausgabe || "–" },
    { key: "status", label: "Status", width: "minmax(150px, 150fr)", text: (r) => r.item.status, render: (r) => <Status ok={r.item.status === "Aktiv"} text={r.item.status} /> },
    {
      key: "aktion",
      label: "Aktion",
      width: "minmax(150px, 150fr)",
      text: () => "",
      render: (r) => (
        <button type="button" className="btn-secondary infra-btn" onClick={() => setEdit({ item: { ...r.item }, person: r.person, isNew: false })}>
          Bearbeiten
        </button>
      ),
    },
  ];
  const active = rows.filter((r) => r.item.status === "Aktiv").length;
  const noun = kind === "key" ? "Schlüssel / Badge" : "Gerät / Lizenz";
  const save = () => {
    if (!edit?.person) return;
    const items = inventarOf(edit.person);
    saveInventar(edit.person, edit.isNew ? [...items, edit.item] : items.map((i) => (i.id === edit.item.id ? edit.item : i)));
    setEdit(null);
    setVersion((v) => v + 1);
  };
  const remove = () => {
    if (!edit?.person) return;
    saveInventar(edit.person, inventarOf(edit.person).filter((i) => i.id !== edit.item.id));
    setEdit(null);
    setVersion((v) => v + 1);
  };
  const set = (patch: Partial<InvItem>) => edit && setEdit({ ...edit, item: { ...edit.item, ...patch } });
  return (
    <>
      <div className="infra-head">
        <p>
          {rows.length} {kind === "key" ? "Schlüssel, Badges & Tokens" : "Geräte, Software & Lizenzen"} · {active} aktiv
        </p>
        <button type="button" className="btn-primary infra-btn" onClick={() => setEdit({ item: { ...blankItem(kind), datum: today() }, person: null, isNew: true })}>
          + {noun} ausgeben
        </button>
      </div>
      <DmsTable rows={rows} columns={columns} rowKey={(r) => `${r.person.name}-${r.item.id}`} label={kind === "key" ? "Tokens & Schlüssel" : "Hardware & Software"} unit="Einträge" />
      {edit ? (
        // Edit in place (overlay); the same item shows in the person's Profil → Inventar & Infrastruktur.
        <div className="wmodal" role="dialog" aria-label={edit.isNew ? `${noun} ausgeben` : `${noun} bearbeiten`}>
          <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={() => setEdit(null)} />
          <div className="wmodal-body infra-modal infra-inv-modal">
            <button type="button" className="wmodal-close" aria-label="Schließen" onClick={() => setEdit(null)}>
              <img src={a.iconCloseDark} alt="" width={16} height={16} />
            </button>
            <h2>{edit.isNew ? `${noun} ausgeben` : `${edit.item.name || noun} bearbeiten`}</h2>
            {edit.isNew ? (
              <Field label="Mitarbeiter" required>
                <Select
                  value={edit.person?.name ?? ""}
                  onChange={(name) => {
                    const person = staff().find((m) => m.name === name) ?? null;
                    setEdit({ ...edit, person, item: { ...edit.item, ausgabe: edit.item.ausgabe || (person ? hrmOf(person) : "") } });
                  }}
                  options={staff().map((m) => m.name)}
                  placeholder="Mitarbeiter wählen"
                />
              </Field>
            ) : edit.person ? (
              <div className="infra-inv-who">
                <Who person={edit.person} open={false} />
              </div>
            ) : null}
            <div className="infra-inv-grid">
              <Field label={kind === "key" ? "Typ" : "Kategorie"}>
                <Select value={edit.item.kategorie} onChange={(v) => set({ kategorie: v })} options={kind === "key" ? KEY_TYPEN : ASSET_KATEGORIEN} />
              </Field>
              <Field label="Bezeichnung" required>
                <Text value={edit.item.name} onChange={(v) => set({ name: v })} placeholder={kind === "key" ? "z. B. Büro-Zugangskarte" : "z. B. ThinkPad X1 Carbon"} />
              </Field>
              <Field label={kind === "key" ? "Nummer" : "Inventar- / Seriennummer"}>
                <Text value={edit.item.nummer} onChange={(v) => set({ nummer: v })} />
              </Field>
              {kind === "key" ? (
                <Field label="Gebäude / Bereich">
                  <Text value={edit.item.beschreibung} onChange={(v) => set({ beschreibung: v })} />
                </Field>
              ) : null}
              <Field label="Ausgegeben am">
                <Text value={edit.item.datum} onChange={(v) => set({ datum: v })} placeholder="TT.MM.JJJJ" />
              </Field>
              {kind === "key" ? (
                <Field label="Rückgabe am">
                  <Text value={edit.item.rueckgabe} onChange={(v) => set({ rueckgabe: v })} placeholder="TT.MM.JJJJ" />
                </Field>
              ) : null}
              <Field label="Ausgegeben von">
                <Select value={edit.item.ausgabe} onChange={(v) => set({ ausgabe: v })} options={edit.person ? ausgabeOptions(edit.person) : []} />
              </Field>
              <Field label="Status">
                <Select value={edit.item.status} onChange={(v) => set({ status: (v || "Aktiv") as InvStatus, rueckgabe: v === "Zurückgegeben" && !edit.item.rueckgabe ? today() : edit.item.rueckgabe })} options={STATUS} />
              </Field>
            </div>
            <Field label="Notiz">
              <textarea className="text-field infra-inv-note" value={edit.item.notiz} onChange={(event) => set({ notiz: event.target.value })} rows={3} />
            </Field>
            {edit.person && !edit.isNew ? (
              <button type="button" className="infra-inv-link" onClick={() => edit.person && openPerson(edit.person)}>
                Im Inventar von {edit.person.name} öffnen
              </button>
            ) : null}
            <footer className="wmodal-foot infra-inv-foot">
              {!edit.isNew ? (
                <button type="button" className="btn-secondary infra-inv-delete" onClick={remove}>
                  Löschen
                </button>
              ) : null}
              <span />
              <button type="button" className="btn-secondary" onClick={() => setEdit(null)}>
                Abbrechen
              </button>
              <button type="button" className="btn-primary" disabled={!edit.person || !edit.item.name.trim()} onClick={save}>
                {edit.isNew ? "Ausgeben" : "Speichern"}
              </button>
            </footer>
          </div>
        </div>
      ) : null}
    </>
  );
}

const today = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
};

/* ---------------------------------------------------------------- Marketing */

/** Scales a picked image down (longest side 640px, as the face pool) and returns it as a data URL. */
function readPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("image"));
      img.onload = () => {
        const scale = Math.min(1, 640 / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.88));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Organisation → Marketing: the Profilfoto of every Mitarbeiter and Bewerber. Hochladen / Ersetzen / Löschen write
 * the photo onto the person and into `photos.ts`, so tabs, cards, Organigramm, chat, Kalender, the avatar top right
 * (Julia Atkinson) … all follow at once. In memory, a reload resets.
 */
function MarketingTab() {
  const [, setVersion] = useState(0);
  const [snack, setSnack] = useState<{ message: string; tone?: "ok" | "error"; undo?: () => void } | null>(null);
  const apply = (person: TeamMember, src: string) => {
    person.photo = src;
    setPhoto(person.name, src);
    setVersion((n) => n + 1);
  };
  const onFile = async (person: TeamMember, file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setSnack({ message: "Bitte ein Bild (JPG, PNG, WebP) wählen.", tone: "error" });
    if (file.size > 20 * 1024 * 1024) return setSnack({ message: "Upload fehlgeschlagen: zu groß (max. 20 MB).", tone: "error" });
    const before = person.photo;
    try {
      apply(person, await readPhoto(file));
      setSnack({ message: `Profilfoto von ${person.name} ${before ? "ersetzt" : "hinzugefügt"}.`, undo: () => apply(person, before) });
    } catch {
      setSnack({ message: "Das Bild konnte nicht gelesen werden.", tone: "error" });
    }
  };
  const remove = (person: TeamMember) => {
    const before = person.photo;
    apply(person, "");
    setSnack({ message: `Profilfoto von ${person.name} gelöscht.`, tone: "error", undo: () => apply(person, before) });
  };
  type Row = { person: TeamMember };
  const rows: Row[] = TEAM.map((person) => ({ person }));
  const ohne = rows.filter((r) => !r.person.photo).length;
  const columns: DmsColumn<Row>[] = [
    { key: "wer", label: "Mitarbeiter", width: "minmax(260px, 260fr)", text: (r) => r.person.name, render: (r) => <Who person={r.person} /> },
    { key: "abt", label: "Abteilung / Typ", width: "minmax(200px, 200fr)", text: (r) => (isEmployee(r.person) ? r.person.abteilung || "Ohne Abteilung" : r.person.typ ?? "–") },
    {
      key: "foto",
      label: "Profilfoto",
      width: "minmax(140px, 140fr)",
      text: (r) => (r.person.photo ? "Foto" : "Kein Foto"),
      render: (r) =>
        r.person.photo ? (
          <img className="mk-thumb" src={r.person.photo} alt={`Profilfoto von ${r.person.name}`} />
        ) : (
          <span className="mk-thumb none">
            <img src={a.clientBlank} alt="" />
          </span>
        ),
    },
    { key: "status", label: "Status", width: "minmax(150px, 150fr)", text: (r) => (r.person.photo ? "Foto vorhanden" : "Kein Foto"), render: (r) => <Status ok={Boolean(r.person.photo)} text={r.person.photo ? "Foto vorhanden" : "Kein Foto"} /> },
    {
      key: "aktion",
      label: "Aktion",
      width: "minmax(230px, 230fr)",
      text: () => "",
      render: (r) => (
        <span className="mk-actions">
          {/* Every upload goes through DmsUpload: same Profilfoto context as Mitarbeiter anlegen (`PhotoUpload`). */}
          <DmsUpload
            className={r.person.photo ? "btn-secondary infra-btn mk-upload" : "btn-primary infra-btn mk-upload"}
            context={{ source: "partner.stammdaten.anhang", entityType: null, entityId: null, slot: "profilfoto", knownMetadata: {} }}
            accept="image/*"
            multiple={false}
            note={false}
            onFiles={(files) => void onFile(r.person, files[0])}
          >
            <Icon src={a.upload} size={14} />
            {r.person.photo ? "Foto ersetzen" : "Foto hochladen"}
          </DmsUpload>
          {r.person.photo ? (
            <button type="button" className="mk-delete" aria-label={`Profilfoto von ${r.person.name} löschen`} title="Foto löschen" onClick={() => remove(r.person)}>
              <img src={a.trash} alt="" width={16} height={16} />
            </button>
          ) : null}
        </span>
      ),
    },
  ];
  return (
    <>
      <div className="infra-head">
        <p>
          {rows.length} Personen · {ohne ? <strong>{ohne} ohne Profilfoto</strong> : "alle mit Profilfoto"} · Profilfotos gelten in ganz Wino
        </p>
      </div>
      <DmsTable rows={rows} columns={columns} rowKey={(r) => r.person.name} label="Profilfotos" unit="Personen" />
      {snack ? <Snackbar message={snack.message} tone={snack.tone} onUndo={snack.undo} onClose={() => setSnack(null)} /> : null}
    </>
  );
}
