import { useMemo, useState, type ReactNode } from "react";
import * as a from "../assets/index";
import { DmsTable, type DmsColumn } from "../dms/ui";
import type { PanelSection } from "../dms/TableFilter";
import { openedOf } from "./kundenOpened";
import { isInactive, isKunde, kuerzel, kundenRows, type Kunde } from "./kundenData";
import { useWorkflow } from "../workflow";
import { TEAM, member } from "../manager/hrmTeam";

/**
 * Home → Bestand → Kunden (Figma 8534:82498): every customer in one standard table (DmsTable, Status zu Rechnungen
 * look, a filter per column). The real partner files open in a new tab; the rest are demo rows. Hot filters
 * Alle / Zuletzt geöffnet / Häufigsten geöffnet; an active one shows as a bubble under them.
 */

type Hot = "zuletzt" | "haeufig";
const HOT: { id: Hot | null; label: string }[] = [
  { id: null, label: "Alle" },
  { id: "zuletzt", label: "Zuletzt geöffnet" },
  { id: "haeufig", label: "Häufigsten geöffnet" },
];

/** Partner icon: dark with the Winter badge for a Kunde, light grey otherwise. */
export function KundeAvatar({ company, kunde }: { company: boolean; kunde: boolean }) {
  return (
    <span className={kunde ? "kd-avatar kunde" : "kd-avatar"}>
      <img src={kunde ? a.avatarBgDark : a.avatarBg} alt="" />
      <img className="glyph" src={company ? a.companyBlank : a.clientBlank} alt="" />
      {kunde ? <img className="kd-badge" src={a.kundeBadge} alt="Winter Kunde" /> : null}
    </span>
  );
}

function chipClass(tag: string) {
  if (tag.startsWith("Interessent")) return "chip";
  if (tag.startsWith("Einfache")) return "chip einfach";
  return "chip kunde";
}

export function KundenList() {
  const { ashleyConverted, openPartner } = useWorkflow();
  const [hot, setHot] = useState<Hot | null>(null);
  const all = useMemo(() => kundenRows(ashleyConverted), [ashleyConverted]);
  // Zuletzt / Häufigsten geöffnet (Figma 8562:68215 / 8562:71989): the opened files as card rows, newest / most
  // opened first (openings are recorded in openPartner, kundenOpened.ts).
  const opened = all.filter((r) => openedOf(r.id));
  const rows =
    hot === "zuletzt"
      ? [...opened].sort((x, y) => openedOf(y.id)!.last - openedOf(x.id)!.last)
      : hot === "haeufig"
        ? [...opened].sort((x, y) => openedOf(y.id)!.count - openedOf(x.id)!.count || x.name.localeCompare(y.name, "de"))
        : all;
  // Every row is a Wino file (demo customers are registered at start), so it opens like any partner.
  const open = (r: Kunde) => r.id && openPartner(r.id);

  const kundeCell = (r: Kunde) => (
    <div className={r.unpaid ? "kd-person unpaid" : "kd-person"}>
      <KundeAvatar company={r.company} kunde={isKunde(r)} />
      <span className="kd-copy">
        {r.unpaid ? <small className="kd-alert">Abonnement nicht bezahlt</small> : null}
        <strong>
          {r.locked ? <img src={a.hnLock} alt="Gesperrt" width={12} height={12} /> : null}
          {r.name}
        </strong>
        {r.sub ? <small>{r.sub}</small> : null}
      </span>
      <button type="button" className="cell-open" aria-label={`${r.name} öffnen`} onClick={() => open(r)}>
        <img src={a.openTab} alt="" width={16} height={16} />
      </button>
    </div>
  );
  const tagsCell = (r: Kunde) => (
    <span className="kd-tags">
      {r.tags.map((tag) => {
        const [main, until] = tag.split(" bis ");
        return (
          <span className={chipClass(tag)} key={tag}>
            {main}
            {until ? <small> bis {until}</small> : null}
          </span>
        );
      })}
    </span>
  );
  const panels = useMemo(() => kundenPanels(all), [all]);

  const columns: DmsColumn<Kunde>[] = [
    {
      key: "kunde",
      label: "Kunde",
      width: "minmax(314px, 314fr)",
      text: (r) => `${r.name} ${r.sub}`,
      className: "kd-kunde",
      render: kundeCell,
      panel: panels.kunde,
    },
    {
      key: "adresse",
      label: "Adresse",
      width: "minmax(187px, 187fr)",
      text: (r) => `${r.street} ${r.city}`,
      panel: panels.adresse,
      render: (r) => (
        <span className="kd-lines">
          {r.street}
          <br />
          {r.city}
        </span>
      ),
    },
    {
      key: "typ",
      label: "Partner Typ",
      width: "minmax(190px, 190fr)",
      text: (r) => r.tags.join(" "),
      render: tagsCell,
      panel: panels.typ,
    },
    { key: "konzern", label: "Konzern", width: "minmax(168px, 168fr)", text: (r) => r.konzern, panel: panels.konzern },
    { key: "familie", label: "Familie", width: "minmax(168px, 168fr)", text: (r) => r.familie, panel: panels.familie },
    {
      key: "berater",
      label: "Kundenberater",
      width: "minmax(170px, 170fr)",
      text: (r) => `${kuerzel(r.berater)} ${r.berater}`,
      panel: panels.berater,
      render: (r) => {
        const photo = TEAM.find((m) => m.name === r.berater)?.photo;
        return (
          <span className="kd-berater" title={r.berater}>
            <span className="emp-avatar">
              <img src={photo || a.clientBlank} alt="" />
              <img className="emp-dot" src={a.statusDot} alt="" />
            </span>
            {kuerzel(r.berater)}
          </span>
        );
      },
    },
    { key: "id", label: "ID", width: "minmax(123px, 123fr)", text: (r) => r.kundenNr, noFilter: true },
  ];

  const hotLabel = HOT.find((h) => h.id === hot)?.label;

  return (
    <section className="kd-page">
      <header className="kd-head">
        <h1>
          Kunden <span>{rows.length.toLocaleString("de-DE")} Ergebnisse</span>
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
      {hot ? (
        <KundenCards rows={rows} caption={hot === "zuletzt" ? "Zuletzt geöffnet" : "Am häufigsten geöffnet"} icon={hot === "zuletzt" ? a.history : undefined} kunde={kundeCell} tags={tagsCell} />
      ) : (
      <DmsTable rows={rows} columns={columns} rowKey={(r) => r.key} label="Kunden" unit="Kunden" rowClass={(r) => ["kd-row", r.unpaid ? "unpaid" : "", isInactive(r) ? "inactive" : ""].join(" ")} />
      )}
    </section>
  );
}

