import * as a from "../assets/index";
import { FILE_PARTNERS, listedPartners, partnerKind, partnerKindText, type FilePartner, type PartnerId } from "../person/partners";
import { DEMO_REQUESTS, STAMMDATEN_REQUESTS, groupRequestRows, statusOfGroup, type RequestRow, type RequestStatus } from "../manager/requests";
import { TEAM, isEmployee, slugOf } from "../manager/hrmTeam";

/**
 * Chat tagging & linking (Figma Wino 5936:100325 "Tagging & Verlinkung"). What can be tagged with "@": Person
 * (Partner and Mitarbeiter), Vertrag (the Maklervereinbarung of a partner) and Workflow. Everything else is shared as a
 * link. In the message text a tag is stored as `@[kind:id|Label]`; links are plain URLs.
 */

export type TagKind = "partner" | "mitarbeiter" | "workflow" | "vertrag";
export type TagRef = { kind: TagKind; id: string; label: string };
export type TagEntry = TagRef & { sub: string; photo?: string; icon?: string; search: string };

export const KIND_LABEL: Record<TagKind, string> = { partner: "Partner", mitarbeiter: "Mitarbeiter", workflow: "Workflow", vertrag: "Vertrag" };

const allPartners = (): FilePartner[] => {
  const seen = new Map<string, FilePartner>();
  for (const p of [...Object.values(FILE_PARTNERS), ...listedPartners()]) if (!seen.has(p.id)) seen.set(p.id, p);
  return [...seen.values()];
};

export const partnerById = (id: string) => allPartners().find((p) => p.id === id);

/** One workflow per request group (Maklervereinbarung and Stammdaten), numbered like the Figma "WF-332A". */
export function workflowRows() {
  return groupRequestRows([...DEMO_REQUESTS, ...STAMMDATEN_REQUESTS]).map((group, i) => {
    const lead = group[0];
    const waiting = group.find((row) => !row.pending && row.status === "offen") ?? lead;
    return { id: lead.group, code: `WF-${330 + i}${"ABCD"[i % 4]}`, lead, waiting, status: statusOfGroup(group) as RequestStatus, rows: group as RequestRow[] };
  });
}

/** Everything that can be tagged, for the "@" suggestions. */
export function tagCatalog(): TagEntry[] {
  const partners = allPartners().map((p): TagEntry => {
    const company = p.fileKind === "company";
    return { kind: "partner", id: p.id, label: p.name, sub: `Partner · ${partnerKindText(partnerKind(p)) || (company ? "Unternehmen" : "Privatperson")}`, icon: company ? a.companyBlank : a.clientBlank, search: `${p.name} partner ${p.fileId}` };
  });
  const vertraege = allPartners().map((p): TagEntry => ({ kind: "vertrag", id: p.id, label: `Maklervereinbarung ${p.name}`, sub: "Vertrag", icon: a.iconBrokerContract, search: `maklervereinbarung vertrag ${p.name}` }));
  const team = TEAM.filter(isEmployee).map((m): TagEntry => ({ kind: "mitarbeiter", id: slugOf(m.name), label: m.name, sub: m.role.startsWith("Mitarbeiter") ? "Mitarbeiter" : m.role, photo: m.photo, search: `${m.name} ${m.role} mitarbeiter` }));
  const workflows = workflowRows().map((w): TagEntry => ({ kind: "workflow", id: w.id, label: `${w.code}: ${w.lead.art} ${w.lead.partner.name}`, sub: "Workflow", icon: a.moduleWorkflow, search: `${w.code} ${w.lead.art} ${w.lead.partner.name} workflow` }));
  return [...workflows, ...partners, ...team, ...vertraege];
}

export const findTag = (ref: Pick<TagRef, "kind" | "id">) => tagCatalog().find((t) => t.kind === ref.kind && t.id === ref.id);

// ---------------------------------------------------------------- recent tags ("Last 3 used terms")

