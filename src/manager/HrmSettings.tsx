import { createContext, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as a from "../assets/index";
import { ConstructionArt } from "../mein-bereich/MeinBereichView";
import { ProfileShelfProvider, ShelfBody, ShelfTitle } from "../person/ProfileShelf";
import { ContextMenu, Icon, useClickOutside, type ContextItem } from "../ui";
import { useWorkflow } from "../workflow";
import { setKept } from "../lib/keptState";
import { FIRMA, TEAM, isEmployee, member, photoOf, slugOf } from "./hrmTeam";
import { anstellungOf, setNextView } from "./MitarbeiterProfil";
import { beschaeftigungOf } from "./beschaeftigung";
import { bioOf, defaultBio, kompetenzenOf, useKompetenzenVersion } from "./kompetenzen";
import { Field, Text } from "../person/forms";
import { DIENSTE, FNS, directBereichOf, dienstLabel, LEVEL_LABEL, ROLE_LABEL, dienstOf, isLead, isUnterabteilung, memberOf, leadsOf, missingFns, org, plannedIn, plannedMoveOf, useOrganigramm, zStatus, zuordnungenOf, type Dienst, type OrgFn, type OrgGroup, type OrgLevel, type OrgPerson } from "./organigramm";

/**
 * HRM → Settings (Wino - Concepts 21833:22890): side nav Organigramm (Mitarbeiter → Geschäftsführung / Abteilungen,
 * Extern, Bewerber) | Plausibilitätscheck (im Aufbau).
 * Organigramm: H1 Geschäftsführung, H2 Abteilungen (grouped Innendienst / Außendienst), Weitere (H3) for people who work
 * for the company but are not part of it. Every group shows a "Führung" panel and a "Mitglieder" panel of person cards.
 * H1 / H2 are view only (a card opens the person's Beschäftigung → Organigramm); H3 stays editable here. Data: `organigramm.ts`.
 */

export type SettingsArea = "organigramm" | "organigramm-mitarbeiter" | "organigramm-extern" | "organigramm-bewerber" | "regelung";
export const SETTINGS_TABS: SettingsArea[] = ["organigramm", "organigramm-mitarbeiter", "organigramm-extern", "organigramm-bewerber", "regelung"];

/** Organigramm parts (side nav second level): Mitarbeiter = H1 + H2, Extern = H3 without Bewerber, Bewerber = the Bewerber groups. */
export type OrgScope = "alle" | "mitarbeiter" | "extern" | "bewerber";
const SUBS: { id: SettingsArea; scope: OrgScope; label: string; icon: string }[] = [
  { id: "organigramm-mitarbeiter", scope: "mitarbeiter", label: "Mitarbeiter", icon: a.personSmall },
  { id: "organigramm-extern", scope: "extern", label: "Extern", icon: a.ogAddContact },
  { id: "organigramm-bewerber", scope: "bewerber", label: "Bewerber", icon: a.ogObserver },
];
/** Third level under Mitarbeiter: jump to the section on the page. */
const MA_SECTIONS = [
  { id: "og-h1", label: "Geschäftsführung", icon: a.ogGroupOfCompanies },
  { id: "og-h2", label: "Abteilungen", icon: a.ogAbteilungen },
];
const isBewerberGroup = (g: OrgGroup) => g.level === 3 && g.id.startsWith("h3-bewerber");
const inScope = (scope: OrgScope, g: OrgGroup) =>
  scope === "alle" ? true : scope === "mitarbeiter" ? g.level !== 3 : scope === "bewerber" ? isBewerberGroup(g) : g.level === 3 && !isBewerberGroup(g);

const scrollToSection = (id: string) => window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);

