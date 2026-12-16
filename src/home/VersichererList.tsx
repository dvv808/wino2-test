import { useMemo, useState } from "react";
import * as a from "../assets/index";
import linkShare from "../assets/insurers/link-share.svg";
import star from "../assets/insurers/star.svg";
import { DmsTable, type DmsColumn } from "../dms/ui";
import { useWorkflow } from "../workflow";
import { versichererRows, type VersichererRow } from "./versichererData";

/**
 * Home → Bestand → Versicherer (Figma Wino 8534:82038): every insurer with its Direktionen in the standard table.
 * Star = Favorit (only the first row of an insurer), Kontaktperson with "+N weitere" (opens the others in the cell),
 * Links as light-blue chips. Hot filters Alle / Favoriten / Partnerschaft.
 */

type Hot = "favoriten" | "partner";
const HOT: { id: Hot | null; label: string }[] = [
  { id: null, label: "Alle" },
  { id: "favoriten", label: "Favoriten" },
  { id: "partner", label: "Mit Partnerschaft" },
];

export function VersichererList() {
  const { setHomeNav } = useWorkflow();
  const all = useMemo(() => versichererRows(), []);
  const [hot, setHot] = useState<Hot | null>(null);
  const [favs, setFavs] = useState<Set<string>>(() => new Set(all.filter((r) => r.first && r.partner).map((r) => r.versicherer)));
  const [open, setOpen] = useState<Set<string>>(new Set());
  const rows = all.filter((r) => (hot === "favoriten" ? favs.has(r.versicherer) : hot === "partner" ? r.partner : true));

  const toggle = (set: Set<string>, key: string) => {
    const next = new Set(set);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  };
  const dash = <span className="vs-dash">-</span>;

  const columns: DmsColumn<VersichererRow>[] = [
    {
      key: "versicherer",
      label: "Versicherer",
      width: "minmax(232px, 232fr)",
      text: (r) => `${r.versicherer}${r.partner ? "" : " Keine Partnerschaft"}`,
      render: (r) => (
        <div className={r.first ? "vs-insurer" : "vs-insurer more"}>
          {r.first ? (
            <button
              type="button"
              className={favs.has(r.versicherer) ? "vs-star on" : "vs-star"}
              aria-label={favs.has(r.versicherer) ? `${r.versicherer} aus Favoriten entfernen` : `${r.versicherer} zu Favoriten`}
              aria-pressed={favs.has(r.versicherer)}
              onClick={() => setFavs((f) => toggle(f, r.versicherer))}
            >
              <img src={star} alt="" width={18} height={18} />
            </button>
          ) : (
            <span className="vs-star" />
          )}
          {r.first ? <img className="vt-logo" src={r.logo} alt="" width={40} height={40} /> : <span className="vs-logo-gap" />}
          {r.first ? (
            <span className="kd-lines vs-name">
              <strong>{r.versicherer}</strong>
              {r.partner ? null : <small>Keine Partnerschaft</small>}
            </span>
          ) : (
            <span className="vs-name" />
          )}
          <button
            type="button"
            className="cell-open"
            aria-label={`${r.versicherer} öffnen`}
            title={`Verträge bei ${r.versicherer}`}
            onClick={() => setHomeNav({ area: "Bestand", page: "Verträge" })}
          >
            <img src={a.openTab} alt="" width={16} height={16} />
          </button>
        </div>
      ),
    },
    { key: "direktion", label: "Direktion", width: "minmax(172px, 172fr)", text: (r) => r.direktion, render: (r) => r.direktion || dash },
    {
      key: "kontakt",
      label: "Kontaktperson",
      width: "minmax(408px, 408fr)",
      text: (r) => r.kontakte.map((k) => `${k.name} ${k.rolle} ${k.phone} ${k.mail}`).join(" "),
      render: (r) => {
        if (!r.kontakte.length) return dash;
        const expanded = open.has(r.key);
        const shown = expanded ? r.kontakte : r.kontakte.slice(0, 1);
        return (
          <div className="vs-kontakt">
            <div className="vs-kontakt-list">
              {shown.map((k, i) => (
                <span className="kd-lines" key={i}>
                  {k.name} ({k.rolle})
                  <br />
                  {k.phone}, {k.mail}
                </span>
              ))}
            </div>
            {r.kontakte.length > 1 ? (
              <button type="button" className="vs-more" aria-expanded={expanded} onClick={() => setOpen((o) => toggle(o, r.key))}>
                {expanded ? "Weniger" : `+${r.kontakte.length - 1} weitere`}
              </button>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "links",
      label: "Links",
      width: "minmax(458px, 458fr)",
      text: (r) => r.links.join(" "),
      render: (r) =>
        r.links.length ? (
          <div className="vs-links">
            {r.links.map((l) => (
              <button type="button" className={l === "Maklerportal" ? "vs-link portal" : "vs-link"} key={l} title={`${l} von ${r.versicherer} öffnen`}>
                <img src={linkShare} alt="" width={13} height={13} />
                {l}
              </button>
            ))}
          </div>
        ) : (
          dash
        ),
    },
    { key: "id", label: "ID", width: "minmax(137px, 137fr)", text: (r) => r.id, render: (r) => r.id || dash },
  ];

  const hotLabel = HOT.find((h) => h.id === hot)?.label;
  return (
    <section className="kd-page">
      <header className="kd-head">
        <h1>
          Versicherer <span>{rows.length.toLocaleString("de-DE")} Ergebnisse</span>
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
      <DmsTable key={hot ?? "alle"} rows={rows} columns={columns} rowKey={(r) => r.key} label="Versicherer" unit="Versicherer" rowClass={(r) => (r.partner ? "kd-row vs-row" : "kd-row vs-row nopartner")} />
    </section>
  );
}
