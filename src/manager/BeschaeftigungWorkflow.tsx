import { useState } from "react";
import * as a from "../assets/index";
import { Icon, Notice } from "../ui";
import { DataCard, focusForm } from "../person/cards";
import { Field, Select, Text } from "../person/forms";
import { ABTEILUNGEN, type TeamMember } from "./hrmTeam";
import { anstellungOf } from "./MitarbeiterProfil";
import { DateInput, Shell, type Step } from "./KooperationWorkflow";
import {
  AUSMASS,
  BEFRISTUNG,
  BEITRAGSGRUPPEN,
  BESCH_AREAS,
  BESCH_ARTEN,
  DIENSTGEBER,
  DIENSTORTE,
  HOMEOFFICE,
  KOLLEKTIVVERTRAEGE,
  KUENDIGUNGSTERMINE,
  PENDLER,
  PROBEZEIT,
  SONDERZAHLUNGEN,
  UEBERSTUNDEN,
  VERWENDUNGSGRUPPEN,
  VORSORGEKASSEN,
  ZEITMODELLE,
  beschaeftigungOf,
  dienstCard,
  dienstDone,
  dienstjahre,
  entgeltCard,
  entgeltDone,
  kuendigungsfrist,
  organigrammCard,
  STATUS_TEXT,
  saveBeschaeftigung,
  urlaubsanspruch,
  type BeschAreaId,
  type Beschaeftigung,
} from "./beschaeftigung";
import {
  DIENSTE,
  FNS,
  LEVEL_LABEL,
  ROLE_LABEL,
  dienstOf,
  isoDate,
  saveZuordnungen,
  useOrganigramm,
  zStatus,
  zuordnungenOf,
  type Dienst,
  type OrgFn,
  type OrgGroup,
  type Zuordnung,
} from "./organigramm";

const pad = (n: number) => String(n).padStart(2, "0");
const fmt = (d: Date) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
const today = () => fmt(new Date());
/** The day after a dd.mm.yyyy date (the new Zuordnung starts right after the old one ends). */
const dayAfter = (date: string) => {
  const iso = isoDate(date);
  if (!iso) return "";
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + 1);
  return fmt(d);
};
let counter = 0;
const newId = () => `z-${Date.now().toString(36)}-${counter++}`;

/**
 * Mitarbeiter → Profil → Beschäftigung → Editieren: the "Beschäftigungsdaten Workflow" dock tab with three steps:
 * Dienstverhältnis, Arbeitszeit & Entgelt, Organigramm. Built like the Kooperation workflows (Shell).
 */
