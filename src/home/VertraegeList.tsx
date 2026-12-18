import { useMemo, useState } from "react";
import * as a from "../assets/index";
import eigen from "../assets/insurers/ak-eigen.svg";
import fremd from "../assets/insurers/ak-fremd.svg";
import konvertiert from "../assets/insurers/ak-konvertiert.svg";
import { DmsTable, type DmsColumn } from "../dms/ui";
import { TEAM } from "../manager/hrmTeam";
import type { PartnerId } from "../person/partners";
import { useWorkflow } from "../workflow";
import { isInactive, isKunde, kuerzel } from "./kundenData";
import { KundeAvatar } from "./KundenList";
import { openedOf } from "./kundenOpened";
import { openVertragTab } from "./vertragTabs";
import { setTerminTabActive } from "../termine/termine";
import { vertraegeRows, type Annahme, type Vertrag } from "./vertraegeData";

/**
 * Home → Bestand → Verträge (Figma Wino 8534:79712): every contract in the standard table, built like Bestand →
 * Kunden. Hot filters Alle / Zuletzt geöffnet / Häufigsten geöffnet (by the Versicherungsnehmer's file); the open
 * icon and the Versicherungsnehmer open that partner file.
 */

type Hot = "zuletzt" | "haeufig";
const HOT: { id: Hot | null; label: string }[] = [
  { id: null, label: "Alle" },
  { id: "zuletzt", label: "Zuletzt geöffnet" },
  { id: "haeufig", label: "Häufigsten geöffnet" },
];
const ANNAHME_ICON: Record<Annahme, string> = { Eigen: eigen, Fremd: fremd, "Fremd konvertiert": konvertiert };

function Person({ name }: { name: string }) {
  const photo = TEAM.find((m) => m.name === name)?.photo;
  return (
    <span className="kd-berater" title={name}>
      <span className="emp-avatar">
        <img src={photo || a.clientBlank} alt="" />
        <img className="emp-dot" src={a.statusDot} alt="" />
      </span>
      {kuerzel(name)}
    </span>
  );
}

/** `partner`: only that partner's contracts (partner file → Verträge → Vertragsliste), without the hot filters and the
    Versicherungsnehmer column. */
export function VertraegeList({ partner }: { partner?: PartnerId } = {}) {
  const { ashleyConverted, openPartner } = useWorkflow();
  const [hot, setHot] = useState<Hot | null>(null);
  const all = useMemo(() => vertraegeRows(ashleyConverted).filter((r) => !partner || r.kunde.id === partner), [ashleyConverted, partner]);
  const rows = all.filter((r) => {
    const id = r.kunde.id;
    // Same opening history as Kunden (kundenOpened.ts): opened at all / opened 8 times or more.
    return hot === "zuletzt" ? !!openedOf(id) : hot === "haeufig" ? (openedOf(id)?.count ?? 0) >= 8 : true;
  });
  const open = (r: Vertrag) => r.kunde.id && openPartner(r.kunde.id);
  // The open icon: the Vertrag as its own tab in the Versicherungsnehmer's file (Figma Wino 8940:68764).
  const openVertrag = (r: Vertrag) => {
    if (!r.kunde.id) return;
    openPartner(r.kunde.id);
    setTerminTabActive(r.kunde.id, false);
    openVertragTab(r.kunde.id, r.key);
  };

  const allColumns: DmsColumn<Vertrag>[] = [
    {
      key: "versicherer",
      label: "Versicherer / Polizze",
      width: "minmax(210px, 210fr)",
      text: (r) => `${r.versicherer} ${r.polizze}`,
      render: (r) => (
        <div className="vt-insurer">
          <img className="vt-logo" src={r.logo} alt="" width={40} height={40} />
          <span className="kd-lines">
            {r.versicherer}
            <br />
            {r.polizze}
          </span>
          <button type="button" className="cell-open" aria-label={`Vertrag ${r.id} öffnen`} onClick={() => openVertrag(r)}>
            <img src={a.openTab} alt="" width={16} height={16} />
          </button>
        </div>
      ),
    },
    {
      key: "vertrag",
      label: "Vertrag / Laufzeit",
      width: "minmax(194px, 194fr)",
      text: (r) => `${r.sparte} ${r.von} ${r.bis}`,
      render: (r) => (
        <span className="kd-lines">
          {r.sparte}
          <br />
          {r.von} - {r.bis}
        </span>
      ),
    },
    {
      key: "status",
      label: "Status",
      width: "minmax(148px, 148fr)",
      text: (r) => r.status,
      render: (r) => <span className={`vt-status ${r.status.toLowerCase()}`}>{r.status}</span>,
    },
    {
      key: "annahme",
      label: "Annahme­kennzeichen",
      width: "minmax(197px, 197fr)",
      text: (r) => r.annahme,
      render: (r) => (
        <span className="vt-annahme">
          <img src={ANNAHME_ICON[r.annahme]} alt="" width={18} height={18} />
          {r.annahme}
        </span>
      ),
    },
    { key: "beschreibung", label: "Beschreibung", width: "minmax(256px, 256fr)", text: (r) => r.beschreibung, render: (r) => <span className="kd-lines">{r.beschreibung}</span> },
    { key: "berater", label: "Kundenberater", width: "minmax(182px, 182fr)", text: (r) => `${kuerzel(r.berater)} ${r.berater}`, render: (r) => <Person name={r.berater} /> },
    { key: "betreuer", label: "Vertragsbetreuer", width: "minmax(182px, 182fr)", text: (r) => `${kuerzel(r.betreuer)} ${r.betreuer}`, render: (r) => <Person name={r.betreuer} /> },
    {
      key: "nehmer",
      label: "Versicherungsnehmer",
      width: "minmax(314px, 314fr)",
      text: (r) => `${r.kunde.name} ${r.kunde.sub}`,
      className: "kd-kunde",
      render: (r) => (
        <button type="button" className="kd-person vt-nehmer" onClick={() => open(r)}>
          <KundeAvatar company={r.kunde.company} kunde={isKunde(r.kunde)} />
          <span className="kd-copy">
            {r.kunde.unpaid ? <small className="kd-alert">Abonnement nicht bezahlt</small> : null}
            <strong>
              {r.kunde.locked ? <img src={a.hnLock} alt="Gesperrt" width={12} height={12} /> : null}
              {r.kunde.name}
            </strong>
            {r.kunde.sub && !r.kunde.company ? <small>{r.kunde.sub}</small> : null}
          </span>
        </button>
      ),
    },
    { key: "id", label: "ID", width: "minmax(110px, 110fr)", text: (r) => r.id },
  ];

  const columns = partner ? allColumns.filter((c) => c.key !== "nehmer") : allColumns;
  const hotLabel = HOT.find((h) => h.id === hot)?.label;

  return (
    <section className="kd-page">
      <header className="kd-head">
        <h1>
          {partner ? "Vertragsliste" : "Verträge"} <span>{rows.length.toLocaleString("de-DE")} Ergebnisse</span>
        </h1>
        {partner ? null : (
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
        )}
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
        label="Verträge"
        unit="Verträge"
        rowClass={(r) => ["kd-row", r.kunde.unpaid ? "unpaid" : "", isInactive(r.kunde) ? "inactive" : ""].join(" ")}
      />
    </section>
  );
}
