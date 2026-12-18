import { useMemo, useState } from "react";
import * as a from "../assets/index";
import multi from "../assets/insurers/multi.svg";
import { DmsTable, type DmsColumn } from "../dms/ui";
import { useWorkflow } from "../workflow";
import { isInactive, isKunde } from "./kundenData";
import { KundeAvatar } from "./KundenList";
import { openedOf } from "./kundenOpened";
import { angeboteRows, type Angebot } from "./angeboteData";

/**
 * Home → Bestand → Angebote (Figma Wino 8534:80816): every offer in the standard table, built like Bestand →
 * Verträge. Versicherer (one logo with its name, up to three logos, more = "N Versicherer"), Angebotsworkflow,
 * Versicherungsnehmer (opens the partner file), Status, Schritt (x/y + step), Schritt seit (yellow clock when it
 * waits), Deckung. Hot filters Alle / Zuletzt geöffnet / Häufigsten geöffnet by the Versicherungsnehmer's file.
 */

type Hot = "zuletzt" | "haeufig";
const HOT: { id: Hot | null; label: string }[] = [
  { id: null, label: "Alle" },
  { id: "zuletzt", label: "Zuletzt geöffnet" },
  { id: "haeufig", label: "Häufigsten geöffnet" },
];

function Insurers({ list }: { list: Angebot["versicherer"] }) {
  if (list.length > 3)
    return (
      <span className="ag-insurers">
        <img className="vt-logo" src={multi} alt="" width={40} height={40} />
        {list.length} Versicherer
      </span>
    );
  return (
    <span className="ag-insurers" title={list.map((v) => v.name).join(", ")}>
      {list.map((v) => (
        <img key={v.name} className="vt-logo" src={v.logo} alt={list.length > 1 ? v.name : ""} width={40} height={40} />
      ))}
      {list.length === 1 ? list[0].name : null}
    </span>
  );
}

export function AngeboteList() {
  const { ashleyConverted, openPartner } = useWorkflow();
  const [hot, setHot] = useState<Hot | null>(null);
  const all = useMemo(() => angeboteRows(ashleyConverted), [ashleyConverted]);
  const rows = all.filter((r) => {
    const id = r.kunde.id;
    // Same opening history as Kunden (kundenOpened.ts): opened at all / opened 8 times or more.
    return hot === "zuletzt" ? !!openedOf(id) : hot === "haeufig" ? (openedOf(id)?.count ?? 0) >= 8 : true;
  });
  const open = (r: Angebot) => r.kunde.id && openPartner(r.kunde.id);

  const columns: DmsColumn<Angebot>[] = [
    {
      key: "versicherer",
      label: "Versicherer",
      width: "minmax(156px, 156fr)",
      text: (r) => r.versicherer.map((v) => v.name).join(" "),
      render: (r) => <Insurers list={r.versicherer} />,
    },
    {
      key: "workflow",
      label: "Angebotsworkflow",
      width: "minmax(223px, 223fr)",
      text: (r) => `${r.sparte} ${r.von} ${r.bis}`,
      render: (r) => (
        <div className="vt-insurer">
          <span className="kd-lines">
            {r.sparte}
            <br />
            {r.von} - {r.bis}
          </span>
          <button type="button" className="cell-open" aria-label={`Angebot ${r.id} öffnen`} onClick={() => open(r)}>
            <img src={a.openTab} alt="" width={16} height={16} />
          </button>
        </div>
      ),
    },
    {
      key: "nehmer",
      label: "Versicherungsnehmer",
      width: "minmax(313px, 313fr)",
      text: (r) => `${r.kunde.name} ${r.kunde.sub}`,
      className: "kd-kunde",
      render: (r) => (
        <div className={r.kunde.unpaid ? "kd-person unpaid" : "kd-person"}>
          <KundeAvatar company={r.kunde.company} kunde={isKunde(r.kunde)} />
          <span className="kd-copy">
            {r.kunde.unpaid ? <small className="kd-alert">Abonnement nicht bezahlt</small> : null}
            <strong>
              {r.kunde.locked ? <img src={a.hnLock} alt="Gesperrt" width={12} height={12} /> : null}
              {r.kunde.name}
            </strong>
            {r.kunde.sub && !r.kunde.company ? <small>{r.kunde.sub}</small> : null}
          </span>
          <button type="button" className="cell-open" aria-label={`${r.kunde.name} öffnen`} onClick={() => open(r)}>
            <img src={a.openTab} alt="" width={16} height={16} />
          </button>
        </div>
      ),
    },
    {
      key: "status",
      label: "Status",
      width: "minmax(119px, 119fr)",
      text: (r) => r.status,
      render: (r) => <span className={`ag-status ${r.status.toLowerCase()}`}>{r.status}</span>,
    },
    {
      key: "schritt",
      label: "Schritt",
      width: "minmax(240px, 240fr)",
      text: (r) => (r.status === "Abgelehnt" ? r.schrittLabel : `${r.schritt}/${r.schritte} ${r.schrittLabel}`),
      render: (r) =>
        r.status === "Abgelehnt" ? (
          <span className="ag-step rejected">
            <span className="ag-step-n">-</span>
            {r.schrittLabel}
          </span>
        ) : (
          <span className="ag-step">
            <span className="ag-step-n">
              {r.schritt}/{r.schritte}
            </span>
            {r.schrittLabel}
          </span>
        ),
    },
    {
      key: "seit",
      label: "Schritt Seit",
      width: "minmax(170px, 170fr)",
      text: (r) => r.seit,
      render: (r) => (
        <span className="ag-seit">
          {r.seit}
          {r.wartet ? <img src={a.onhold} alt="Wartet seit über zwei Wochen" title="Wartet seit über zwei Wochen" width={22} height={22} /> : null}
        </span>
      ),
    },
    {
      key: "deckung",
      label: "Deckung",
      width: "minmax(210px, 210fr)",
      text: (r) => r.deckung,
      render: (r) => <span className="kd-lines ag-deckung">{r.deckung}</span>,
    },
  ];

  const hotLabel = HOT.find((h) => h.id === hot)?.label;

  return (
    <section className="kd-page">
      <header className="kd-head">
        <h1>
          Angebote <span>{rows.length.toLocaleString("de-DE")} Ergebnisse</span>
        </h1>
        <div className="kd-head-actions">
          <div className="kd-hot" role="group" aria-label="Schnellfilter">
            {HOT.map((h) => (
              <button type="button" key={h.label} className={hot === h.id ? "kd-hot-pill active" : "kd-hot-pill"} onClick={() => setHot(h.id)}>
                {hot === h.id ? <img src={a.tick} alt="" width={12} height={12} /> : null}
                {h.label}
              </button>
            ))}
          </div>
        </div>
      </header>
      {hot && hotLabel ? (
        <div className="mb-ant-filterbar">
          <div className="mb-ant-bubbles">
            <button type="button" className="mb-ant-bubble" onClick={() => setHot(null)}>
              {hotLabel}
              <img src={a.iconCloseDark} alt={`Filter ${hotLabel} entfernen`} width={12} height={12} />
            </button>
          </div>
        </div>
      ) : null}
      <DmsTable
        key={hot ?? "alle"}
        rows={rows}
        columns={columns}
        rowKey={(r) => r.key}
        label="Angebote"
        unit="Angebote"
        rowClass={(r) => ["kd-row", r.kunde.unpaid ? "unpaid" : "", isInactive(r.kunde) ? "inactive" : ""].join(" ")}
      />
    </section>
  );
}
