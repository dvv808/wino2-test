import * as a from "../assets/index";
import { useWorkflow } from "../workflow";
import { member, slugOf, TEAM } from "../manager/hrmTeam";
import { contactOf } from "../manager/MitarbeiterCard";
import { partnerKind, partnerKindText, type PartnerId } from "../person/partners";
import { STATUS_LABEL, statusOf } from "./chatStore";
import { partnerById, workflowRows, type TagRef } from "./chatTags";

/** Opens what a tag or Wino link points at: the partner file, its Maklermandat, the Freigabe, the Mitarbeiter tab. */
export function useOpenTag() {
  const { openPartner, openPersonArea, openFreigabe, openMitarbeiter } = useWorkflow();
  return (ref: TagRef) => {
    if (ref.kind === "partner") openPartner(ref.id as PartnerId);
    else if (ref.kind === "vertrag") {
      openPartner(ref.id as PartnerId);
      openPersonArea("maklermandat");
    } else if (ref.kind === "mitarbeiter") openMitarbeiter(ref.id);
    else {
      const wf = workflowRows().find((w) => w.id === ref.id);
      if (wf) openFreigabe(wf.waiting.id, wf.lead.partner.name);
    }
  };
}

const age = (born?: string) => {
  const m = born ? /(\d{2})\.(\d{2})\.(\d{4})/.exec(born) : null;
  if (!m) return "";
  const now = new Date();
  let years = now.getFullYear() - Number(m[3]);
  if (now.getMonth() + 1 < Number(m[2]) || (now.getMonth() + 1 === Number(m[2]) && now.getDate() < Number(m[1]))) years -= 1;
  return ` (${years})`;
};

const STATUS_TEXT = { offen: "Offen", abgeschlossen: "Fertig", abgelehnt: "Zurückgesetzt" } as const;
const code = (name: string) => {
  const parts = name.split(" ");
  return `${(parts[parts.length - 1] ?? "").slice(0, 2)}${(parts[0] ?? "").slice(0, 2)}`.toUpperCase();
};

/**
 * System preview of a tag / Wino link (Figma "System Preview: Partner" / "Workflow"): left the photo or icon in the
 * ring with a chip, right name, details and small tiles. Click opens it. Unknown targets render nothing (Fallback).
 */
export function TagPreview({ tagRef }: { tagRef: TagRef }) {
  const open = useOpenTag();
  const card = cardOf(tagRef);
  if (!card) return null;
  return (
    <button type="button" className="ch-preview" onClick={() => open(tagRef)} title={`${card.title} öffnen`}>
      <span className="ch-preview-side">
        <span className="ch-preview-photo">
          <img className="ring" src={a.ogAvatarRing} alt="" />
          <span className={card.photo ? "disc photo" : "disc"}>
            <img src={card.photo ?? card.icon} alt="" />
          </span>
        </span>
        <span className="ch-preview-chip">{card.chip}</span>
      </span>
      <span className="ch-preview-main">
        <strong>{card.title}</strong>
        {card.lines.map((line) => (
          <span key={line} className="ch-preview-line">
            {line}
          </span>
        ))}
        {card.status ? (
          <span className="ch-preview-line">
            Status: <span className={`ch-preview-status ${card.status}`}>{STATUS_TEXT[card.status]}</span>
          </span>
        ) : null}
        <span className="ch-preview-tiles">
          {card.tiles.map((t) => (
            <span key={t.label} className="ch-preview-tile">
              <small>{t.label}</small>
              <b>
                {t.photo ? <img src={t.photo} alt="" /> : null}
                {t.value}
              </b>
            </span>
          ))}
        </span>
      </span>
    </button>
  );
}

type Card = {
  title: string;
  chip: string;
  photo?: string;
  icon: string;
  lines: string[];
  status?: keyof typeof STATUS_TEXT;
  tiles: { label: string; value: string; photo?: string }[];
};

function cardOf(ref: TagRef): Card | null {
  if (ref.kind === "partner" || ref.kind === "vertrag") {
    const p = partnerById(ref.id);
    if (!p) return null;
    const company = p.fileKind === "company";
    const kind = partnerKindText(partnerKind(p)) || (company ? "Unternehmen" : "Privatperson");
    if (ref.kind === "vertrag") {
      const valid = partnerKind(p) === "kunde";
      return {
        title: "Maklervereinbarung",
        chip: "Vertrag",
        icon: a.iconBrokerContract,
        lines: [p.name],
        status: valid ? "abgeschlossen" : "offen",
        tiles: [
          { label: "Partner", value: kind },
          { label: "Bestandteile", value: "4" },
          { label: "Gültigkeit", value: valid ? "Gültig" : "Entwurf" },
        ],
      };
    }
    return {
      title: p.name,
      chip: company ? "Konzern" : kind,
      icon: company ? a.companyBlank : a.clientBlank,
      lines: [p.phone, p.email].filter((x): x is string => Boolean(x)),
      tiles: company
        ? [
            { label: "Firmenbuch", value: p.fn ?? "–" },
            { label: "Akt-Nr.", value: p.fileId },
            { label: "Ort", value: p.address?.[1]?.split(" ").slice(1).join(" ") || "–" },
          ]
        : [
            { label: "Geburtsdatum", value: p.born ? `${p.born}${age(p.born)}` : "–" },
            { label: "Akt-Nr.", value: p.fileId },
            { label: "Ort", value: p.address?.[1]?.split(" ").slice(1).join(" ") || "–" },
          ],
    };
  }
  if (ref.kind === "mitarbeiter") {
    const m = TEAM.find((x) => slugOf(x.name) === ref.id) ?? member(ref.label);
    if (!m) return null;
    const { phone, mail } = contactOf(m);
    return {
      title: m.name,
      chip: m.role.length > 24 ? "Mitarbeiter" : m.role,
      photo: m.photo || undefined,
      icon: a.clientBlank,
      lines: [phone, mail].filter(Boolean),
      tiles: [
        { label: "Abteilung", value: m.abteilung || "–" },
        { label: "Standort", value: "Schladming" },
        { label: "Status", value: STATUS_LABEL[statusOf(m.name)] },
      ],
    };
  }
  const wf = workflowRows().find((w) => w.id === ref.id);
  if (!wf) return null;
  const req = wf.lead.requester;
  return {
    title: `${wf.lead.art} ${wf.lead.partner.name}`,
    chip: "Workflow",
    icon: a.moduleWorkflow,
    lines: [`${wf.code} · Schritt: ${wf.waiting.stepLabel ?? wf.waiting.schritt}`],
    status: wf.status,
    tiles: [
      { label: "Datum", value: wf.lead.date },
      { label: "Bearbeiter", value: code(req.name), photo: req.photo },
      { label: "Aufgaben", value: String(wf.rows.filter((r) => !r.pending).length) },
    ],
  };
}
