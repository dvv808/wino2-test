import { useEffect, useState } from "react";
import * as a from "../assets/index";
import { ColumnFilter, FilterSummary, filterInputProps, matchesFilter } from "../honorar/ColumnFilter";
import { ConfirmModal, StickyScroll } from "../honorar/ui";
import { DmsTable, RowMenu, type DmsColumn } from "../dms/ui";
import { DmsUpload } from "../dms/upload";
import { EmptyGlyph, FilePreview } from "../person/cards";
import { useKeptState } from "../lib/keptState";
import { Icon, Snackbar } from "../ui";
import { useWorkflow } from "../workflow";
import { ME } from "../chat/chatStore";
import { ArtChips } from "../home/WissenWeiterbildungen";
import { adresseOf, anbieterOf, artOf, internOf, mapsUrl, openWissenAngebot } from "../home/wissen";
import { member, slugOf, type TeamMember } from "./hrmTeam";
import { CommentModal, PruefenModal, StatusCell } from "./HrmWeiterbildung";
import { ablehnen, dropNotice, genehmigen, hasIdd, hoursText, patchOf, restorePatch, type Angebot, type Weiterbildung } from "./weiterbildung";
import {
  WBM_STATUS_LABEL,
  addDocs,
  bookingFor,
  countOf,
  datumText,
  deleteAngebot,
  draftOf,
  eingeladenFor,
  emptyDraft,
  eur,
  foldersOf,
  kostenOf,
  lernerfolgOf,
  summe,
  zeilenOf,
  iddOf,
  managerAngebote,
  onWbManagerChange,
  removeDoc,
  removeTeilnehmer,
  statusOf,
  teilnehmerFor,
  type WbDoc,
  type WbFolder,
  type WbmStatus,
} from "./wbStore";
import { WbWizard, type WizardStep } from "./WbWizard";
import { KostenCard } from "./WbKosten";
import { LernerfolgView } from "./WbLernerfolg";

/**
 * HRM → Module → Workflows → Weiterbildungs-Manager (Figma Wino 23291:503660): "HRM Admin / Weiterbildungen" with
 * Weiterbildung hinzufügen; list (hot cards Offen / Abgeschl., standard table), empty state, detail page with
 * Bildungsdetails | Teilnehmer (Teilnehmer | Eingeladen) | Dokumente. Editieren always jumps into the wizard step
 * of that area. Costs: Kosten column (list), Ausbildungskosten card (Bildungsdetails), AG-Anteil / MA-Anteil / Kosten
 * Gesamt with a sum row (Teilnehmer). Intern courses with a Lernerfolgskontrolle get the Lernerfolgskontrolle tab.
 */

type Detail = { id: string; tab: "details" | "teilnehmer" | "dokumente" | "lernerfolg"; sub?: "teilnehmer" | "eingeladen" } | null;
type Wizard = { id?: string; step: WizardStep } | null;
type Snack = { message: string; undo?: () => void } | null;

