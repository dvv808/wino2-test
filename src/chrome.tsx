import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { mePhoto } from "./photos";
import { ManagementAreaIcon } from "./manager/BestandChrome";
import * as a from "./assets/index";
import { getPartner, partnerKind, partnerKindText } from "./person/partners";
import { partyName } from "./person/konzernLinks";
import { liveFileIdentity } from "./person/stammdaten";
import { standDate } from "./person/versions";
import { discardPruefung, draftFor, usePruefungen } from "./person/pruefung";
import type { FileContact } from "./person/partners";
import { Icon } from "./ui";
import { MANAGEMENT_VIEWS, useWorkflow, type WorkflowPane } from "./workflow";
import { abteilungBySlug, memberBySlug, nameParts, slugOf } from "./manager/hrmTeam";

export const APPS = ["Person", "Verträge", "Schäden", "Angebote"];

/**
 * Tab name (Figma 22880:444969). Every tab is 220 × 56 px, so the × always sits in the same place.
 * People (partners and Mitarbeiter): Vorname on top, Nachname below once the name no longer fits one line; names
 * are never broken inside. Companies and insurers: wrap only between words. Whatever is still too long fades out
 * under a gradient (no "…").
 */
export function TabLabel({ name, company, first, last, sub }: { name: string; company?: boolean; first?: string; last?: string; sub?: string }) {
  if (company) return <span className="tab-label wrap">{name}</span>;
  // Partnertyp under the name (first try on Ash Atkinson's tab): name on one line, type below.
  if (sub)
    return (
      <span className="tab-label two">
        <span>{name}</span>
        <span className="tab-label-sub"><span className="chip einfach">{sub}</span></span>
      </span>
    );
  const words = name.trim().split(/\s+/);
  const top = first ?? words[0];
  const bottom = last ?? words.slice(1).join(" ");
  if (name.length <= 14 || !bottom) return <span className="tab-label">{name}</span>;
  return (
    <span className="tab-label two">
      <span>{top}</span>
      <span>{bottom}</span>
    </span>
  );
}

/**
 * A parked tab opens wherever it is clicked, not only on its name: a click on the tab that misses its buttons
 * runs the tab's own open button. The × keeps closing.
 */
