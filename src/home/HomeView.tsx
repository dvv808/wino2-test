import { NotizenPage } from "../notes/NotizenPage";
import { PlannerDashboard } from "./PlannerDashboard";
import { ReleaseNotes } from "./ReleaseNotes";
import { KommentarListe } from "../comments/KommentarListe";
import * as a from "../assets/index";
import { KalenderPage } from "./calendar/KalenderPage";
import { FileTabs, LogoButton, MeinBereichTab, ProfileMenu } from "../chrome";
import { ConstructionArt } from "../mein-bereich/MeinBereichView";
import { Icon, useClickOutside } from "../ui";
import { ModuleMenuHead, useHoverMenu } from "../manager/ModuleMenuGroups";
import { useWorkflow } from "../workflow";
import { HomeWorkflows } from "./HomeWorkflows";
import { AngeboteList } from "./AngeboteList";
import { KundenList } from "./KundenList";
import { VersichererList } from "./VersichererList";
import { VertraegeList } from "./VertraegeList";
import { WissenWeiterbildungen } from "./WissenWeiterbildungen";
import { WissenOrganigramm } from "./WissenOrganigramm";
import { GlobalSearch } from "../search/GlobalSearch";
import { ChatView } from "../chat/ChatView";
import { ME, unreadOf, useChat } from "../chat/chatStore";
import { member, slugOf } from "../manager/hrmTeam";
import { contactOf } from "../manager/MitarbeiterCard";
import { KommunikationPage } from "../person/KommunikationPage";
import { useEffect, useState, type CSSProperties } from "react";
import { getKept, setKept } from "../lib/keptState";
import { ringCall } from "../call/callStore";

const meMember = member(ME);
const CALLER = "Thomas Haidler";

type Area = "Planner" | "Kommunikation" | "Bestand" | "Wissen" | "Admin";
const GROUPED = ["Workflows", "Notizblock", "Meine Dateien"];
const AREAS: Area[] = ["Planner", "Kommunikation", "Bestand", "Wissen", "Admin"];

/** Figma "Home": the areas behind the logo and the pages of each. Pages without a design stay "im Aufbau". */
const PAGES: Record<Area, { label: string; icon: string }[]> = {
  Planner: [
    { label: "Dashboard", icon: a.dashboard },
    { label: "Kalender", icon: a.calendarNav },
    { label: "Workflows", icon: a.moduleWorkflow },
    { label: "Notizblock", icon: a.navNotes },
    { label: "Meine Dateien", icon: a.navFolder },
  ],
  // Figma Wino 23322:701614: E-Mail, Chat, Telefonie (Icon_Mail, Icon_Chat, Icon_MobilePhone).
  Kommunikation: [
    { label: "E-Mail", icon: a.navMail },
    { label: "Chat", icon: a.navChat },
    { label: "Telefonie", icon: a.navMobile },
  ],
  // Figma 8534:82498: Schnellsuche, then the lists of the Bestand.
  Bestand: [
    { label: "Schnellsuche", icon: a.bestandFastSearch },
    { label: "Kunden", icon: a.bestandUser },
    { label: "Versicherer", icon: a.bestandInsurance },
    { label: "Verträge", icon: a.bestandFiles },
    { label: "Schäden", icon: a.bestandDamage },
    { label: "Angebote", icon: a.bestandOffer },
    { label: "Objekte", icon: a.bestandObject },
  ],
  // Figma Wino 18526:297132 (Content Nav Wissen); Organigramm (Wino - Concepts 21887:70670) and Weiterbildungen are built.
  Wissen: [
    { label: "Dashboard", icon: a.dashboard },
    { label: "Neuigkeiten", icon: a.wissenNews },
    { label: "Organigramm", icon: a.mOvGroup },
    { label: "Besonderen Bedingungen", icon: a.wissenBedingungen },
    { label: "Mitarbeitendehandbuch", icon: a.wissenHandbuch },
    { label: "Weiterbildungen", icon: a.mbEducation },
    { label: "Dateien", icon: a.wissenFiles },
  ],
  // Release Notes for the client: what each published update brought (src/home/releaseData.ts).
  Admin: [
    { label: "Release Notes", icon: a.navVerlauf },
    // Comments from the Kommentar-Modus (src/comments), with deep links.
    { label: "Kommentare", icon: a.commentNav },
  ],
};