export function WbManager() {
  const [, setVersion] = useState(0);
  useEffect(() => onWbManagerChange(() => setVersion((v) => v + 1)), []);
  const [detail, setDetail] = useKeptState<Detail>("wbm.detail", null);
  const [wizard, setWizard] = useState<Wizard>(null);
  const [snack, setSnack] = useState<Snack>(null);
  const [confirmDelete, setConfirmDelete] = useState<Angebot | null>(null);
  const [searching, setSearching] = useState(false);
  const [needle, setNeedle] = useState("");
  const all = managerAngebote();
  const angebot = detail ? all.find((c) => c.id === detail.id) : undefined;
  const edit = (c: Angebot, step: WizardStep = "allgemein") => setWizard({ id: c.id, step });

  return (
    <div className="content-shell bestand-body wbmg-shell">
      <main className="wbmg-main">
        <header className="wbmg-head">
          <span>
            <strong>HRM Admin</strong>
            <span>Weiterbildungen</span>
          </span>
          <span className="og-head-tools">
            <button type="button" className="btn-primary wbmg-add" onClick={() => setWizard({ step: "allgemein" })}>
              <img src={a.plusCircle} alt="" width={16} height={16} className="wi-white" />
              Weiterbildung hinzufügen
            </button>
            <span className="og-head-divider" />
            <button
              type="button"
              className={searching ? "og-head-search on" : "og-head-search"}
              aria-label="Weiterbildungen durchsuchen"
              aria-pressed={searching}
              onClick={() => {
                if (searching) setNeedle("");
                setSearching(!searching);
              }}
            >
              <Icon src={a.searchDark} size={20} />
            </button>
          </span>
        </header>
        {searching && !angebot ? (
          <label className="wbmg-search">
            <Icon src={a.search} size={18} />
            <input autoFocus className="text-field" placeholder="Titel, Anbieter, Adresse …" value={needle} onChange={(e) => setNeedle(e.target.value)} />
          </label>
        ) : null}
        {angebot && detail ? (
          <DetailPage
            angebot={angebot}
            detail={detail}
            onDetail={setDetail}
            onBack={() => setDetail(null)}
            onEdit={(step) => edit(angebot, step)}
            onSnack={setSnack}
          />
        ) : all.length ? (
          <List
            rows={all}
            needle={needle}
            onOpen={(c) => setDetail({ id: c.id, tab: "details" })}
            onEdit={edit}
            onDelete={setConfirmDelete}
            onTeilnehmer={(c) => setDetail({ id: c.id, tab: "teilnehmer", sub: "teilnehmer" })}
            onDokumente={(c) => setDetail({ id: c.id, tab: "dokumente" })}
          />
        ) : (
          <EmptyList onAdd={() => setWizard({ step: "allgemein" })} />
        )}
      </main>
      {wizard ? (
        <WbWizard
          key={wizard.id ?? "neu"}
          initial={wizard.id ? draftOf(all.find((c) => c.id === wizard.id)!) : emptyDraft()}
          step={wizard.step}
          onClose={() => setWizard(null)}
          onSaved={(c, entwurf) => {
            setWizard(null);
            setDetail({ id: c.id, tab: "details" });
            setSnack({ message: entwurf ? "Weiterbildung als Entwurf gespeichert." : wizard.id ? "Änderungen gespeichert." : "Weiterbildung erfolgreich angelegt." });
          }}
        />
      ) : null}
      {confirmDelete ? (
        <ConfirmModal
          title="Weiterbildung wirklich löschen?"
          text={`Achtung: „${confirmDelete.titel}“ und alle Daten dazu (Teilnehmer, Anmeldungen, Dokumente) gehen verloren.`}
          confirmLabel="Löschen"
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => {
            deleteAngebot(confirmDelete);
            if (detail?.id === confirmDelete.id) setDetail(null);
            setConfirmDelete(null);
            setSnack({ message: "Weiterbildung wurde gelöscht." });
          }}
        />
      ) : null}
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

/* ---------- Empty state (Figma "Empty State") ---------- */

function EmptyList({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="pp-cards center wbmg-empty">
      <article className="pp-card empty">
        <div className="pp-empty-art">
          <span className="orb">
            <EmptyGlyph src={a.mbEducation} />
          </span>
        </div>
        <strong>Keine Weiterbildungen</strong>
        <p>
          Sobald Weiterbildungen angelegt wurden,
          <br />
          erscheinen diese hier.
        </p>
        <button type="button" className="btn-primary wbmg-empty-add" onClick={onAdd}>
          <img src={a.plusCircle} alt="" width={16} height={16} className="wi-white" />
          Weiterbildung anlegen
        </button>
      </article>
    </div>
  );
}

/* ---------- List (Figma "HRM Admin: Weiterbildung") ---------- */

type ColKey = "titel" | "anbieter" | "art" | "datum" | "adresse" | "kosten" | "dokumente" | "status" | "teilnehmer";
const COLS: { key: ColKey; label: string; width: string }[] = [
  { key: "titel", label: "Titel", width: "minmax(300px, 308fr)" },
  { key: "anbieter", label: "Anbieter", width: "minmax(160px, 167fr)" },
  { key: "art", label: "Art", width: "minmax(160px, 167fr)" },
  { key: "datum", label: "Datum", width: "minmax(230px, 251fr)" },
  { key: "adresse", label: "Adresse", width: "minmax(200px, 218fr)" },
  { key: "kosten", label: "Kosten", width: "minmax(130px, 150fr)" },
  { key: "dokumente", label: "Dokumente", width: "minmax(150px, 200fr)" },
  { key: "status", label: "Status", width: "minmax(130px, 141fr)" },
  { key: "teilnehmer", label: "Teilnehmer", width: "minmax(150px, 152fr)" },
];
const docCount = (c: Angebot) => countOf(foldersOf(c));
const text: Record<ColKey, (c: Angebot) => string> = {
  titel: (c) => `${c.titel} ${c.beschreibung}`,
  anbieter: anbieterOf,
  art: (c) => `${artOf(c)}${iddOf(c) ? " IDD" : ""}${c.arbeitszeit ? " AZ" : ""}`,
  datum: datumText,
  adresse: (c) => adresseOf(c).join(" "),
  kosten: (c) => (kostenOf(c).brutto ? `${eur(kostenOf(c).brutto, 0)} ${kostenOf(c).agProzent}% AG` : "kostenlos"),
  dokumente: (c) => String(docCount(c)),
  status: (c) => WBM_STATUS_LABEL[statusOf(c)],
  teilnehmer: (c) => teilnehmerFor(c).map((m) => m.name).join(" "),
};
type Hot = Exclude<WbmStatus, "entwurf">;
const HOT: { id: Hot; label: string; icon: string }[] = [
  { id: "offen", label: "Offen", icon: a.onhold },
  { id: "abgeschlossen", label: "Abgeschl.", icon: a.confirm },
];

export function Avatars({ people, onClick }: { people: TeamMember[]; onClick?: () => void }) {
  const shown = people.slice(0, 3);
  const rest = people.length - shown.length;
  if (!people.length) return <span className="wi-none">Noch keine</span>;
  return (
    <button
      type="button"
      className="wi-avatars wbmg-avatars"
      title={people.map((m) => m.name).join(", ")}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
    >
      {shown.map((m) => (m.photo ? <img key={m.name} src={m.photo} alt={m.name} /> : <span key={m.name} className="hrm-person-blank" />))}
      {rest > 0 ? <span className="wi-more">+{rest}</span> : null}
    </button>
  );
}

export function StatusChip({ status }: { status: WbmStatus }) {
  if (status === "offen")
    return (
      <span className="wbmg-status offen">
        <img src={a.onhold} alt="" width={14} height={14} />
        Offen
      </span>
    );
  if (status === "abgeschlossen")
    return (
      <span className="wb-chip done">
        <img src={a.confirm} alt="" width={14} height={14} />
        Abgeschlossen
      </span>
    );
  return (
    <span className="wbmg-status entwurf">
      <img src={a.drafts} alt="" width={16} height={16} />
      Entwurf
    </span>
  );
}

function List({
  rows: all,
  needle,
  onOpen,
  onEdit,
  onDelete,
  onTeilnehmer,
  onDokumente,
}: {
  rows: Angebot[];
  needle: string;
  onOpen: (c: Angebot) => void;
  onEdit: (c: Angebot) => void;
  onDelete: (c: Angebot) => void;
  onTeilnehmer: (c: Angebot) => void;
  onDokumente: (c: Angebot) => void;
}) {
  const [hot, setHot] = useState<Hot | null>(null);
  const [filters, setFilters] = useState<Partial<Record<ColKey, string>>>({});
  const q = needle.trim().toLocaleLowerCase("de-AT");
  const rows = all
    .filter((c) => (!hot || statusOf(c) === hot) && (!q || COLS.some((col) => text[col.key](c).toLocaleLowerCase("de-AT").includes(q))))
    .filter((c) => COLS.every((col) => !filters[col.key] || matchesFilter(filters[col.key], text[col.key](c))));
  const set = (key: ColKey) => (next: string) => setFilters((f) => ({ ...f, [key]: next }));
  const samples = (key: ColKey) => [...new Set(all.map(key === "titel" ? (c: Angebot) => c.titel : text[key]))];

  const runExport = () => {
    const lines = [["Titel", "Beschreibung", "Anbieter", "Art", "IDD", "Datum", "Adresse", "Kosten", "Kostenübernahme AG", "Dokumente", "Status", "Teilnehmer"]];
    for (const c of rows)
      lines.push([
        c.titel,
        c.beschreibung,
        anbieterOf(c),
        artOf(c),
        iddOf(c) ? `Modul 1: ${c.soll1} h, Modul 2: ${c.soll2} h` : "",
        datumText(c),
        adresseOf(c).join(", "),
        kostenOf(c).brutto ? eur(kostenOf(c).brutto) : "kostenlos",
        `${kostenOf(c).agProzent} %`,
        String(docCount(c)),
        WBM_STATUS_LABEL[statusOf(c)],
        teilnehmerFor(c).map((m) => m.name).join(", "),
      ]);
    const csv = lines.map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "Weiterbildungen.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="wbmg-list">
      <div className="freigaben-statbar wi-statbar">
        <div className="freigaben-stats">
          {HOT.map((h) => {
            const active = hot === h.id;
            const n = all.filter((c) => statusOf(c) === h.id).length;
            return (
              <button type="button" key={h.id} className={`stat-card clickable wb-stat ${h.id}${active ? " active" : ""}`} aria-pressed={active} onClick={() => setHot((c) => (c === h.id ? null : h.id))}>
                <span className="stat-copy">
                  <small>{h.label}</small>
                  <strong>{String(n).padStart(2, "0")}</strong>
                  <span>gesamt</span>
                </span>
                <span className="stat-icon">
                  <img src={h.icon} alt="" width={16} height={16} />
                </span>
              </button>
            );
          })}
        </div>
        <button type="button" className="hd-export" onClick={runExport}>
          <Icon src={a.download} size={18} />
          Export
        </button>
      </div>
      {hot ? (
        <div className="mb-ant-filterbar hz-filterbar">
          <div className="mb-ant-bubbles">
            <button type="button" className="mb-ant-bubble" onClick={() => setHot(null)}>
              {WBM_STATUS_LABEL[hot].toLowerCase()}
              <img src={a.iconCloseDark} alt="Filter entfernen" width={12} height={12} />
            </button>
          </div>
          <button
            type="button"
            className="mb-ant-reset"
            onClick={() => {
              setHot(null);
              setFilters({});
            }}
          >
            <img src={a.antRefresh} alt="" width={16} height={16} />
            Alle Filter zurücksetzen
          </button>
        </div>
      ) : null}
      <FilterSummary filters={filters} shown={rows.length} total={all.length} unit="Weiterbildungen" onReset={() => setFilters({})} />
      <div className="hz-table wi-table wbmg-table">
        <StickyScroll>
          <div className="hn-status-table dms-table" role="table" aria-label="Weiterbildungen" style={{ ["--st-cols" as string]: `${COLS.map((c) => c.width).join(" ")} 44px` }}>
            <div className="hn-st-head" role="row">
              {COLS.map((c) => (
                <div className="hn-st-th" role="columnheader" key={c.key}>
                  <span className="hn-st-label">
                    {c.label}
                    <ColumnFilter label={c.label} value={filters[c.key] ?? ""} samples={samples(c.key)} onChange={set(c.key)} />
                  </span>
                  <input className="col-input" aria-label={`${c.label} filtern`} {...filterInputProps(filters[c.key], set(c.key))} />
                </div>
              ))}
              <div className="hn-st-th" role="columnheader" aria-label="Aktionen" />
            </div>
            {rows.map((c) => {
              const [line1, line2] = adresseOf(c);
              const status = statusOf(c);
              return (
                <div
                  key={c.id}
                  className={`hn-st-row wi-row wbmg-row ${status}`}
                  role="row"
                  tabIndex={0}
                  onClick={() => onOpen(c)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") onOpen(c);
                  }}
                >
                  <div className="wi-c-titel">
                    <strong title={c.titel}>{c.titel}</strong>
                    <small>{c.beschreibung}</small>
                  </div>
                  <div className="wi-c-anbieter">
                    {internOf(c) ? <img src={a.mbIconWinter} alt="" width={14} height={14} /> : null}
                    {anbieterOf(c)}
                  </div>
                  <div>
                    <ArtChips c={c} />
                  </div>
                  <div className="wi-c-datum">
                    <img src={a.calendar} alt="" width={13} height={12} />
                    {datumText(c)}
                  </div>
                  <div className="wi-c-adresse">
                    <img src={a.mOvLocation} alt="" width={16} height={16} />
                    <span>
                      {line1}
                      <br />
                      {line2}
                    </span>
                  </div>
                  <div className="wbmg-c-kosten">
                    {kostenOf(c).brutto ? (
                      <>
                        <strong>{eur(kostenOf(c).brutto, 0)}</strong>
                        <small>{kostenOf(c).agProzent}% AG</small>
                      </>
                    ) : (
                      <span className="wi-none">kostenlos</span>
                    )}
                  </div>
                  <div className="wbmg-c-center">
                    <button
                      type="button"
                      className="wbmg-docs"
                      aria-label={`${docCount(c)} Dokumente öffnen`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDokumente(c);
                      }}
                    >
                      <img src={a.kmClip} alt="" width={14} height={14} />
                      {docCount(c)}
                    </button>
                  </div>
                  <div className="wbmg-c-center">
                    <StatusChip status={status} />
                  </div>
                  <div>
                    <Avatars people={teilnehmerFor(c)} onClick={() => onTeilnehmer(c)} />
                  </div>
                  <div className="wbmg-c-menu" onClick={(e) => e.stopPropagation()}>
                    <RowMenu
                      label={`Aktionen für ${c.titel}`}
                      items={[
                        { label: "Ansehen", icon: a.eye, onSelect: () => onOpen(c) },
                        { label: "Editieren", icon: a.menuEdit, onSelect: () => onEdit(c) },
                        { label: "Löschen", icon: a.trash, onSelect: () => onDelete(c) },
                      ]}
                    />
                  </div>
                </div>
              );
            })}
            {!rows.length ? <p className="dms-empty">Keine Weiterbildungen gefunden.</p> : null}
          </div>
        </StickyScroll>
      </div>
    </section>
  );
}

