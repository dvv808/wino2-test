import { useEffect, useRef, useState, type ReactNode } from "react";
import * as a from "../assets/index";
import { WorkflowDockTab, WorkflowTabNav } from "../chrome";
import { iso, type CalendarEntry } from "../home/calendar/calendarData";
import { TEAM } from "../manager/hrmTeam";
import type { PartnerId } from "../person/partners";
import { Field, Select } from "../person/forms";
import { Icon, Snackbar } from "../ui";
import { DmsUpload } from "../dms/upload";
import { useWorkflow } from "../workflow";
import {
  closeTerminTab,
  dmy,
  openTermin,
  ownerOf,
  setTerminTabActive,
  termineOfSeries,
  dokuStatus,
  editTermin,
  findTermin,
  longDay,
  openTerminTab,
  setWork,
  terminTabOf,
  THEMEN,
  timeRange,
  TYP,
  useTermine,
  workOf,
  type Termin,
  type Teilnehmer,
} from "./termine";
import { INVITE_ICON, ReiseAssistent, TERMIN_ICONS, TerminEditModal } from "./TerminUI";

/**
 * Termin view (Wino - Concepts 13561:77380): opens as the "Termin" dock tab inside the Kunde's partner tab, from the
 * Kalender overlay. Side nav: the Termin with a switcher through every Termin of this Kunde (‹ › and a list),
 * Übersicht (Info, Dokumentation), the chosen Besprechungsthemen, "<Typ> abschließen". Content adapts to the Typ:
 * Beratung / Kundenmeeting / Schadenbesichtigung each bring their own Themen; online Termine have no Ort / Reise.
 */

const THEMA_ICON: Record<string, string> = {
  Stammdaten: a.stammdaten,
  Kooperation: a.iconBrokerContract,
  Risikoanalyse: a.riskTarget,
  Versicherungsanalyse: a.bestandInsurance,
  Angebote: a.bestandOffer,
  Schäden: a.bestandDamage,
  Schadenhergang: a.bestandDamage,
  Fotodokumentation: a.navFolder,
  Sachverständiger: a.bestandUser,
  Agenda: a.tickList,
  "Offene Punkte": a.onhold,
  Entscheidungen: a.tick,
  "Nächste Schritte": a.moduleWorkflow,
  "Deckung prüfen": a.bestandInsurance,
  "Schadenmeldung an Versicherer": a.moduleFile,
};
const themaIcon = (th: string) => THEMA_ICON[th] ?? a.moduleFile;
const ERGEBNIS = ["Positiv – weiter mit Angebot", "Offen – Folgetermin nötig", "Kein Bedarf"];

type Page = "info" | "doku" | `thema:${string}`;

function Person({ p }: { p: Teilnehmer | { name: string; photo?: string } }) {
  const photo = "photo" in p && p.photo ? p.photo : TEAM.find((m) => m.name === p.name)?.photo;
  return (
    <span className="tm-person">
      {photo ? <img src={photo} alt="" width={20} height={20} /> : <img className="blank" src={a.clientBlank} alt="" width={20} height={20} />}
      <span>{p.name}</span>
      {"status" in p ? <img className="tm-person-status" src={INVITE_ICON[p.status]} alt={p.status} width={12} height={12} /> : null}
    </span>
  );
}