/**
 * Zuletzt / Häufigsten geöffnet (Figma 8562:68215, 8562:71989): no table head, the files as 812px rounded card rows
 * (Kunde, Adresse, Partner Typ, ID) under a caption, centred.
 */
function KundenCards({ rows, caption, icon, kunde, tags }: { rows: Kunde[]; caption: string; icon?: string; kunde: (r: Kunde) => ReactNode; tags: (r: Kunde) => ReactNode }) {
  return (
    <div className="kd-cards">
      <p className="kd-cards-caption">
        {icon ? <img src={icon} alt="" width={18} height={18} /> : null}
        {caption}
      </p>
      {rows.length ? (
        <div className="kd-cards-list" role="list" aria-label={caption}>
          {rows.map((r) => (
            <div key={r.key} role="listitem" className={["kd-card", r.unpaid ? "unpaid" : "", isInactive(r) ? "inactive" : ""].join(" ")}>
              <div className="kd-card-cell kd-kunde">{kunde(r)}</div>
              <div className="kd-card-cell">
                <span className="kd-lines">
                  {r.street}
                  <br />
                  {r.city}
                </span>
              </div>
              <div className="kd-card-cell">{tags(r)}</div>
              <div className="kd-card-cell">{r.kundenNr}</div>
            </div>
          ))}
        </div>
      ) : (
        <p className="dms-empty">Noch keine Kunden geöffnet.</p>
      )}
    </div>
  );
}

/* ---------- Filter panels (Figma Wino 23581:139685) ---------- */

