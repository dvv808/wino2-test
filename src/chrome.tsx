import { questMonsters } from "./questMonsters";
import { StyleTrial } from "./person/StyleTrial";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { closeVertragTab, openVertragTab, parkVertragTab, useVertragTabs, vertragTabsOf } from "./home/vertragTabs";
import { vertraegeRows } from "./home/vertraegeData";
import { closeTerminTab, findTermin, openTerminTab, setTerminTabActive, terminTabOf, useTermine } from "./termine/termine";
import { iso as isoDay } from "./home/calendar/calendarData";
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
import { NotizenPage } from "./notes/NotizenPage";
import { DokumentePage } from "./dms/DokumentePage";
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
/** Last time each main-nav tab was in front (by its label), for TabOverflow. */
const TAB_SEEN = new Map<string, number>();
let tabClock = 0;
const tabKeyOf = (tab: HTMLElement) =>
  (tab.querySelector(".tab-label, .mgmt-tab-copy, .dept-tab-copy, .person-tab-open") ?? tab).textContent?.replace(/\s+/g, " ").trim() ?? "";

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
      // Remember when each tab was last in front, so the ones used least recently are tucked away first.
      const active = tabs.findIndex((tab) => !tab.classList.contains("inactive"));
      if (active >= 0) TAB_SEEN.set(tabKeyOf(tabs[active]), ++tabClock);
      if (tabs.length > fit) {
        // Room for the counter too. The active tab and the tabs used most recently stay visible (a newly opened
        // Abteilung never pushes out the one you came from); the rest go behind "+N", keeping their order.
        const slots = Math.max(1, Math.floor((room - 56) / TAB_WIDTH));
        const order = tabs
          .map((tab, i) => ({ i, seen: i === active ? Infinity : TAB_SEEN.get(tabKeyOf(tab)) ?? -i }))
          .sort((x, y) => y.seen - x.seen);
        keep.clear();
        order.slice(0, slots).forEach(({ i }) => keep.add(i));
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
              {/* With a Profilfoto: the photo (and the online dot for Mitarbeiter); without: Bewerber the white Icon_Applicant
                  (Wino - Concepts 21965:52420), Mitarbeiter the partner person icon. */}
              {person.photo ? (
                <span className="emp-avatar">
                  <img src={person.photo} alt="" />
                  {!person.typ || person.typ === "Mitarbeiter" ? <img className="emp-dot" src={a.statusDot} alt="" /> : null}
                </span>
              ) : person.typ && person.typ !== "Mitarbeiter" ? (
                <img className="emp-tab-bewerber" src={a.tabApplicant} alt="" width={24} height={24} />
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
/** The three pieces of the Wino mark (logo-mark.svg), drawn inline so each can move on its own. */
const MARK_PATHS = [
  "M5.23373 24.9941C5.01156 24.9941 4.78939 24.934 4.58859 24.8182C4.19125 24.5866 3.952 24.1705 3.952 23.7073V11.2295C3.952 9.24785 5.01583 7.39914 6.72481 6.40401L17.4828 0.175864C17.8844 -0.0557616 18.3629 -0.0557616 18.7645 0.175864C19.1661 0.407489 19.4054 0.823556 19.4054 1.2911V5.54614C19.4054 6.0051 19.1618 6.42974 18.7645 6.66137L12.5396 10.2687C11.0912 11.1094 10.1897 12.675 10.1897 14.3565V21.6055C10.1897 22.0644 9.94195 22.4934 9.54461 22.725L5.87032 24.8268C5.66951 24.9426 5.45162 24.9984 5.23373 24.9984V24.9941ZM18.1194 0.857871C18.0553 0.857871 17.9827 0.875029 17.91 0.917922L7.15632 7.15036C5.70797 7.99107 4.81076 9.55239 4.81076 11.2295V23.7073C4.81076 23.9303 4.96029 24.0418 5.02438 24.0761C5.08846 24.1148 5.25936 24.1877 5.45162 24.0761L9.12591 21.9744C9.25836 21.8972 9.33953 21.7556 9.33953 21.6012V14.3522C9.33953 12.3662 10.4034 10.5175 12.1166 9.52237L18.3415 5.91502C18.474 5.83781 18.5552 5.69626 18.5552 5.54185V1.28681C18.5552 1.06376 18.4056 0.952237 18.3415 0.913633C18.3031 0.892186 18.2262 0.853582 18.1279 0.853582L18.1194 0.857871Z",
  "M14.1674 36.0606C13.2061 36.0606 12.2448 35.8118 11.386 35.3143L0.640865 29.0732C0.239256 28.8416 0 28.4256 0 27.958C0 27.4948 0.239256 27.0787 0.640865 26.8471L4.31515 24.7196C4.70822 24.4922 5.19955 24.4922 5.59688 24.7196L11.8175 28.3312C13.2659 29.1719 15.0646 29.1719 16.5172 28.3312L22.7721 24.711C23.1694 24.4793 23.6607 24.4836 24.0581 24.711L27.7067 26.8557C28.1083 27.0916 28.3433 27.5076 28.3433 27.9709C28.3433 28.4341 28.104 28.8459 27.7024 29.0775L16.9316 35.3057C16.0772 35.799 15.1201 36.0477 14.1631 36.0477L14.1674 36.0606ZM1.06811 27.5891C0.875848 27.7007 0.854486 27.8851 0.854486 27.9623C0.854486 28.0395 0.875848 28.224 1.06811 28.3355L11.8133 34.5765C13.2616 35.4172 15.0603 35.4172 16.5087 34.5808L27.2795 28.3526C27.4717 28.2411 27.4931 28.0567 27.4931 27.9838C27.4931 27.9108 27.4717 27.7264 27.2795 27.6106L23.6308 25.4659C23.4984 25.3887 23.336 25.3887 23.2036 25.4659L16.9487 29.0861C15.2355 30.077 13.1078 30.077 11.3946 29.0818L5.17391 25.4702C5.04147 25.393 4.87912 25.393 4.74667 25.4702L1.07238 27.5977L1.06811 27.5891Z",
  "M32.7225 30.5359C32.5046 30.5359 32.2868 30.4802 32.086 30.3643L28.4117 28.2626C28.0143 28.0352 27.7665 27.6063 27.7665 27.143V19.894C27.7665 18.2126 26.865 16.647 25.4167 15.8063L19.1918 12.1989C18.7944 11.9673 18.5509 11.5427 18.5509 11.0837V6.82865C18.5509 6.3654 18.7901 5.94934 19.1918 5.71342C19.5934 5.4818 20.0719 5.4818 20.4735 5.71342L31.2229 11.9459C32.9362 12.9367 34 14.7897 34 16.7714V29.2491C34 29.7124 33.7607 30.1284 33.3634 30.3601C33.1626 30.4759 32.9404 30.5359 32.7183 30.5359H32.7225ZM19.4054 6.82865V11.0837C19.4054 11.2381 19.4866 11.3797 19.619 11.4569L25.8439 15.0642C27.5572 16.0551 28.621 17.9081 28.621 19.894V27.143C28.621 27.2975 28.7022 27.439 28.8346 27.5162L32.5089 29.6223C32.7055 29.7338 32.8721 29.6566 32.9362 29.6223C33.0003 29.588 33.1455 29.4764 33.1455 29.2534V16.7757C33.1455 15.0985 32.244 13.5329 30.7957 12.6922L20.0462 6.45977C19.854 6.34825 19.6831 6.42116 19.619 6.45977C19.5549 6.49837 19.4054 6.60561 19.4054 6.83294V6.82865Z",
];

/**
 * The Wino mark. On hover the three pieces slide in one after the other from their own direction and assemble the
 * mark (styles: .logo-mark-piece); once per hover, ending exactly as it started.
 */
function LogoMark() {
  return (
    <svg className="mark logo-mark" width={34} height={36} viewBox="0 0 34 36.0606" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="wino-mark-p0" x1="3.952" y1="12.4992" x2="19.4054" y2="12.4992" gradientUnits="userSpaceOnUse">
          <stop stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="wino-mark-p1" x1="0" y1="30.3043" x2="28.3476" y2="30.3043" gradientUnits="userSpaceOnUse">
          <stop stopColor="white" stopOpacity="0" />
          <stop offset="1" stopColor="white" />
        </linearGradient>
        <linearGradient id="wino-mark-p2" x1="22.4004" y1="24.7796" x2="30.188" y2="11.3463" gradientUnits="userSpaceOnUse">
          <stop stopColor="white" stopOpacity="0" />
          <stop offset="1" stopColor="white" />
        </linearGradient>
      </defs>
      {MARK_PATHS.map((d, i) => (
        <path key={i} className={`logo-mark-piece p${i}`} d={d} fill={`url(#wino-mark-p${i})`} />
      ))}
    </svg>
  );
}

/**
 * Easter egg: five quick clicks on the Home logo switch the whole interface into the "Quest" look (a fantasy-RPG
 * skin: stone and wood, gold trim, parchment, medieval type). Five more switch it back. Kept in localStorage.
 */
const QUEST_KEY = "wino.quest.v1";
let logoClicks: number[] = [];
export function applyQuestTheme(on = localStorage.getItem(QUEST_KEY) === "1") {
  document.documentElement.classList.toggle("theme-quest", on);
  questMonsters(on);
}
function countLogoClick() {
  const now = Date.now();
  logoClicks = [...logoClicks.filter((t) => now - t < 2500), now];
  if (logoClicks.length < 5) return;
  logoClicks = [];
  const on = !document.documentElement.classList.contains("theme-quest");
  localStorage.setItem(QUEST_KEY, on ? "1" : "0");
  applyQuestTheme(on);
  const toast = document.createElement("div");
  toast.className = "quest-toast";
  toast.setAttribute("role", "status");
  toast.innerHTML = on
    ? "<strong>Quest angenommen!</strong><span>Willkommen im Reich von Wino. Fünfmal auf das Logo – und du kehrst zurück.</span>"
    : "<strong>Quest abgeschlossen</strong><span>Zurück im Büro. Gut gemacht, Abenteurer.</span>";
  document.body.appendChild(toast);
  window.setTimeout(() => toast.classList.add("out"), 3200);
  window.setTimeout(() => toast.remove(), 3800);
}

export function LogoButton() {
  const { view, openHome } = useWorkflow();

  return (
    <div className="logo-menu">
      <button
        type="button"
        className={view === "home" ? "logo-btn active" : "logo-btn"}
        aria-label="Wino Home"
        aria-current={view === "home" ? "page" : undefined}
        onClick={() => {
          countLogoClick();
          openHome();
        }}
      >
        {/* Home open (Figma Wino 8927:118683): a 60px tab with the 10px ears, like the other open tabs. */}
        <span className="logo-tab" aria-hidden="true">
          <img className="tab-ear left" src={a.tabLeft} alt="" width={10} height={11} />
          <span className="logo-tab-body" />
          <img className="tab-ear flip" src={a.tabRight} alt="" width={10} height={11} />
        </span>
        {/* Figma Wino Logo (8927:118615): the 52px disc (Ellipse 441, gradient fill + outline), the mark on top. */}
        <Icon src={a.logoDisc} size={52} className="glow" />
        {/* Hover: a point of light runs once around the disc rim (styles: .logo-orbit). */}
        <span className="logo-orbit" aria-hidden="true" />
        <LogoMark />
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
          <button
            type="button"
            className="profile-pop-item logout"
            role="menuitem"
            onClick={() => {
              // Live: the server clears the login cookie and opens the login page. Local dev has no login API.
              const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
              window.location.href = local ? "/login/" : "/api/logout";
            }}
          >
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
  icon = a.workflow,
  logo,
  active = false,
  onActivate,
  onClose,
}: {
  kicker: string;
  name: string;
  /** Vertrag tabs: the Versicherer logo in a small white box before the Sparte (Figma Wino 8940:68764). */
  logo?: string;
  /** Tab glyph (default the workflow icon; a Termin tab shows the calendar). */
  icon?: string;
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
          <Icon src={icon} size={24} />
          <span className="workflow-copy">
            <small>
              {logo ? (
                <span className="workflow-logo">
                  <img src={logo} alt="" width={15} height={15} />
                </span>
              ) : null}
              {kicker}
            </small>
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
    openPersonModule,
    personModule,
    ashleyConverted,
  } = useWorkflow();
  const pruefList = usePruefungen();
  const pruefDraft = draftFor(pruefList, filePartnerId);
  // Termin view (Kalender → Beratungsoberfläche öffnen): its own dock tab inside the Kunde's file.
  useTermine();
  const terminTab = terminTabOf(filePartnerId);
  const termin = terminTab ? findTermin(terminTab.id, isoDay(new Date())) : null;
  const terminActive = !!terminTab?.active && view === "person";
  const leaveTermin = (go: () => void) => () => {
    setTerminTabActive(filePartnerId, false);
    parkVertragTab(filePartnerId);
    go();
  };
  // Verträge opened from the Vertragsliste (Figma Wino 8940:68764): one tab each.
  useVertragTabs();
  const vertragTabs = vertragTabsOf(filePartnerId);
  const vertragRows = vertragTabs.keys.length ? vertraegeRows(ashleyConverted) : [];

  const tabs: {
    id: string;
    kicker: string;
    icon?: string;
    name?: string;
    logo?: string;
    active: boolean;
    onActivate: () => void;
    onClose: () => void;
  }[] = [];
  if (maklerOpen) {
    tabs.push({
      id: "makler",
      kicker: "Maklervereinbarung",
      active: view === "workflow" || view === "freigabe" || view === "manager",
      onActivate: leaveTermin(openMakler),
      onClose: closeMakler,
    });
  }
  if (stammdatenOpen) {
    tabs.push({
      id: "stammdaten",
      kicker: "Stammdaten Workflow",
      active: view === "stammdaten",
      onActivate: leaveTermin(resumeStammdaten),
      onClose: () => closeStammdaten(true),
    });
  }

  // Prüfmodus: its own tab while open, and while a draft waits ("Später weiter").
  if (view === "pruefung" || pruefDraft) {
    tabs.push({
      id: "pruefung",
      kicker: "Stammdaten prüfen",
      active: view === "pruefung",
      onActivate: leaveTermin(() => openPruefung()),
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

  if (termin) {
    tabs.push({
      id: "termin",
      kicker: `Termin: ${termin.kunde ?? termin.title}`,
      name: termin.nummer,
      icon: a.calendar,
      active: terminActive,
      onActivate: () => {
        openPersonModule(personModule);
        if (terminTab) openTerminTab(filePartnerId, terminTab.id);
      },
      onClose: () => closeTerminTab(filePartnerId),
    });
  }

  for (const key of vertragTabs.keys) {
    const v = vertragRows.find((r) => r.key === key);
    if (!v) continue;
    tabs.push({
      id: `vertrag-${key}`,
      kicker: v.sparte,
      name: v.polizze,
      icon: a.bestandFiles,
      logo: v.logo,
      active: vertragTabs.active === key && view === "person" && !terminActive,
      onActivate: () => {
        openPersonModule(personModule);
        setTerminTabActive(filePartnerId, false);
        openVertragTab(filePartnerId, key);
      },
      onClose: () => closeVertragTab(filePartnerId, key),
    });
  }

  if (!tabs.length) return null;

  return (
    <div className="workflow-dock">
      {tabs.map((tab) => (
        <WorkflowDockTab
          key={tab.id}
          kicker={tab.kicker}
          icon={tab.icon}
          logo={tab.logo}
          name={tab.name ?? personName}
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
  const { openPerson, personName } = useWorkflow();
  // Julia Atkinson's workflow tabs follow the new nav / page look of her file (trial, see PersonPage).
  const newLook = personName === "Julia Atkinson";

  return (
    <>
    {newLook ? <span className="pt-new-look" hidden /> : null}
    {newLook ? <StyleTrial /> : null}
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
    </>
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
export type WorkflowTabPage = "Workflow" | "Dokumente" | "Notizen" | "Mail" | "Workflows";
/**
 * `active` / `onSelect`: the tools are real pages (e.g. the Bewerber Termin tab). Without them Workflow and Notizen
 * are live: Notizen shows the notebook of that file (`notes` book / owner, default the partner of the file) right
 * under the nav and hides the workflow below (kept mounted, so nothing typed is lost).
 */
export function WorkflowTabNav({
  onVerlauf,
  active,
  onSelect,
  notes,
}: {
  onVerlauf?: () => void;
  active?: WorkflowTabPage;
  onSelect?: (page: WorkflowTabPage) => void;
  notes?: { book: string; owner: string; photo?: string };
}) {
  const { personName } = useWorkflow();
  const [own, setOwn] = useState<WorkflowTabPage>("Workflow");
  const controlled = !!onSelect;
  const page = controlled ? active ?? "Workflow" : own;
  const pick = (next: WorkflowTabPage) => {
    if (controlled) onSelect?.(next);
    else if (next === "Workflow" || next === "Notizen" || next === "Dokumente") setOwn(next);
  };
  const book = notes ?? { book: `partner:${personName}`, owner: personName };
  return (
    <>
      <div className={!controlled && page === "Notizen" ? "module-nav wf-tab-nav wf-notes-on" : !controlled && page === "Dokumente" ? "module-nav wf-tab-nav wf-docs-on" : "module-nav wf-tab-nav"}>
        <button type="button" className={page === "Workflow" ? "module-pill active" : "module-pill"} onClick={() => pick("Workflow")}>
          <Icon src={a.moduleWorkflow} size={24} />
          Workflow
        </button>
        <div className="module-group">
          {WORKFLOW_TOOLS.map((tool) => (
            <button type="button" className={page === tool.label ? "module-pill ghost active" : "module-pill ghost"} key={tool.label} onClick={() => pick(tool.label as WorkflowTabPage)}>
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
      {!controlled && page === "Notizen" ? <NotizenPage book={book.book} owner={book.owner} photo={book.photo} /> : null}
      {!controlled && page === "Dokumente" ? <DokumentePage className="wf-docs" title={`Dokumente ${book.owner}`} start={book.owner} /> : null}
    </>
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