export function BeschaeftigungWorkflow({ person, area, onArea, onClose }: { person: TeamMember; area: BeschAreaId; onArea: (area: BeschAreaId) => void; onClose: () => void }) {
  const anstellung = anstellungOf(person);
  const saved = beschaeftigungOf(person, anstellung);
  const groups = useOrganigramm();
  const [draft, setDraft] = useState<Beschaeftigung>(saved);
  const [zs, setZs] = useState<Zuordnung[]>(() => zuordnungenOf(person.name, saved.eintritt));
  const [note, setNote] = useState<string | null>(null);
  const patch = (fields: Partial<Beschaeftigung>) => setDraft((d) => ({ ...d, ...fields }));
  const memberNow = zs.filter((z) => z.member && zStatus(z) === "aktiv");
  const orgDone = memberNow.length === 1 && groups.some((g) => g.id === memberNow[0].gruppe);
  const steps: Step[] = [
    { id: "dienstverhaeltnis", label: "Dienstverhältnis", icon: a.suitcaseWork, done: dienstDone(draft) },
    { id: "entgelt", label: "Arbeitszeit & Entgelt", icon: a.aktClock, done: entgeltDone(draft) },
    { id: "organigramm", label: "Organigramm", icon: a.mOvGroup, done: orgDone },
  ];

  const save = (close: boolean) => {
    saveBeschaeftigung(person, draft);
    // Profil, Dienstvertrag and Kooperation read the Anstellung: keep it in step.
    const [tag = "", monat = "", jahr = ""] = draft.eintritt.split(".");
    person.anstellung = {
      ...anstellung,
      position: draft.position,
      ausmass: draft.ausmass,
      wochenstunden: draft.wochenstunden,
      urlaub: draft.urlaub,
      standort: /Kapfenberg/.test(draft.dienstort) ? "Kapfenberg" : "Schladming",
      ...(isoDate(draft.eintritt) ? { eintrittTag: tag, eintrittMonat: monat, eintrittJahr: jahr } : {}),
    };
    if (draft.position) person.role = draft.position;
    saveZuordnungen(person.name, zs);
    // The Abteilung of the side nav follows today's Mitgliedschaft (H2).
    const home = groups.find((g) => g.id === zs.find((z) => z.member && zStatus(z) === "aktiv")?.gruppe);
    if (home && ABTEILUNGEN.some((d) => d.name === home.name) && person.abteilung !== home.name) {
      for (const dept of ABTEILUNGEN) dept.people = dept.people.filter((n) => n !== person.name);
      ABTEILUNGEN.find((d) => d.name === home.name)?.people.push(person.name);
      person.abteilung = home.name;
    }
    if (close) onClose();
    else setNote("Änderungen gespeichert.");
  };
  const at = BESCH_AREAS.findIndex((x) => x.id === area);
  const next = () => (at === BESCH_AREAS.length - 1 ? save(true) : onArea(BESCH_AREAS[at + 1].id));

  const left =
    area === "dienstverhaeltnis" ? (
      <DienstForm draft={draft} patch={patch} />
    ) : area === "entgelt" ? (
      <EntgeltForm draft={draft} patch={patch} />
    ) : (
      <OrgForm person={person} groups={groups} zs={zs} setZs={setZs} eintritt={draft.eintritt} />
    );

  const preview = area === "organigramm" ? (zuordnungenOf(person.name, saved.eintritt).length ? organigrammCard(zuordnungenOf(person.name, saved.eintritt), groups) : null) : area === "entgelt" ? entgeltCard(saved) : dienstCard(saved, person);
  const meta = BESCH_AREAS.find((x) => x.id === area)!;

  return (
    <Shell
      person={person}
      steps={steps}
      step={area}
      onStep={(id) => onArea(id as BeschAreaId)}
      left={left}
      right={
        <aside className={preview ? "sw-preview" : "sw-preview empty"}>
          <header className="sw-preview-head">
            <span>
              <Icon src={meta.icon} size={22} />
              {meta.label}
            </span>
          </header>
          {preview ? <p className="sw-now">Aktuell in Wino</p> : null}
          <div className="sw-cards">
            {preview ? (
              <DataCard card={preview} full />
            ) : (
              <DataCard card={{ id: `${area}-leer`, empty: { icon: meta.icon, title: meta.empty.title, lead: "Du kannst", link: meta.empty.link } }} full onAdd={focusForm} />
            )}
          </div>
        </aside>
      }
      onClose={onClose}
      onDraft={() => save(false)}
      onNext={next}
      last={at === BESCH_AREAS.length - 1}
      saved={note}
    />
  );
}