/* ---------- Detail ---------- */

function DetailPage({
  angebot,
  detail,
  onDetail,
  onBack,
  onEdit,
  onSnack,
}: {
  angebot: Angebot;
  detail: NonNullable<Detail>;
  onDetail: (d: Detail) => void;
  onBack: () => void;
  onEdit: (step: WizardStep) => void;
  onSnack: (s: Snack) => void;
}) {
  const tabs = [
    { id: "details", label: "Bildungsdetails", icon: a.mbEducation },
    { id: "teilnehmer", label: "Teilnehmer", icon: a.mOvGroup },
    { id: "dokumente", label: "Dokumente", icon: a.folder },
    ...(angebot.lernerfolg ? [{ id: "lernerfolg", label: "Lernerfolgskontrolle", icon: a.wbFragen }] : []),
  ] as { id: NonNullable<Detail>["tab"]; label: string; icon: string }[];
  return (
    <section className="wi-page wi-detail wbmg-detail">
      <button type="button" className="kal-akt-back wi-back" onClick={onBack}>
        <span>
          <Icon src={a.chevronDark} size={12} className="kal-prev" />
        </span>
        <u>Zurück</u>
      </button>
      <header className="wi-detail-head">
        <h1>{angebot.titel}</h1>
        {angebot.entwurf ? <StatusChip status="entwurf" /> : null}
      </header>
      <div className="wi-pills">
        {tabs.map((t) => (
          <button type="button" key={t.id} className={`wi-pill${detail.tab === t.id ? " active" : ""}`} onClick={() => onDetail({ ...detail, tab: t.id })}>
            <Icon src={t.icon} size={20} />
            {t.label}
          </button>
        ))}
      </div>
      {detail.tab === "details" ? (
        <div className="wi-card-wrap wbmg-cards">
          <AllgemeinCard angebot={angebot} onEdit={() => onEdit("allgemein")} />
          <KostenCard
            kosten={kostenOf(angebot)}
            people={teilnehmerFor(angebot).map((m) => m.name)}
            action={
              <span className="wbc-menu">
                <RowMenu label="Ausbildungskosten bearbeiten" items={[{ label: "Editieren", icon: a.menuEdit, onSelect: () => onEdit("kosten") }]} />
              </span>
            }
          />
        </div>
      ) : detail.tab === "lernerfolg" ? (
        <LernerfolgView lk={lernerfolgOf(angebot)} onEdit={() => onEdit(internOf(angebot) ? "lernerfolg" : "allgemein")} />
      ) : detail.tab === "teilnehmer" ? (
        <TeilnehmerTab angebot={angebot} sub={detail.sub ?? "teilnehmer"} onSub={(sub) => onDetail({ ...detail, sub })} onEdit={() => onEdit("mitarbeiter")} onSnack={onSnack} />
      ) : (
        <DokumenteTab angebot={angebot} />
      )}
    </section>
  );
}

