import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as a from "../assets/index";
import { Icon } from "../ui";
import { member, photoOf, slugOf } from "../manager/hrmTeam";
import { startCall } from "../call/callStore";
import { anstellungOf } from "../manager/MitarbeiterProfil";
import { beschaeftigungOf } from "../manager/beschaeftigung";
import { DIENSTE, FNS, directBereichOf, dienstLabel, dienstOf, isUnterabteilung, useOrganigramm, zStatus, zuordnungenOf, type OrgGroup, type OrgPerson } from "../manager/organigramm";
import { CardStroke, fnLabel, isFemale } from "../manager/HrmSettings";
import { contactOf } from "../manager/MitarbeiterCard";
import { ME, openChatWith } from "../chat/chatStore";
import { useWorkflow } from "../workflow";
import { KOMPETENZ_CHIPS, bioOf, defaultBio, kompetenzenOf, useKompetenzenVersion } from "../manager/kompetenzen";

/**
 * Home → Wissen → Organigramm (Wino - Concepts 21887:70670): the Organigramm for every employee, read only and a bit
 * fancier than HRM Settings. Search (names, Abteilungen, Kompetenzen, Positionen) with Kompetenz chips, side nav
 * "Organigramm Übersicht" (Geschäftsführung, Abteilungen by Innendienst / Aussendienst), Geschäftsführung cards, then
 * every Abteilung as a row that opens its cards. A card opens the person card overlay (`PersonPop`).
 */

type Entry = { person: OrgPerson; group: OrgGroup; role: string; abteilung: string; kompetenzen: string[] };

const short = (name: string) =>
  name
    .replace(/^Fachabteilung /, "Fachab.: ")
    .replace(/Betriebsversicherungen$/, "Betriebsversicher.")
    .replace(/Betriebliche Vorsorge$/, "Betriebliche Vors.")
    .replace(/KFZ-Versicherungen$/, "KFZ-Versicher.")
    .replace(/Personenversicherungen$/, "Personenversicher.");

function entryOf(person: OrgPerson, group: OrgGroup): Entry {
  const m = member(person.name);
  const role = person.extern ? person.info ?? "Extern" : m?.role ?? "";
  const abteilung = m?.abteilung ?? group.name;
  return { person, group, role, abteilung, kompetenzen: kompetenzenOf(person.name, abteilung, role, person.extern) };
}

/** Führung first, then the Mitglieder; inside each in the Organigramm order. */
const ordered = (group: OrgGroup) => [...group.people.filter((p) => p.fns.length), ...group.people.filter((p) => !p.fns.length)];

const matches = (entry: Entry, q: string) =>
  !q ||
  [entry.person.name, entry.role, entry.abteilung, entry.group.name, ...entry.kompetenzen].some((text) => text.toLowerCase().includes(q));

const scrollTo = (id: string) => window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 40);

