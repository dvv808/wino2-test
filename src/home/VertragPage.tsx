import * as a from "../assets/index";
import { TEAM } from "../manager/hrmTeam";
import { DataCard } from "../person/cards";
import type { Card } from "../person/stammdaten";
import { useWorkflow } from "../workflow";
import { vertraegeRows } from "./vertraegeData";

/**
 * A Vertrag opened from the Vertragsliste, as its own tab in the partner file (Figma Wino 8940:68764 = the tab; the
 * page itself has no design yet): head with the Versicherer, Sparte and Polizze, then the Vertrag's data as the
 * standard data cards.
 */
export function VertragPage({ vertragKey }: { vertragKey: string }) {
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