/** Figma "Allgemein" card (the Wissen card plus Erstellt von am, IDD Stunden); ⋮ Editieren → wizard step 1. */
function AllgemeinCard({ angebot, onEdit }: { angebot: Angebot; onEdit: () => void }) {
  const { openHome } = useWorkflow();
  const [preview, setPreview] = useState<string | null>(null);
  // Informationen is always the last folder under Dokumente zur Bildung (Rückerstattung may come before it).
  const files = foldersOf(angebot).children[1].children.at(-1)!.files;
  const dmy = (day: string) => day.slice(0, 10).split("-").reverse().join(".");
  const rows: [string, React.ReactNode][] = [
    ["Erstellt von am", `${angebot.erstellt.by}, ${dmy(angebot.erstellt.at)}`],
    ["Titel", angebot.titel],
    ["Art", `${internOf(angebot) ? "Intern" : "Extern"} — ${angebot.art.replace(" mit Lernerfolg", "")}`],
    ["Arbeitszeit", `Gilt als Arbeitszeit: ${angebot.arbeitszeit ? "Ja" : "Nein"}`],
    ["Anbieter", anbieterOf(angebot)],
    ...(angebot.website
      ? ([
          [
            "Website",
            <a href={angebot.website} target="_blank" rel="noreferrer">
              {angebot.website}
            </a>,
          ],
        ] as [string, React.ReactNode][])
      : []),
    ["IDD Stunden", iddOf(angebot) ? `Modul 1: ${angebot.soll1} h · Modul 2: ${angebot.soll2} h` : "Keine"],
    ...(iddOf(angebot) ? ([["Qual. Anbieter", angebot.qualifiziert ? "Ja" : "Nein"]] as [string, React.ReactNode][]) : []),
    [
      "Anhänge",
      files.length ? (
        <span className="wbmg-files">
          {files.map((f) => (
            <button type="button" key={f.id} className="wbc-file" onClick={() => setPreview(f.name)}>
              <img src={a.kmPdf} alt="" width={14} height={16} />
              <u>{f.name}</u>
            </button>
          ))}
        </span>
      ) : (
        "-"
      ),
    ],
  ];
  return (
    <div className="wbc-card wissen">
      <header>
        <Icon src={a.mbEducation} size={18} />
        Allgemein
        <span className="wbc-menu">
          <RowMenu
            label="Allgemein bearbeiten"
            items={[
              { label: "Editieren", icon: a.menuEdit, onSelect: onEdit },
              ...(angebot.entwurf
                ? []
                : [
                    {
                      label: "Im Wissen öffnen",
                      icon: a.openTab,
                      onSelect: () => {
                        openWissenAngebot(angebot.id);
                        openHome("Wissen", "Weiterbildungen");
                      },
                    },
                  ]),
            ]}
          />
        </span>
      </header>
      <small className="wbc-cap">Allgemeine Infos</small>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {angebot.beschreibung ? (
        <div className="wbc-desc">
          <small>Beschreibung</small>
          <p>{angebot.beschreibung}</p>
        </div>
      ) : null}
      <i className="wbc-line" />
      <small className="wbc-cap">Location</small>
      <dl>
        <div>
          <dt>Datum</dt>
          <dd>{datumText(angebot)}</dd>
        </div>
        <div>
          <dt>Adresse</dt>
          <dd>
            {angebot.online ? (
              "Online"
            ) : (
              <a href={mapsUrl(angebot)} target="_blank" rel="noreferrer">
                {adresseOf(angebot).join(", ")}
              </a>
            )}
          </dd>
        </div>
      </dl>
      {preview ? <FilePreview value={{ kind: "file", text: preview, type: /\.(png|jpe?g)$/i.test(preview) ? "jpg" : "pdf" }} onClose={() => setPreview(null)} /> : null}
    </div>
  );
}