const de = (x: string, y: string) => x.localeCompare(y, "de");
/** Geburtsdatum as ISO (persons only: "05.03.1992 (vulgo …)"). */
function bornIso(r: Kunde) {
  const m = r.company ? null : r.sub.match(/^(\d{2})\.(\d{2})\.(\d{4})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}
const plzOf = (r: Kunde) => r.city.replace(/^[A-Z]{1,2}\s+/, "");
const ortOf = (r: Kunde) => plzOf(r).replace(/^\d+\s*/, "");
const LAND: Record<string, string> = { A: "Österreich", D: "Deutschland", CH: "Schweiz", I: "Italien" };
const landOf = (r: Kunde) => LAND[r.city.match(/^([A-Z]{1,2})\s/)?.[1] ?? "A"] ?? "Österreich";
const mainTag = (tag: string) => tag.split(" bis ")[0].replace(/^★\s*/, "");
const isVip = (r: Kunde) => r.tags.some((t) => t.startsWith("★"));

function kundenPanels(rows: Kunde[]): Record<"kunde" | "adresse" | "typ" | "konzern" | "familie" | "berater", PanelSection<Kunde>[]> {
  const plz = [...new Set(rows.map(plzOf).filter(Boolean))].sort(de);
  const orte = [...new Set(rows.map(ortOf).filter(Boolean))].sort(de);
  const typen = [...new Set(rows.flatMap((r) => r.tags.map(mainTag)))].sort(de);
  const berater = [...new Set(rows.map((r) => r.berater))];
  const aussen = (name: string) => member(name)?.abteilung === "Kundenberater";
  const leer = (get: (r: Kunde) => string, title: string): PanelSection<Kunde>[] => [
    { kind: "sort", title: `Sortieren nach ${title}`, asc: "Aufsteigend (A bis Z)", desc: "Absteigend (Z bis A)", compare: (x, y) => (get(x) ? (get(y) ? de(get(x), get(y)) : -1) : get(y) ? 1 : 0) },
    {
      kind: "radio",
      title: `Filtern nach ${title}`,
      options: [
        { value: "alle", label: "Alle" },
        { value: "leer", label: "Ist leer", test: (r) => !get(r).trim() },
        { value: "voll", label: "Ist nicht leer", test: (r) => !!get(r).trim() },
      ],
    },
  ];
  return {
    kunde: [
      { kind: "sort", title: "Sortieren nach Kunde", asc: "Aufsteigend (A bis Z)", desc: "Absteigend (Z bis A)", compare: (x, y) => de(x.name, y.name) },
      {
        kind: "checks",
        title: "Filtern nach Personentyp",
        // Figma: "Hier kommen noch Typen hinzu, bitte Platzhalter lassen" (Dolrist, Dinitasentis).
        options: [
          { value: "privat", label: "Privatperson", icon: a.clientBlank },
          { value: "firma", label: "Unternehmen", icon: a.companyBlank },
          { value: "dolrist", label: "Dolrist" },
          { value: "dinitasentis", label: "Dinitasentis" },
        ],
        test: (r, v) => (v === "privat" ? !r.company : v === "firma" ? r.company : false),
      },
      { kind: "text", title: "Benutzerdefinierte Auswahl", text: (r) => r.name },
      {
        kind: "sort",
        title: "Sortieren nach Geburtsdatum",
        asc: "Aufsteigend (Neueste)",
        desc: "Absteigend (Älteste)",
        compare: (x, y) => {
          const bx = bornIso(x);
          const by = bornIso(y);
          return bx ? (by ? by.localeCompare(bx) : -1) : by ? 1 : 0;
        },
      },
      { kind: "date", title: "Filtern nach Geburtsdatum", date: bornIso },
    ],
    adresse: [
      { kind: "sort", title: "Sortieren nach PLZ", asc: "Aufsteigend (0 bis 9)", desc: "Absteigend (9 bis 0)", compare: (x, y) => de(plzOf(x), plzOf(y)) },
      {
        kind: "checks",
        title: "Filtern nach Land",
        options: [
          { value: "Österreich", label: "Österreich", icon: a.tfFlagAt },
          { value: "Deutschland", label: "Deutschland", icon: a.tfFlagDe },
          { value: "Schweiz", label: "Schweiz", icon: a.tfFlagCh },
          { value: "Italien", label: "Italien", icon: a.tfFlagIt },
        ],
        test: (r, v) => landOf(r) === v,
      },
      {
        kind: "checks",
        title: "Filtern nach PLZ",
        search: true,
        options: plz.map((p) => ({ value: p, label: p })),
        groups: orte.map((o) => ({ label: o, values: plz.filter((p) => p.replace(/^\d+\s*/, "") === o) })),
        test: (r, v) => plzOf(r) === v,
      },
    ],
    typ: [
      { kind: "sort", title: "Sortieren nach Partnertyp", asc: "Aufsteigend (A bis Z)", desc: "Absteigend (Z bis A)", compare: (x, y) => de(mainTag(x.tags[0] ?? ""), mainTag(y.tags[0] ?? "")) },
      { kind: "checks", title: "Filtern nach Partnertyp", options: typen.map((t) => ({ value: t, label: t })), test: (r, v) => r.tags.some((t) => mainTag(t) === v) },
      {
        kind: "radio",
        title: "Filtern nach Partnertyp-Status",
        options: [
          { value: "alle", label: "Alle", icon: a.tfStatusAll },
          { value: "aktiv", label: "Aktiv", icon: a.tfStatusActive, test: (r) => !isInactive(r) },
          { value: "inaktiv", label: "Inaktiv", icon: a.tfStatusInactive, test: (r) => isInactive(r) },
        ],
      },
      {
        kind: "radio",
        title: "Filtern nach VIP Status",
        options: [
          { value: "alle", label: "Alle" },
          { value: "vip", label: "VIP", icon: a.tfVip, test: isVip },
          { value: "kein", label: "Kein VIP", test: (r) => !isVip(r) },
        ],
      },
    ],
    konzern: leer((r) => r.konzern, "Konzernname"),
    familie: leer((r) => r.familie, "Familienname"),
    berater: [
      { kind: "sort", title: "Sortieren nach Kundenberater", asc: "Aufsteigend (A bis Z)", desc: "Absteigend (Z bis A)", compare: (x, y) => de(kuerzel(x.berater), kuerzel(y.berater)) },
      {
        kind: "checks",
        title: "Filtern nach Kundenberater",
        search: true,
        options: berater.map((name) => ({
          value: name,
          label: kuerzel(name),
          node: (
            <span className="emp-avatar tf-avatar">
              <img src={member(name)?.photo || a.clientBlank} alt="" />
              <img className="emp-dot" src={a.statusDot} alt="" />
            </span>
          ),
        })),
        groups: [
          { label: "Aussendienst", values: berater.filter(aussen) },
          { label: "Innendienst", values: berater.filter((n) => !aussen(n)) },
        ],
        test: (r, v) => r.berater === v,
      },
    ],
  };
}