function DienstForm({ draft, patch }: { draft: Beschaeftigung; patch: (f: Partial<Beschaeftigung>) => void }) {
  return (
    <form className="sw-form pa-card" onSubmit={(e) => e.preventDefault()}>
      <h2>Dienstverhältnis</h2>
      <p className="ma-wf-hint">Inhalt des Dienstzettels nach § 2 AVRAG.</p>
      <Field label="Dienstgeber">
        <Select value={draft.dienstgeber} onChange={(v) => patch({ dienstgeber: v })} options={DIENSTGEBER} />
      </Field>
      <Field label="Dienstort">
        <Select value={draft.dienstort} onChange={(v) => patch({ dienstort: v })} options={DIENSTORTE} />
      </Field>
      <Field label="Beschäftigungsart">
        <Select value={draft.art} onChange={(v) => patch({ art: v })} options={BESCH_ARTEN} />
      </Field>
      <Field label="Position / Verwendung">
        <Text value={draft.position} onChange={(v) => patch({ position: v })} />
      </Field>
      <DateInput label="Eintrittsdatum" value={draft.eintritt} onChange={(v) => patch({ eintritt: v, urlaub: draft.urlaub || urlaubsanspruch(v) })} />
      <Field label="Befristung">
        <Select value={draft.befristung} onChange={(v) => patch({ befristung: v })} options={BEFRISTUNG} />
      </Field>
      {draft.befristung === "Befristet" ? <DateInput label="Befristet bis" value={draft.befristetBis} onChange={(v) => patch({ befristetBis: v })} /> : null}
      <Field label="Probezeit (§ 19 AngG, höchstens 1 Monat)">
        <Select value={draft.probezeit} onChange={(v) => patch({ probezeit: v })} options={PROBEZEIT} />
      </Field>
      <Field label="Kollektivvertrag">
        <Select value={draft.kollektivvertrag} onChange={(v) => patch({ kollektivvertrag: v })} options={KOLLEKTIVVERTRAEGE} />
      </Field>
      <Field label="Einstufung">
        <Select value={draft.verwendungsgruppe} onChange={(v) => patch({ verwendungsgruppe: v })} options={VERWENDUNGSGRUPPEN} />
      </Field>
      <DateInput label="Vorrückungsstichtag (Vordienstzeiten)" value={draft.vorrueckungsstichtag} onChange={(v) => patch({ vorrueckungsstichtag: v })} />
      <Field label="Kündigungstermin">
        <Select value={draft.kuendigungstermin} onChange={(v) => patch({ kuendigungstermin: v })} options={KUENDIGUNGSTERMINE} />
      </Field>
      <p className="ma-wf-hint">
        Kündigungsfrist Dienstgeber (§ 20 AngG): <strong>{draft.eintritt ? kuendigungsfrist(draft.eintritt) : "-"}</strong>
        {draft.eintritt ? ` bei ${dienstjahre(draft.eintritt)} Dienstjahren` : ""}. Dienstnehmer: 1 Monat zum Monatsletzten.
      </p>
      <DateInput label="Dienstzettel ausgestellt am (§ 2 AVRAG)" value={draft.dienstzettel} onChange={(v) => patch({ dienstzettel: v })} />
      <Field label="Homeoffice-Vereinbarung (§ 2h AVRAG, schriftlich)">
        <Select value={draft.homeoffice} onChange={(v) => patch({ homeoffice: v })} options={HOMEOFFICE} />
      </Field>
      <DateInput label="Karenz von (MSchG / VKG, optional)" value={draft.karenzVon} onChange={(v) => patch({ karenzVon: v })} />
      <DateInput label="Karenz bis" value={draft.karenzBis} onChange={(v) => patch({ karenzBis: v })} />
    </form>
  );
}

