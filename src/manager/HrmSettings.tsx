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
import { DIENSTE, FNS, LEVEL_LABEL, ROLE_LABEL, dienstOf, isLead, memberOf, leadsOf, missingFns, org, plannedIn, plannedMoveOf, useOrganigramm, zStatus, zuordnungenOf, type Dienst, type OrgFn, type OrgGroup, type OrgLevel, type OrgPerson } from "./organigramm";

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

const FIRMA_LONG = "Winter Versicherungsmakler";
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
            <Organigramm key={area} scope={sub?.scope ?? "alle"} searching={searching} onCloseSearch={() => setSearching(false)} />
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
 * The Organigramm inside a Mitarbeiter's Profil (level Organigramm): the real one, the person's groups open, scrolled
 * to their card, which is outlined with the green gradient stroke.
 */
export function OrganigrammFor({ person }: { person: string }) {
  return (
    <FocusCtx.Provider value={person}>
      <div className="og-embed">
        <Organigramm scope="mitarbeiter" searching={false} onCloseSearch={() => undefined} focus={person} />
      </div>
    </FocusCtx.Provider>
  );
}

function Organigramm({ scope, searching, onCloseSearch, focus }: { scope: OrgScope; searching: boolean; onCloseSearch: () => void; focus?: string }) {
  const groups = useOrganigramm().filter((g) => inScope(scope, g));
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
  useEffect(() => (focus ? scrollToCard(body.current, ".og-card-wrap.focus") : undefined), [focus]);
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
  const isOpen = (id: string) => Boolean(q) || open.includes(id);
  const h3Title = scope === "bewerber" ? "Bewerber" : scope === "extern" ? "Extern" : "Weitere";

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

      {(!q && scope !== "extern" && scope !== "bewerber") || of(1).length
        ? of(1).map((x) => (
            <section className="og-section" id="og-h1" key={x.group.id}>
              <SectionHead icon={a.ogGroupOfCompanies}>
                <GroupName group={x.group} query={q} big />
              </SectionHead>
              <GroupPanels group={x.group} only={x.people} query={q} />
            </section>
          ))
        : null}

      {(!q && scope !== "extern" && scope !== "bewerber") || of(2).length ? (
        <section className="og-section" id="og-h2">
          <SectionHead icon={a.ogAbteilungen} title="Abteilungen" menu={q ? undefined : [{ label: "Abteilung hinzufügen", icon: a.plusCircle, onSelect: () => add(2) }]} />
          {DIENSTE.map((d) => {
            const list = of(2).filter((x) => dienstOf(x.group) === d);
            return list.length ? (
              <div className="og-dienst-block" key={d}>
                <span className="og-dienst">{d === "Außendienst" ? "Aussendienst" : d}</span>
                {list.map((x) => (
                  <GroupRow key={x.group.id} x={x} query={q} open={isOpen(x.group.id)} onToggle={() => toggle(x.group.id)} />
                ))}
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
      <span className="og-rule-line" />
      {menu?.length ? <ContextMenu label={`Aktionen für ${title ?? "Gruppe"}`} items={menu} /> : <span className="og-menu-space" />}
      {hint ? <small className="og-section-hint">{hint}</small> : null}
    </header>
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
  if (edit)
    return (
      <input
        className={big ? "og-section-title og-name-input" : "og-row-name og-name-input"}
        autoFocus
        value={group.name}
        aria-label="Name der Gruppe"
        onChange={(event) => org.rename(group.id, event.target.value)}
        onBlur={end}
        onKeyDown={(event) => (event.key === "Enter" || event.key === "Escape") && end()}
      />
    );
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
function GroupRow({ x, query, open, onToggle }: { x: Shown; query: string; open: boolean; onToggle: () => void }) {
  const { group } = x;
  const [renaming, setRenaming] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [adding, setAdding] = useState(false);
  const other: Dienst = dienstOf(group) === "Außendienst" ? "Innendienst" : "Außendienst";
  const missing = group.level === 3 ? [] : missingFns(group);
  const items: ContextItem[] = [{ label: "Umbenennen", icon: a.edit, onSelect: () => setRenaming(true) }];
  if (group.level === 2) items.push({ label: `In den ${other} verschieben`, icon: a.chevronDark, onSelect: () => org.setDienst(group.id, other) });
  if (group.level === 3)
    items.push({
      label: "Person hinzufügen",
      icon: a.plusCircle,
      onSelect: () => {
        if (!open) onToggle();
        setAdding(true);
      },
    });
  if (group.level === 2 || !group.fixed) items.push({ label: "Gruppe löschen", icon: a.trash, danger: true, onSelect: () => setConfirm(true) });
  return (
    <article className={open ? "og-row open" : "og-row"}>
      {confirm ? <DeleteGroup group={group} onClose={() => setConfirm(false)} /> : null}
      <header className="og-row-head">
        <button type="button" className="og-row-chevron" aria-expanded={open} aria-label={open ? "Zuklappen" : "Aufklappen"} onClick={onToggle}>
          <Icon src={a.chevronDown} size={18} />
        </button>
        <GroupName group={group} query={query} onToggle={onToggle} editing={renaming} onEditEnd={() => setRenaming(false)} />
        {missing.length ? (
          <span className="og-row-missing" title="Pflichtfunktion nicht besetzt">
            <Icon src={a.onhold} size={16} />
            {missing.map((fn) => ROLE_LABEL[fn]).join(" & ")} fehlt
          </span>
        ) : null}
        <span className="og-rule-line" />
        {query ? <span className="og-menu-space" /> : <ContextMenu label={`Aktionen für ${group.name}`} items={items} />}
      </header>
      {open ? <GroupPanels group={group} only={x.people} query={query} adding={adding} onAdding={setAdding} /> : null}
    </article>
  );
}

function DeleteGroup({ group, onClose }: { group: OrgGroup; onClose: () => void }) {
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
          entfernt. Ihre Berechtigungen im Admin gehen verloren. Die Personen selbst bleiben in Wino.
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
const isFemale = (role: string) => /\b\w+(erin|entin|orin|anin|tin)\b/i.test(role);
const fnLabel = (fn: OrgFn, female: boolean) => (!female ? ROLE_LABEL[fn] : fn === "vorgesetzter" ? "Vorgesetzte" : fn === "leiter" ? "Leiterin" : "Leiterin Stv.");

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

/** "Mein Wissen" per Abteilung (made up, like the rest of the HR figures). */
const WISSEN: [RegExp, string[]][] = [
  [/Unternehmensführung|Geschäftsführung/, ["Unternehmensstrategie", "Versicherungsrecht"]],
  [/Finanz/, ["Finanzen & Controlling", "Rechnungswesen"]],
  [/HR/, ["Personalwesen", "Arbeitsrecht"]],
  [/Office/, ["Organisation", "Kundenservice"]],
  [/IT/, ["IT-Infrastruktur", "Datenschutz"]],
  [/Marketing/, ["Marketing", "Kommunikation"]],
  [/Kundenberater/, ["Kundenberatung", "Risikomanagement"]],
  [/Betriebsversicherung/, ["Betriebsversicherungen", "Risikomanagement"]],
  [/Vorsorge/, ["Betriebliche Vorsorge", "Pensionsvorsorge"]],
  [/KFZ/, ["KFZ-Versicherungen", "Flottenlösungen"]],
  [/Personenversicherung/, ["Personenversicherungen", "Krankenversicherung"]],
  [/Schaden/, ["Schadensregulierung", "Versicherungsrecht"]],
];
type ModalTab = "ueber" | "links" | "organigramm";

/** Person modal on a card click (Wino - Concepts 21848:49848): halo photo, ring, job pill, name, switcher Über mich | Wino-Links | Organigramm. */
export function PersonModal({ person, role, onClose }: { person: OrgPerson; role: string; onClose: () => void }) {
  const { openMitarbeiter } = useWorkflow();
  const groups = useOrganigramm();
  const [tab, setTab] = useState<ModalTab>("ueber");
  const m = member(person.name);
  const photo = photoOf(person.name);
  const female = isFemale(role);
  const eintritt = m && !person.extern ? beschaeftigungOf(m, anstellungOf(m)).eintritt : "";
  const jahr = eintritt.slice(-4);
  const abteilung = m && !person.extern ? m.abteilung : "";
  const wissen = WISSEN.find(([re]) => re.test(`${abteilung} ${role}`))?.[1] ?? (person.extern ? ["Kooperation", "Vermittlung"] : ["Kundenberatung", "Versicherungsrecht"]);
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
                {person.extern
                  ? `Ich bin ${person.name} und arbeite als ${role} mit ${FIRMA_LONG} zusammen.`
                  : `Ich bin ${person.name} und arbeite${jahr ? ` seit ${jahr}` : ""} bei ${FIRMA_LONG}${abteilung ? ` im Bereich ${abteilung}` : ""}. Als ${role || (female ? "Mitarbeiterin" : "Mitarbeiter")} bringe ich mein Fachwissen in das Team ein.`}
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

/** Hover outline: only a light blue segment running around the notched shape (no fixed stroke). */
function CardStroke() {
  return (
    <svg className="og-card-stroke" viewBox="0 0 314 207.5" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="og-card-run" x1="0" y1="207.5" x2="314" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#B3E6FF" />
          <stop offset="1" stopColor="#7CC3E6" />
        </linearGradient>
      </defs>
      {/* the running segment: stacked dashes of shrinking length, centred on each other, so it fades in and out at its ends */}
      {RUN_LAYERS.map((len) => (
        <path
          key={len}
          className="run"
          d={CARD_PATH}
          pathLength={100}
          fill="none"
          stroke="url(#og-card-run)"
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