const RECENT_KEY = "wino.chat.recentTags";
export function recentTags(viewer: string): TagEntry[] {
  let refs: TagRef[] = [];
  try {
    refs = (JSON.parse(localStorage.getItem(RECENT_KEY) ?? "{}") as Record<string, TagRef[]>)[viewer] ?? [];
  } catch {
    refs = [];
  }
  const catalog = tagCatalog();
  const found = refs.map((r) => catalog.find((t) => t.kind === r.kind && t.id === r.id)).filter((t): t is TagEntry => Boolean(t));
  if (found.length >= 3) return found.slice(0, 3);
  // Nothing used yet: a workflow, a partner and a colleague (as in Figma).
  const fill = [catalog.find((t) => t.kind === "workflow"), catalog.find((t) => t.kind === "partner" && t.id === "lunixo"), catalog.find((t) => t.kind === "mitarbeiter" && t.label !== viewer)];
  return [...found, ...fill.filter((t): t is TagEntry => Boolean(t) && !found.some((f) => f.kind === t!.kind && f.id === t!.id))].slice(0, 3);
}
export function rememberTag(viewer: string, ref: TagRef) {
  try {
    const all = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "{}") as Record<string, TagRef[]>;
    const list = [ref, ...(all[viewer] ?? []).filter((r) => !(r.kind === ref.kind && r.id === ref.id))].slice(0, 3);
    localStorage.setItem(RECENT_KEY, JSON.stringify({ ...all, [viewer]: list }));
  } catch {
    // not remembered
  }
}

/** Suggestions for "@query": no query → last 3 used; the longer the query, the narrower the list. */
export function suggest(viewer: string, query: string): TagEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return recentTags(viewer);
  const words = q.split(/\s+/);
  return tagCatalog()
    .filter((t) => !(t.kind === "mitarbeiter" && t.label === viewer) && words.every((w) => t.search.toLowerCase().includes(w)))
    .sort((x, y) => Number(!x.label.toLowerCase().startsWith(q)) - Number(!y.label.toLowerCase().startsWith(q)))
    .slice(0, 6);
}

// ---------------------------------------------------------------- text

export type Segment = { type: "text"; text: string } | { type: "tag"; ref: TagRef } | { type: "link"; url: string };

const TOKEN = /@\[(partner|mitarbeiter|workflow|vertrag):([^|\]]+)\|([^\]]+)\]/g;
const URL = /\b((?:https?:\/\/|www\.)[^\s<]+|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:at|de|com|ch|org|net|io|demo)(?:\/[^\s<]*)?)/gi;

export const tagToken = (ref: TagRef) => `@[${ref.kind}:${ref.id}|${ref.label}]`;

/** Splits a message into text, tags and links. */
export function parseText(text: string): Segment[] {
  const out: Segment[] = [];
  const pushText = (chunk: string) => {
    let from = 0;
    for (const m of chunk.matchAll(URL)) {
      const at = m.index ?? 0;
      if (at > from) out.push({ type: "text", text: chunk.slice(from, at) });
      // Trailing punctuation is not part of the link.
      const url = m[0].replace(/[.,;:!?)]+$/, "");
      out.push({ type: "link", url });
      from = at + url.length;
    }
    if (from < chunk.length) out.push({ type: "text", text: chunk.slice(from) });
  };
  let from = 0;
  for (const m of text.matchAll(TOKEN)) {
    const at = m.index ?? 0;
    if (at > from) pushText(text.slice(from, at));
    out.push({ type: "tag", ref: { kind: m[1] as TagKind, id: m[2], label: m[3] } });
    from = at + m[0].length;
  }
  if (from < text.length) pushText(text.slice(from));
  return out;
}

/** The text as people read it (tags as their label): for previews and search. */
export const displayText = (text: string) => text.replace(TOKEN, (_, _k, _i, label: string) => label);
export const tagsOf = (text: string) => parseText(text).filter((s): s is Extract<Segment, { type: "tag" }> => s.type === "tag").map((s) => s.ref);
export const linksOf = (text: string) => parseText(text).filter((s): s is Extract<Segment, { type: "link" }> => s.type === "link").map((s) => s.url);

/** A Wino link (this prototype's own address): what it points at, for the system preview. */
export function winoTarget(url: string): TagRef | null {
  const hash = url.includes("#") ? url.slice(url.indexOf("#")) : "";
  const isWino = /localhost|wino2-test|studiovalentino|^#/.test(url);
  if (!isWino || !hash) return null;
  const parts = hash.replace(/^#\/?/, "").split("/");
  if (parts[0] === "mitarbeiter" && parts[1]) {
    const m = TEAM.find((x) => slugOf(x.name) === parts[1]);
    return m ? { kind: "mitarbeiter", id: parts[1], label: m.name } : null;
  }
  if (parts[0] === "person" && parts[1]) {
    const p = allPartners().find((x) => x.slug === parts[1] || x.id === parts[1]);
    if (!p) return null;
    return parts[2] === "maklermandat" ? { kind: "vertrag", id: p.id, label: `Maklervereinbarung ${p.name}` } : { kind: "partner", id: p.id, label: p.name };
  }
  return null;
}

export type { PartnerId };