function EntgeltForm({ draft, patch }: { draft: Beschaeftigung; patch: (f: Partial<Beschaeftigung>) => void }) {
  return (
    <form className="sw-form pa-card" onSubmit={(e) => e.preventDefault()}>
      <h2>Arbeitszeit & Entgelt</h2>
      <Field label="Beschäftigungsausmaß">
        <Select
          value={draft.ausmass}
          onChange={(v) => patch({ ausmass: v, wochenstunden: v === "Vollzeit" || v === "Lehrling" ? "38,5" : v === "Karenz" ? "0" : v === "Geringfügig" ? "8" : "20" })}
          options={AUSMASS}
        />
      </Field>
      <Field label="Normalarbeitszeit (Stunden / Woche, KV 38,5)">
        <Text value={draft.wochenstunden} onChange={(v) => patch({ wochenstunden: v })} />
      </Field>
      <Field label="Arbeitszeitmodell">
        <Select value={draft.zeitmodell} onChange={(v) => patch({ zeitmodell: v })} options={ZEITMODELLE} />
      </Field>
      {/Kernzeit \(/.test(draft.zeitmodell) ? (
        <Field label="Kernzeit">
          <Text value={draft.kernzeit} onChange={(v) => patch({ kernzeit: v })} />
        </Field>
      ) : null}
      <Field label="Arbeitstage">
        <Text value={draft.arbeitstage} onChange={(v) => patch({ arbeitstage: v })} />
      </Field>
      <Field label="Überstunden">
        <Select value={draft.ueberstunden} onChange={(v) => patch({ ueberstunden: v })} options={UEBERSTUNDEN} />
      </Field>
      <Field label="Urlaubsanspruch (Arbeitstage / Jahr, § 2 UrlG: 25, ab 25 Dienstjahren 30)">
        <Text value={draft.urlaub} onChange={(v) => patch({ urlaub: v })} />
      </Field>
      <Field label="Bruttomonatsgehalt (€)">
        <Text value={draft.gehalt} onChange={(v) => patch({ gehalt: v })} />
      </Field>
      <Field label="KV-Mindestgehalt der Einstufung (€)">
        <Text value={draft.kvMindest} onChange={(v) => patch({ kvMindest: v })} />
      </Field>
      {draft.gehalt && draft.kvMindest && Number(draft.gehalt.replace(/\D/g, "")) < Number(draft.kvMindest.replace(/\D/g, "")) ? (
        <Notice tone="error" title="Unter dem KV-Mindestgehalt">
          Das Bruttomonatsgehalt darf das kollektivvertragliche Mindestgehalt nicht unterschreiten.
        </Notice>
      ) : null}
      <Field label="Sonderzahlungen">
        <Select value={draft.sonderzahlungen} onChange={(v) => patch({ sonderzahlungen: v })} options={SONDERZAHLUNGEN} />
      </Field>
      <Field label="Sozialversicherungsträger">
        <Text value={draft.sv} onChange={(v) => patch({ sv: v })} />
      </Field>
      <Field label="Beitragsgruppe">
        <Select value={draft.beitragsgruppe} onChange={(v) => patch({ beitragsgruppe: v })} options={BEITRAGSGRUPPEN} />
      </Field>
      <Field label="Mitarbeitervorsorgekasse (Abfertigung NEU, 1,53 %)">
        <Select value={draft.vorsorgekasse} onChange={(v) => patch({ vorsorgekasse: v })} options={VORSORGEKASSEN} />
      </Field>
      <Field label="Pendlerpauschale">
        <Select value={draft.pendler} onChange={(v) => patch({ pendler: v })} options={PENDLER} />
      </Field>
    </form>
  );
}

/** One Organigramm place: Innendienst / Außendienst (H2), then the group. */
function GroupPick({ groups, value, onChange }: { groups: OrgGroup[]; value: string; onChange: (id: string) => void }) {
  const current = groups.find((g) => g.id === value);
  const [dienst, setDienst] = useState<Dienst | "H1">(current?.level === 1 ? "H1" : (current && dienstOf(current)) || "Innendienst");
  const options = groups.filter((g) => (dienst === "H1" ? g.level === 1 : g.level === 2 && dienstOf(g) === dienst));
  return (
    <>
      <Field label="Bereich">
        <Select
          value={dienst === "H1" ? "Geschäftsführung (H1)" : dienst}
          onChange={(v) => {
            const d = v.startsWith("Geschäftsführung") ? "H1" : (v as Dienst);
            setDienst(d);
            const first = groups.find((g) => (d === "H1" ? g.level === 1 : g.level === 2 && dienstOf(g) === d));
            if (first) onChange(first.id);
          }}
          options={["Geschäftsführung (H1)", ...DIENSTE]}
        />
      </Field>
      <Field label={dienst === "H1" ? "Gruppe" : "Abteilung"}>
        <Select value={current?.name ?? ""} onChange={(v) => onChange(options.find((g) => g.name === v)?.id ?? value)} options={options.map((g) => g.name)} />
      </Field>
    </>
  );
}

function OrgForm({ person, groups, zs, setZs, eintritt }: { person: TeamMember; groups: OrgGroup[]; zs: Zuordnung[]; setZs: (f: (list: Zuordnung[]) => Zuordnung[]) => void; eintritt: string }) {
  const [mode, setMode] = useState<null | "wechsel" | "funktion">(null);
  const current = zs.find((z) => z.member && zStatus(z) === "aktiv");
  const firstH2 = groups.find((g) => g.level === 2 && g.id !== current?.gruppe)?.id ?? "";
  const [wechsel, setWechsel] = useState({ bis: "", gruppe: firstH2, ab: "" });
  const [funktion, setFunktion] = useState<{ gruppe: string; fn: OrgFn; von: string; bis: string }>({ gruppe: firstH2, fn: "vorgesetzter", von: today(), bis: "" });
  const update = (id: string, fields: Partial<Zuordnung>) => setZs((list) => list.map((z) => (z.id === id ? { ...z, ...fields } : z)));
  const overlap = zs.filter((z) => z.member && zStatus(z) === "aktiv").length > 1;
  const sorted = [...zs].sort((x, y) => (isoDate(y.von) || "9").localeCompare(isoDate(x.von) || "9"));

  return (
    <div className="sw-form pa-card ma-org">
      <h2>Organigramm</h2>
      <p className="ma-wf-hint">
        Wo {person.name} im Organigramm steht – mit Zeitraum. Mitglied ist jede Person zu einem Zeitpunkt nur in einer Gruppe; Vorgesetzter, Leiter und Leiter Stv. kann sie
        zusätzlich in anderen Gruppen sein. Bei einem Abteilungswechsel endet die bisherige Zuordnung an einem Datum, ab dem Folgetag gilt die neue.
      </p>
      {overlap ? (
        <Notice tone="error" title="Mitglied in zwei Gruppen gleichzeitig">
          Bitte bei einer der Mitgliedschaften ein Enddatum setzen.
        </Notice>
      ) : null}

      <ul className="ma-org-list">
        {sorted.map((z) => {
          const g = groups.find((x) => x.id === z.gruppe);
          const status = zStatus(z);
          return (
            <li key={z.id} className={`ma-org-row ${status}`}>
              <header>
                <span className="ma-org-group">
                  {g ? <span className="og-level-tag small">{LEVEL_LABEL[g.level]}</span> : null}
                  <strong>{g?.name ?? "Gruppe gelöscht"}</strong>
                  {g && dienstOf(g) ? <span className="ma-org-dienst">{dienstOf(g)}</span> : null}
                </span>
                <span className={`ma-org-status ${status}`}>{STATUS_TEXT[status]}</span>
                <button type="button" className="og-icon-btn" aria-label="Zuordnung entfernen" title="Zuordnung entfernen" onClick={() => setZs((list) => list.filter((x) => x.id !== z.id))}>
                  <Icon src={a.iconCloseDark} size={14} />
                </button>
              </header>
              <div className="ma-org-what">
                <select className="og-select og-member" value={z.member ? "ja" : "nein"} disabled={g?.level === 3} onChange={(e) => update(z.id, { member: e.target.value === "ja" })}>
                  <option value="ja">Mitglied</option>
                  <option value="nein" disabled={!z.fns.length}>
                    Kein Mitglied
                  </option>
                </select>
                {z.fns.map((fn) => (
                  <span className="og-fn" key={fn}>
                    <select className="og-select" value={fn} onChange={(e) => update(z.id, { fns: z.fns.map((f) => (f === fn ? (e.target.value as OrgFn) : f)) })}>
                      {FNS.filter((f) => f === fn || !z.fns.includes(f)).map((f) => (
                        <option key={f} value={f}>
                          {ROLE_LABEL[f]}
                        </option>
                      ))}
                    </select>
                    <button type="button" className="og-fn-x" aria-label={`${ROLE_LABEL[fn]} entfernen`} onClick={() => update(z.id, { fns: z.fns.filter((f) => f !== fn), member: z.member || z.fns.length === 1 })}>
                      <Icon src={a.iconCloseDark} size={12} />
                    </button>
                  </span>
                ))}
                {FNS.some((f) => !z.fns.includes(f)) ? (
                  <button type="button" className="og-fn-add" title="Funktion hinzufügen" onClick={() => update(z.id, { fns: [...z.fns, FNS.find((f) => !z.fns.includes(f))!] })}>
                    <Icon src={a.plusCircle} size={18} />
                  </button>
                ) : null}
              </div>
              <div className="ma-org-dates">
                <DateInput label="Von" value={z.von} onChange={(v) => update(z.id, { von: v })} />
                <DateInput label="Bis (leer = offen)" value={z.bis} onChange={(v) => update(z.id, { bis: v })} />
              </div>
            </li>
          );
        })}
        {!zs.length ? <li className="ma-org-empty">Noch keine Zuordnung. Wähle unten eine Abteilung.</li> : null}
      </ul>

      <div className="ma-org-actions">
        <button type="button" className="btn-secondary" onClick={() => setMode(mode === "wechsel" ? null : "wechsel")}>
          <Icon src={a.plusCircle} size={16} />
          {current ? "Abteilung wechseln" : "Abteilung zuordnen"}
        </button>
        <button type="button" className="btn-secondary" onClick={() => setMode(mode === "funktion" ? null : "funktion")}>
          <Icon src={a.plusCircle} size={16} />
          Funktion in einer Gruppe
        </button>
      </div>

      {mode === "wechsel" ? (
        <div className="ma-org-panel">
          <h3>{current ? "Abteilung wechseln" : "Abteilung zuordnen"}</h3>
          {current ? (
            <DateInput
              label={`In ${groups.find((g) => g.id === current.gruppe)?.name ?? "bisheriger Abteilung"} bis`}
              value={wechsel.bis}
              onChange={(v) => setWechsel((w) => ({ ...w, bis: v, ab: w.ab || dayAfter(v) }))}
            />
          ) : null}
          <GroupPick groups={groups.filter((g) => g.level !== 3)} value={wechsel.gruppe} onChange={(id) => setWechsel((w) => ({ ...w, gruppe: id }))} />
          <DateInput label="Ab" value={wechsel.ab || (current ? "" : eintritt)} onChange={(v) => setWechsel((w) => ({ ...w, ab: v }))} />
          <footer className="ma-org-panel-foot">
            <button type="button" className="btn-secondary" onClick={() => setMode(null)}>
              Abbrechen
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={!wechsel.gruppe || (current ? !isoDate(wechsel.bis) : false) || !isoDate(wechsel.ab || (current ? "" : eintritt))}
              onClick={() => {
                const ab = wechsel.ab || eintritt;
                setZs((list) => [...list.map((z) => (current && z.id === current.id ? { ...z, bis: wechsel.bis } : z)), { id: newId(), gruppe: wechsel.gruppe, member: true, fns: [], von: ab, bis: "" }]);
                setMode(null);
                setWechsel({ bis: "", gruppe: firstH2, ab: "" });
              }}
            >
              Übernehmen
            </button>
          </footer>
        </div>
      ) : null}

      {mode === "funktion" ? (
        <div className="ma-org-panel">
          <h3>Funktion in einer Gruppe</h3>
          <GroupPick groups={groups.filter((g) => g.level !== 3)} value={funktion.gruppe} onChange={(id) => setFunktion((f) => ({ ...f, gruppe: id }))} />
          <Field label="Funktion">
            <Select value={ROLE_LABEL[funktion.fn]} onChange={(v) => setFunktion((f) => ({ ...f, fn: FNS.find((fn) => ROLE_LABEL[fn] === v) ?? f.fn }))} options={FNS.map((fn) => ROLE_LABEL[fn])} />
          </Field>
          <DateInput label="Von" value={funktion.von} onChange={(v) => setFunktion((f) => ({ ...f, von: v }))} />
          <DateInput label="Bis (leer = offen)" value={funktion.bis} onChange={(v) => setFunktion((f) => ({ ...f, bis: v }))} />
          <footer className="ma-org-panel-foot">
            <button type="button" className="btn-secondary" onClick={() => setMode(null)}>
              Abbrechen
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={!funktion.gruppe || !isoDate(funktion.von)}
              onClick={() => {
                setZs((list) => [...list, { id: newId(), gruppe: funktion.gruppe, member: false, fns: [funktion.fn], von: funktion.von, bis: funktion.bis }]);
                setMode(null);
              }}
            >
              Übernehmen
            </button>
          </footer>
        </div>
      ) : null}
    </div>
  );
}