export function WissenOrganigramm() {
  const groups = useOrganigramm();
  const [query, setQuery] = useState("");
  // Every Abteilung starts open; only the ones closed by hand are kept.
  const [closed, setClosed] = useState<string[]>([]);
  const [sideOpen, setSideOpen] = useState(true);
  const [abtOpen, setAbtOpen] = useState(true);
  const [sideQuery, setSideQuery] = useState("");
  // Active side-nav entry ("h1", "abteilungen" or a group id): the section you are at while scrolling (scroll spy), or the
  // one clicked last. After a click the spy waits until the smooth scroll has landed.
  const [active, setActiveState] = useState("h1");
  const spyLock = useRef(0);
  const setActive = (id: string) => {
    spyLock.current = Date.now() + 900;
    setActiveState(id);
  };
  const inputRef = useRef<HTMLInputElement>(null);
  const q = query.trim().toLowerCase();

  const h1 = groups.filter((g) => g.level === 1);
  // Abteilungen added right under a Unternehmensbereich (HRM Settings) sit in that section, not under "Abteilungen".
  const h2 = groups.filter((g) => g.level === 2 && !directBereichOf(g));
  const ownOf = (h1Id: string) => groups.filter((g) => g.level === 2 && directBereichOf(g) === h1Id);
  const kVersion = useKompetenzenVersion();
  const entries = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const g of groups.filter((x) => x.level !== 3)) map.set(g.id, ordered(g).map((p) => entryOf(p, g)));
    return map;
  }, [groups, kVersion]); // eslint-disable-line react-hooks/exhaustive-deps

  /** With a query: the people of a group that match (all of them when the group name matches). */
  const shown = (g: OrgGroup) => {
    const list = entries.get(g.id) ?? [];
    if (!q || g.name.toLowerCase().includes(q)) return list;
    return list.filter((e) => matches(e, q));
  };
  const hits = q ? [...h1, ...h2].reduce((n, g) => n + shown(g).length, 0) : 0;

  const isOpenGroup = (id: string) => !closed.includes(id);
  const openGroup = (id: string) => {
    setClosed((list) => list.filter((x) => x !== id));
    scrollTo(`wo-${id}`);
  };
  const toggle = (id: string) => setClosed((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  const pick = (text: string) => {
    setQuery(text);
    inputRef.current?.focus();
  };

  // Scroll spy: the last section (Geschäftsführung or an Abteilung) whose top has passed the upper third of the screen.
  useEffect(() => {
    let frame = 0;
    const spy = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (Date.now() < spyLock.current) return;
        const line = window.innerHeight / 3;
        const ids = ["h1", ...h2.map((g) => g.id)];
        // The passed section nearest to the line (page order, not list order: Aussendienst comes last on the page).
        let current = "h1"; // above everything (hero): Geschäftsführung
        let best = -Infinity;
        for (const id of ids) {
          const top = document.getElementById(`wo-${id}`)?.getBoundingClientRect().top;
          if (top !== undefined && top <= line && top > best) (best = top), (current = id);
        }
        setActiveState(current);
      });
    };
    document.addEventListener("scroll", spy, true);
    window.addEventListener("resize", spy);
    spy();
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", spy, true);
      window.removeEventListener("resize", spy);
    };
  }, [h2.map((g) => g.id).join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  // Kompetenz chips under the search: the three defaults, "Alle anzeigen" opens every Kompetenz someone holds (A–Z).
  // "closing": the extra chips fade out first, then leave; the chip box animates its height (`chipsH`).
  const [chipsMode, setChipsMode] = useState<"closed" | "open" | "closing">("closed");
  const allChips = chipsMode === "open";
  const chipsInner = useRef<HTMLDivElement>(null);
  const [chipsH, setChipsH] = useState<number>();
  useLayoutEffect(() => {
    const el = chipsInner.current;
    if (!el) return;
    const measure = () => setChipsH(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (chipsMode !== "closing") return;
    const id = window.setTimeout(() => setChipsMode("closed"), 260);
    return () => window.clearTimeout(id);
  }, [chipsMode]);
  const toggleChips = () => setChipsMode(chipsMode === "open" ? "closing" : "open");
  const allKompetenzen = useMemo(() => {
    const set = new Set<string>();
    for (const list of entries.values()) for (const e of list) e.kompetenzen.forEach((k) => set.add(k));
    return [...set].sort((x, y) => x.localeCompare(y, "de"));
  }, [entries]);
  const picked = allKompetenzen.find((k) => k.toLowerCase() === q);
  const extraChips = chipsMode !== "closed" ? allKompetenzen.filter((k) => !KOMPETENZ_CHIPS.includes(k)) : picked && !KOMPETENZ_CHIPS.includes(picked) ? [picked] : [];
  const chipList = [...KOMPETENZ_CHIPS, ...extraChips];

  const sq = sideQuery.trim().toLowerCase();
  const sideGroups = (d: string | null) => h2.filter((g) => dienstOf(g) === d && (!sq || g.name.toLowerCase().includes(sq)));

  const groupRow = (g: OrgGroup) => {
    const isOpen = Boolean(q) || isOpenGroup(g.id);
    const people = shown(g);
    return (
      <div className={`wo-group${isOpen ? " open" : ""}${isUnterabteilung(g) ? " unter" : ""}`} id={`wo-${g.id}`} key={g.id}>
        <button type="button" className="wo-group-head" aria-expanded={isOpen} onClick={() => toggle(g.id)} disabled={Boolean(q)}>
          <span className="wo-group-name" title={g.name}>
            {isUnterabteilung(g) ? <small className="wo-group-sub">Unterabteilung</small> : null}
            {short(g.name)}
          </span>
          <img className="wo-group-chev" src={a.woChevronDisc} alt="" width={35} height={35} />
        </button>
        {isOpen ? <GroupCards list={people} query={q} onKompetenz={pick} /> : null}
      </div>
    );
  };
  return (
    <div className="wo-page">
      <section className="wo-hero">
        <form
          className="wo-search"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            inputRef.current?.blur();
            scrollTo("wo-content");
          }}
        >
          <img src={a.woSearch} alt="" width={23} height={24} />
          <input ref={inputRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Suche nach Namen oder Kompetenzen..." aria-label="Organigramm durchsuchen" />
          {query ? (
            <button type="button" className="wo-search-clear" aria-label="Suche leeren" onClick={() => setQuery("")}>
              <Icon src={a.iconCloseDark} size={16} />
            </button>
          ) : null}
          <button type="submit" className="btn-primary wo-search-btn">
            Suchen
          </button>
        </form>
        <div className="wo-chips-box" style={chipsH ? { height: chipsH } : undefined}>
        <div className={`wo-chips${chipsMode === "closing" ? " closing" : ""}`} ref={chipsInner}>
          <button type="button" className={!q ? "wo-chip on" : "wo-chip"} onClick={() => setQuery("")}>
            <img src={a.woAlle} alt="" width={14} height={14} />
            Alle
          </button>
          {chipList.map((k, i) => (
            <button
              type="button"
              key={k}
              className={`${q === k.toLowerCase() ? "wo-chip on" : "wo-chip"}${chipsMode !== "closed" && i >= KOMPETENZ_CHIPS.length ? " extra" : ""}`}
              style={{ "--i": Math.max(0, i - KOMPETENZ_CHIPS.length) } as React.CSSProperties} aria-pressed={q === k.toLowerCase()} onClick={() => (q === k.toLowerCase() ? setQuery("") : pick(k))}>
              {k}
            </button>
          ))}
          {allKompetenzen.length > KOMPETENZ_CHIPS.length ? (
            <button type="button" className="wo-chip more" aria-expanded={allChips} onClick={toggleChips}>
              {allChips ? "Weniger anzeigen" : `Alle anzeigen (${allKompetenzen.length})`}
            </button>
          ) : null}
        </div>
        </div>
      </section>

      <div className="wo-panel">
        <aside className="wo-side">
          <button type="button" className="wo-side-title" aria-expanded={sideOpen} onClick={() => setSideOpen(!sideOpen)}>
            Organigramm Übersicht
            <Icon src={a.chevronDark} size={16} className={sideOpen ? undefined : "wo-caret-closed"} />
          </button>
          {sideOpen ? (
            <nav className="wo-side-box" aria-label="Organigramm Übersicht">
              <label className="wo-side-search">
                <Icon src={a.searchDark} size={18} />
                <input value={sideQuery} onChange={(event) => setSideQuery(event.target.value)} placeholder="Suchen..." aria-label="Abteilung suchen" />
              </label>
              <span className="wo-side-line" aria-hidden />
              <button type="button" className={active === "h1" ? "wo-side-item on" : "wo-side-item"} onClick={() => (setActive("h1"), scrollTo("wo-h1"))}>
                <span>
                  <Icon src={a.ogGroupOfCompanies} size={18} />
                  {h1[0]?.name ?? "Geschäftsführung"}
                </span>
              </button>
              <button type="button" className={active === "abteilungen" ? "wo-side-item on" : "wo-side-item"} aria-expanded={abtOpen} onClick={() => (setActive("abteilungen"), setAbtOpen(!abtOpen))}>
                <span>
                  <Icon src={a.ogAbteilungen} size={18} />
                  Abteilungen
                </span>
                <Icon src={a.chevronDark} size={18} className={abtOpen ? undefined : "wo-caret-closed"} />
              </button>
              {abtOpen ? (
                <div className="wo-side-tree">
                  {[...DIENSTE, null].map((d) => {
                    const list = sideGroups(d);
                    return list.length ? (
                      <div className="wo-side-dienst" key={d ?? "ohne"}>
                        <span className={d ? "wo-side-label" : "wo-side-label ohne"}>{dienstLabel(d)}</span>
                        {list.map((g) => (
                          <button type="button" key={g.id} className={`wo-side-sub${active === g.id ? " on" : ""}${isUnterabteilung(g) ? " unter" : ""}`} title={g.name} onClick={() => (setActive(g.id), openGroup(g.id))}>
                            <span>{short(g.name)}</span>
                          </button>
                        ))}
                      </div>
                    ) : null;
                  })}
                  {sq && ![...DIENSTE, null].some((d) => sideGroups(d).length) ? <p className="wo-side-empty">Keine Abteilung gefunden.</p> : null}
                </div>
              ) : null}
            </nav>
          ) : null}
        </aside>

        <main className="wo-content" id="wo-content">
          {q ? (
            <p className="wo-hits" role="status">
              <button type="button" className="mb-ant-bubble" title="Suche entfernen" onClick={() => setQuery("")}>
                {hits ? `${hits} Treffer für „${query.trim()}“` : `Keine Treffer für „${query.trim()}“`}
                <Icon src={a.iconCloseDark} size={14} />
              </button>
            </p>
          ) : null}

          {h1.map((g) => {
            const list = shown(g);
            return list.length || !q ? (
              <section className="wo-section" id="wo-h1" key={g.id}>
                <h2 className="wo-title">
                  <img src={a.ogGroupOfCompanies} alt="" width={48} height={48} />
                  {g.name}
                </h2>
                <GroupCards list={list} query={q} onKompetenz={pick} />
                {ownOf(g.id).filter((x) => !q || shown(x).length).length ? (
                  <div className="wo-bereich-groups">{ownOf(g.id).filter((x) => !q || shown(x).length).map(groupRow)}</div>
                ) : null}
              </section>
            ) : null;
          })}

          <section className="wo-section" id="wo-h2">
            <h2 className="wo-title">
              <img src={a.ogAbteilungen} alt="" width={48} height={48} />
              Abteilungen
            </h2>
            {[...DIENSTE, null].map((d) => {
              const list = h2.filter((g) => dienstOf(g) === d && (!q || shown(g).length));
              return list.length ? (
                <div className="wo-dienst" key={d ?? "ohne"}>
                  <div className="wo-dienst-head">
                    <span className="wo-dienst-line" aria-hidden />
                    <span className={d ? "wo-dienst-chip" : "wo-dienst-chip ohne"}>{dienstLabel(d)}</span>
                    <span className="wo-dienst-line" aria-hidden />
                  </div>
                  {list.map(groupRow)}
                </div>
              ) : null;
            })}
          </section>
        </main>
      </div>
    </div>
  );
}