/** Home area behind the logo: Planner (Workflows & To-Dos), Kommunikation, Bestand (partners), Wissen. */
export function HomeView() {
  const { homeNav, setHomeNav } = useWorkflow();
  const area = homeNav.area as Area;
  // An old link to Bestand → Dashboard lands on Kunden.
  const page = PAGES[area].some((p) => p.label === homeNav.page) ? homeNav.page : area === "Bestand" ? "Kunden" : homeNav.page;

  const kunden = area === "Bestand" && page === "Kunden";
  const vertraege = area === "Bestand" && page === "Verträge";
  const versicherer = area === "Bestand" && page === "Versicherer";
  const angebote = area === "Bestand" && page === "Angebote";
  const workflows = area === "Planner" && page === "Workflows";
  const kalender = area === "Planner" && page === "Kalender";
  const chat = area === "Kommunikation" && page === "Chat";
  const chatUnread = useChat(ME).reduce((sum, c) => sum + unreadOf(c, ME), 0);
  const mail = area === "Kommunikation" && page === "E-Mail";
  const wissenWb = area === "Wissen" && page === "Weiterbildungen";
  const wissenOrg = area === "Wissen" && page === "Organigramm";
  const wissenDash = area === "Wissen" && page === "Dashboard";

  // Demo: every visit to Wissen → Dashboard rings in a call from Thomas Haidler (unless a call is already running).
  useEffect(() => {
    if (!wissenDash) return;
    const caller = member(CALLER);
    const id = window.setTimeout(() => ringCall({ name: CALLER, phone: caller ? contactOf(caller).phone : "", photo: caller?.photo, slug: slugOf(CALLER) }), 600);
    return () => window.clearTimeout(id);
  }, [wissenDash]);

  // Every area comes back on the page you left it on (Planner first time: Kalender).
  useEffect(() => setKept(`home.page.${area}`, page), [area, page]);
  function openArea(next: Area) {
    const first = next === "Planner" ? "Kalender" : next === "Bestand" ? "Kunden" : PAGES[next][0].label;
    const left = getKept<string>(`home.page.${next}`, first);
    setHomeNav({ area: next, page: PAGES[next].some((p) => p.label === left) ? left : first });
  }

  const pill = (item: { label: string; icon: string }) => (
            <button
              key={item.label}
              type="button"
              className={item.label === page ? "module-pill active" : "module-pill"}
              onClick={() => setHomeNav({ area, page: item.label })}
            >
              <Icon src={item.icon} size={24} />
              {item.label}
              {item.label === "Chat" && chatUnread ? (
                <span className="mb-action-count" aria-label={`${chatUnread} ungelesene Chat-Nachrichten`}>
                  {chatUnread}
                </span>
              ) : null}
              {item.label === "Kalender" ? (
                <span className="mb-action-count" aria-label="3 Kalender Aktivitäten">
                  3
                </span>
              ) : null}
            </button>
  );

  return (
    <div className="app">
      <div className="shell">
        <header className="main-nav">
          <div className="main-nav-left">
            <LogoButton />
            <FileTabs />
            {/* Mein Bereich and Admin stay open as tabs while Home is shown. */}
            <MeinBereichTab />
          </div>
          <div className="main-nav-right">
            <GlobalSearch />
            <ProfileMenu />
          </div>
        </header>

        <nav className="area-nav">
          {AREAS.map((item) => {
            const active = item === area;
            return (
              <span className={active ? "area-tab active" : "area-tab"} key={item}>
                {active ? <img className="tab-ear left" src={a.appTabLeft} alt="" width={10} height={10} /> : null}
                <button type="button" className="area-tab-body" onClick={() => openArea(item)}>
                  {item}
                </button>
                {active ? <img className="tab-ear flip" src={a.appTabRight} alt="" width={10} height={10} /> : null}
              </span>
            );
          })}
        </nav>

        <>
        <div className="module-nav">
          {area === "Bestand" ? (
            <>
              <span className="module-pill-wrap">
                {pill(PAGES.Bestand[0])}
                <span className="module-divider" aria-hidden />
              </span>
              <BestandModules page={page} onPick={(label) => setHomeNav({ area, page: label })} />
            </>
          ) : null}
          {(area === "Bestand" ? [] : PAGES[area]).filter((item) => !GROUPED.includes(item.label)).map((item) => (
            <span className="module-pill-wrap" key={item.label}>
            {pill(item)}
            {/* Figma: a divider between Schnellsuche and the Bestand lists. */}
            {item.label === "Schnellsuche" ? <span className="module-divider" aria-hidden /> : null}
            </span>
          ))}
          {/* Planner: Workflows · Notizblock · Meine Dateien sit together in one group, as Dokumente · Notizen · Mail · Workflows elsewhere. */}
          {PAGES[area].some((item) => GROUPED.includes(item.label)) ? (
            <div className="module-group">{PAGES[area].filter((item) => GROUPED.includes(item.label)).map((item) => pill(item))}</div>
          ) : null}
          {area === "Wissen" ? (
            <button type="button" className="module-pill ghost module-history">
              <Icon src={a.wissenAi} size={24} />
              Frag die KI
            </button>
          ) : area === "Bestand" ? null : (
          <button type="button" className="module-pill ghost module-history">
            <Icon src={a.navVerlauf} size={24} />
            Verlauf
          </button>
          )}
        </div>

        {kunden ? (
          <div className="content-shell kd-shell">
            <KundenList />
          </div>
        ) : vertraege ? (
          <div className="content-shell kd-shell">
            <VertraegeList />
          </div>
        ) : versicherer ? (
          <div className="content-shell kd-shell">
            <VersichererList />
          </div>
        ) : angebote ? (
          <div className="content-shell kd-shell">
            <AngeboteList />
          </div>
        ) : kalender ? (
          <KalenderPage />
        ) : chat ? (
          <ChatView viewer={ME} />
        ) : mail && meMember ? (
          // The logged-in user's own inbox: the same mailbox as in her Mitarbeiter tab (Firmen-Mail, internal mails).
          <KommunikationPage key="me-mail" home own={{ name: meMember.name, mail: contactOf(meMember).mail, photo: meMember.photo }} />
        ) : wissenWb ? (
          <div className="content-shell wi-shell">
            <WissenWeiterbildungen />
          </div>
        ) : wissenOrg ? (
          <div className="content-shell wo-shell">
            <WissenOrganigramm />
          </div>
        ) : area === "Admin" && page === "Release Notes" ? (
          <ReleaseNotes />
        ) : area === "Admin" && page === "Kommentare" ? (
          <KommentarListe />
        ) : area === "Planner" && page === "Notizblock" ? (
          <NotizenPage key="me-notes" book={`ma:${ME}`} owner={ME} photo={meMember?.photo} />
        ) : area === "Planner" && page === "Dashboard" ? (
          <PlannerDashboard />
        ) : workflows ? (
          <div className="content-shell hw-page">
            <HomeWorkflows />
          </div>
        ) : (
          <div className="content-shell mb-body">
            <section className="mb-empty">
              <ConstructionArt />
              <h1>Seite noch im Aufbau</h1>
              <p>Diese Seite wird noch erstellt und wird veröffentlicht sobald sie fertig entwickelt wurde.</p>
            </section>
          </div>
        )}
        </>
      </div>
    </div>
  );
}