function Switcher({ list, t, onPick }: { list: Termin[]; t: Termin; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  const i = list.findIndex((x) => x.id === t.id);
  const today = iso(new Date());
  return (
    <div className="tm-switch" ref={ref}>
      <button type="button" className="tm-switch-step" aria-label="Vorheriger Termin" disabled={i <= 0} onClick={() => onPick(list[i - 1].id)}>
        <Icon src={a.chevronDark} size={16} className="flip" />
      </button>
      <button type="button" className="tm-switch-current" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(!open)}>
        <strong>
          Termin {i + 1} von {list.length}
        </strong>
        <small>{t.partnerId ? `mit ${t.kunde}` : "Serie"}</small>
        <Icon src={a.chevronDown} size={14} />
      </button>
      <button type="button" className="tm-switch-step" aria-label="Nächster Termin" disabled={i >= list.length - 1} onClick={() => onPick(list[i + 1].id)}>
        <Icon src={a.chevronDark} size={16} />
      </button>
      {open ? (
        <ul className="tm-switch-menu" role="listbox" aria-label={`Termine ${t.kunde ?? t.title}`}>
          {list.map((x) => {
            const doku = dokuStatus(x, today);
            return (
              <li key={x.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={x.id === t.id}
                  className={x.id === t.id ? "active" : x.entry.day < today ? "past" : ""}
                  onClick={() => {
                    setOpen(false);
                    onPick(x.id);
                  }}
                >
                  <i className="tm-dot" style={{ background: TYP[x.typ].dot }} />
                  <span>
                    <strong>
                      {dmy(x.entry.day)} · {timeRange(x.entry)}
                    </strong>
                    <small>
                      {TYP[x.typ].short}
                      {x.online ? " · Teams" : ""}
                    </small>
                  </span>
                  {doku === "abgeschlossen" ? (
                    <img src={INVITE_ICON.zugesagt} alt="Dokumentation abgeschlossen" title="Dokumentation abgeschlossen" width={14} height={14} />
                  ) : doku === "offen" ? (
                    <img src={a.onhold} alt="Dokumentation offen" title="Dokumentation offen" width={14} height={14} />
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

/** Opens a Termin as a tab of its owner and goes there: partner file, Abteilung tab or Winter (Management). */
export function useGoToTermin() {
  const { openPartner, openAbteilung, openManager } = useWorkflow();
  return (t: Termin, trip: CalendarEntry | null, host?: string) => {
    openTermin(t, trip, host);
    const o = ownerOf(t);
    if (o.kind === "partner") openPartner(o.id);
    else if (o.kind === "abteilung") openAbteilung(o.slug);
    else openManager();
  };
}

/** The Termin dock tab of a non-partner owner ("winter", "abt:<slug>") next to its area tabs. */
export function useTerminDock(tabKey: string, onShow?: () => void) {
  useTermine();
  const tab = terminTabOf(tabKey);
  const t = tab ? findTermin(tab.id, iso(new Date())) : null;
  const on = !!tab?.active && !!t;
  const dock = t ? (
    <div className="workflow-dock">
      <WorkflowDockTab
        kicker={`Termin: ${t.kunde ?? t.title}`}
        name={t.nummer}
        icon={a.calendar}
        active={on}
        onActivate={
          on
            ? undefined
            : () => {
                setTerminTabActive(tabKey, true);
                onShow?.();
              }
        }
        onClose={() => closeTerminTab(tabKey)}
      />
    </div>
  ) : null;
  return { on, dock, park: () => setTerminTabActive(tabKey, false) };
}

/**
 * A Termin tab: `tabKey` = its owner (partner id, "abt:<slug>", "winter"); `partnerId` only for partner files.
 * `termin` / `series` / `onPick` / `onClose`: a Termin from elsewhere (a Weiterbildung Termin in Mein Bereich);
 * `extraSide` adds side-nav items after Info (e.g. IDD Stunden eintragen, Lernerfolgskontrolle).
 */
export function TerminView({
  tabKey,
  partnerId = null,
  termin,
  series,
  onPick,
  onClose,
  extraSide,
  noEdit,
}: {
  tabKey: string;
  partnerId?: PartnerId | null;
  termin?: Termin;
  series?: Termin[];
  onPick?: (id: string) => void;
  onClose?: () => void;
  extraSide?: ReactNode;
  noEdit?: boolean;
}) {
  useTermine();
  const { openPersonModule, setHomeNav } = useWorkflow();
  const today = iso(new Date());
  const tab = termin ? null : terminTabOf(tabKey);
  const pick = (id: string) => (onPick ? onPick(id) : openTerminTab(tabKey, id));
  const close = () => (onClose ? onClose() : closeTerminTab(tabKey));
  const t = termin ?? (tab ? findTermin(tab.id, today) : null);
  const [page, setPage] = useState<Page>("info");
  const [search, setSearch] = useState("");
  const [newThema, setNewThema] = useState<string | null>(null);
  const [edit, setEdit] = useState(false);
  const [snack, setSnack] = useState<{ message: string; undo?: () => void } | null>(null);
  useEffect(() => setPage("info"), [t?.id]);

  if (!t) {
    return (
      <div className="content-shell mb-body">
        <section className="mb-empty">
          <h1>Termin nicht gefunden</h1>
          <p>Dieser Termin wurde gelöscht.</p>
        </section>
      </div>
    );
  }
  const list = series ?? termineOfSeries(t, today);
  const who = t.kunde ?? t.title;
  const w = workOf(t, today);
  const typ = TYP[t.typ];
  const doku = dokuStatus(t, today);
  const themen = [...THEMEN[t.typ], ...w.eigene];
  const chosen = themen.filter((th) => w.themen[th]);
  const q = search.trim().toLowerCase();
  const hit = (label: string) => !q || label.toLowerCase().includes(q);
  const leave = (go: () => void) => {
    go();
  };

  const finish = () => {
    setWork(t, today, { dokuDone: true });
    setSnack({ message: `${typ.short} vom ${dmy(t.entry.day)} abgeschlossen.`, undo: () => setWork(t, today, { dokuDone: false }) });
  };
  const addFiles = (files: File[]) => {
    if (!files.length) return;
    const names = files.map((f) => f.name);
    setWork(t, today, { files: [...w.files, ...names] });
    setSnack({ message: names.length === 1 ? `„${names[0]}“ hochgeladen.` : `${names.length} Dateien hochgeladen.` });
  };

  const sideItem = (id: Page, label: string, icon: string, status?: "done" | "open") =>
    hit(label) ? (
      <button type="button" className={page === id ? "pp-area open tm-side-item" : "pp-area tm-side-item"} onClick={() => setPage(id)} key={id}>
        <span className="pp-area-label">
          <Icon src={icon} size={18} />
          {label}
        </span>
        {status === "done" ? <img src={INVITE_ICON.zugesagt} alt="Abgeschlossen" width={16} height={16} /> : status === "open" ? <img src={a.onhold} alt="Offen" width={16} height={16} /> : null}
      </button>
    ) : null;

  const details = (
    <aside className="tm-details">
      <header className="tm-details-head">
        <h2>Termin Details</h2>
        {noEdit ? null : (
          <button type="button" className="tm-link" onClick={() => setEdit(true)}>
            Editieren
          </button>
        )}
      </header>
      <div className="tm-card yellow tm-card-termin">
        <span>
          <small>Termin</small>
          <strong>{t.kunde ? `${t.kunde} ${typ.short}` : t.title}</strong>
          <em>
            {longDay(t.entry.day)}
            <br />
            Von {timeRange(t.entry).replace(" - ", " bis ")} Uhr
          </em>
        </span>
        <span className="tm-card-icons">
          {t.extern[0] ? <img src={INVITE_ICON[t.extern[0].status]} alt="" width={16} height={16} title={`${t.extern[0].name}: ${t.extern[0].status}`} /> : null}
          {doku === "offen" ? <img src={TERMIN_ICONS.docMissing} alt="Dokumentation offen" width={20} height={20} /> : null}
        </span>
      </div>
      {t.workflow ? (
        <div className="tm-card soft">
          <img src={TERMIN_ICONS.calendarIcon} alt="" width={22} height={22} />
          <span>
            <strong>Workflow</strong>
            {t.workflow.title}
            <br />
            {t.workflow.nummer}
          </span>
          <button type="button" className="tm-link" onClick={() => leave(() => (partnerId ? openPersonModule("workflows") : setHomeNav({ area: "Planner", page: "Workflows" })))}>
            Ansehen
          </button>
        </div>
      ) : null}
      {doku ? (
        <div className={`tm-card soft${doku === "abgeschlossen" ? " ok" : ""}`}>
          <img src={doku === "abgeschlossen" ? INVITE_ICON.zugesagt : TERMIN_ICONS.docMissing} alt="" width={20} height={20} />
          <span>
            <strong>Dokumentation</strong>
            {doku === "abgeschlossen" ? "Abgeschlossen" : doku === "offen" ? "Offen" : "Ausstehend"}
          </span>
          <button type="button" className="tm-link" onClick={() => setPage("doku")}>
            {doku === "abgeschlossen" ? "Ansehen" : "Abschliessen"}
          </button>
        </div>
      ) : null}
      <div className="tm-card group">
        <h3>
          <img src={TERMIN_ICONS.groupWinter} alt="" width={22} height={22} />
          Teilnehmende Winter
        </h3>
        <div className="tm-people">
          {t.winter.map((p) => (
            <Person key={p.name} p={p} />
          ))}
        </div>
        <div className="tm-people two">
          <span>
            <small>Erstellt von</small>
            <Person p={{ name: t.erstelltVon }} />
          </span>
          <span>
            <small>Zugewiesen von</small>
            <Person p={{ name: t.zugewiesenVon }} />
          </span>
        </div>
        {t.extern.length ? (
          <>
            <h3>
              <img src={TERMIN_ICONS.groupExtern} alt="" width={22} height={22} />
              Teilnehmende Extern
            </h3>
            <div className="tm-people">
              {t.extern.map((p) => (
                <Person key={p.name} p={p} />
              ))}
            </div>
          </>
        ) : null}
      </div>
      {t.ort || t.teams ? (
        <div className="tm-place">
          {t.ort ? (
            <div className="tm-card place">
              <small>
                <img src={TERMIN_ICONS.location} alt="" width={16} height={16} />
                Ort
              </small>
              <u>{t.ort}</u>
            </div>
          ) : null}
          {t.teams ? (
            <div className="tm-card place video">
              <img src={TERMIN_ICONS.video} alt="" width={36} height={36} />
              <small>Teams Video-Link</small>
              <u>{t.teams}</u>
            </div>
          ) : null}
        </div>
      ) : null}
      {t.reise ? <ReiseAssistent t={t} /> : null}
    </aside>
  );

  const thema = page.startsWith("thema:") ? page.slice(6) : null;

  return (
    <>
      <WorkflowTabNav notes={{ book: `termin:${t.id}`, owner: `${who} · ${dmy(t.entry.day)}` }} />
      <div className="pp-body tm-body">
        <aside className="pp-side tm-side">
          <header className="pp-side-head og-side-head">
            <span className="og-side-avatar">
              <Icon src={TERMIN_ICONS.calendarIcon} size={24} />
            </span>
            <span className="pp-side-title">
              <strong>
                {t.typ === "intern" ? "Termin" : typ.short} {dmy(t.entry.day)}
              </strong>
              <small>{who}</small>
            </span>
          </header>
          {list.length > 1 ? <Switcher list={list} t={t} onPick={pick} /> : null}
          <label className="pp-side-search tm-side-search">
            <Icon src={a.searchDark} size={18} />
            <input value={search} placeholder="Suche" aria-label="Termin durchsuchen" onChange={(e) => setSearch(e.target.value)} />
          </label>
          <p className="tm-side-caption">Übersicht</p>
          {sideItem("info", "Info", a.dashboard)}
          {doku ? sideItem("doku", "Dokumentation", a.moduleFile, doku === "abgeschlossen" ? "done" : "open") : null}
          {extraSide}
          {chosen.length ? (
            <>
              <p className="tm-side-caption">{t.typ === "schaden" ? "Besichtigungsthemen" : t.typ === "intern" ? "Besprechungspunkte" : t.typ === "weiterbildung" ? "Lerninhalte" : "Beratungsthemen"}</p>
              {chosen.map((th) => sideItem(`thema:${th}`, th, themaIcon(th), w.notizen[th]?.trim() ? "done" : "open"))}
            </>
          ) : null}
          {doku ? (
            <div className="tm-side-foot">
              {doku === "abgeschlossen" ? (
                <p className="tm-side-done">
                  <img src={INVITE_ICON.zugesagt} alt="" width={16} height={16} />
                  {typ.short} abgeschlossen
                </p>
              ) : (
                <button type="button" className="btn-primary tm-finish" onClick={finish}>
                  {typ.abschluss}
                </button>
              )}
            </div>
          ) : null}
        </aside>

        <main className="pp-main tm-main">
          <header className="fg-head tm-head">
            <span className="tm-head-title">
              <small>{page === "info" ? "Info" : page === "doku" ? "Dokumentation" : t.typ === "intern" ? "Besprechungspunkt" : t.typ === "weiterbildung" ? "Lerninhalt" : "Beratungsthema"}</small>
              <strong>
                {thema ?? (t.kunde ? `${t.kunde} ${typ.short}` : t.title)}
              </strong>
            </span>
            <button type="button" className="tm-close-view" onClick={close} title="Termin-Tab schließen">
              <Icon src={a.iconCloseDark} size={14} />
            </button>
          </header>

          {page === "info" ? (
            <div className="tm-grid">
              <section className="tm-col">
                {THEMEN[t.typ].length || w.eigene.length ? (
                  <>
                    <h2>{t.typ === "schaden" ? "Besichtigungsthemen" : t.typ === "intern" ? "Besprechungspunkte" : t.typ === "weiterbildung" ? "Lerninhalte" : "Besprechungsthemen"}</h2>
                    <div className="tm-themen-head">
                      <span>Thema</span>
                      <span>Auswahl</span>
                    </div>
                    <ul className="tm-themen">
                      {themen.map((th) => (
                        <li key={th} className={w.themen[th] ? "on" : ""}>
                          <Icon src={themaIcon(th)} size={18} />
                          <span>{th}</span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={!!w.themen[th]}
                            aria-label={`${th} besprechen`}
                            className={w.themen[th] ? "tm-toggle on" : "tm-toggle"}
                            onClick={() => setWork(t, today, { themen: { ...w.themen, [th]: !w.themen[th] } })}
                          >
                            <i />
                          </button>
                        </li>
                      ))}
                    </ul>
                    {newThema !== null ? (
                      <form
                        className="tm-new-thema"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const name = newThema.trim();
                          if (!name || themen.includes(name)) return;
                          setWork(t, today, { eigene: [...w.eigene, name], themen: { ...w.themen, [name]: true } });
                          setNewThema(null);
                        }}
                      >
                        <input className="text-field" autoFocus value={newThema} placeholder="Eigenes Thema" onChange={(e) => setNewThema(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setNewThema(null)} />
                        <button type="button" className="btn-secondary" onClick={() => setNewThema(null)}>
                          Abbrechen
                        </button>
                        <button type="submit" className="btn-primary" disabled={!newThema.trim()}>
                          Hinzufügen
                        </button>
                      </form>
                    ) : (
                      <button type="button" className="tm-add" onClick={() => setNewThema("")}>
                        <Icon src={a.plusCircle} size={18} />
                        <u>Eigenes Thema erfassen</u>
                      </button>
                    )}
                    <hr className="tm-divider" />
                  </>
                ) : null}
                <h2>Dateien Upload</h2>
                {/* The one upload of Wino (DmsUpload): here it only picks the files for the Termin. */}
                <DmsUpload
                  context={{ source: "partner.aktivitaet.anhang", entityType: t.partnerId ? "Partner" : null, entityId: t.partnerId ?? null, slot: "", knownMetadata: {} }}
                  className="tm-drop"
                  note={false}
                  defer
                  onFiles={addFiles}
                >
                  <Icon src={a.upload} size={36} />
                  <p>Dateien hier hinziehen</p>
                  <small>oder</small>
                  <span className="btn-secondary">Datei vom Computer öffnen</span>
                </DmsUpload>
                {w.files.length ? (
                  <ul className="tm-files">
                    {w.files.map((f, i) => (
                      <li key={`${f}-${i}`}>
                        <Icon src={a.moduleFile} size={18} />
                        {f}
                        <button
                          type="button"
                          aria-label={`${f} entfernen`}
                          onClick={() => {
                            const before = w.files;
                            setWork(t, today, { files: w.files.filter((_, j) => j !== i) });
                            setSnack({ message: `„${f}“ entfernt.`, undo: () => setWork(t, today, { files: before }) });
                          }}
                        >
                          <Icon src={a.iconCloseDark} size={12} />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
              {details}
            </div>
          ) : page === "doku" ? (
            <div className="tm-grid">
              <section className="tm-col tm-doku">
                <h2>Dokumentation</h2>
                <p className="tm-muted">
                  {typ.label} am {longDay(t.entry.day)}, {timeRange(t.entry)} Uhr{t.online ? " (Teams)" : t.ort ? ` · ${t.ort}` : ""}
                </p>
                <Field label="Ergebnis">
                  <Select value={w.ergebnis} onChange={(v) => setWork(t, today, { ergebnis: v })} options={ERGEBNIS} />
                </Field>
                <label className="block">
                  <span className="field-label">Gesprächsprotokoll</span>
                  <textarea className="text-field tm-textarea" value={w.protokoll} placeholder="Was wurde besprochen, was ist zu tun?" onChange={(e) => setWork(t, today, { protokoll: e.target.value })} />
                </label>
                {chosen.length ? (
                  <div className="tm-doku-themen">
                    <span className="field-label">Besprochene Themen</span>
                    <ul>
                      {chosen.map((th) => (
                        <li key={th}>
                          <button type="button" className="tm-link" onClick={() => setPage(`thema:${th}`)}>
                            {th}
                          </button>
                          {w.notizen[th]?.trim() ? <img src={INVITE_ICON.zugesagt} alt="dokumentiert" width={14} height={14} /> : <img src={a.onhold} alt="offen" width={14} height={14} />}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {doku === "abgeschlossen" ? (
                  <p className="tm-side-done">
                    <img src={INVITE_ICON.zugesagt} alt="" width={16} height={16} />
                    Dokumentation abgeschlossen
                  </p>
                ) : (
                  <button type="button" className="btn-primary tm-doku-finish" disabled={!w.ergebnis} title={w.ergebnis ? undefined : "Bitte zuerst ein Ergebnis wählen"} onClick={finish}>
                    Dokumentation abschließen
                  </button>
                )}
              </section>
              {details}
            </div>
          ) : thema ? (
            <div className="tm-grid">
              <section className="tm-col">
                <h2>{thema}</h2>
                <p className="tm-muted">Notizen zu diesem Thema aus dem Termin. Sie erscheinen in der Dokumentation.</p>
                <label className="block">
                  <span className="field-label">Notiz</span>
                  <textarea
                    className="text-field tm-textarea"
                    value={w.notizen[thema] ?? ""}
                    placeholder={`Was wurde zu ${thema} besprochen?`}
                    onChange={(e) => setWork(t, today, { notizen: { ...w.notizen, [thema]: e.target.value } })}
                  />
                </label>
                {partnerId && (thema === "Stammdaten" || thema === "Kooperation") ? (
                  <button type="button" className="btn-secondary tm-open-partner" onClick={() => openPersonModule("profil")}>
                    {thema === "Stammdaten" ? "Stammdaten von" : "Maklermandat von"} {t.kunde} öffnen
                  </button>
                ) : null}
              </section>
              {details}
            </div>
          ) : null}
        </main>
      </div>
      {edit ? (
        <TerminEditModal
          entry={t.entry}
          onClose={() => setEdit(false)}
          onSave={(next) => {
            editTermin(next, t.entry);
            setEdit(false);
            setSnack({ message: "Termin wurde gespeichert." });
          }}
        />
      ) : null}
      {snack ? <Snackbar message={snack.message} onUndo={snack.undo} onClose={() => setSnack(null)} /> : null}
    </>
  );
}