/**
 * Mitarbeiter tab → Profil → Organigramm: the Wissen Organigramm design, but only the Unternehmensbereiche / Abteilungen
 * the person is in (Mitglied or a Führung function), each as an open row with its cards; the person's own card is marked.
 */
export function OrganigrammOf({ person }: { person: string }) {
  const groups = useOrganigramm();
  useKompetenzenVersion();
  const mine = groups.filter((g) => g.level !== 3 && g.people.some((p) => p.name === person));
  const [closed, setClosed] = useState<string[]>([]);
  if (!mine.length) return <p className="wo-of-empty">{person} ist noch keiner Abteilung zugeordnet.</p>;
  return (
    <div className="wo-of">
      {mine.map((g) => {
        const isOpen = !closed.includes(g.id);
        return (
          <div className={`wo-group${isOpen ? " open" : ""}`} key={g.id}>
            <button type="button" className="wo-group-head" aria-expanded={isOpen} onClick={() => setClosed((list) => (isOpen ? [...list, g.id] : list.filter((id) => id !== g.id)))}>
              <span className="wo-group-name" title={g.name}>
                {short(g.name)}
              </span>
              <img className="wo-group-chev" src={a.woChevronDisc} alt="" width={35} height={35} />
            </button>
            {isOpen ? <GroupCards list={ordered(g).map((x) => entryOf(x, g))} query="" onKompetenz={() => undefined} focus={person} /> : null}
          </div>
        );
      })}
    </div>
  );
}