/* ---------- Teilnehmer | Eingeladen (Figma 18526:290593 / 18526:290950) ---------- */

type THot = "angemeldet" | "eingereicht" | "abgeschlossen";
const T_HOT: { id: THot; label: string; icon: string }[] = [
  { id: "angemeldet", label: "Angemeldet", icon: a.mbEducation },
  { id: "eingereicht", label: "Eingereicht", icon: a.onhold },
  { id: "abgeschlossen", label: "Abgeschl.", icon: a.confirm },
];
const tHotOf = (w?: Weiterbildung): THot => (w?.status === "abgeschlossen" ? "abgeschlossen" : w?.status === "eingereicht" ? "eingereicht" : "angemeldet");

function PersonCell({ m }: { m: TeamMember }) {
  const { openMitarbeiter } = useWorkflow();
  return (
    <span className="hr-person">
      <span className="hrm-person">
        {m.photo ? <img src={m.photo} alt="" /> : <span className="hrm-person-blank" />}
        <span>
          <strong>{m.name}</strong>
          <small>{m.role}</small>
        </span>
      </span>
      <button type="button" className="hz-open" aria-label={`${m.name} öffnen`} title="Im Mitarbeiter öffnen" onClick={() => openMitarbeiter(slugOf(m.name))}>
        <img src={a.openTab} alt="" width={15} height={15} />
      </button>
    </span>
  );
}

const Fehlt = () => (
  <span className="wb-fehlt">
    <img src={a.warningCircle} alt="" width={14} height={14} />
    Fehlt
  </span>
);