export function HrmSettings({ area, onArea }: { area: SettingsArea; onArea: (area: SettingsArea) => void }) {
  const { openAdmin } = useWorkflow();
  const [orgOpen, setOrgOpen] = useState(true);
  const [maOpen, setMaOpen] = useState(true);
  const [searching, setSearching] = useState(false);
  const sub = SUBS.find((entry) => entry.id === area);
  const isOrg = area.startsWith("organigramm");
  const current = area === "regelung" ? { label: "Plausibilitätscheck", icon: a.plausiCheck } : { label: sub ? `Organigramm / ${sub.label}` : "Organigramm", icon: a.mOvGroup };
  return (
    <ProfileShelfProvider>
      <ShelfBody>
        <aside className="pp-side">
          <header className="pp-side-head og-side-head">
            {/* Figma 21836:77641: white pill behind the title, settings icon on a dark disc in a light ring */}
            <span className="og-side-avatar">
              <Icon src={a.profileSettings} size={24} />
            </span>
            <span className="pp-side-title">
              <strong>Settings</strong>
              <small>HRM {FIRMA}</small>
            </span>
          </header>
          <div className="pp-side-search">
            <Icon src={a.searchDark} size={18} />
            Suchen...
          </div>
          <button
            type="button"
            className={area.startsWith("organigramm") ? "pp-area open" : "pp-area"}
            aria-expanded={orgOpen}
            onClick={() => {
              if (area === "organigramm") setOrgOpen(!orgOpen);
              else {
                setOrgOpen(true);
                onArea("organigramm");
              }
            }}
          >
            <span className="pp-area-label">
              <Icon src={a.mOvGroup} size={18} />
              Organigramm
            </span>
            <Icon src={orgOpen ? a.chevronDown : a.chevronDark} size={18} className={orgOpen ? undefined : "caret-side"} />
          </button>
          {orgOpen ? (
            <div className="pp-tree og-side-tree">
              {SUBS.map((entry) => (
                <div className="og-side-entry" key={entry.id}>
                  <div className={entry.id === area ? "pp-tree-item active" : "pp-tree-item"}>
                    <button
                      type="button"
                      className="pp-tree-main"
                      aria-current={entry.id === area ? "page" : undefined}
                      onClick={() => {
                        if (entry.scope === "mitarbeiter" && area === entry.id) setMaOpen(!maOpen);
                        else {
                          if (entry.scope === "mitarbeiter") setMaOpen(true);
                          onArea(entry.id);
                        }
                      }}
                    >
                      <span className="pp-tree-name">
                        <Icon src={entry.icon} size={18} />
                        {entry.label}
                      </span>
                    </button>
                    {entry.scope === "mitarbeiter" ? (
                      <Icon src={a.chevronDown} size={18} className={maOpen ? "pp-tree-caret" : "pp-tree-caret og-caret-closed"} />
                    ) : (
                      <Icon src={a.chevronDark} size={18} className="pp-tree-caret" />
                    )}
                  </div>
                  {entry.scope === "mitarbeiter" && maOpen ? (
                    <div className="og-side-sub">
                      {MA_SECTIONS.map((section) => (
                        <button
                          type="button"
                          key={section.id}
                          className="og-side-sub-item"
                          onClick={() => {
                            if (area !== "organigramm-mitarbeiter" && area !== "organigramm") onArea("organigramm-mitarbeiter");
                            scrollToSection(section.id);
                          }}
                        >
                          <Icon src={section.icon} size={18} />
                          {section.label}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
          <button type="button" className={area === "regelung" ? "pp-area open" : "pp-area"} onClick={() => onArea("regelung")}>
            <span className="pp-area-label">
              <Icon src={a.plausiCheck} size={18} />
              Plausibilitätscheck
            </span>
            <Icon src={a.chevronDark} size={18} className="caret-side" />
          </button>
        </aside>
        <main className="pp-main og-main">
          <header className="fg-head pp-main-head">
            <ShelfTitle icon={current.icon}>{current.label}</ShelfTitle>
            {isOrg ? (
              <span className="og-head-tools">
                <button
                  type="button"
                  className="btn-secondary og-rights"
                  onClick={() => {
                    // Admin → HRM Admin → Organigramm Berechtigungen.
                    setKept("admin.area", "HRM Admin");
                    openAdmin();
                  }}
                >
                  <Icon src={a.profileAdminDark} size={18} />
                  Rechte verwalten
                </button>
                <span className="og-head-divider" />
                <button type="button" className={searching ? "og-head-search on" : "og-head-search"} aria-label="Organigramm durchsuchen" aria-pressed={searching} onClick={() => setSearching(!searching)}>
                  <Icon src={a.searchDark} size={20} />
                </button>
              </span>
            ) : null}
          </header>
          {isOrg ? (
            <Organigramm key={area} scope={sub?.scope ?? "alle"} searching={searching} onCloseSearch={() => setSearching(false)} structure />
          ) : (
            <section className="mb-empty km-tba">
              <ConstructionArt />
              <h1>Seite noch im Aufbau</h1>
              <p>Der Plausibilitätscheck wird noch erstellt und wird veröffentlicht sobald er fertig entwickelt wurde.</p>
            </section>
          )}
        </main>
      </ShelfBody>
    </ProfileShelfProvider>
  );
}

type Shown = { group: OrgGroup; people: OrgPerson[] | null };

/** The person the Organigramm is opened for (Mitarbeiter Profil → Organigramm): their cards get the green outline. */
const FocusCtx = createContext<string | null>(null);

/** Jump between the two cards of a planned move ("derzeit: …" ↔ "wechselt ab … nach …"): opens the group, scrolls there. */
type Jump = { name: string; group: string };
const JumpCtx = createContext<{ target: Jump | null; go: (j: Jump) => void }>({ target: null, go: () => undefined });

/** Scrolls to a card once it is laid out; again later, as photos and panels still change the page height. */
function scrollToCard(root: HTMLElement | null, selector: string) {
  const go = () => root?.querySelector(selector)?.scrollIntoView({ behavior: "auto", block: "center" });
  const timers = [window.setTimeout(go, 50), window.setTimeout(go, 400), window.setTimeout(go, 1200)];
  return () => timers.forEach((t) => window.clearTimeout(t));
}

/**
 * The Organigramm inside a Mitarbeiter's Profil (level Organigramm): the settings Organigramm with its small cards,
 * the person's card outlined with the green gradient stroke. `mine`: only the groups the person is in (all open, no
 * editing menus); otherwise the whole Organigramm, the person's groups open and scrolled to their card.
 */
export function OrganigrammFor({ person, mine = false }: { person: string; mine?: boolean }) {
  return (
    <FocusCtx.Provider value={person}>
      <div className={mine ? "og-embed mine" : "og-embed"}>
        <Organigramm scope="mitarbeiter" searching={false} onCloseSearch={() => undefined} focus={person} mine={mine} />
      </div>
    </FocusCtx.Provider>
  );
}

/**
 * `structure` (HRM Settings): Unternehmensbereiche and Abteilungen show only the Aufbauorganisation (names, hierarchy,
 * counts, ⋮), no person panels; people are placed in the Mitarbeiter's Beschäftigung → Organigramm. H3 keeps its panels.
 */
function Organigramm({ scope, searching, onCloseSearch, focus, structure, mine }: { scope: OrgScope; searching: boolean; onCloseSearch: () => void; focus?: string; structure?: boolean; /** Only the focus person's H1 / H2 groups, read only. */ mine?: boolean }) {
  const groups = useOrganigramm().filter((g) => inScope(scope, g) && (!mine || (g.level !== 3 && g.people.some((p) => p.name === focus))));
  const [query, setQuery] = useState("");
  const q = searching ? query.trim().toLowerCase() : "";
  // Geschäftsführung and the first Abteilung of each Dienst start open (as in Figma); with a focus person, their groups.
  const [open, setOpen] = useState<string[]>(() => {
    if (focus) return groups.filter((g) => g.level === 1 || g.people.some((p) => p.name === focus) || plannedIn(g.id).some((x) => x.name === focus)).map((g) => g.id);
    const firsts = DIENSTE.map((d) => groups.find((g) => g.level === 2 && dienstOf(g) === d)?.id).filter((id): id is string => Boolean(id));
    return [...groups.filter((g) => g.level === 1).map((g) => g.id), ...firsts, ...(scope === "mitarbeiter" || scope === "alle" ? [] : groups.map((g) => g.id))];
  });
  const body = useRef<HTMLDivElement>(null);
  // Scroll to the person's (first) card once it is laid out.
  useEffect(() => (focus && !mine ? scrollToCard(body.current, ".og-card-wrap.focus") : undefined), [focus, mine]);
  const [jump, setJump] = useState<{ target: Jump; n: number } | null>(null);
  const goJump = (target: Jump) => {
    setOpen((list) => (list.includes(target.group) ? list : [...list, target.group]));
    setJump((j) => ({ target, n: (j?.n ?? 0) + 1 }));
  };
  useEffect(() => (jump ? scrollToCard(body.current, ".og-card-wrap.jump") : undefined), [jump]);
  const toggle = (id: string) => setOpen((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  const add = (level: 2 | 3) => {
    const id = org.addGroup(level);
    setOpen((list) => [...list, id]);
  };
  // "Organisationseinheit anlegen": Unternehmensbereich, Abteilung or Unterabteilung (with its parent preset).
  const [newUnit, setNewUnit] = useState<UnitDraft | null>(null);
  const [editUnit, setEditUnit] = useState<string | null>(null);
  const [deleteUnit, setDeleteUnit] = useState<string | null>(null);
  const [dienstEdit, setDienstEdit] = useState<{ d: Dienst; del: boolean } | null>(null);
  const [dienstRename, setDienstRename] = useState<Dienst | null>(null);
  // Drag & drop of Abteilungen (structure view): the dragged id and where it would land.
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<string | null>(null);
  const deleting = groups.find((g) => g.id === deleteUnit);
  const created = (id: string, parent?: string) => setOpen((list) => [...list, id, ...(parent ? [parent] : [])]);

  /* Search: a group matches by its name / Ebene (then all its people show), else by the people that match. */
  const shown = groups
    .map((g): Shown | null => {
      if (!q) return { group: g, people: null };
      if (`${g.name} ${LEVEL_LABEL[g.level]}`.toLowerCase().includes(q)) return { group: g, people: null };
      const people = g.people.filter((p) => personText(p).includes(q));
      return people.length ? { group: g, people } : null;
    })
    .filter((x): x is Shown => x !== null);
  const hits = shown.reduce((sum, x) => sum + (x.people ? x.people.length : 1), 0);
  const of = (level: OrgLevel) => shown.filter((x) => x.group.level === level);
  const isOpen = (id: string) => Boolean(q) || Boolean(mine) || open.includes(id);
  const h3Title = scope === "bewerber" ? "Bewerber" : scope === "extern" ? "Extern" : "Weitere";
  // Drag & drop: a block (Einsatzbereich or Unternehmensbereich) takes the dragged Abteilung, before a row or at its end.
  const dropZone = (key: string, dienst: Dienst | "ohne", bereich?: string) => ({
    onDragOver: (event: React.DragEvent) => {
      if (!dragging) return;
      event.preventDefault();
      if (!(event.target as HTMLElement).closest(".og-row")) setDropAt(`end:${key}`);
    },
    onDrop: (event: React.DragEvent) => {
      event.preventDefault();
      if (!dragging) return;
      const before = dropAt?.startsWith("before:") ? dropAt.slice(7) : undefined;
      org.moveUnit(dragging, dienst, before, bereich);
      setDragging(null);
      setDropAt(null);
    },
  });
  // "+" opens the name field right where the new unit will sit (no overlay).
  const newAt = (key: string) =>
    newUnit && newKey(newUnit) === key ? <InlineNewUnit key={key} draft={newUnit} onClose={() => setNewUnit(null)} onCreated={created} /> : null;
  const rowOf = (x: Shown) => (
    <GroupRow
      x={x}
      query={q}
      open={isOpen(x.group.id)}
      onToggle={() => toggle(x.group.id)}
      structure={structure}
      plain={mine}
      drag={
        structure && !q
          ? {
              dragging: dragging === x.group.id,
              dropBefore: dropAt === `before:${x.group.id}`,
              onStart: () => setDragging(x.group.id),
              onEnd: () => {
                setDragging(null);
                setDropAt(null);
              },
              onOver: () => dragging && dragging !== x.group.id && setDropAt(`before:${x.group.id}`),
            }
          : undefined
      }
    />
  );

  return (
    <JumpCtx.Provider value={{ target: jump?.target ?? null, go: goJump }}>
    <div className="og-body" ref={body}>
      {searching ? (
        <div className="og-search">
          <span className="og-search-field">
            <Icon src={a.searchDark} size={18} />
            <input autoFocus value={query} placeholder="Personen, Funktionen oder Gruppen suchen" aria-label="Organigramm durchsuchen" onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => event.key === "Escape" && onCloseSearch()} />
            <button type="button" className="og-icon-btn" aria-label="Suche schließen" onClick={() => (query ? setQuery("") : onCloseSearch())}>
              <Icon src={a.iconCloseDark} size={14} />
            </button>
          </span>
          {q ? <span className="og-search-count">{hits ? `${hits} Treffer` : "Keine Treffer"}</span> : null}
        </div>
      ) : null}

      {structure && !q && scope !== "extern" && scope !== "bewerber" ? (
        <button type="button" className="og-add-top" onClick={() => setNewUnit({ art: "bereich" })}>
          <Icon src={a.plusCircle} size={18} />
          Unternehmensbereich anlegen
        </button>
      ) : null}
      {newAt("bereich")}
      {(!q && scope !== "extern" && scope !== "bewerber") || of(1).length
        ? of(1).map((x) => (
            <section className="og-section" id={x.group.id === of(1)[0]?.group.id ? "og-h1" : `og-${x.group.id}`} key={x.group.id}>
              <SectionHead
                icon={a.ogGroupOfCompanies}
                title={x.group.name}
                menu={q || structure || mine ? undefined : [{ label: "Bearbeiten", icon: a.edit, onSelect: () => setEditUnit(x.group.id) }]}
              >
                <GroupName group={x.group} query={q} big editing={editUnit === x.group.id} onEditEnd={() => setEditUnit(null)} />
                {structure && !q && editUnit !== x.group.id ? (
                  <UnitTools
                    name={x.group.name}
                    onEdit={() => setEditUnit(x.group.id)}
                    onDelete={of(1).length > 1 ? () => setDeleteUnit(x.group.id) : undefined}
                    add={() => setNewUnit({ art: "abteilung", bereich: x.group.id, dienst: "ohne" })}
                    addLabel="Abteilung anlegen"
                  />
                ) : null}
              </SectionHead>
              {structure ? null : <GroupPanels group={x.group} only={x.people} query={q} />}
              {(() => {
                // Abteilungen added right under this Unternehmensbereich sit here, not under "Abteilungen".
                const own = of(2).filter((y) => directBereichOf(y.group) === x.group.id);
                const key = `bereich-${x.group.id}`;
                const adding = newAt(key);
                return own.length || adding || (dragging && structure) ? (
                  <div className={`og-dienst-block og-bereich-block${dropAt === `end:${key}` ? " drop" : ""}`} {...dropZone(key, "ohne", x.group.id)}>
                    {own.length ? (
                      own.map((y) => (
                        <div className="og-unit" key={y.group.id}>
                          {rowOf(y)}
                        </div>
                      ))
                    ) : adding ? null : (
                      <p className="og-drop-hint">Hierher ziehen</p>
                    )}
                    {adding}
                  </div>
                ) : null;
              })()}
            </section>
          ))
        : null}

      {(!q && !mine && scope !== "extern" && scope !== "bewerber") || of(2).length ? (
        <section className="og-section" id="og-h2">
          <SectionHead icon={a.ogAbteilungen} title="Abteilungen">
            <h2 className="og-section-title">Abteilungen</h2>
          </SectionHead>
          {[...DIENSTE, null].map((d) => {
            const list = of(2).filter((x) => !directBereichOf(x.group) && dienstOf(x.group) === d);
            const ids = new Set(list.map((x) => x.group.id));
            // Abteilungen first, each followed by its Unterabteilungen (indented).
            const tops = list.filter((x) => !isUnterabteilung(x.group) || !ids.has(x.group.parent ?? ""));
            const key = d ?? "ohne";
            // While dragging, an empty Einsatzbereich still shows so an Abteilung can be dropped into it.
            const adding = newAt(`dienst-${key}`);
            return list.length || adding || (dragging && d) ? (
              <div className={`og-dienst-block${dropAt === `end:${key}` ? " drop" : ""}`} key={key} {...dropZone(key, d ?? "ohne")}>
                <div className="og-dienst-head">
                  {d && dienstRename === d ? (
                    <InlineRename value={dienstLabel(d)} label="Name des Einsatzbereichs" onSave={(name) => org.renameDienst(d, name)} onClose={() => setDienstRename(null)} />
                  ) : (
                    <span className={d ? "og-dienst" : "og-dienst ohne"}>{dienstLabel(d)}</span>
                  )}
                  {d && !q && !mine && dienstRename !== d ? (
                    <UnitTools
                      name={dienstLabel(d)}
                      onEdit={() => setDienstRename(d)}
                      onDelete={() => setDienstEdit({ d, del: true })}
                      add={() => setNewUnit({ art: "abteilung", dienst: d })}
                      addLabel="Abteilung anlegen"
                    />
                  ) : null}
                </div>
                {tops.map((x) => (
                  <div className="og-unit" key={x.group.id}>
                    {rowOf(x)}
                    {list
                      .filter((sub) => sub.group.parent === x.group.id && isUnterabteilung(sub.group))
                      .map((sub) => (
                        <div className="og-sub" key={sub.group.id}>
                          <GroupRow x={sub} query={q} open={isOpen(sub.group.id)} onToggle={() => toggle(sub.group.id)} structure={structure} plain={mine} />
                        </div>
                      ))}
                  </div>
                ))}
                {adding}
              </div>
            ) : null;
          })}
        </section>
      ) : null}

      {(!q && scope !== "mitarbeiter") || of(3).length ? (
        <section className="og-section" id="og-h3">
          <SectionHead
            icon={scope === "bewerber" ? a.ogObserver : a.ogAddContact}
            title={h3Title}
            hint="Personen, die für das Unternehmen arbeiten, aber nicht im Unternehmen sind: ohne Status (kein Mitglied, keine Funktion). Die Basis-Gruppen bleiben immer bestehen."
            menu={q || scope === "bewerber" ? undefined : [{ label: "Gruppe hinzufügen", icon: a.plusCircle, onSelect: () => add(3) }]}
          />
          <div className="og-dienst-block">
            {of(3).map((x) => (
              <GroupRow key={x.group.id} x={x} query={q} open={isOpen(x.group.id)} onToggle={() => toggle(x.group.id)} />
            ))}
          </div>
        </section>
      ) : null}

      {q && !hits ? <p className="og-empty">Keine Personen oder Gruppen gefunden.</p> : null}
      {deleting ? <DeleteGroup group={deleting} onClose={() => setDeleteUnit(null)} /> : null}
      {dienstEdit ? <DienstDialog d={dienstEdit.d} del={dienstEdit.del} onClose={() => setDienstEdit(null)} /> : null}
    </div>
    </JumpCtx.Provider>
  );
}

/** What the search looks at for a person: name, job, Funktionen ("Leiter", "Mitglied"), Extern info. */
const personText = (p: OrgPerson) =>
  [p.name, p.extern ? p.info ?? "Extern" : member(p.name)?.role ?? "", p.fns.map((fn) => ROLE_LABEL[fn]).join(" "), p.fns.length ? "Führung" : "", p.extern ? "" : p.member ? "Mitglied" : "Kein Mitglied"].join(" ").toLowerCase();

/** Marks the search text inside a label. */
function Hl({ text, query }: { text: string; query: string }) {
  const at = query ? text.toLowerCase().indexOf(query) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className="og-mark">{text.slice(at, at + query.length)}</mark>
      {text.slice(at + query.length)}
    </>
  );
}

/** Section title (Geschäftsführung, Abteilungen, Weitere): 32px icon, 21px title, a line, ⋮. */
function SectionHead({ icon, title, hint, menu, children }: { icon: string; title?: string; hint?: string; menu?: ContextItem[]; children?: React.ReactNode }) {
  return (
    <header className="og-section-head">
      <Icon src={icon} size={32} />
      {children ?? <h2 className="og-section-title">{title}</h2>}
      {menu?.length ? <ContextMenu label={`Aktionen für ${title ?? "Gruppe"}`} items={menu} /> : null}
      <span className="og-rule-line" />
      {hint ? <small className="og-section-hint">{hint}</small> : null}
    </header>
  );
}

/** Structure view tools next to a name: pencil (Name bearbeiten), trash (Löschen, asks first) and "+" (anlegen; several → small menu). */
function UnitTools({ name, onEdit, onDelete, add, addLabel = "Anlegen" }: { name: string; onEdit?: () => void; onDelete?: () => void; add?: ContextItem[] | (() => void); addLabel?: string }) {
  return (
    <span className="og-tools">
      {onEdit ? (
        <button type="button" className="og-tool" aria-label={`${name} umbenennen`} title="Name bearbeiten" onClick={onEdit}>
          <Icon src={a.edit} size={16} />
        </button>
      ) : null}
      {onDelete ? (
        <button type="button" className="og-tool" aria-label={`${name} löschen`} title="Löschen" onClick={onDelete}>
          <Icon src={a.trash} size={16} />
        </button>
      ) : null}
      {typeof add === "function" ? (
        <button type="button" className="og-tool" aria-label={addLabel} title={addLabel} onClick={add}>
          <Icon src={a.plusCircle} size={18} />
        </button>
      ) : add?.length ? (
        <span className="og-tool-menu">
          <ContextMenu label={`Anlegen unter ${name}`} items={add} icon={a.plusCircle} />
        </span>
      ) : null}
    </span>
  );
}

/** The group name: a toggle (H2 / H3 rows) or the title (H1); "Umbenennen" turns it into an input. */
function GroupName({ group, query, big, onToggle, editing, onEditEnd }: { group: OrgGroup; query: string; big?: boolean; onToggle?: () => void; editing?: boolean; onEditEnd?: () => void }) {
  const [own, setOwn] = useState(false);
  const edit = editing || own;
  const end = () => {
    setOwn(false);
    onEditEnd?.();
  };
  if (edit) return <InlineRename value={group.name} label="Name der Gruppe" onSave={(name) => org.rename(group.id, name)} onClose={end} />;
  if (big)
    return (
      <h2 className="og-section-title" onDoubleClick={() => setOwn(true)} title="Doppelklick zum Umbenennen">
        <Hl text={group.name} query={query} />
      </h2>
    );
  return (
    <button type="button" className="og-row-name" onClick={onToggle}>
      <Hl text={group.name} query={query} />
    </button>
  );
}

/** One H2 / H3 group: chevron + name, line, ⋮; open → Führung and Mitglieder panels. */
type RowDrag = { dragging: boolean; dropBefore: boolean; onStart: () => void; onEnd: () => void; onOver: () => void };
function GroupRow({ x, query, open: openProp, onToggle, onNewSub, structure, drag, plain }: { x: Shown; query: string; open: boolean; onToggle: () => void; onNewSub?: () => void; structure?: boolean; drag?: RowDrag; /** Read only (Profil): no ⋮ menu. */ plain?: boolean }) {
  const { group } = x;
  // Structure view: H1 / H2 rows do not open (no person panels).
  const flat = structure && group.level !== 3;
  const open = !flat && openProp;
  const [renaming, setRenaming] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [adding, setAdding] = useState(false);
  const other: Dienst = dienstOf(group) === "Außendienst" ? "Innendienst" : "Außendienst";
  const missing = group.level === 3 || flat ? [] : missingFns(group);
  const items: ContextItem[] = [flat ? { label: "Bearbeiten", icon: a.edit, onSelect: () => setEditing(true) } : { label: "Umbenennen", icon: a.edit, onSelect: () => setRenaming(true) }];
  const sub = isUnterabteilung(group);
  // Structure view (HRM Settings): only Bearbeiten and Löschen; the rest lives in the Bearbeiten dialog.
  if (group.level === 2 && !sub && !flat) {
    if (onNewSub) items.push({ label: "Unterabteilung anlegen", icon: a.plusCircle, onSelect: onNewSub });
    items.push({ label: `In den ${other} verschieben`, icon: a.chevronDark, onSelect: () => org.setDienst(group.id, other) });
    if (dienstOf(group)) items.push({ label: "Ohne Einsatzbereich", icon: a.chevronDark, onSelect: () => org.setDienst(group.id, "ohne") });
  }
  if (group.level === 3)
    items.push({
      label: "Person hinzufügen",
      icon: a.plusCircle,
      onSelect: () => {
        if (!open) onToggle();
        setAdding(true);
      },
    });
  if (group.level === 2 || !group.fixed) items.push({ label: flat ? "Löschen" : "Gruppe löschen", icon: a.trash, danger: true, onSelect: () => setConfirm(true) });
  return (
    <article
      className={`og-row${open ? " open" : ""}${flat ? " flat" : ""}${drag?.dragging ? " dragging" : ""}${drag?.dropBefore ? " drop-before" : ""}`}
      draggable={Boolean(drag)}
      onDragStart={(event) => {
        if (!drag) return;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", group.id);
        drag.onStart();
      }}
      onDragEnd={drag?.onEnd}
      onDragOver={drag ? () => drag.onOver() : undefined}
    >
      {confirm ? <DeleteGroup group={group} onClose={() => setConfirm(false)} /> : null}
      {editing ? <EditUnitDialog id={group.id} onClose={() => setEditing(false)} /> : null}
      <header className="og-row-head">
        {flat ? (
          <span className={drag ? "og-row-dot grab" : "og-row-dot"} aria-hidden title={drag ? "Ziehen zum Verschieben" : undefined} />
        ) : (
          <button type="button" className="og-row-chevron" aria-expanded={open} aria-label={open ? "Zuklappen" : "Aufklappen"} onClick={onToggle}>
            <Icon src={a.chevronDown} size={18} />
          </button>
        )}
        {sub && !flat ? <span className="og-sub-tag">Unterabteilung</span> : null}
        <GroupName group={group} query={query} onToggle={flat ? () => setRenaming(true) : onToggle} editing={renaming} onEditEnd={() => setRenaming(false)} />
        {query || renaming || plain ? null : flat ? (
          <UnitTools name={group.name} onEdit={() => setRenaming(true)} onDelete={() => setConfirm(true)} />
        ) : (
          <ContextMenu label={`Aktionen für ${group.name}`} items={items} />
        )}
        {missing.length ? (
          <span className="og-row-missing" title="Pflichtfunktion nicht besetzt">
            <Icon src={a.onhold} size={16} />
            {missing.map((fn) => ROLE_LABEL[fn]).join(" & ")} fehlt
          </span>
        ) : null}
        <span className="og-rule-line" />
      </header>
      {open ? <GroupPanels group={group} only={x.people} query={query} adding={adding} onAdding={setAdding} /> : null}
    </article>
  );
}

/** Name bearbeiten (Unternehmensbereich / Abteilung): only the name; the place changes by drag & drop. */
function EditUnitDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const groups = useOrganigramm();
  const group = groups.find((g) => g.id === id);
  const [name, setName] = useState(group?.name ?? "");
  if (!group) return null;
  const art: UnitArt = group.level === 1 ? "bereich" : isUnterabteilung(group) ? "unterabteilung" : "abteilung";
  return createPortal(
    <div className="wmodal" role="dialog" aria-label={`${ART_LABEL[art]} umbenennen`}>
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <form
        className="wmodal-body og-unit-modal"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          org.rename(group.id, name.trim());
          onClose();
        }}
      >
        <button type="button" className="wmodal-close" aria-label="Schließen" onClick={onClose}>
          <img src={a.iconCloseDark} alt="" width={16} height={16} />
        </button>
        <h2>{ART_LABEL[art]} umbenennen</h2>
        <Field label="Name" required>
          <Text value={name} onChange={setName} />
        </Field>
        <footer className="wmodal-foot og-unit-foot">
          <span />
          <button type="button" className="btn-secondary" onClick={onClose}>
            Abbrechen
          </button>
          <button type="submit" className="btn-primary" disabled={!name.trim()}>
            Speichern
          </button>
        </footer>
      </form>
    </div>,
    document.body,
  );
}

/** Rename right on the page: the name becomes a workflow-style field with Abbrechen / Speichern (Enter saves, Esc cancels). */
function InlineRename({ value, label, onSave, onClose }: { value: string; label: string; onSave: (name: string) => void; onClose: () => void }) {
  const [name, setName] = useState(value);
  const save = () => {
    if (name.trim() && name.trim() !== value) onSave(name.trim());
    onClose();
  };
  return (
    <form
      className="og-inline-new og-inline-rename"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      onClick={(event) => event.stopPropagation()}
    >
      <input className="text-field" autoFocus value={name} aria-label={label} onFocus={(event) => event.target.select()} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => event.key === "Escape" && onClose()} />
      <button type="button" className="btn-secondary" onClick={onClose}>
        Abbrechen
      </button>
      <button type="submit" className="btn-primary" disabled={!name.trim()}>
        Speichern
      </button>
    </form>
  );
}

/** Einsatzbereich (Innendienst / Außendienst) bearbeiten = rename, or Löschen (asks first; its Abteilungen go to "Ohne Einsatzbereich"). */
function DienstDialog({ d, del, onClose }: { d: Dienst; del: boolean; onClose: () => void }) {
  const groups = useOrganigramm();
  const [name, setName] = useState(dienstLabel(d));
  const count = groups.filter((g) => g.level === 2 && !isUnterabteilung(g) && dienstOf(g) === d).length;
  return createPortal(
    <div className="wmodal" role="dialog" aria-label={del ? "Einsatzbereich löschen" : "Einsatzbereich bearbeiten"}>
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <form
        className={`wmodal-body${del ? "" : " og-unit-modal"}`}
        onSubmit={(event) => {
          event.preventDefault();
          if (del) org.removeDienst(d);
          else if (name.trim()) org.renameDienst(d, name.trim());
          onClose();
        }}
      >
        <button type="button" className="wmodal-close" aria-label="Schließen" onClick={onClose}>
          <img src={a.iconCloseDark} alt="" width={16} height={16} />
        </button>
        {del ? (
          <>
            <h2>Achtung! Einsatzbereich „{dienstLabel(d)}“ wirklich löschen?</h2>
            <p>
              {count === 1 ? "Die Abteilung kommt" : `Die ${count} Abteilungen kommen`} mit ihren Unterabteilungen unter „Ohne Einsatzbereich“. Personen und Zuordnungen bleiben unverändert.
            </p>
          </>
        ) : (
          <>
            <h2>Einsatzbereich umbenennen</h2>
            <Field label="Name" required>
              <Text value={name} onChange={setName} />
            </Field>
          </>
        )}
        <footer className={`wmodal-foot${del ? " centered" : " og-unit-foot"}`}>
          {del ? null : <span />}
          <button type="button" className="btn-secondary" onClick={onClose}>
            Abbrechen
          </button>
          <button type="submit" className={del ? "btn-danger" : "btn-primary"} disabled={!del && !name.trim()}>
            {del ? "Löschen" : "Speichern"}
          </button>
        </footer>
      </form>
    </div>,
    document.body,
  );
}

type UnitArt = "bereich" | "abteilung" | "unterabteilung";
type UnitDraft = { art: UnitArt; bereich?: string; abteilung?: string; dienst?: Dienst | "ohne" };
const ART_LABEL: Record<UnitArt, string> = { bereich: "Unternehmensbereich", abteilung: "Abteilung", unterabteilung: "Unterabteilung" };

/** Where an open "+" puts its name field: under the add pill, in a Unternehmensbereich or at the end of an Einsatzbereich. */
const newKey = (d: UnitDraft) => (d.art === "bereich" ? "bereich" : d.bereich ? `bereich-${d.bereich}` : `dienst-${d.dienst ?? "ohne"}`);

/**
 * "<Art> anlegen" right on the page: a name field in the spot where the new unit will sit (Enter / Anlegen creates it,
 * Esc / Abbrechen closes). Abteilungen land where their "+" was (Unternehmensbereich, Einsatzbereich, ohne).
 */
function InlineNewUnit({ draft, onClose, onCreated }: { draft: UnitDraft; onClose: () => void; onCreated: (id: string, parent?: string) => void }) {
  const [name, setName] = useState("");
  const ref = useRef<HTMLFormElement>(null);
  const { art } = draft;
  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, []);
  const save = () => {
    if (!name.trim()) return;
    const id = org.addUnit({ art, name: name.trim(), parent: art === "abteilung" ? draft.bereich : undefined, dienst: draft.dienst ?? "ohne" });
    onCreated(id);
    onClose();
  };
  return (
    <form
      ref={ref}
      className={`og-inline-new ${art}`}
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <Icon src={art === "bereich" ? a.ogGroupOfCompanies : a.ogAbteilungen} size={art === "bereich" ? 32 : 24} />
      <input
        className="text-field"
        autoFocus
        value={name}
        aria-label={`Name: ${ART_LABEL[art]}`}
        placeholder={art === "bereich" ? "Name des Unternehmensbereichs, z. B. Geschäftsführung" : "Name der Abteilung, z. B. Schaden & Leistung"}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => event.key === "Escape" && onClose()}
      />
      <button type="button" className="btn-secondary" onClick={onClose}>
        Abbrechen
      </button>
      <button type="submit" className="btn-primary" disabled={!name.trim()}>
        Anlegen
      </button>
    </form>
  );
}

function DeleteGroup({ group, onClose }: { group: OrgGroup; onClose: () => void }) {
  const groups = useOrganigramm();
  return (
    <div className="wmodal" role="dialog" aria-label="Gruppe löschen">
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="wmodal-body">
        <button type="button" className="wmodal-close" aria-label="Schließen" onClick={onClose}>
          <img src={a.iconCloseDark} alt="" width={16} height={16} />
        </button>
        <h2>Achtung! Gruppe „{group.name}“ wirklich löschen?</h2>
        <p>
          Die Gruppe wird mit ihren {group.people.length} {group.people.length === 1 ? "Zuordnung" : "Zuordnungen"} und allen Funktionen (Vorgesetzter, Leiter, Leiter Stv.) aus dem Organigramm
          entfernt{group.level === 2 && groups.some((g) => g.parent === group.id && g.level === 2) ? ", zusammen mit ihren Unterabteilungen" : ""}. Ihre Berechtigungen im Admin gehen verloren. Die Personen selbst bleiben in Wino.
        </p>
        <footer className="wmodal-foot centered">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn-danger"
            onClick={() => {
              onClose();
              org.removeGroup(group.id);
            }}
          >
            Löschen
          </button>
        </footer>
      </div>
    </div>
  );
}

/** Führung panel (leads + empty required slots) and Mitglieder panel; H3: one Personen panel with "+ Person hinzufügen". */
function GroupPanels({ group, only, query, adding, onAdding }: { group: OrgGroup; only: OrgPerson[] | null; query: string; adding?: boolean; onAdding?: (on: boolean) => void }) {
  const visible = (p: OrgPerson) => !only || only.includes(p);
  const [removing, setRemoving] = useState<OrgPerson | null>(null);
  const [swapping, setSwapping] = useState<string | null>(null);
  if (group.level === 3) {
    const people = group.people.filter(visible);
    return (
      <div className="og-panels">
        {removing ? <RemovePerson group={group} person={removing} onClose={() => setRemoving(null)} /> : null}
        <div className="og-panel wide">
          <div className="og-panel-inner">
            <h3 className="og-panel-title">Personen</h3>
            <div className="og-cards">
              {people.map((p) => (
                <PersonCard
                  key={p.name}
                  group={group}
                  person={p}
                  query={query}
                  menu={[
                    { label: "Person ändern", icon: a.edit, onSelect: () => setSwapping(p.name) },
                    { label: "Aus der Gruppe entfernen", icon: a.trash, danger: true, onSelect: () => setRemoving(p) },
                  ]}
                  picker={
                    swapping === p.name ? (
                      <PickerPop
                        group={group}
                        onClose={() => setSwapping(null)}
                        onPick={(next) => {
                          org.replacePerson(group.id, p.name, next);
                          setSwapping(null);
                        }}
                      />
                    ) : null
                  }
                />
              ))}
              {only ? null : <AddPersonCard group={group} open={Boolean(adding)} onOpen={(on) => onAdding?.(on)} />}
            </div>
            {!people.length && only ? <p className="og-empty">Keine Treffer in dieser Gruppe.</p> : null}
          </div>
        </div>
      </div>
    );
  }
  const leads = leadsOf(group)
    .sort((x, y) => FNS.indexOf(x.fns[0]) - FNS.indexOf(y.fns[0]))
    .filter(visible);
  const missing = only ? [] : missingFns(group);
  const members = group.people.filter((p) => !isLead(p) && visible(p));
  // Planned moves into this group (Figma 21848:50853): dashed cards after the members.
  const planned = only ? [] : plannedIn(group.id).filter((x) => !group.people.some((p) => p.name === x.name));
  return (
    <div className="og-panels">
      {leads.length || missing.length ? (
        <div className="og-panel">
          <div className="og-panel-inner">
            <h3 className="og-panel-title">Führung</h3>
            <div className="og-cards">
              {leads.map((p) => (
                <PersonCard key={p.name} group={group} person={p} query={query} />
              ))}
              {missing.map((fn) => (
                <EmptyCard key={fn} fn={fn} />
              ))}
            </div>
          </div>
        </div>
      ) : null}
      {members.length || planned.length ? (
        <div className="og-panel wide">
          <div className="og-panel-inner">
            <h3 className="og-panel-title">Mitglieder</h3>
            <div className="og-cards">
              {members.map((p) => (
                <PersonCard key={p.name} group={group} person={p} query={query} />
              ))}
              {planned.map((x) => (
                <PersonCard key={`plan-${x.name}`} group={group} person={{ name: x.name, fns: x.z.fns, member: x.z.member }} query={query} planned={{ von: x.z.von, current: x.current, currentId: x.currentId }} />
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** A link inside the card button (the card itself opens the person modal). */
function JumpLink({ title, onGo, children }: { title: string; onGo: () => void; children: React.ReactNode }) {
  const go = (event: React.SyntheticEvent) => {
    event.stopPropagation();
    event.preventDefault();
    onGo();
  };
  return (
    <span role="link" tabIndex={0} className="og-jump" title={title} onClick={go} onKeyDown={(event) => (event.key === "Enter" ? go(event) : undefined)}>
      {children}
    </span>
  );
}

/** Female job titles ("Leiterin …", "Beraterin …") get the female function names. */
export const isFemale = (role: string) => /\b\w+(erin|entin|orin|anin|tin)\b/i.test(role);
export const fnLabel = (fn: OrgFn, female: boolean) => (!female ? ROLE_LABEL[fn] : fn === "vorgesetzter" ? "Vorgesetzte" : fn === "leiter" ? "Leiterin" : "Leiterin Stv.");

/**
 * Person card (Figma 21848:50887): notched card, the photo blurred and bigger behind the avatar, photo in the ring with
 * the online dot, job pill, name, "seit", Mitglied / Kein Mitglied chip and the Funktionen. Click opens the person modal.
 */
function PersonCard({
  group,
  person,
  query,
  menu,
  picker,
  planned,
}: {
  group: OrgGroup;
  person: OrgPerson;
  query: string;
  menu?: ContextItem[];
  picker?: React.ReactNode;
  /** A planned move into this group: dashed card, green "ab …, derzeit: …". */
  planned?: { von: string; current: string; currentId: string };
}) {
  const [modal, setModal] = useState(false);
  const jump = useContext(JumpCtx);
  const isJump = jump.target?.name === person.name && jump.target.group === group.id;
  // Leaving this group later: "wechselt ab … nach …" (link to the dashed card there).
  const leaving = !planned && group.level !== 3 && person.member ? plannedMoveOf(person.name, group.id) : null;
  const isFocus = useContext(FocusCtx) === person.name;
  const m = member(person.name);
  const role = person.extern ? person.info ?? "Extern" : m?.role ?? "";
  const female = isFemale(role);
  const eintritt = m && !person.extern ? beschaeftigungOf(m, anstellungOf(m)).eintritt : "";
  const z = group.level === 3 || !m ? undefined : zuordnungenOf(person.name, eintritt).find((x) => x.gruppe === group.id && zStatus(x) === "aktiv");
  const photo = photoOf(person.name);
  const online = Boolean(m && isEmployee(m) && !person.extern);
  return (
    <div className={`og-card-wrap${planned ? " planned" : ""}${isFocus ? " focus" : ""}${isJump ? " jump" : ""}${leaving ? " leaving" : ""}`}>
      {modal ? <PersonModal person={person} role={role} onClose={() => setModal(false)} /> : null}
      <button type="button" className="og-card" onClick={() => setModal(true)} aria-label={`${person.name} ansehen`}>
        <span className="og-card-bg" aria-hidden />
        {planned ? <PlannedOutline /> : <CardStroke />}
        {isFocus || isJump ? <FocusStroke /> : null}
        {photo ? <span className="og-halo" style={{ backgroundImage: `url(${photo})` }} aria-hidden /> : null}
        <span className="og-card-photo">
          <img className="og-card-ring" src={a.ogAvatarRing} alt="" />
          <span className={photo ? "og-card-img" : "og-card-img blank"}>
            <img src={photo || a.clientBlank} alt="" />
          </span>
          {online ? <span className="og-card-dot" /> : null}
        </span>
        <span className="og-card-copy">
          {role ? (
            <span className="og-card-role">
              <Hl text={role} query={query} />
            </span>
          ) : null}
          <strong className="og-card-name">
            <Hl text={person.name} query={query} />
          </strong>
          {planned ? (
            <small className="og-card-since planned">
              ab {planned.von}
              {planned.current ? (
                <>
                  , derzeit:{" "}
                  <JumpLink title={`${person.name} in ${planned.current} ansehen`} onGo={() => jump.go({ name: person.name, group: planned.currentId })}>
                    {planned.current}
                  </JumpLink>
                </>
              ) : null}
            </small>
          ) : leaving ? (
            <small className="og-card-since planned">
              wechselt ab {leaving.von} nach{" "}
              <JumpLink title={`${person.name} in ${leaving.target} ansehen`} onGo={() => jump.go({ name: person.name, group: leaving.targetId })}>
                {leaving.target}
              </JumpLink>
            </small>
          ) : z?.von || z?.bis ? (
            <small className="og-card-since">
              {z?.von ? `seit ${z.von}` : ""}
              {z?.bis ? ` · bis ${z.bis}` : ""}
            </small>
          ) : (
            <small className="og-card-since">&nbsp;</small>
          )}
          {group.level === 3 ? null : (
            <span className="og-card-chips">
              <span className="og-tag member">{person.member ? "Mitglied" : "Kein Mitglied"}</span>
              {person.fns.map((fn) => (
                <span key={fn} className={fn === "vorgesetzter" ? "og-tag dark" : "og-tag lead"}>
                  {fnLabel(fn, female)}
                </span>
              ))}
            </span>
          )}
        </span>
      </button>
      {menu ? (
        <span className="og-card-menu">
          <ContextMenu label={`Aktionen für ${person.name}`} items={menu} />
        </span>
      ) : null}
      {picker}
    </div>
  );
}

type ModalTab = "ueber" | "links" | "organigramm";

/** Person modal on a card click (Wino - Concepts 21848:49848): halo photo, ring, job pill, name, switcher Über mich | Wino-Links | Organigramm. */
export function PersonModal({ person, role, onClose }: { person: OrgPerson; role: string; onClose: () => void }) {
  const { openMitarbeiter } = useWorkflow();
  const groups = useOrganigramm();
  const [tab, setTab] = useState<ModalTab>("ueber");
  useKompetenzenVersion();
  const m = member(person.name);
  const photo = photoOf(person.name);
  const female = isFemale(role);
  const eintritt = m && !person.extern ? beschaeftigungOf(m, anstellungOf(m)).eintritt : "";
  const jahr = eintritt.slice(-4);
  const abteilung = m && !person.extern ? m.abteilung : "";
  const wissen = kompetenzenOf(person.name, abteilung, role, person.extern);
  const zuordnungen = m && !person.extern ? zuordnungenOf(person.name, eintritt) : [];
  const h3 = groups.filter((g) => g.level === 3 && g.people.some((p) => p.name === person.name));
  const slug = slugOf(person.name);
  const go = (edit?: "organigramm") => {
    onClose();
    setNextView(slug, edit ? { page: "Profil", edit } : { page: "Profil" });
    openMitarbeiter(slug);
  };
  useEffect(() => {
    const esc = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  return createPortal(
    <div className="og-modal" role="dialog" aria-label={person.name}>
      <button type="button" className="og-modal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="og-modal-body">
        <button type="button" className="og-modal-close" aria-label="Schließen" onClick={onClose}>
          <img src={a.ogModalClose} alt="" />
        </button>
        <div className="og-modal-head">
          {photo ? <span className="og-modal-halo" style={{ backgroundImage: `url(${photo})` }} aria-hidden /> : null}
          <img className="og-modal-ring" src={a.ogModalRing} alt="" />
          <span className={photo ? "og-modal-img" : "og-modal-img blank"}>
            <img src={photo || a.clientBlank} alt="" />
          </span>
          {role ? <span className="og-modal-role">{role}</span> : null}
          <h2 className="og-modal-name">{person.name}</h2>
        </div>
        <div className="og-switch" role="tablist">
          {(
            [
              ["ueber", "Über mich"],
              ["links", "Wino-Links"],
              ["organigramm", "Organigramm"],
            ] as [ModalTab, string][]
          ).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "on" : undefined} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>
        <div className="og-modal-content">
          {tab === "ueber" ? (
            <>
              <p>
                {bioOf(person.name, defaultBio(person.name, role, abteilung, jahr, female, person.extern))}
              </p>
              <strong className="og-modal-sub">Mein Wissen</strong>
              <span className="og-wissen">
                {wissen.map((w, i) => (
                  <span key={w} className={i % 2 ? "violet" : "green"}>
                    {w}
                  </span>
                ))}
              </span>
            </>
          ) : tab === "links" ? (
            m && !person.extern ? (
              <ul className="og-links">
                <li>
                  <button type="button" onClick={() => go()}>
                    <Icon src={a.moduleProfile} size={18} />
                    Profil öffnen
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => go("organigramm")}>
                    <Icon src={a.suitcaseWork} size={18} />
                    Beschäftigung → Organigramm bearbeiten
                  </button>
                </li>
              </ul>
            ) : (
              <p className="og-modal-muted">Externe Personen haben kein Profil in Wino.</p>
            )
          ) : (
            <ul className="og-zuordnungen">
              {zuordnungen.map((z) => {
                const g = groups.find((x) => x.id === z.gruppe);
                return g ? (
                  <li key={z.id}>
                    <span className="og-z-group">
                      <strong>{g.name}</strong>
                      <small>
                        {LEVEL_LABEL[g.level]}
                        {z.von ? ` · seit ${z.von}` : ""}
                        {z.bis ? ` · bis ${z.bis}` : ""}
                        {zStatus(z) !== "aktiv" ? ` · ${zStatus(z)}` : ""}
                      </small>
                    </span>
                    <span className="og-card-chips">
                      <span className="og-tag member">{z.member ? "Mitglied" : "Kein Mitglied"}</span>
                      {z.fns.map((fn) => (
                        <span key={fn} className={fn === "vorgesetzter" ? "og-tag dark" : "og-tag lead"}>
                          {fnLabel(fn, female)}
                        </span>
                      ))}
                    </span>
                  </li>
                ) : null;
              })}
              {h3.map((g) => (
                <li key={g.id}>
                  <span className="og-z-group">
                    <strong>{g.name}</strong>
                    <small>{LEVEL_LABEL[g.level]} · Weitere</small>
                  </span>
                </li>
              ))}
              {!zuordnungen.length && !h3.length ? <li className="og-modal-muted">Keine Zuordnung im Organigramm.</li> : null}
            </ul>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

const CARD_PATH =
  "M0.5 12C0.5 5.65 5.65 0.5 12 0.5H264.042C266.798 0.5 269.462 1.49 271.551 3.29L279.297 9.968C281.567 11.924 284.464 13 287.458 13H302C308.351 13 313.5 18.149 313.5 24.5V195.5C313.5 201.851 308.351 207 302 207H12C5.649 207 0.5 201.851 0.5 195.5V12Z";

/** Dash lengths (of 100) of the running segment layers, longest first. */
const RUN_LAYERS = [32, 26, 20, 14, 8];

/**
 * Hover outline: only a light blue segment running around the notched shape (no fixed stroke). Default = the Organigramm
 * person card; Home → Wissen → Organigramm passes its own card outline.
 */
export function CardStroke({ path = CARD_PATH, width = 314, height = 207.5, gradientId = "og-card-run" }: { path?: string; width?: number; height?: number; gradientId?: string }) {
  return (
    <svg className="og-card-stroke" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={gradientId} x1="0" y1={height} x2={width} y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#B3E6FF" />
          <stop offset="1" stopColor="#7CC3E6" />
        </linearGradient>
      </defs>
      {/* the running segment: stacked dashes of shrinking length, centred on each other, so it fades in and out at its ends */}
      {RUN_LAYERS.map((len) => (
        <path
          key={len}
          className="run"
          d={path}
          pathLength={100}
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeOpacity={0.28}
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={`${len} ${100 - len}`}
          style={{ "--o": `${-(RUN_LAYERS[0] - len) / 2}` } as React.CSSProperties}
        />
      ))}
    </svg>
  );
}

/** Green gradient stroke around the card of the person the Organigramm is opened for. */
function FocusStroke() {
  return (
    <svg className="og-card-focus" viewBox="0 0 314 207.5" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="og-card-focus" x1="0" y1="207.5" x2="314" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#348D2C" />
          <stop offset="1" stopColor="#69BA61" />
        </linearGradient>
      </defs>
      <path d={CARD_PATH} fill="none" stroke="url(#og-card-focus)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Dashed outline of a planned card (Figma 21848:50853). */
function PlannedOutline() {
  return (
    <svg className="og-card-dashed" viewBox="0 0 314 207.5" preserveAspectRatio="none" aria-hidden>
      <path d={CARD_PATH} fill="none" stroke="#444F56" strokeWidth="1" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** A required function nobody holds yet (view only: it is given in the Mitarbeiter tab). */
function EmptyCard({ fn }: { fn: OrgFn }) {
  return (
    <div className="og-card-wrap">
      <div className="og-card empty">
        <span className="og-card-bg" aria-hidden />
        <span className="og-card-photo">
          <img className="og-card-ring" src={a.ogAvatarRing} alt="" />
          <span className="og-card-img blank">
            <img src={a.clientBlank} alt="" />
          </span>
        </span>
        <span className="og-card-copy">
          <span className="og-card-role">{ROLE_LABEL[fn]}</span>
          <strong className="og-card-name">nicht besetzt</strong>
          <small className="og-card-since">Im Mitarbeiter unter Beschäftigung → Organigramm zuordnen</small>
          <span className="og-card-chips">
            <span className="og-tag open">
              <Icon src={a.onhold} size={14} />
              {fn === "vorgesetzter" ? "Vorgesetzter" : "Leiter"} wählen
            </span>
          </span>
        </span>
      </div>
    </div>
  );
}

function AddPersonCard({ group, open, onOpen }: { group: OrgGroup; open: boolean; onOpen: (on: boolean) => void }) {
  return (
    <div className="og-card-wrap">
      <button type="button" className="og-card add" onClick={() => onOpen(true)}>
        <Icon src={a.plusCircle} size={24} />
        Person hinzufügen
      </button>
      {open ? (
        <PickerPop
          group={group}
          onClose={() => onOpen(false)}
          onPick={(person) => {
            org.addPerson(group.id, person);
            onOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}

/** The person picker floating under a card; closes on a click outside. */
function PickerPop({ group, onClose, onPick }: { group: OrgGroup; onClose: () => void; onPick: (person: OrgPerson) => void }) {
  const ref = useClickOutside<HTMLDivElement>(true, onClose);
  return (
    <div className="og-card-picker" ref={ref}>
      <PersonPicker group={group} floating onPick={onPick} />
    </div>
  );
}

function RemovePerson({ group, person, onClose }: { group: OrgGroup; person: OrgPerson; onClose: () => void }) {
  const fns = person.fns.map((fn) => ROLE_LABEL[fn]).join(", ");
  return (
    <div className="wmodal" role="dialog" aria-label="Person entfernen">
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="wmodal-body">
        <button type="button" className="wmodal-close" aria-label="Schließen" onClick={onClose}>
          <img src={a.iconCloseDark} alt="" width={16} height={16} />
        </button>
        <h2>
          {person.name} wirklich aus „{group.name}“ entfernen?
        </h2>
        <p>
          {fns ? `${person.name} verliert damit die Funktion ${fns} in dieser Gruppe und die Berechtigungen, die daran hängen. ` : `${person.name} ist danach nicht mehr in dieser Gruppe. `}
          Die Person selbst bleibt in Wino.
        </p>
        <footer className="wmodal-foot centered">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn-danger"
            onClick={() => {
              org.removePerson(group.id, person.name);
              onClose();
            }}
          >
            Entfernen
          </button>
        </footer>
      </div>
    </div>
  );
}

function PersonAvatar({ person }: { person: Pick<OrgPerson, "name" | "extern"> }) {
  const photo = photoOf(person.name);
  return (
    <span className={person.extern ? "og-avatar extern" : "og-avatar"}>
      <img className={photo ? undefined : "blank"} src={photo || a.clientBlank} alt="" />
    </span>
  );
}

/** Search the team (H1 / H2), or – in Weitere (H3) – also add someone from outside by name. */
function PersonPicker({ group, floating, includeMembers, exclude = [], onPick }: { group: OrgGroup; floating?: boolean; includeMembers?: boolean; exclude?: string[]; onPick: (person: OrgPerson) => void }) {
  const [query, setQuery] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);
  const q = query.trim().toLowerCase();
  const taken = new Set(includeMembers ? exclude : group.people.map((p) => p.name));
  const pool = TEAM.filter((m) => (group.level === 3 ? true : isEmployee(m)));
  // Filling a slot: the group's own people first.
  const inGroup = (name: string) => group.people.some((p) => p.name === name);
  const hits = pool
    .filter((m) => !taken.has(m.name) && (!q || `${m.name} ${m.role} ${m.abteilung}`.toLowerCase().includes(q)))
    .sort((x, y) => (includeMembers ? Number(inGroup(y.name)) - Number(inGroup(x.name)) : 0))
    .slice(0, 8);
  const extern = group.level === 3 && query.trim().length > 1 && !TEAM.some((m) => m.name.toLowerCase() === q);

  return (
    <div className={floating ? "og-picker floating" : "og-picker"} ref={ref}>
      <span className="og-picker-search">
        <Icon src={a.searchDark} size={18} />
        <input autoFocus value={query} placeholder={group.level === 3 ? "Person suchen oder externe Person eingeben" : "Mitarbeiter suchen"} onChange={(event) => setQuery(event.target.value)} />
      </span>
      <ul>
        {extern ? (
          <li>
            <button type="button" onClick={() => onPick({ name: query.trim(), fns: [], member: true, extern: true, info: "Extern" })}>
              <Icon src={a.plusCircle} size={18} />„{query.trim()}“ als externe Person hinzufügen
            </button>
          </li>
        ) : null}
        {hits.map((m) => (
          <li key={m.name}>
            <button type="button" onClick={() => onPick({ name: m.name, fns: [], member: true, ...(group.level === 3 ? { extern: true, info: m.typ ?? m.role } : {}) })}>
              <PersonAvatar person={{ name: m.name }} />
              <span className="og-person-name">
                <strong>{m.name}</strong>
                <small>
                  {m.role}
                  {memberOf(m.name) ? ` · Mitglied in ${memberOf(m.name)?.name}` : ""}
                  {includeMembers && inGroup(m.name) ? " · in dieser Gruppe" : ""}
                </small>
              </span>
            </button>
          </li>
        ))}
        {!hits.length && !extern ? <li className="og-empty">Keine Treffer</li> : null}
      </ul>
    </div>
  );
}