/**
 * One group's cards in one grid: the Führung of this group first (Vorgesetzter, Leiter, Leiter Stv., Mitglied or not –
 * e.g. Philip Winter as Vorgesetzter of most Abteilungen), then the Mitglieder. No Führung / Mitglieder headings here.
 */
function GroupCards({ list, query, onKompetenz, focus }: { list: Entry[]; query: string; onKompetenz: (k: string) => void; focus?: string }) {
  const rank = (e: Entry) => (e.person.fns.length ? Math.min(...e.person.fns.map((fn) => FNS.indexOf(fn))) : FNS.length);
  const sorted = list.map((e, i) => [e, i] as const).sort((x, y) => rank(x[0]) - rank(y[0]) || x[1] - y[1]).map(([e]) => e);
  return (
    <div className="wo-grid">
      {sorted.map((e, i) => (
        <PersonTile key={e.person.name} entry={e} index={i} query={query} onKompetenz={onKompetenz} focus={focus === e.person.name} />
      ))}
    </div>
  );
}

/** Hover tilt: the card leans towards the pointer (max. TILT degrees), set as CSS variables without a re-render. */
const TILT = 6;
function tiltTo(event: React.MouseEvent<HTMLElement>) {
  const el = event.currentTarget;
  const r = el.getBoundingClientRect();
  const x = (event.clientX - r.left) / r.width - 0.5;
  const y = (event.clientY - r.top) / r.height - 0.5;
  el.style.setProperty("--ry", `${(x * 2 * TILT).toFixed(2)}deg`);
  el.style.setProperty("--rx", `${(-y * 2 * TILT).toFixed(2)}deg`);
}
function tiltReset(event: React.MouseEvent<HTMLElement>) {
  event.currentTarget.style.removeProperty("--rx");
  event.currentTarget.style.removeProperty("--ry");
}