function exportTeilnehmer(c: Angebot, rows: { m: TeamMember; w?: Weiterbildung; k?: { winter: number; ma: number; total: number } }[]) {
  const lines = [["Mitarbeiter", "Abteilung", "Status", "IDD Gesamt", "Zertifikate", "AG-Anteil", "MA-Anteil", "Kosten Gesamt"]];
  for (const r of rows)
    lines.push([
      r.m.name,
      r.m.abteilung ?? "",
      tHotOf(r.w),
      r.w && (r.w.idd1 != null || r.w.idd2 != null) ? hoursText((r.w.idd1 ?? 0) + (r.w.idd2 ?? 0)) : "",
      String(r.w?.zertifikate.length ?? 0),
      eur(r.k?.winter ?? 0),
      eur(r.k?.ma ?? 0),
      eur(r.k?.total ?? 0),
    ]);
  const csv = lines.map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";")).join("\n");
  const url = URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `Teilnehmer ${c.titel}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function TeilnehmerTab({
  angebot,
  sub,
  onSub,
  onEdit,
  onSnack,
}: {
  angebot: Angebot;
  sub: "teilnehmer" | "eingeladen";
  onSub: (s: "teilnehmer" | "eingeladen") => void;
  onEdit: () => void;
  onSnack: (s: Snack) => void;
}) {
  const [hot, setHot] = useState<THot | null>(null);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [review, setReview] = useState<Weiterbildung | null>(null);
  const [comment, setComment] = useState<Weiterbildung | null>(null);
  const people = sub === "teilnehmer" ? teilnehmerFor(angebot) : eingeladenFor(angebot);
  const zeilen = zeilenOf(angebot);
  const rows = people.map((m) => ({ m, w: bookingFor(angebot, m.name), k: zeilen.find((z) => z.name === m.name) }));
  const idd = iddOf(angebot);
  type Col = { key: string; label: string; width: string; text: (r: (typeof rows)[number]) => string };
  const cols: Col[] =
    sub === "teilnehmer"
      ? [
          { key: "name", label: "Mitarbeiter", width: "minmax(260px, 336fr)", text: (r) => `${r.m.name} ${r.m.role}` },
          { key: "status", label: "Status", width: "minmax(180px, 220fr)", text: (r) => tHotOf(r.w) },
          ...(idd ? [{ key: "idd", label: "IDD Gesamt", width: "minmax(150px, 180fr)", text: (r: (typeof rows)[number]) => (r.w?.idd1 != null || r.w?.idd2 != null ? hoursText((r.w?.idd1 ?? 0) + (r.w?.idd2 ?? 0)) : "Fehlt") }] : []),
          { key: "zert", label: "Zertifikat", width: "minmax(140px, 200fr)", text: (r) => (r.w?.zertifikate.length ? String(r.w.zertifikate.length) : "Fehlt") },
          { key: "ag", label: "AG-Anteil", width: "minmax(140px, 200fr)", text: (r) => eur(r.k?.winter ?? 0) },
          { key: "ma", label: "MA-Anteil", width: "minmax(140px, 200fr)", text: (r) => eur(r.k?.ma ?? 0) },
          { key: "total", label: "Kosten Gesamt", width: "minmax(150px, 210fr)", text: (r) => eur(r.k?.total ?? 0) },
        ]
      : [
          { key: "name", label: "Mitarbeiter", width: "minmax(300px, 636fr)", text: (r) => `${r.m.name} ${r.m.role}` },
          { key: "abt", label: "Abteilung", width: "minmax(300px, 754fr)", text: (r) => r.m.abteilung ?? "" },
        ];
  const shown = rows.filter((r) => (sub !== "teilnehmer" || !hot || tHotOf(r.w) === hot) && cols.every((c) => !filters[c.key] || matchesFilter(filters[c.key], c.text(r))));

  const decide = (w: Weiterbildung, run: () => void, message: string) => {
    const before = patchOf(w.id);
    run();
    setReview(null);
    onSnack({
      message,
      undo: () => {
        restorePatch(w.id, before);
        dropNotice(w.id);
      },
    });
  };

  return (
    <>
      <div className="wbmg-sub">
        <button type="button" className={sub === "teilnehmer" ? "active" : ""} onClick={() => onSub("teilnehmer")}>
          <Icon src={a.mOvGroup} size={18} />
          Teilnehmer
        </button>
        <button type="button" className={sub === "eingeladen" ? "active" : ""} onClick={() => onSub("eingeladen")}>
          <Icon src={a.chatSend} size={18} />
          Eingeladen
        </button>
      </div>
      {sub === "teilnehmer" ? (
        <div className="freigaben-statbar wi-statbar">
          <div className="freigaben-stats">
            {T_HOT.map((h) => {
              const active = hot === h.id;
              const n = rows.filter((r) => tHotOf(r.w) === h.id).length;
              return (
                <button type="button" key={h.id} className={`stat-card clickable wb-stat ${h.id}${active ? " active" : ""}`} aria-pressed={active} onClick={() => setHot((c) => (c === h.id ? null : h.id))}>
                  <span className="stat-copy">
                    <small>{h.label}</small>
                    <strong>{String(n).padStart(2, "0")}</strong>
                    <span>gesamt</span>
                  </span>
                  <span className="stat-icon">
                    <img src={h.icon} alt="" width={16} height={16} />
                  </span>
                </button>
              );
            })}
          </div>
          <button type="button" className="hd-export" onClick={() => exportTeilnehmer(angebot, shown)}>
            <Icon src={a.download} size={18} />
            Export
          </button>
        </div>
      ) : null}
      {hot && sub === "teilnehmer" ? (
        <div className="mb-ant-filterbar hz-filterbar">
          <div className="mb-ant-bubbles">
            <button type="button" className="mb-ant-bubble" onClick={() => setHot(null)}>
              {T_HOT.find((h) => h.id === hot)!.label}
              <img src={a.iconCloseDark} alt="Filter entfernen" width={12} height={12} />
            </button>
          </div>
        </div>
      ) : null}
      <div className="hz-table wi-people wbmg-people">
        <StickyScroll>
          <div className="hn-status-table dms-table" role="table" aria-label={sub === "teilnehmer" ? "Teilnehmer" : "Eingeladen"} style={{ ["--st-cols" as string]: `${cols.map((c) => c.width).join(" ")} 44px` }}>
            <div className="hn-st-head" role="row">
              {cols.map((c) => (
                <div className="hn-st-th" role="columnheader" key={c.key}>
                  <span className="hn-st-label">
                    {c.label}
                    <ColumnFilter label={c.label} value={filters[c.key] ?? ""} samples={[...new Set(rows.map(c.text))]} onChange={(v) => setFilters((f) => ({ ...f, [c.key]: v }))} />
                  </span>
                  <input className="col-input" aria-label={`${c.label} filtern`} {...filterInputProps(filters[c.key], (v) => setFilters((f) => ({ ...f, [c.key]: v })))} />
                </div>
              ))}
              <div className="hn-st-th" role="columnheader" aria-label="Aktionen" />
            </div>
            {shown.map(({ m, w, k }) => (
              <div key={m.name} className={`hn-st-row wi-prow${w?.status === "abgeschlossen" && sub === "teilnehmer" ? " wbmg-done" : ""}`} role="row">
                <div>
                  <PersonCell m={m} />
                </div>
                {sub === "teilnehmer" ? (
                  <>
                    <div className="wbmg-c-center">{w ? <StatusCell w={w} onPruefen={() => setReview(w)} onComment={() => setComment(w)} /> : null}</div>
                    {idd ? (
                      <div className="wbmg-c-center">{w && (w.idd1 != null || w.idd2 != null) && w.status !== "angemeldet" ? <strong className="wbmg-hours">{hoursText((w.idd1 ?? 0) + (w.idd2 ?? 0))}</strong> : <Fehlt />}</div>
                    ) : null}
                    <div className="wbmg-c-center">
                      {w?.zertifikate.length ? (
                        <button type="button" className="wbmg-docs" onClick={() => setReview(w)} aria-label="Zertifikate ansehen">
                          <img src={a.kmClip} alt="" width={14} height={14} />
                          {w.zertifikate.length}
                        </button>
                      ) : w && hasIdd(w) ? (
                        <Fehlt />
                      ) : (
                        <span className="wi-none">-</span>
                      )}
                    </div>
                    <div className="wbmg-c-money">{eur(k?.winter ?? 0)}</div>
                    <div className="wbmg-c-money">{eur(k?.ma ?? 0)}</div>
                    <div className="wbmg-c-money total">{eur(k?.total ?? 0)}</div>
                  </>
                ) : (
                  <div className="wi-abt">
                    <span>{m.abteilung}</span>
                  </div>
                )}
                <div className="wbmg-c-menu">
                  <RowMenu
                    label={`Aktionen für ${m.name}`}
                    items={[
                      { label: "Editieren", icon: a.menuEdit, onSelect: onEdit },
                      ...(sub === "teilnehmer"
                        ? [
                            {
                              label: "Löschen",
                              icon: a.trash,
                              onSelect: () => {
                                const undo = removeTeilnehmer(angebot, m.name);
                                onSnack({ message: `${m.name} wurde aus der Weiterbildung entfernt.`, undo: undo ?? undefined });
                              },
                            },
                          ]
                        : []),
                    ]}
                  />
                </div>
              </div>
            ))}
            {!shown.length ? (
              <p className="dms-empty">{people.length ? "Keine Treffer." : sub === "teilnehmer" ? "Noch keine Teilnehmer. Über Editieren kannst du Mitarbeiter eintragen." : "Noch niemand eingeladen."}</p>
            ) : null}
            {sub === "teilnehmer" && shown.length ? (
              <div className="hn-st-row wbmg-sum-row" role="row">
                {cols.slice(0, -3).map((c) => (
                  <div key={c.key} aria-hidden />
                ))}
                {(() => {
                  const sum = summe(shown.map((r) => r.k).filter((z): z is NonNullable<typeof z> => Boolean(z)));
                  return [sum.winter, sum.ma, sum.total].map((n, i) => (
                    <div key={i} className="wbmg-c-money sum">
                      {eur(n)}
                    </div>
                  ));
                })()}
                <div aria-hidden />
              </div>
            ) : null}
          </div>
        </StickyScroll>
      </div>
      {review ? (
        <PruefenModal
          w={review}
          onClose={() => setReview(null)}
          onReject={(note) => decide(review, () => ablehnen(review, ME, note), "Weiterbildung wurde abgelehnt und auf angemeldet zurückgesetzt.")}
          onApprove={(hours, files) => decide(review, () => genehmigen(review, ME, hours, files), "Weiterbildung wurde erfolgreich genehmigt")}
          readOnly={review.status !== "eingereicht"}
        />
      ) : null}
      {comment?.abgelehnt ? <CommentModal w={comment} onClose={() => setComment(null)} /> : null}
    </>
  );
}

/* ---------- Dokumente (Figma 18526:291166): folder tree, folder table, preview ---------- */

const WB_UPLOAD = { source: "hrm.weiterbildung" as const, entityType: null, entityId: null, slot: "dokument", knownMetadata: {} };

function findFolder(root: WbFolder, key: string): WbFolder | null {
  if (root.key === key) return root;
  for (const child of root.children) {
    const hit = findFolder(child, key);
    if (hit) return hit;
  }
  return null;
}

export function WbFolderTree({ root, selected, onSelect }: { root: WbFolder; selected: string; onSelect: (f: WbFolder) => void }) {
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const row = (f: WbFolder, depth: number) => {
    const open = !closed.has(f.key);
    return (
      <li key={f.key}>
        <div className={`dms-tree-row${selected === f.key ? " selected" : ""}`} style={{ paddingLeft: 8 + depth * 18 }}>
          <button
            type="button"
            className={`dms-caret${open ? " open" : ""}`}
            aria-label={open ? "Zuklappen" : "Aufklappen"}
            disabled={!f.children.length}
            onClick={() =>
              setClosed((prev) => {
                const next = new Set(prev);
                if (next.has(f.key)) next.delete(f.key);
                else next.add(f.key);
                return next;
              })
            }
          >
            {f.children.length ? <Icon src={a.chevronDown} size={14} /> : null}
          </button>
          <button type="button" className="dms-tree-name" onClick={() => onSelect(f)}>
            <span className="dms-folder-icon">
              <Icon src={a.folder} size={20} />
            </span>
            <span className="dms-tree-label">{f.name}</span>
          </button>
          <span className="dms-count">{countOf(f)}</span>
        </div>
        {open && f.children.length ? <ul>{f.children.map((child) => row(child, depth + 1))}</ul> : null}
      </li>
    );
  };
  return <ul className="dms-tree-list" role="tree">{row(root, 0)}</ul>;
}

export function WbDocTable({ folder, angebotId, onPick, picked }: { folder: WbFolder; angebotId?: string; onPick: (d: WbDoc) => void; picked: string | null }) {
  const columns: DmsColumn<WbDoc>[] = [
    {
      key: "name",
      label: "Name",
      width: "minmax(220px, 2fr)",
      text: (d) => d.name,
      render: (d) => (
        <span className="dms-cell-name">
          <img src={/\.(png|jpe?g)$/i.test(d.name) ? a.kmClip : a.kmPdf} alt="" width={16} height={18} />
          <span>{d.name}</span>
        </span>
      ),
    },
    { key: "geaendert", label: "Geändert", width: "minmax(120px, 0.8fr)", text: (d) => d.at.slice(0, 10).split("-").reverse().join(".") },
    { key: "kommentar", label: "Kommentar", width: "minmax(140px, 1fr)", text: (d) => d.kommentar ?? "-" },
    {
      key: "zugriff",
      label: "Zugriff",
      width: "minmax(110px, 0.7fr)",
      text: (d) => d.by,
      render: (d) => {
        const m = member(d.by) ?? member(ME);
        return <span className="dms-avatars">{m?.photo ? <img src={m.photo} alt={d.by} title={d.by} className="wbmg-zugriff" /> : d.by}</span>;
      },
    },
    ...(angebotId
      ? ([
          {
            key: "menu",
            label: "",
            width: "44px",
            text: () => "",
            render: (d: WbDoc) =>
              d.id.startsWith("wd-") ? (
                <span onClick={(e) => e.stopPropagation()}>
                  <RowMenu label={`Aktionen für ${d.name}`} items={[{ label: "Löschen", icon: a.trash, onSelect: () => removeDoc(angebotId, d.id) }]} />
                </span>
              ) : null,
          },
        ] as DmsColumn<WbDoc>[])
      : []),
  ];
  return (
    <DmsTable
      rows={folder.files}
      columns={columns}
      rowKey={(d) => d.id}
      label={`Dokumente in ${folder.name}`}
      unit="Dokumente"
      selected={picked}
      onSelect={onPick}
      empty={<p className="dms-empty">{folder.children.length ? "Keine Dokumente direkt hier. Die Dokumente liegen in den Unterordnern." : "Noch leer. Dateien hierher ziehen, um sie abzulegen."}</p>}
    />
  );
}

function DokumenteTab({ angebot }: { angebot: Angebot }) {
  const root = foldersOf(angebot);
  const [selected, setSelected] = useState(root.children[1]?.children.at(-1)?.key ?? root.key);
  const [doc, setDoc] = useState<WbDoc | null>(null);
  const folder = findFolder(root, selected) ?? root;
  const canUpload = folder.path.length > 1 && !folder.children.length;
  return (
    <div className="dms-browser wbmg-dms">
      <section className="dms-panel dms-tree">
        <header className="dms-panel-head wbmg-dms-head">
          {member(ME)?.photo ? <img src={member(ME)!.photo} alt="" /> : null}
          <span>
            <strong>Human Resources: Doks</strong>
            <small>{angebot.titel}</small>
          </span>
        </header>
        <WbFolderTree
          root={root}
          selected={folder.key}
          onSelect={(f) => {
            setSelected(f.key);
            setDoc(null);
          }}
        />
      </section>
      <section className="dms-panel dms-list">
        <header className="dms-panel-head dms-list-head">
          <div className="dms-list-title">
            <small>{folder.path.slice(0, -1).join(" / ") || "Weiterbildung"}</small>
            <strong>
              <Icon src={a.folder} size={20} />
              <span>{folder.name}</span>
              <span className="dms-count">{countOf(folder)}</span>
            </strong>
          </div>
          {canUpload ? (
            <div className="dms-list-tools">
              <DmsUpload context={WB_UPLOAD} className="btn-secondary wbmg-upload" note={false} onFiles={(files) => addDocs(angebot.id, folder.path, files.map((f) => f.name))}>
                <Icon src={a.upload} size={16} />
                Hochladen
              </DmsUpload>
            </div>
          ) : null}
        </header>
        <WbDocTable folder={folder} angebotId={angebot.id} onPick={setDoc} picked={doc?.id ?? null} />
      </section>
      <section className="dms-panel dms-preview wbmg-preview">
        {doc ? (
          <>
            <header className="dms-panel-head">
              <span className="wbmg-preview-title">
                <strong>{doc.name}</strong>
                <small>{doc.name.split(".").pop()?.toUpperCase()} · abgelegt {doc.at.slice(0, 10).split("-").reverse().join(".")}</small>
              </span>
            </header>
            <div className="wbmg-preview-page">
              <img src={a.docPage1} alt={`Vorschau ${doc.name}`} />
            </div>
          </>
        ) : (
          <p className="dms-empty">Wähle ein Dokument, um es hier anzusehen.</p>
        )}
      </section>
    </div>
  );
}
