import { useState } from "react";
import * as a from "../assets/index";
import { DokumentePage } from "../dms/DokumentePage";
import { NotizenPage } from "../notes/NotizenPage";
import { KommunikationPage } from "../person/KommunikationPage";
import { getPartner } from "../person/partners";
import { Icon } from "../ui";
import { HomeWorkflows } from "./HomeWorkflows";
import { TEAM } from "../manager/hrmTeam";
import { DataCard } from "../person/cards";
import type { Card } from "../person/stammdaten";
import { useWorkflow } from "../workflow";
import { vertraegeRows, type Vertrag } from "./vertraegeData";

/**
 * A Vertrag opened from the Vertragsliste, as its own tab in the partner file (Figma Wino 8940:68764 = the tab; the
 * page itself has no design yet): head with the Versicherer, Sparte and Polizze, then the Vertrag's data as the
 * standard data cards.
 */
type VertragNavPage = "Dashboard" | "Vertrag" | "Dokumente" | "Notizen" | "Mail" | "Workflows";
const GROUP: { page: VertragNavPage; icon: string }[] = [
  { page: "Dokumente", icon: a.navFolder },
  { page: "Notizen", icon: a.navNotes },
  { page: "Mail", icon: a.navMail },
  { page: "Workflows", icon: a.moduleWorkflow },
];

/**
 * The Vertrag tab with its own third nav: Dashboard, Vertrag, the group Dokumente · Notizen · Mail · Workflows (the
 * Kunde's, as in the file) and Verlauf at the end. Dashboard = the Vertrag's data cards (opens there), Vertrag = the
 * Polizze as a PDF with its versions in a rail on the left.
 */
export function VertragPage({ vertragKey }: { vertragKey: string }) {
  const { personName, filePartnerId, openVersionHistory } = useWorkflow();
  const [page, setPage] = useState<VertragNavPage>("Dashboard");
  const pill = (p: VertragNavPage, icon: string, ghost = false) => (
    <button type="button" key={p} className={`module-pill${ghost ? " ghost" : ""}${page === p ? " active" : ""}`} onClick={() => setPage(p)}>
      <Icon src={icon} size={24} />
      {p}
    </button>
  );
  return (
    <>
      <div className="module-nav">
        {pill("Dashboard", a.dashboard)}
        {pill("Vertrag", a.bestandFiles)}
        <div className="module-group">{GROUP.map((g) => pill(g.page, g.icon, true))}</div>
        <button type="button" className="module-pill ghost module-verlauf" onClick={openVersionHistory}>
          <Icon src={a.navVerlauf} size={24} />
          Verlauf
        </button>
      </div>
      {page === "Dashboard" ? (
        <VertragDetails vertragKey={vertragKey} />
      ) : page === "Vertrag" ? (
        <VertragPdf key={vertragKey} vertragKey={vertragKey} />
      ) : page === "Dokumente" ? (
        <DokumentePage title={`Dokumente ${personName}`} start={personName} />
      ) : page === "Notizen" ? (
        <NotizenPage book={`partner:${personName}`} owner={personName} />
      ) : page === "Mail" ? (
        <KommunikationPage />
      ) : (
        <div className="content-shell hw-page">
          <HomeWorkflows partner={{ id: filePartnerId, name: personName, company: getPartner(filePartnerId).fileKind === "company" }} />
        </div>
      )}
    </>
  );
}

function VertragDetails({ vertragKey }: { vertragKey: string }) {
  const { ashleyConverted } = useWorkflow();
  const v = vertraegeRows(ashleyConverted).find((r) => r.key === vertragKey);
  if (!v) return null;
  const person = (name: string) => ({ kind: "person" as const, name, photo: TEAM.find((m) => m.name === name)?.photo });
  const cards: Card[] = [
    {
      id: "vt-daten",
      icon: a.bestandFiles,
      title: "Vertragsdaten",
      blocks: [
        {
          kind: "rows",
          rows: [
            { label: "Versicherer", value: v.versicherer },
            { label: "Polizzennummer", value: v.polizze },
            { label: "Sparte", value: v.sparte },
            { label: "Status", value: v.status },
            { label: "Annahmekennzeichen", value: v.annahme },
          ],
        },
        { kind: "group", caption: "Laufzeit", rows: [{ label: "Beginn", value: v.von }, { label: "Ablauf", value: v.bis }] },
      ],
    },
    {
      id: "vt-betreuung",
      icon: a.navPerson,
      title: "Betreuung",
      blocks: [
        {
          kind: "person",
          caption: "Versicherungsnehmer",
          name: v.kunde.name,
          sub: v.kunde.sub,
          party: v.kunde.company ? "company" : "person",
          static: true,
        },
        { kind: "rows", rows: [{ label: "Kundenberater", value: person(v.berater) }, { label: "Vertragsbetreuer", value: person(v.betreuer) }] },
      ],
    },
    { id: "vt-beschreibung", icon: a.navNotes, title: "Beschreibung", blocks: [{ kind: "note", caption: "Beschreibung", text: v.beschreibung }] },
  ];
  return (
    <div className="content-shell vt-page">
      <header className="vt-page-head">
        <span className="vt-page-logo">
          <img src={v.logo} alt="" width={40} height={40} />
        </span>
        <span className="vt-page-title">
          <h1>
            {v.sparte} <span>{v.polizze}</span>
          </h1>
          <small>
            {v.versicherer} · {v.von} - {v.bis}
          </small>
        </span>
        <span className={`vt-status ${v.status.toLowerCase()}`}>{v.status}</span>
      </header>
      <div className="pp-cards">
        {cards.map((card) => (
          <DataCard key={card.id} card={card} />
        ))}
      </div>
    </div>
  );
}