export function useParkedTabClicks() {
  useEffect(() => {
    function onClick(event: MouseEvent) {
      const target = event.target as HTMLElement;
      const tab = target.closest(".main-nav .person-tab.inactive");
      if (!tab || target.closest("button, [role='button']")) return;
      tab.querySelector<HTMLButtonElement>(".person-tab-open")?.click();
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
}

/** Open partner files in the main nav. The current file is the dark tab; others stay parked beside it. */
export function FileTabs() {
  const {
    view,
    openFileIds,
    filePartnerId,
    personName,
    activateFile,
    closeFile,
    openPerson,
    finanzenProfileOpen,
    closeFinanzenProfile,
    managementOpen,
    openManagement,
    closeManagement,
    konzernHubId,
    activateKonzernHub,
    closeKonzernHub,
    freigabeId,
    freigabeName,
    openFreigabe,
    dropFreigabe,
  } = useWorkflow();

  return (
    <>
      {openFileIds.map((id) => {
        // On Home, Management or Mein Bereich every partner tab is parked; only a partner view has an active one.
        const active =
          id === filePartnerId && view !== "konzernHub" && view !== "home" && view !== "meinBereich" && view !== "admin" && view !== "mitarbeiter" && view !== "abteilung" && !MANAGEMENT_VIEWS.includes(view);
        const name = active ? personName : getPartner(id).name;
        const isCompany = getPartner(id).fileKind === "company";
        const tabIcon = isCompany ? a.company : a.person;
        const label = <TabLabel name={name} company={isCompany} sub={id === "ash" ? partnerKindText(partnerKind(getPartner(id))) : undefined} />;
        if (active) {
          const closeActive = () => {
            if (openFileIds.length === 1 && finanzenProfileOpen) closeFinanzenProfile();
            else closeFile(id);
          };
          const closeControl =
            view === "stammdaten" || view === "workflow" ? (
              <span
                className="close-icon"
                role="button"
                aria-label={`${name} schließen`}
                onClick={(event) => {
                  event.stopPropagation();
                  closeActive();
                }}
              >
                <img src={a.iconClose} alt="" width={18} height={18} />
              </span>
            ) : (
              <button type="button" className="close-icon" aria-label={`${name} schließen`} onClick={closeActive}>
                <img src={a.iconClose} alt="" width={18} height={18} />
              </button>
            );
          const body =
            view === "stammdaten" || view === "workflow" ? (
              <button type="button" className="person-tab-body" onClick={openPerson}>
                <Icon src={tabIcon} size={24} />
                {label}
                {closeControl}
              </button>
            ) : (
              <span className="person-tab-body">
                <Icon src={tabIcon} size={24} />
                {label}
                {closeControl}
              </span>
            );
          return (
            <div className="person-tab" key={id}>
              <img className="tab-ear left" src={a.tabLeft} alt="" width={10} height={11} />
              {body}
              <img className="tab-ear flip" src={a.tabRight} alt="" width={10} height={11} />
            </div>
          );
        }
        return (
          <div className="person-tab inactive" key={id}>
            <img className="tab-ear left" src={a.tabLeft} alt="" width={10} height={11} />
            <span className="person-tab-body">
              <Icon src={tabIcon} size={24} />
              <button type="button" className="person-tab-open" onClick={() => activateFile(id)}>
                {label}
              </button>
              <button type="button" className="close-icon" aria-label={`${name} schließen`} onClick={() => closeFile(id)}>
                <img src={a.iconClose} alt="" width={18} height={18} />
              </button>
            </span>
            <img className="tab-ear flip" src={a.tabRight} alt="" width={10} height={11} />
          </div>
        );
      })}
      {konzernHubId ? (
        view === "konzernHub" ? (
          <div className="person-tab" key={`hub-${konzernHubId}`}>
            <img className="tab-ear left" src={a.tabLeft} alt="" width={10} height={11} />
            <span className="person-tab-body">
              <Icon src={a.ksGroupCompanies} size={24} />
              <TabLabel name={`Konzern ${partyName(konzernHubId)}`} company />
              <button type="button" className="close-icon" aria-label="Konzern schließen" onClick={closeKonzernHub}>
                <img src={a.iconClose} alt="" width={18} height={18} />
              </button>
            </span>
            <img className="tab-ear flip" src={a.tabRight} alt="" width={10} height={11} />
          </div>
        ) : (
          <div className="person-tab inactive" key={`hub-${konzernHubId}`}>
            <img className="tab-ear left" src={a.tabLeft} alt="" width={10} height={11} />
            <span className="person-tab-body">
              <Icon src={a.ksGroupCompanies} size={24} />
              <button type="button" className="person-tab-open" onClick={activateKonzernHub}>
                <TabLabel name={`Konzern ${partyName(konzernHubId)}`} company />
              </button>
              <button type="button" className="close-icon" aria-label="Konzern schließen" onClick={closeKonzernHub}>
                <img src={a.iconClose} alt="" width={18} height={18} />
              </button>
            </span>
            <img className="tab-ear flip" src={a.tabRight} alt="" width={10} height={11} />
          </div>
        )
      ) : null}
      {managementOpen && !finanzenProfileOpen && !MANAGEMENT_VIEWS.includes(view) ? (
        <div className="person-tab inactive" key="management">
          <img className="tab-ear left" src={a.tabLeft} alt="" width={10} height={11} />
          <span className="person-tab-body mgmt-tab">
            <ManagementAreaIcon />
            <button type="button" className="mgmt-tab-copy person-tab-open" onClick={openManagement}>
              Management
              <br />
              Winter Vers.
            </button>
            <button type="button" className="close-icon" aria-label="Management schließen" onClick={closeManagement}>
              <img src={a.iconClose} alt="" width={18} height={18} />
            </button>
          </span>
          <img className="tab-ear flip" src={a.tabRight} alt="" width={10} height={11} />
        </div>
      ) : null}
      {/* A Freigabe left for another tab stays open in the background, after Management. */}
      {freigabeId && freigabeName && !MANAGEMENT_VIEWS.includes(view) ? (
        <div className="person-tab inactive" key="freigabe">
          <img className="tab-ear left" src={a.tabLeft} alt="" width={10} height={11} />
          <span className="person-tab-body">
            <Icon src={a.person} size={24} />
            <button type="button" className="person-tab-open" onClick={() => openFreigabe(freigabeId)}>
              <TabLabel name={freigabeName} />
            </button>
            <button type="button" className="close-icon" aria-label={`${freigabeName} schließen`} onClick={dropFreigabe}>
              <img src={a.iconClose} alt="" width={18} height={18} />
            </button>
          </span>
          <img className="tab-ear flip" src={a.tabRight} alt="" width={10} height={11} />
        </div>
      ) : null}
    </>
  );
}

/** The "Mein Bereich" tab while it is open but another tab is shown; clicking it switches over without closing anything. */
export function MeinBereichTab() {
  const { view, meinBereichOpen, openMeinBereich, closeMeinBereich } = useWorkflow();
  if (!meinBereichOpen || view === "meinBereich") return <AdminTab />;
  return (
    <>
    <div className="person-tab inactive">
      <img className="tab-ear left" src={a.tabLeft} alt="" width={10} height={11} />
      <span className="person-tab-body">
        <img className="mb-tab-avatar" src={mePhoto(a.avatar) || a.clientBlank} alt="" width={24} height={24} />
        <button type="button" className="person-tab-open" onClick={openMeinBereich}>
          Mein Bereich
        </button>
        <button type="button" className="close-icon" aria-label="Mein Bereich schließen" onClick={closeMeinBereich}>
          <img src={a.iconClose} alt="" width={18} height={18} />
        </button>
      </span>
      <img className="tab-ear flip" src={a.tabRight} alt="" width={10} height={11} />
    </div>
    <AdminTab />
    </>
  );
}

/** The "Admin" tab while it is open but another tab is shown, followed by the employee tabs. */
export function AdminTab() {
  const { view, adminOpen, openAdmin, closeAdmin } = useWorkflow();
  return (
    <>
      {!adminOpen || view === "admin" ? null : (
        <div className="person-tab inactive">
          <img className="tab-ear left" src={a.tabLeft} alt="" width={10} height={11} />
          <span className="person-tab-body">
            <Icon src={a.profileAdmin} size={24} />
            <button type="button" className="person-tab-open" onClick={openAdmin}>
              Admin
            </button>
            <button type="button" className="close-icon" aria-label="Admin schließen" onClick={closeAdmin}>
              <img src={a.iconClose} alt="" width={18} height={18} />
            </button>
          </span>
          <img className="tab-ear flip" src={a.tabRight} alt="" width={10} height={11} />
        </div>
      )}
      <MitarbeiterTabs />
      <AbteilungTabs />
      <TabOverflow />
    </>
  );
}

const TAB_WIDTH = 220;

/**
 * "+N" at the end of the tab row (Figma 22880:444969): tabs that no longer fit are tucked away (never the active
 * one) and listed in a small menu under the counter; picking one opens that tab. Works on whatever tabs the
 * current view renders, so it is measured from the DOM.
 */
export function TabOverflow() {
  const ref = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState<{ index: number; label: string }[]>([]);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const self = ref.current;
    const row = self?.parentElement;
    const nav = row?.closest<HTMLElement>(".main-nav");
    if (!self || !row || !nav) return;
    let timer = 0;
    const measure = () => {
      const tabs = [...row.children].filter((el): el is HTMLElement => el instanceof HTMLElement && el.classList.contains("person-tab"));
      // The row itself is sized by the nav (it never grows with its tabs), so its width is the room there is.
      const logo = row.querySelector<HTMLElement>(".logo-menu");
      const room = row.clientWidth - (logo?.offsetWidth ?? 0) - 16;
      const fit = Math.max(1, Math.floor(room / TAB_WIDTH));
      const next: { index: number; label: string }[] = [];
      const keep = new Set(tabs.map((_, i) => i));
      if (tabs.length > fit) {
        // Room for the counter too; the active tab always stays visible.
        const slots = Math.max(1, Math.floor((room - 56) / TAB_WIDTH));
        const active = tabs.findIndex((tab) => !tab.classList.contains("inactive"));
        keep.clear();
        tabs.slice(0, slots).forEach((_, i) => keep.add(i));
        if (active >= slots) {
          keep.delete(slots - 1);
          keep.add(active);
        }
      }
      tabs.forEach((tab, i) => {
        // toggle with force only touches the class when it changes, so the observer does not loop.
        tab.classList.toggle("tab-tucked", !keep.has(i));
        if (keep.has(i)) return;
        const source = tab.querySelector(".tab-label") ?? tab.querySelector(".mgmt-tab-copy, .dept-tab-copy, .person-tab-open") ?? tab;
        // Two-line names are two spans: join them with a space.
        const parts = source.classList.contains("two") ? [...source.children].map((el) => el.textContent ?? "") : [source.textContent ?? ""];
        const label = parts.join(" ").replace(/\s+/g, " ").trim();
        next.push({ index: i, label });
      });
      setHidden((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next));
    };
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(measure, 16);
    };
    measure();
    const resize = new ResizeObserver(schedule);
    resize.observe(nav);
    const mutations = new MutationObserver(schedule);
    mutations.observe(row, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    return () => {
      window.clearTimeout(timer);
      resize.disconnect();
      mutations.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => ref.current && !ref.current.contains(event.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const pick = (index: number) => {
    const row = ref.current?.parentElement;
    const tab = row ? [...row.children].filter((el) => el.classList.contains("person-tab"))[index] : undefined;
    tab?.querySelector<HTMLButtonElement>(".person-tab-open")?.click();
    setOpen(false);
  };

  return (
    <div className={hidden.length ? "tab-overflow" : "tab-overflow empty"} ref={ref}>
      {hidden.length ? (
        <>
          <button type="button" className="tab-overflow-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            +{hidden.length}
          </button>
          {open ? (
            <div className="tab-overflow-menu" role="menu">
              {hidden.map((entry) => (
                <button type="button" role="menuitem" key={entry.index} onClick={() => pick(entry.index)}>
                  {entry.label}
                </button>
              ))}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

/** Employee tabs (avatar and name): every open one, the shown one as the active tab. */
export function MitarbeiterTabs() {
  const { view, mitarbeiterTabs, mitarbeiterId, openMitarbeiter, closeMitarbeiter } = useWorkflow();
  return (
    <>
      {mitarbeiterTabs.map((id) => {
        const person = memberBySlug(id);
        if (!person) return null;
        const active = view === "mitarbeiter" && id === mitarbeiterId;
        const { vorname, nachname } = nameParts(person);
        const label = <TabLabel name={person.name} first={vorname} last={nachname} />;
        return (
          <div className={active ? "person-tab" : "person-tab inactive"} key={id}>
            <img className="tab-ear left" src={a.tabLeft} alt="" width={10} height={11} />
            <span className="person-tab-body">
              {/* With a Profilfoto: the photo (and the online dot for Mitarbeiter); without: the partner person icon. */}
              {person.photo ? (
                <span className="emp-avatar">
                  <img src={person.photo} alt="" />
                  {!person.typ || person.typ === "Mitarbeiter" ? <img className="emp-dot" src={a.statusDot} alt="" /> : null}
                </span>
              ) : person.typ && person.typ !== "Mitarbeiter" ? (
                <img className="emp-tab-bewerber" src={a.bewerberAvatar} alt="" width={24} height={24} />
              ) : (
                <Icon src={a.person} size={24} />
              )}
              {active ? (
                label
              ) : (
                <button type="button" className="person-tab-open" onClick={() => openMitarbeiter(id)}>
                  {label}
                </button>
              )}
              <button type="button" className="close-icon" aria-label={`${person.name} schließen`} onClick={() => closeMitarbeiter(id)}>
                <img src={a.iconClose} alt="" width={18} height={18} />
              </button>
            </span>
            <img className="tab-ear flip" src={a.tabRight} alt="" width={10} height={11} />
          </div>
        );
      })}
    </>
  );
}

/**
 * Department tabs (Figma 17685:116438): the Winter mark, "Fachabteilung" over the department name. Every open one,
 * the shown one as the active tab.
 */
export function AbteilungTabs() {
  const { view, abteilungTabs, abteilungId, openAbteilung, closeAbteilung } = useWorkflow();
  return (
    <>
      {abteilungTabs.map((id) => {
        const dept = abteilungBySlug(id);
        if (!dept) return null;
        const active = view === "abteilung" && id === abteilungId;
        const copy = (
          <>
            <small>Fachabteilung</small>
            {dept.name}
          </>
        );
        return (
          <div className={active ? "person-tab" : "person-tab inactive"} key={id}>
            <img className="tab-ear left" src={a.tabLeft} alt="" width={10} height={11} />
            <span className="person-tab-body dept-tab">
              <img src={a.deptTabWinter} alt="" width={24} height={24} />
              {active ? (
                <span className="dept-tab-copy" title={dept.name}>
                  {copy}
                </span>
              ) : (
                <button type="button" className="dept-tab-copy person-tab-open" title={dept.name} onClick={() => openAbteilung(id)}>
                  {copy}
                </button>
              )}
              <button type="button" className="close-icon" aria-label={`${dept.name} schließen`} onClick={() => closeAbteilung(id)}>
                <img src={a.iconClose} alt="" width={18} height={18} />
              </button>
            </span>
            <img className="tab-ear flip" src={a.tabRight} alt="" width={10} height={11} />
          </div>
        );
      })}
    </>
  );
}

/** The Wino logo opens the home area (Planner, Kommunikation, Bestand, Wissen). */
export function LogoButton() {
  const { view, openHome } = useWorkflow();

  return (
    <div className="logo-menu">
      <button
        type="button"
        className={view === "home" ? "logo-btn active" : "logo-btn"}
        aria-label="Wino Home"
        aria-current={view === "home" ? "page" : undefined}
        onClick={() => openHome()}
      >
        {/* Home open (Figma Wino 8927:118683): a 60px tab with the 10px ears, like the other open tabs. */}
        <span className="logo-tab" aria-hidden="true">
          <img className="tab-ear left" src={a.tabLeft} alt="" width={10} height={11} />
          <span className="logo-tab-body" />
          <img className="tab-ear flip" src={a.tabRight} alt="" width={10} height={11} />
        </span>
        <Icon src={a.logoGlow} size={52} className="glow" />
        <Icon src={a.logoMark} size={34} className="mark" />
      </button>
    </div>
  );
}

/** The prototype user's departments in the profile menu (Figma: KFZ Versicherung, Schaden). */
const MY_ABTEILUNGEN = [
  { name: "Fachabteilung KFZ-Versicherungen", label: "KFZ Versicherung", icon: a.profileCar },
  { name: "Schaden & Leistung", label: "Schaden", icon: a.profileDamage },
];

function ProfileIcon({ src }: { src: string }) {
  return (
    <span className="profile-pop-icon">
      <img src={src} alt="" />
    </span>
  );
}

function ProfileAreaIcon({
  shelf,
  mark,
  shelfInset,
  markInset,
}: {
  shelf: string;
  mark: string;
  shelfInset: string;
  markInset: string;
}) {
  return (
    <span className="profile-pop-icon area">
      <span className="layer" style={{ inset: shelfInset }}>
        <img src={shelf} alt="" />
      </span>
      <span className="layer" style={{ inset: markInset }}>
        <img src={mark} alt="" />
      </span>
    </span>
  );
}

/** Header avatar. Opens the Figma profile menu; item actions come later. */
export function ProfileMenu() {
  const { openManager, openMeinBereich, openAdmin, openAbteilung, widgetOn, setWidgetOn } = useWorkflow();
  const [open, setOpen] = useState(false);
  const [popBox, setPopBox] = useState<{ top: number; right: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (!open) {
      setPopBox(null);
      return;
    }

    function place() {
      const button = wrapRef.current?.querySelector("button.avatar-wrap");
      if (!button) return;
      const box = button.getBoundingClientRect();
      setPopBox({
        top: box.bottom + 8,
        right: Math.max(12, window.innerWidth - box.right),
      });
    }

    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    function away(event: MouseEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div className="profile-menu" ref={wrapRef}>
      <button
        type="button"
        className="avatar-wrap"
        aria-label="Profil"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <img className="photo" src={mePhoto(a.avatar) || a.clientBlank} alt="" />
        <img className="ring" src={a.avatarRing} alt="" />
        <img className="dot" src={a.statusDot} alt="" />
      </button>
      {open ? (
        <div
          className="profile-pop"
          role="menu"
          aria-label="Profil"
          style={popBox ?? undefined}
        >
          <p className="profile-pop-name">Julia Atkinson (Ich):</p>
          <div className="profile-pop-widget">
            <span className="profile-pop-item static">
              <ProfileIcon src={a.profileWidget} />
              Widget einschalten
            </span>
            <button
              type="button"
              role="switch"
              className={widgetOn ? "profile-pop-toggle on" : "profile-pop-toggle"}
              aria-label="Widget einschalten"
              aria-checked={widgetOn}
              onClick={() => setWidgetOn(!widgetOn)}
            >
              <span className="profile-pop-knob" />
            </button>
          </div>
          <div className="profile-pop-rule" />
          <div className="profile-pop-list">
            <button
              type="button"
              className="profile-pop-item"
              role="menuitem"
              onClick={() => {
                openMeinBereich();
                setOpen(false);
              }}
            >
              <ProfileIcon src={a.profileUser} />
              Mein Bereich
            </button>
            <button type="button" className="profile-pop-item" role="menuitem">
              <ProfileIcon src={a.profileSettings} />
              Einstellungen
            </button>
            <button
              type="button"
              className="profile-pop-item"
              role="menuitem"
              onClick={() => {
                openAdmin();
                setOpen(false);
              }}
            >
              <ProfileIcon src={a.profileAdmin} />
              Admin
            </button>
            {/* Management is Winter Versicherung only: one item with its icon, no sub level. */}
            <button
              type="button"
              className="profile-pop-item"
              role="menuitem"
              onClick={() => {
                openManager();
                setOpen(false);
              }}
            >
              <ProfileAreaIcon
                shelf={a.profileAreaShelf}
                mark={a.profileAreaWinter}
                shelfInset="16.67% 3.25% 23.82% 4.17%"
                markInset="44.79% 26.17% 7.3% 25.92%"
              />
              <span className="profile-pop-oneline">Management: Winter Versicherung</span>
            </button>
            {/* Abteilungen (Wino - Concepts 21825:62494): Lucy's departments, each opens its Abteilung tab */}
            <span className="profile-pop-item static">
              <ProfileIcon src={a.profileAbteilung} />
              Abteilungen
            </span>
            <div className="profile-pop-subs">
              <img className="profile-pop-tree short" src={a.profileTreeShort} alt="" />
              <img className="profile-pop-tree long" src={a.profileTree} alt="" />
              {MY_ABTEILUNGEN.map((dept) => (
                <button
                  key={dept.name}
                  type="button"
                  className="profile-pop-item sub"
                  role="menuitem"
                  onClick={() => {
                    openAbteilung(slugOf(dept.name));
                    setOpen(false);
                  }}
                >
                  <ProfileIcon src={dept.icon} />
                  {dept.label}
                </button>
              ))}
            </div>
          </div>
          <div className="profile-pop-rule" />
          <button type="button" className="profile-pop-item logout" role="menuitem">
            <span className="profile-pop-icon logout-icon">
              <span className="layer door">
                <img src={a.profileLogoutDoor} alt="" />
              </span>
              <span className="layer arrow">
                <img src={a.profileLogoutArrow} alt="" />
              </span>
            </span>
            Ausloggen
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Light filled tab while the workflow is open; white-on-dark when it is only parked. */
export function WorkflowDockTab({
  kicker,
  name,
  active = false,
  onActivate,
  onClose,
}: {
  kicker: string;
  name: string;
  active?: boolean;
  onActivate?: () => void;
  onClose?: () => void;
}) {
  return (
    <div className={active ? "workflow-tab" : "workflow-tab idle"}>
      {/* Figma 22987:347464: ears in the third nav's grey, so the tab runs straight into it. */}
      {active ? <img className="tab-ear left" src={a.wfTabLeft} alt="" width={10} height={10} /> : null}
      <button type="button" className="workflow-tab-body" onClick={onActivate}>
        <span className="workflow-main">
          <Icon src={a.workflow} size={24} />
          <span className="workflow-copy">
            <small>{kicker}</small>
            <strong>{name}</strong>
          </span>
        </span>
        <span
          className="close-icon"
          role="button"
          aria-label={`${kicker} schließen`}
          onClick={(event) => {
            event.stopPropagation();
            onClose?.();
          }}
        >
          <img src={active ? a.iconCloseDark : a.iconClose} alt="" width={18} height={18} />
        </span>
      </button>
      {active ? <img className="tab-ear flip" src={a.wfTabRight} alt="" width={10} height={10} /> : null}
    </div>
  );
}

/** Every open workflow stays in the bar; only its own close control dismisses it. */
export function WorkflowDock() {
  const {
    view,
    maklerOpen,
    stammdatenOpen,
    openMakler,
    closeMakler,
    resumeStammdaten,
    closeStammdaten,
    personName,
    filePartnerId,
    openPruefung,
    closePruefung,
  } = useWorkflow();
  const pruefList = usePruefungen();
  const pruefDraft = draftFor(pruefList, filePartnerId);

  const tabs: {
    id: string;
    kicker: string;
    active: boolean;
    onActivate: () => void;
    onClose: () => void;
  }[] = [];
  if (maklerOpen) {
    tabs.push({
      id: "makler",
      kicker: "Maklervereinbarung",
      active: view === "workflow" || view === "freigabe" || view === "manager",
      onActivate: openMakler,
      onClose: closeMakler,
    });
  }
  if (stammdatenOpen) {
    tabs.push({
      id: "stammdaten",
      kicker: "Stammdaten Workflow",
      active: view === "stammdaten",
      onActivate: resumeStammdaten,
      onClose: () => closeStammdaten(true),
    });
  }

  // Prüfmodus: its own tab while open, and while a draft waits ("Später weiter").
  if (view === "pruefung" || pruefDraft) {
    tabs.push({
      id: "pruefung",
      kicker: "Stammdaten prüfen",
      active: view === "pruefung",
      onActivate: () => openPruefung(),
      onClose: () => {
        // An untouched draft goes away with the tab; one with notes stays (and keeps the tab).
        const empty =
          pruefDraft &&
          !pruefDraft.changes.length &&
          !pruefDraft.checked.length &&
          !pruefDraft.files.length &&
          !pruefDraft.note.trim();
        if (pruefDraft && empty) discardPruefung(pruefDraft.id);
        if (view === "pruefung") closePruefung();
      },
    });
  }

  if (!tabs.length) return null;

  return (
    <div className="workflow-dock">
      {tabs.map((tab) => (
        <WorkflowDockTab
          key={tab.id}
          kicker={tab.kicker}
          name={personName}
          active={tab.active}
          onActivate={tab.active ? undefined : tab.onActivate}
          onClose={tab.onClose}
        />
      ))}
    </div>
  );
}

/**
 * The partner whose file is open, as the identity cards show it: live Stammdaten first, the seed file second.
 * Every workflow card (Offene Aufgaben, Zusammenfassung, Unterschrift) must use this, never a fixed name.
 */
export function useFilePerson() {
  const { filePartnerId, personName, ashleyConverted, displaySections, commsChoice } = useWorkflow();
  const file = getPartner(filePartnerId);
  const live = liveFileIdentity(displaySections);
  const born = live.born ?? file.born;
  const address = live.address ?? file.address;
  // A Zentraler Kontakt (Telefon / Mail picked in the Maklervereinbarung Kommunikationsdaten) wins; otherwise the
  // first Telefon, Mail and Webseite from the Kontakte.
  const central: FileContact[] = [
    ...(commsChoice.phone ? [{ kind: "phone" as const, caption: "Zentraler Kontakt · Telefon", value: commsChoice.phone.value }] : []),
    ...(commsChoice.mail ? [{ kind: "mail" as const, caption: "Zentraler Kontakt · Mail", value: commsChoice.mail.value }] : []),
  ];
  const usingLive = live.contacts.length > 0;
  const contacts = central.length ? central : usingLive ? live.contacts : file.contacts;
  const extra = central.length || usingLive ? Math.max(live.contactTotal - contacts.length, 0) : file.moreContacts;
  const isCompany = file.fileKind === "company";
  const tag: "interessent" | "kunde" | "einfach" | null =
    (() => {
      const kind = partnerKind({ id: filePartnerId, kind: file.kind }, ashleyConverted);
      return file.kind || kind !== "einfach" ? kind : null;
    })();
  return { file, personName, born, address, contacts, extra, isCompany, tag };
}

/** The tag chip of the open partner (Interessent / Kunde / Einfache Person). */
export function FilePersonChip() {
  const { tag } = useFilePerson();
  if (tag === "interessent") return <span className="chip">Interessent</span>;
  if (tag === "kunde") return <span className="chip kunde">Kunde</span>;
  if (tag === "einfach") return <span className="chip einfach">Einfache Person</span>;
  return null;
}

export function FileIdentity({
  className = "pp-id",
  forceInteressent = false,
  converting = false,
}: {
  className?: string;
  forceInteressent?: boolean;
  /** Umwandlung dialog: "Einfache Person → Interessent" chips (Figma 23284:445834). */
  converting?: boolean;
}) {
  const person = useFilePerson();
  const { openPersonArea, stammdatenOpen, closeStammdaten } = useWorkflow();
  const { file, born, address, contacts, extra, isCompany, personName } = person;
  const shown = contacts.slice(0, 3);
  // "+N weitere Kontakte" leads to the Kontakte section of the Stammdaten page (never into the workflow): scroll
  // there when it is on screen, otherwise open the Stammdaten and scroll once they are rendered.
  const showKontakte = () => {
    const scroll = () => document.getElementById("kontakte")?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (document.getElementById("kontakte") && !stammdatenOpen) return scroll();
    if (stammdatenOpen) closeStammdaten(true);
    openPersonArea("stammdaten");
    window.setTimeout(scroll, 120);
  };
  const kind = person.tag;
  const interessent = forceInteressent || person.tag === "interessent";
  const compact = /\bcompact\b/.test(className);
  const street = address?.[0] ?? "";
  const city = address?.[1] ?? "";
  const hasAddress = Boolean(street || city);
  const showContacts = !compact && shown.length > 0;

  return (
    <div className={className}>
      {compact ? null : (
        <span className="pp-id-deco" aria-hidden>
          <img src={a.idDeco} alt="" />
        </span>
      )}
      <span className="pp-id-avatar mm-avatar">
        <img src={a.avatarBg} alt="" />
        <img className="glyph" src={isCompany ? a.companyBlank : a.clientBlank} alt="" />
      </span>
      <div className="pp-id-copy">
        {converting ? (
          <span className="pp-id-convert">
            <span className="chip einfach">Einfache Person</span>
            <Icon src={a.arrowRight} size={16} />
            <span className="chip">Interessent</span>
          </span>
        ) : null}
        {!converting && interessent ? <span className="chip">Interessent</span> : null}
        {!converting && !interessent && kind === "kunde" ? <span className="chip kunde">Kunde</span> : null}
        {!converting && !interessent && kind === "einfach" ? <span className="chip einfach">Einfache Person</span> : null}
        <strong>{personName}</strong>
        {born ? <span className="pp-id-born">{born}</span> : null}
        {hasAddress ? (
          <span className="pp-id-address">
            {street}
            {street && city ? <br /> : null}
            {city}
          </span>
        ) : null}
        {showContacts ? (
          <div className="mm-contacts">
            {shown.map((contact) => (
              <div className="mm-contact" key={`${contact.kind}-${contact.value}`}>
                <span className="mm-contact-icon">
                  <Icon src={contact.kind === "mail" ? a.mail : contact.kind === "web" ? a.globe : a.phone} size={18} />
                </span>
                <span>
                  <small>{contact.caption}</small>
                  <strong>{contact.value}</strong>
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
      {!compact && extra > 0 ? (
        <button type="button" className="mm-more" onClick={showKontakte}>
          +{extra} weitere Kontakte
        </button>
      ) : null}
      <span className="pp-id-nr">ID: {file.fileId}</span>
    </div>
  );
}

/** The app row plus every open workflow tab. */
export function AppsNav() {
  const { openPerson } = useWorkflow();

  return (
    <nav className="apps-nav">
      <div className="app-pills">
        {APPS.map((label) => (
          <button
            type="button"
            className="app-pill"
            key={label}
            onClick={label === "Person" ? openPerson : undefined}
          >
            {label}
          </button>
        ))}
      </div>
      <WorkflowDock />
    </nav>
  );
}

/** The tools of the template (Figma 20521:223537): beside the active Workflow, in one pill group. */
const WORKFLOW_TOOLS = [
  { label: "Dokumente", icon: a.navFolder },
  { label: "Notizen", icon: a.navNotes },
  { label: "Mail", icon: a.navMail },
  { label: "Workflows", icon: a.moduleWorkflow },
];

/**
 * Third nav of every workflow that runs in a dock tab (Figma 20521:223537, the pattern): Workflow (active), the
 * tools Dokumente · Notizen · Mail · Workflows, Verlauf on the right. Freigabe, Maklervereinbarung and
 * Rechnung workflows have their own third nav with extra panes (Freigabe) in the same place.
 */
export function WorkflowTabNav({ onVerlauf }: { onVerlauf?: () => void }) {
  return (
    <div className="module-nav wf-tab-nav">
      <button type="button" className="module-pill active">
        <Icon src={a.moduleWorkflow} size={24} />
        Workflow
      </button>
      <div className="module-group">
        {WORKFLOW_TOOLS.map((tool) => (
          <button type="button" className="module-pill ghost" key={tool.label}>
            <Icon src={tool.icon} size={24} />
            {tool.label}
          </button>
        ))}
      </div>
      <button type="button" className="module-verlauf wf-tab-verlauf" onClick={onVerlauf} disabled={!onVerlauf}>
        <Icon src={a.navVerlauf} size={24} />
        Verlauf
      </button>
    </div>
  );
}

export type ContentPane = "workflow" | "freigabe";

const WORKFLOW_PANES: { id: WorkflowPane; label: string; icon: string }[] = [
  { id: "workflow", label: "Workflow", icon: a.moduleWorkflow },
  { id: "notizen", label: "Notizen", icon: a.navNotes },
  { id: "email", label: "E-Mail", icon: a.navMail },
  { id: "dateien", label: "Dateien", icon: a.navFolder },
  { id: "verlauf", label: "Verlauf", icon: a.navHistory },
];

/** Sits under the app tabs and switches between the workflow and its Freigabe. */
export function ContentNav({
  active,
  pending,
  onSelect,
}: {
  active: ContentPane;
  pending?: number;
  onSelect: (pane: ContentPane) => void;
}) {
  return (
    <div className="content-nav">
      <div className="content-nav-items">
        <button
          type="button"
          className={`content-nav-item${active === "workflow" ? " active" : ""}`}
          onClick={() => onSelect("workflow")}
        >
          <Icon src={a.moduleWorkflow} size={24} />
          Workflow
        </button>
        <button
          type="button"
          className={`content-nav-item${active === "freigabe" ? " active" : ""}`}
          onClick={() => onSelect("freigabe")}
        >
          <Icon src={a.request} size={24} />
          Freigabe
          {pending ? <span className="content-nav-badge">{pending}</span> : null}
        </button>
      </div>
      <button type="button" className="content-nav-item ghost content-nav-verlauf">
        <Icon src={a.navVerlauf} size={24} />
        Verlauf
      </button>
    </div>
  );
}

export function VerlaufCaption() {
  const { isHistorical, versions, viewingVersion } = useWorkflow();
  // No version numbers: the Stand is named by its date, the latest date is the current one.
  return (
    <span className={`verlauf-copy${isHistorical ? " old" : ""}`}>
      Verlauf
      <small>{isHistorical ? `Stand ${viewingVersion?.date ?? ""}` : `Aktuell · ${standDate(versions)}`}</small>
    </span>
  );
}

/** The advisor's Maklervereinbarung nav: the live workflow, then blank areas. */
export function WorkflowNav({
  active,
  onSelect,
}: {
  active: WorkflowPane;
  onSelect: (pane: WorkflowPane) => void;
}) {
  const { openVersionHistory, closeVersionHistory, versionHistoryOpen } = useWorkflow();

  return (
    <div className="content-nav">
      <div className="content-nav-items">
        {WORKFLOW_PANES.map((pane) => (
          <button
            type="button"
            className={`content-nav-item${pane.id === "verlauf" ? " stacked" : ""}${
              pane.id === "verlauf"
                ? versionHistoryOpen
                  ? " active"
                  : ""
                : active === pane.id
                  ? " active"
                  : ""
            }`}
            key={pane.id}
            onClick={() => {
              if (pane.id === "verlauf") {
                if (versionHistoryOpen) closeVersionHistory();
                else openVersionHistory();
                return;
              }
              onSelect(pane.id);
            }}
          >
            <Icon src={pane.icon} size={24} />
            {pane.id === "verlauf" ? <VerlaufCaption /> : pane.label}
          </button>
        ))}
      </div>
    </div>
  );
}