/**
 * Bestand third nav: Schnellsuche, then Module ▾ like HRM (two columns): the lists Kunden … Objekte on the left,
 * Workflows on the right (Partner anlegen starts the create flow; it used to be a button on the Kunden page).
 */
function BestandModules({ page, onPick }: { page: string; onPick: (label: string) => void }) {
  const { openPartnerCreate } = useWorkflow();
  const [menu, setMenu] = useState(false);
  const lists = PAGES.Bestand.slice(1);
  const current = lists.find((p) => p.label === page);
  const [last, setLast] = useState(current?.label ?? "Kunden");
  const shown = current ?? lists.find((p) => p.label === last) ?? lists[0];
  const ref = useClickOutside<HTMLDivElement>(menu, () => setMenu(false));
  const moduleHover = useHoverMenu(setMenu);
  const open = (label: string) => {
    setMenu(false);
    setLast(label);
    onPick(label);
  };
  // ‹ › on hover: step through the lists with single clicks (wraps around); the menu stays open and follows.
  const step = (by: number) => {
    const i = lists.findIndex((p) => p.label === shown.label);
    const next = lists[(i + by + lists.length) % lists.length].label;
    setLast(next);
    onPick(next);
  };
  return (
    <div className="module-pick" ref={ref} {...moduleHover}>
      <div className={`module-pill module-select${menu ? " open" : ""}${current ? " active" : ""}`}>
        <button type="button" className="module-select-label" onClick={() => open(shown.label)}>
          Module
        </button>
        <div className="module-select-value">
          <button type="button" className="module-step prev" aria-label="Vorherige Liste" onClick={() => step(-1)}>
            <Icon src={a.chevronDown} size={14} />
          </button>
          <button type="button" className="module-select-open" onClick={() => open(shown.label)}>
            <Icon src={shown.icon} size={24} />
            <span className="module-select-text" title={shown.label}>{shown.label}</span>
          </button>
          <button type="button" className="module-step next" aria-label="Nächste Liste" onClick={() => step(1)}>
            <Icon src={a.chevronDown} size={14} />
          </button>
          <button type="button" className="module-select-chevron" aria-label="Module wählen" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <Icon src={a.chevronDown} size={16} />
          </button>
        </div>
      </div>
      {menu ? (
        <div className="module-menu two-col" role="menu">
          <div className="module-menu-col">
            <ModuleMenuHead label="Listen" i={0} />
            {lists.map((item, i) => (
              <button type="button" role="menuitem" key={item.label} className={item.label === page ? "module-menu-item active" : "module-menu-item"} style={{ "--i": i + 1 } as CSSProperties} onClick={() => open(item.label)}>
                <Icon src={item.icon} size={24} />
                {item.label}
              </button>
            ))}
          </div>
          <span className="module-menu-vline" aria-hidden />
          <div className="module-menu-col">
            <ModuleMenuHead label="Workflows" i={1} />
            <button type="button" role="menuitem" style={{ "--i": 2 } as CSSProperties} className="module-menu-wf" onClick={() => { setMenu(false); openPartnerCreate(); }}>
              <Icon src={a.mmPartnerAdd} size={24} />
              Partner anlegen
              <Icon src={a.mmArrowLink} size={24} className="module-menu-wf-go" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