/** One version of the Polizze: the original and its Nachträge (made up per Vertrag, stable). */
type Version = { nr: number; title: string; datum: string; grund: string };

function versionsOf(v: Vertrag): Version[] {
  const [d, m, y] = v.von.split(".").map(Number);
  const seed = [...v.key].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  const count = 1 + (seed % 3);
  const reasons = ["Indexanpassung", "Änderung der Versicherungssumme", "Deckungserweiterung", "Adressänderung"];
  const list: Version[] = [{ nr: 1, title: "Polizze", datum: v.von, grund: "Antrag angenommen, Polizze ausgestellt" }];
  for (let i = 1; i < count; i++) {
    const year = (y || 2020) + i;
    list.push({ nr: i + 1, title: `Nachtrag ${i}`, datum: `${String(d || 1).padStart(2, "0")}.${String(m || 1).padStart(2, "0")}.${year}`, grund: reasons[(seed + i) % reasons.length] });
  }
  return list.reverse();
}

/** Vertrag pill: the versions of the Polizze on the left (newest first, "Aktuell"), the picked one as a PDF on the right. */
function VertragPdf({ vertragKey }: { vertragKey: string }) {
  const { ashleyConverted } = useWorkflow();
  const v = vertraegeRows(ashleyConverted).find((r) => r.key === vertragKey);
  const versions = v ? versionsOf(v) : [];
  const [nr, setNr] = useState(versions[0]?.nr ?? 1);
  const [zoom, setZoom] = useState(100);
  if (!v) return null;
  const version = versions.find((x) => x.nr === nr) ?? versions[0];
  const file = `${version.title.replace(/\s+/g, "_")}_${v.polizze.replace(/\s+/g, "")}.pdf`;
  return (
    <div className="content-shell vt-pdf-page">
      <aside className="doc-rail vt-versions">
        <div className="doc-rail-head">
          <span className="vt-page-logo">
            <img src={v.logo} alt="" width={40} height={40} />
          </span>
          <p>
            <strong>
              {v.sparte} {v.polizze}
            </strong>
            <small>
              {versions.length} {versions.length === 1 ? "Version" : "Versionen"}
            </small>
          </p>
        </div>
        <ul className="doc-list">
          {versions.map((x, i) => (
            <li key={x.nr}>
              <button type="button" className={`doc-item vt-version${x.nr === version.nr ? " active" : ""}`} onClick={() => setNr(x.nr)}>
                <Icon src={a.docList} size={14} />
                <span>
                  <strong>
                    Version {x.nr} · {x.title}
                  </strong>
                  <small>{x.datum}</small>
                </span>
                {i === 0 ? <em>Aktuell</em> : null}
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <div className="pdf-frame vt-pdf">
        <header className="pdf-bar">
          <p className="pdf-file">
            <strong>{file}</strong>
            <small>PDF · {(38 + version.nr * 7).toString()},4 KB</small>
          </p>
          <div className="pdf-zoom">
            <button type="button" aria-label="Verkleinern" disabled={zoom <= 50} onClick={() => setZoom(Math.max(50, zoom - 10))}>
              <Icon src={a.zoomOut} size={14} />
            </button>
            <span>{zoom}%</span>
            <button type="button" aria-label="Vergrößern" disabled={zoom >= 200} onClick={() => setZoom(Math.min(200, zoom + 10))}>
              <Icon src={a.zoomIn} size={14} />
            </button>
          </div>
        </header>
        <div className="pdf-body">
          <div className="pdf-pages">
            <div className="pdf-page ma-dv-page vt-pdf-sheet" style={{ width: `${zoom}%` }}>
              <header>
                <strong>{v.versicherer}</strong>
                <small>Versicherungsgesellschaft · Polizze Nr. {v.polizze}</small>
              </header>
              <h4>{version.nr === 1 ? "POLIZZE" : `NACHTRAG ${version.nr - 1} ZUR POLIZZE`}</h4>
              <p className="ma-dv-sub">
                {v.sparte} · ausgestellt am {version.datum}
              </p>
              <dl className="ma-dz-rows">
                {(
                  [
                    ["Versicherungsnehmer", v.kunde.name],
                    ["Polizzennummer", v.polizze],
                    ["Sparte", v.sparte],
                    ["Versicherungsbeginn", v.von],
                    ["Ablauf", v.bis],
                    ["Vermittler", "Winter Versicherungsmakler Ges.m.b.H."],
                    ["Betreuung", v.betreuer],
                    ["Grund", version.grund],
                  ] as [string, string][]
                ).map(([k, val]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{val}</dd>
                  </div>
                ))}
              </dl>
              <h5>Versicherter Umfang</h5>
              <p>{v.beschreibung}. Es gelten die Allgemeinen und Besonderen Bedingungen in der zum Ausstellungsdatum gültigen Fassung.</p>
              {version.nr > 1 ? (
                <>
                  <h5>Änderung</h5>
                  <p>
                    Mit diesem Nachtrag gilt ab {version.datum}: {version.grund}. Alle übrigen Vereinbarungen der Polizze bleiben unverändert.
                  </p>
                </>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