/** Two chip rows (24px + 7px gap + 24px): a third row would leave the card. */
const CHIP_ROWS_MAX = 56;

/** Outline of the whole Wissen card (274 × 412, notch top right) for the running hover stroke. */
const WO_CARD_PATH =
  "M0.5 12C0.5 5.65 5.65 0.5 12 0.5H224.042C226.918 0.5 229.698 1.533 231.877 3.411L239.623 10.089C241.802 11.967 244.582 13 247.458 13H262C268.351 13 273.5 18.149 273.5 24.5V396C273.5 404.56 266.56 411.5 258 411.5H16C7.44 411.5 0.5 404.56 0.5 396V12Z";


/**
 * Person card overlay (Wino - Concepts 21910:1424435), opened by a card click: blurred photo background, seit, photo in
 * the rings top left, contact rail Chat / Mail / Telefon on the right edge, name in Syncopate, job pill, bio, then one
 * panel with Rolle (group + Mitglied / Funktionen) and Kompetenzen.
 */
/** The person card overlay for anyone by name (e.g. the chat header): their Mitglied group, else any group they sit in. */
export function PersonPopFor({ name, onClose }: { name: string; onClose: () => void }) {
  const groups = useOrganigramm();
  const all = groups.flatMap((g) => g.people.map((p) => ({ g, p }))).filter((x) => x.p.name === name);
  const hit = all.find((x) => x.p.member) ?? all[0];
  const group: OrgGroup = hit?.g ?? ({ id: "", name: member(name)?.abteilung ?? "", people: [] } as unknown as OrgGroup);
  const person: OrgPerson = hit?.p ?? ({ name, member: true, fns: [] } as unknown as OrgPerson);
  const entry = entryOf(person, group);
  const m = member(name);
  const eintritt = m && !person.extern ? beschaeftigungOf(m, anstellungOf(m)).eintritt : "";
  const z = m && group.id ? zuordnungenOf(name, eintritt).find((x) => x.gruppe === group.id && zStatus(x) === "aktiv") : undefined;
  const roles = [...(person.member ? ["Mitglied"] : []), ...person.fns.map((fn) => fnLabel(fn, isFemale(entry.role)))];
  return <PersonPop entry={entry} seit={z?.von || eintritt} roles={roles} photo={photoOf(name)} onClose={onClose} />;
}

function PersonPop({ entry, seit, roles, photo, onClose }: { entry: Entry; seit: string; roles: string[]; photo: string; onClose: () => void }) {
  const { setHomeNav, openMitarbeiter } = useWorkflow();
  const { person, group, role, abteilung, kompetenzen } = entry;
  const m = person.extern ? undefined : member(person.name);
  const female = isFemale(role);
  const jahr = seit.slice(-4);
  const contact = m ? contactOf(m) : null;
  useEffect(() => {
    const esc = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  const bio = bioOf(person.name, defaultBio(person.name, role, abteilung, jahr, female, person.extern));
  const chat = () => {
    onClose();
    openChatWith(person.name);
    setHomeNav({ area: "Kommunikation", page: "Chat" });
  };
  return createPortal(
    <div className="wo-pop" role="dialog" aria-label={person.name}>
      <button type="button" className="wo-pop-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="wo-pop-card">
        <span className="wo-pop-bg" aria-hidden>
          {photo ? <img src={photo} alt="" /> : null}
        </span>
        <button type="button" className="wo-pop-close" aria-label="Schließen" onClick={onClose}>
          <img src={a.ogModalClose} alt="" />
        </button>
        {seit ? <small className="wo-pop-since">seit {seit}</small> : null}
        <span className="wo-pop-photo">
          <img className="wo-pop-rings" src={a.woPopRings} alt="" />
          <span className={photo ? "wo-pop-img" : "wo-pop-img blank"}>
            <img src={photo || a.clientBlank} alt="" />
          </span>
        </span>
        {contact ? (
          // Contact rail on the right edge (Wino - Concepts 21910:1424393).
          <span className="wo-pop-rail">
            {person.name !== ME ? (
              <button type="button" title={`Chat mit ${person.name}`} onClick={chat}>
                <img src={a.woPopChat} alt="" width={24} height={24} />
                Chat
              </button>
            ) : null}
            <a href={`mailto:${contact.mail}`} title={contact.mail}>
              <img src={a.woPopMail} alt="" width={19} height={19} />
              Mail
            </a>
{person.name !== ME ? (
              <button type="button" title={`${person.name} anrufen (${contact.phone})`} onClick={() => startCall({ name: person.name, phone: contact.phone, photo, slug: slugOf(person.name) })}>
              <img src={a.woPopMobile} alt="" width={13} height={19} />
              Telefon
            </button>
            ) : null}
          </span>
        ) : null}
        <h2 className="wo-pop-name">
          {person.name}
          {m ? (
            <button
              type="button"
              className="wo-pop-open"
              aria-label={`${person.name} in neuem Tab öffnen`}
              title="In neuem Tab öffnen"
              onClick={() => {
                onClose();
                openMitarbeiter(slugOf(person.name));
              }}
            >
              <Icon src={a.openTab} size={16} />
            </button>
          ) : null}
        </h2>
        {role ? <span className="wo-pop-role">{role}</span> : null}
        <StaggerBio text={bio} />
        <KompPanel rolle={[group.name, ...roles]} kompetenzen={kompetenzen} />
      </div>
    </div>,
    document.body,
  );
}

/**
 * Bio of the person card overlay: the letters stagger in one by one. Letters in their own spans lose the browser's
 * hyphenation, so a hidden plain copy (same width, `hyphens: auto`) is measured first and every place where it breaks a
 * word gets a soft hyphen in the letter version: the lines come out exactly as in the plain text.
 */
function StaggerBio({ text }: { text: string }) {
  const measure = useRef<HTMLParagraphElement>(null);
  const [breaks, setBreaks] = useState<number[]>([]);
  useLayoutEffect(() => {
    const node = measure.current?.firstChild;
    if (!node) return;
    const range = document.createRange();
    const found: number[] = [];
    let lastTop = -Infinity;
    for (let i = 0; i < text.length; i++) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      // last box: at a hyphenation point the first box of the next letter is the hyphen glyph on the line above
      const rects = range.getClientRects();
      const top = rects[rects.length - 1]?.top;
      if (top === undefined) continue;
      if (top > lastTop + 2 && i > 0 && /\S/.test(text[i - 1]) && /\S/.test(text[i]) && text[i - 1] !== "-") found.push(i);
      lastTop = Math.max(lastTop, top);
    }
    setBreaks(found);
  }, [text]);
  return (
    <>
      <p className="wo-pop-bio wo-pop-bio-measure" lang="de" aria-hidden ref={measure}>
        {text}
      </p>
      <p className="wo-pop-bio" lang="de" aria-label={text}>
        {[...text].map((ch, i) => (
          <span key={i} className="wo-ch" aria-hidden style={{ "--d": i } as React.CSSProperties}>
            {breaks.includes(i + 1) ? `${ch}\u00AD` : ch}
          </span>
        ))}
      </p>
    </>
  );
}

/**
 * Rolle + Kompetenzen panel of the person card overlay (Wino - Concepts 21910:1424294): notched shape filled like the lower
 * half of the Organigramm cards (#ebf1f5 with a glass top edge), with a white
 * stroke fading in and out, drawn for the panel's real height so a second chip row keeps the notch intact.
 */
function KompPanel({ rolle, kompetenzen }: { rolle: string[]; kompetenzen: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(82);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setH(Math.max(40, Math.round(el.offsetHeight)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const path = `M0.5 12.5C0.5 5.873 5.873 0.5 12.5 0.5H445.129C447.017 0.5 448.877 0.945 450.56 1.799L462.19 7.701C463.873 8.555 465.733 9 467.621 9H475.5C482.127 9 487.5 14.373 487.5 21V${h - 11.5}C487.5 ${h - 4.873} 482.127 ${h + 0.5} 475.5 ${h + 0.5}H12.5C5.873 ${h + 0.5} 0.5 ${h - 4.873} 0.5 ${h - 11.5}V12.5Z`;
  return (
    <div className="wo-pop-komp-panel" ref={ref}>
      <svg className="wo-pop-komp-shape" width={488} height={h + 1} viewBox={`0 0 488 ${h + 1}`} aria-hidden>
        <defs>
          {/* Fill = the lower half of the Organigramm cards: light glass at the top edge into #ebf1f5. */}
          <linearGradient id="wo-pop-komp-fill" x1="0" y1="0" x2="0" y2="40" gradientUnits="userSpaceOnUse">
            <stop stopColor="#f6f9fa" stopOpacity=".85" />
            <stop offset="1" stopColor="#ebf1f5" />
          </linearGradient>
          <linearGradient id="wo-pop-komp-stroke" x1="0" y1="0" x2="487" y2="0" gradientUnits="userSpaceOnUse">
            <stop stopColor="#fff" stopOpacity="0" />
            <stop offset=".25" stopColor="#fff" />
            <stop offset=".5" stopColor="#fff" stopOpacity="0" />
            <stop offset=".75" stopColor="#fff" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={path} fill="url(#wo-pop-komp-fill)" stroke="url(#wo-pop-komp-stroke)" strokeWidth={1.5} />
      </svg>
      <span className="wo-pop-sub">Rolle</span>
      <span className="wo-pop-komp rolle">
        {rolle.map((r, i) => (
          <span key={r} style={{ "--i": i } as React.CSSProperties}>
            {r}
          </span>
        ))}
      </span>
      <span className="wo-pop-sub">Kompetenzen</span>
      <span className="wo-pop-komp">
        {kompetenzen.map((k, i) => (
          <span key={k} style={{ "--i": rolle.length + i } as React.CSSProperties}>
            {k}
          </span>
        ))}
      </span>
    </div>
  );
}

/** Rings decoration positions on the photo (Figma: each card has them somewhere else). */
const RINGS: [number, number][] = [
  [-103, 51],
  [181, 141],
  [173, -23],
  [-62, -82],
];

/**
 * Person card (Figma 21897:180510): notched photo card with the rings and a soft glow, name in Syncopate, job pill,
 * tabs Rolle | Kompetenzen with chips (two rows max, then "+N weitere"). The card opens `PersonPop`.
 */
function PersonTile({ entry, index, query, onKompetenz, focus }: { entry: Entry; index: number; query: string; onKompetenz: (k: string) => void; focus?: boolean }) {
  const { person, group, role, kompetenzen } = entry;
  // A Kompetenz search opens the cards on Kompetenzen.
  const kMatch = Boolean(query) && kompetenzen.some((k) => k.toLowerCase().includes(query));
  const [tab, setTab] = useState<"rolle" | "kompetenzen" | null>(null);
  const current = tab ?? (kMatch ? "kompetenzen" : "rolle");
  const [modal, setModal] = useState(false);
  const m = member(person.name);
  const photo = photoOf(person.name);
  const female = isFemale(role);
  const eintritt = m && !person.extern ? beschaeftigungOf(m, anstellungOf(m)).eintritt : "";
  const z = m ? zuordnungenOf(person.name, eintritt).find((x) => x.gruppe === group.id && zStatus(x) === "aktiv") : undefined;
  const seit = z?.von || eintritt;
  const [rx, ry] = RINGS[index % RINGS.length];
  const roles = [...(person.member ? ["Mitglied"] : []), ...person.fns.map((fn) => fnLabel(fn, female))];
  const ordered = query ? [...kompetenzen.filter((k) => k.toLowerCase().includes(query)), ...kompetenzen.filter((k) => !k.toLowerCase().includes(query))] : kompetenzen;
  // As many Kompetenzen as fit in two chip rows; the rest go behind "+N weitere" (opens the person card overlay).
  const chipsRef = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState(ordered.length);
  const orderKey = ordered.join("|");
  useLayoutEffect(() => setFit(ordered.length), [orderKey, current]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const el = chipsRef.current;
    if (el && current === "kompetenzen" && fit > 1 && el.scrollHeight > CHIP_ROWS_MAX) setFit(fit - 1);
  });
  const visible = ordered.slice(0, fit);
  const more = ordered.length - visible.length;
  const stop = (event: React.SyntheticEvent) => event.stopPropagation();

  return (
    <>
      {modal ? <PersonPop entry={entry} seit={seit} roles={roles} photo={photo} onClose={() => setModal(false)} /> : null}
      <div
        className={focus ? "wo-card focus" : "wo-card"}
        role="button"
        tabIndex={0}
        aria-label={`${person.name} ansehen`}
        onClick={() => setModal(true)}
        onKeyDown={(event) => (event.key === "Enter" || event.key === " ") && (event.preventDefault(), setModal(true))}
        onMouseMove={tiltTo}
        onMouseLeave={tiltReset}
      >
        <span className="wo-card-top" style={{ maskImage: `url("${a.woCardMask}")`, WebkitMaskImage: `url("${a.woCardMask}")` }}>
          <img className="wo-card-bg" src={a.woCardMask} alt="" />
          {photo ? <img className="wo-card-photo" src={photo} alt="" /> : <img className="wo-card-photo blank" src={a.clientBlank} alt="" />}
          <img className="wo-card-rings" src={a.woCardRings} alt="" style={{ left: rx, top: ry }} />
          <span className="wo-card-blur" aria-hidden />
          <span className="wo-card-glass" aria-hidden />
        </span>
        {seit ? <small className="wo-card-since">seit {seit}</small> : null}
        <span className="wo-card-foot" aria-hidden />
        <CardStroke path={WO_CARD_PATH} width={274} height={412} gradientId="wo-card-run" />
        {/* The person's own card (Profil → Organigramm): the Wino blue stroke (#2B7396, as on selected cards) around it, the running stroke on top. */}
        {focus ? (
          <svg className="wo-card-focus" viewBox="0 0 274 412" preserveAspectRatio="none" aria-hidden>
            <path d={WO_CARD_PATH} fill="none" stroke="#2B7396" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
        ) : null}
        <span className="wo-card-copy">
          <strong className="wo-card-name">{person.name}</strong>
          {role ? <span className="wo-card-role">{role}</span> : null}
          <span className="wo-card-tabs" role="tablist" onClick={stop} onKeyDown={stop}>
            {(
              [
                ["rolle", "Rolle"],
                ["kompetenzen", "Kompetenzen"],
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={current === id} className={current === id ? "on" : undefined} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </span>
          <span className="wo-card-chips" ref={chipsRef}>
            {current === "rolle"
              ? roles.map((r) => (
                  <span key={r} className="wo-tag">
                    {r}
                  </span>
                ))
              : visible.map((k) => (
                  <button
                    type="button"
                    key={k}
                    className={query && k.toLowerCase().includes(query) ? "wo-tag hit" : "wo-tag"}
                    title={`Nach „${k}“ suchen`}
                    onClick={(event) => {
                      stop(event);
                      onKompetenz(k);
                    }}
                  >
                    {k}
                  </button>
                ))}
            {current === "kompetenzen" && more > 0 ? (
              <button
                type="button"
                className="wo-tag"
                title={ordered.slice(fit).join(", ")}
                onClick={(event) => {
                  stop(event);
                  setModal(true);
                }}
              >
                +{more} weitere
              </button>
            ) : null}
          </span>
        </span>
      </div>
    </>
  );
}
