import { useEffect, useState } from "react";
import { ABTEILUNGEN, TEAM, isAbteilung, member } from "./hrmTeam";

/**
 * HRM → Settings → Organigramm. Its main job: who may grant holidays (Urlaub genehmigen).
 * H1 = Geschäftsführung (one group). H2 = the Abteilungen, all on the same level under H1.
 * H3 = "Weitere": people who work for the company but are not part of it. Five base groups always exist (Externe,
 * Ehemalige Mitarbeiter, Ehemalige externe Kooperationspartner, Bewerber aktiv / ehemalig); H3 people are Mitglied only.
 * People of a group are Mitglied; some hold Führung functions (Vorgesetzter, Leiter, Leiter Stv.), one person can hold
 * several (Philip Winter: Leiter and Vorgesetzter). Every H1 / H2 group always has a Vorgesetzter and a Leiter slot.
 * Admin → HRM Admin → Organigramm Berechtigungen reads the same groups (base Berechtigung per level + extras).
 */

export type OrgLevel = 1 | 2 | 3;
export type OrgRole = "mitglied" | "vorgesetzter" | "leiter" | "leiterStv";
/** A Führung function; a person without one is plain Mitglied. */
export type OrgFn = Exclude<OrgRole, "mitglied">;
export type OrgPerson = { name: string; fns: OrgFn[]; /** Mitglied of the group; a Vorgesetzter can hold the function without being Mitglied. */ member: boolean; /** Not on the payroll: only in H3 groups. */ extern?: boolean; info?: string };
export type OrgGroup = { id: string; level: OrgLevel; /** H3 base groups: always there, not deletable. */ fixed?: boolean; name: string; people: OrgPerson[]; /** Admin: Berechtigungen of this group only, on top of its Ebene. */ extras: string[]; /** H2 only: Einsatzbereich Innendienst / Außendienst, or "ohne" (none). Unterabteilungen take their Abteilung's. */ dienst?: Dienst | "ohne"; /** H2 only: the Unternehmensbereich (H1 id) of an Abteilung, or the Abteilung (H2 id) of an Unterabteilung. */ parent?: string };

/**
 * Aufbauorganisation: Unternehmensbereich (H1, e.g. Geschäftsführung) → optional Einsatzbereich (Innendienst /
 * Außendienst) → Abteilung (H2) → Unterabteilung (H2 with an Abteilung as parent).
 */
export type Dienst = "Innendienst" | "Außendienst";
export const DIENSTE: Dienst[] = ["Innendienst", "Außendienst"];
/** An Unterabteilung: an H2 group whose parent is another H2 group. */
export const parentAbteilung = (group: OrgGroup): OrgGroup | null => {
  if (group.level !== 2 || !group.parent) return null;
  const parent = S.groups.find((g) => g.id === group.parent);
  return parent && parent.level === 2 ? parent : null;
};
export const isUnterabteilung = (group: OrgGroup) => Boolean(parentAbteilung(group));
/** An Abteilung added right under a Unternehmensbereich (HRM Settings "+" on it): the H1 id it sits in, else null. */
export const directBereichOf = (group: OrgGroup): string | null =>
  group.level === 2 && group.parent && S.groups.some((g) => g.id === group.parent && g.level === 1) ? group.parent : null;
export const unterabteilungenOf = (groups: OrgGroup[], id: string) => groups.filter((g) => g.level === 2 && g.parent === id);
export function dienstOf(group: OrgGroup): Dienst | null {
  if (group.level !== 2) return null;
  const parent = parentAbteilung(group);
  if (parent) return dienstOf(parent);
  if (group.dienst === "ohne") return null;
  return group.dienst ?? (/Kundenberater/.test(group.name) ? "Außendienst" : "Innendienst");
}
/** The Unternehmensbereich (H1) an Abteilung / Unterabteilung belongs to: its own parent, else the first H1. */
export function bereichOf(group: OrgGroup): OrgGroup | null {
  if (group.level === 1) return group;
  if (group.level !== 2) return null;
  const parent = parentAbteilung(group);
  if (parent) return bereichOf(parent);
  return S.groups.find((g) => g.id === group.parent && g.level === 1) ?? S.groups.find((g) => g.level === 1) ?? null;
}

/**
 * A dated place in the Organigramm (Mitarbeiter → Beschäftigung → Organigramm): Mitglied of a group and / or a
 * Führung function there, from `von` until `bis` (empty = open). Switching Abteilung ends one Zuordnung and starts
 * the next. The Organigramm shows what is valid today.
 */
export type Zuordnung = { id: string; gruppe: string; member: boolean; fns: OrgFn[]; von: string; bis: string };

export const ROLE_LABEL: Record<OrgRole, string> = { mitglied: "Mitglied", vorgesetzter: "Vorgesetzter", leiter: "Leiter", leiterStv: "Leiter Stv." };
export const ROLES: OrgRole[] = ["mitglied", "vorgesetzter", "leiter", "leiterStv"];
export const FNS: OrgFn[] = ["vorgesetzter", "leiter", "leiterStv"];
/** Every H1 / H2 group always has these functions. */
export const REQUIRED_FNS: OrgFn[] = ["vorgesetzter", "leiter"];
export const isLead = (person: OrgPerson) => person.fns.length > 0;
export const hasRole = (person: OrgPerson, role: OrgRole) => (role === "mitglied" ? person.member : person.fns.includes(role));

export const LEVEL_LABEL: Record<OrgLevel, string> = { 1: "H1", 2: "H2", 3: "H3" };

/**
 * Admin: one catalogue of Berechtigungen, given in three places:
 * Ebene (global, inherited by every group there), Gruppe (on top), Typ (Mitarbeiter or a Führung function).
 * A Typ Berechtigung is scoped: it applies only to the groups where the person holds that function, not to every
 * group – and you need not be Mitglied of the group. Leiter Stv. always handle the Urlaub of their group.
 */
export const BERECHTIGUNGEN: { id: string; label: string; hint: string }[] = [
  { id: "vollzugriff", label: "Vollzugriff HRM", hint: "Alle HRM-Bereiche sehen und bearbeiten" },
  { id: "urlaub", label: "Urlaub genehmigen", hint: "Urlaubsanträge bearbeiten" },
  { id: "dms", label: "DMS Zugriff", hint: "Ordner im DMS auswählen oder Alle" },
  { id: "antraege", label: "Anträge der Gruppe sehen", hint: "Urlaub, Homeoffice, Krankenstand der Gruppe" },
  { id: "kalender", label: "Kalender der Gruppe sehen", hint: "Termine und Abwesenheiten der Gruppe" },
  { id: "dokumente", label: "Dokumente der Gruppe sehen", hint: "HR-Dokumente der Gruppenmitglieder" },
  { id: "listen", label: "HRM Listen sehen", hint: "Dashboard & Listen im HRM" },
  { id: "anlegen", label: "Mitarbeiter anlegen", hint: "Neue Mitarbeiter und Bewerber anlegen" },
  { id: "personal", label: "Personalverrechnung", hint: "Gehälter und Abrechnungen" },
];
export const permLabel = (id: string) => BERECHTIGUNGEN.find((b) => b.id === id)?.label ?? id;

/** Typ layer: Mitarbeiter (every Mitglied) and the Führung functions of the Organigramm dropdown. */
export const TYPES: { role: OrgRole; label: string; group: "Mitarbeiter" | "Führung" }[] = [
  { role: "mitglied", label: "Mitarbeiter", group: "Mitarbeiter" },
  { role: "vorgesetzter", label: "Vorgesetzter", group: "Führung" },
  { role: "leiter", label: "Leiter", group: "Führung" },
  { role: "leiterStv", label: "Leiter Stv.", group: "Führung" },
];
/** Fixed rule: a Leiter Stv. may always handle the Urlaub of the group they stand in for (only that group). */
export const AUTO_TYPE_PERMS: Partial<Record<OrgRole, string[]>> = { leiterStv: ["urlaub"] };

/** Where a Berechtigung is given: "level:2", "group:<id>", "type:leiter". */
export type PermScope = string;
/** DMS Zugriff per scope: every folder, or the chosen folder ids. */
export type DmsAccess = "all" | string[];

let counter = 0;
const newId = () => `org-${Date.now().toString(36)}-${counter++}`;

function seed(): OrgGroup[] {
  const groups: OrgGroup[] = [];
  const top = ABTEILUNGEN.find((dept) => dept.name === "Unternehmensführung");
  const BOSS = "Philip Winter";
  groups.push({
    id: "h1",
    level: 1,
    name: "Geschäftsführung",
    // Geschäftsführung = Unternehmensführung plus Silvia Fischbacher (also Leiterin Schaden & Leistung).
    people: [...(top?.people ?? []), "Silvia Fischbacher"].map((name) => ({
      name,
      fns: name === BOSS ? ["vorgesetzter", "leiter"] : name === "Wolfgang Stadlhofer" ? ["leiterStv"] : [],
      member: true,
    })),
    extras: [],
  });
  for (const dept of ABTEILUNGEN) {
    if (!isAbteilung(dept) || dept === top) continue;
    const people: OrgPerson[] = dept.people.map((name) => ({ name, fns: [], member: true }));
    const give = (name: string, fn: OrgFn) => {
      const inGroup = people.find((p) => p.name === name);
      if (inGroup) inGroup.fns = [...new Set([...inGroup.fns, fn])];
      else people.unshift({ name, fns: [fn], member: false });
    };
    for (const line of dept.lead) {
      const [kind, who] = line.split(":").map((part) => part.trim());
      if (!who || !member(who)) continue;
      give(who, /vorgesetzt/i.test(kind) ? "vorgesetzter" : "leiter");
    }
    // KFZ: Silvia Fischbacher (Leiterin Schaden & Leistung) is Vorgesetzte, Reinhard Fritz Leiter Stv.
    if (dept.name === "Fachabteilung KFZ-Versicherungen") {
      give("Silvia Fischbacher", "vorgesetzter");
      give("Reinhard Fritz", "leiterStv");
    }
    // Every Abteilung has a Leiter and a Vorgesetzter: without a named Leiter the first Mitglied leads,
    // without a Vorgesetzter it is the Geschäftsführer (who need not be Mitglied).
    if (!people.some((p) => p.fns.includes("leiter"))) {
      const first = people.find((p) => !p.fns.length);
      if (first) first.fns = ["leiter"];
    }
    if (!people.some((p) => p.fns.includes("vorgesetzter"))) give(BOSS, "vorgesetzter");
    // Bigger teams have a Stellvertretung: the first plain Mitglied.
    if (people.length >= 6 && dept.name !== "Fachabteilung KFZ-Versicherungen") {
      const stv = people.find((p) => !p.fns.length);
      if (stv) stv.fns = ["leiterStv"];
    }
    // Each employee is Mitglied of one group only: Silvia Fischbacher is Mitglied of the Geschäftsführung and
    // leads Schaden & Leistung without being Mitglied there.
    if (dept.name === "Schaden & Leistung") {
      const silvia = people.find((p) => p.name === "Silvia Fischbacher");
      if (silvia) silvia.member = false;
    }
    groups.push({ id: `h2-${groups.length}`, level: 2, name: dept.name, people, extras: [] });
  }
  // H3 "Weitere": these five always exist (cannot be deleted); everyone in them is Mitglied only.
  const ext = (name: string, info: string): OrgPerson => ({ name, fns: [], member: true, extern: true, info });
  groups.push(
    { id: "h3-extern", level: 3, fixed: true, name: "Externe \"Mitarbeiter\" / Kooperationspartner", people: [ext("Richard Zechmann", "Kooperationspartner"), ext("Thomas Reingruber", "Kooperationspartner")], extras: [] },
    { id: "h3-ehemalig", level: 3, fixed: true, name: "Ehemalige Mitarbeiter (Abteilung)", people: [ext("Lindner Paul", "Ehemals Kundenberater"), ext("Hofmann Eva", "Ehemals Office-Management")], extras: [] },
    { id: "h3-ehemalig-extern", level: 3, fixed: true, name: "Ehemalige externe Kooperationspartner (Abteilung)", people: [ext("Wieser Thomas", "Ehemals freier Vermittler")], extras: [] },
    { id: "h3-bewerber", level: 3, fixed: true, name: "Bewerber (aktiv)", people: [ext("Benjamin Atkinson", "Bewerber"), ext("Lena Hofbauer", "Bewerber"), ext("Maximilian Steiner", "Bewerber Potential")], extras: [] },
    { id: "h3-bewerber-ehemalig", level: 3, fixed: true, name: "Bewerber (ehemalig)", people: [ext("Pichler Sandra", "Bewerbung 2025")], extras: [] },
  );
  return groups;
}

type OrgStore = {
  groups: OrgGroup[];
  /** Global Berechtigungen per Ebene, inherited by every group of that Ebene. */
  levels: Record<OrgLevel, string[]>;
  types: Record<OrgRole, string[]>;
  dms: Record<PermScope, DmsAccess>;
  /** Per person: their dated Zuordnungen (only once edited; before that they are read from the groups). */
  zuordnungen?: Record<string, Zuordnung[]>;
  /** Einsatzbereich names as renamed in HRM Settings (the ids stay Innendienst / Außendienst). */
  dienstNames?: Partial<Record<Dienst, string>>;
  listeners: Set<() => void>;
};
/** One store per page, kept on globalThis so a hot reload of this module never splits it (buttons and lists stay in sync). */
const S: OrgStore = ((globalThis as { __winoOrganigramm?: OrgStore }).__winoOrganigramm ??= {
  groups: seed(),
  levels: { 1: ["vollzugriff", "dms"], 2: ["antraege", "kalender", "listen"], 3: [] },
  types: { mitglied: [], vorgesetzter: ["urlaub"], leiter: ["urlaub"], leiterStv: [] },
  dms: { "level:1": "all" },
  listeners: new Set(),
});
const notify = () => S.listeners.forEach((listener) => listener());
/** The shown name of an Einsatzbereich (renamable in HRM Settings); "Außendienst" reads "Aussendienst" as in Figma. */
export const dienstLabel = (d: Dienst | null) => (d ? S.dienstNames?.[d] ?? (d === "Außendienst" ? "Aussendienst" : d) : "Ohne Einsatzbereich");

/**
 * Demo of a planned move (Wino - Concepts 21848:50853): a member of Fachabteilung Betriebliche Vorsorge moves to the
 * Kundenberater on 01.05.2027. Today's membership stays; the Organigramm shows them as a dashed card in Kundenberater.
 */
(function seedPlannedMove() {
  if (S.zuordnungen && Object.values(S.zuordnungen).some((list) => list.some((z) => z.id === "z-plan-demo"))) return;
  const from = S.groups.find((g) => g.name === "Fachabteilung Betriebliche Vorsorge");
  const to = S.groups.find((g) => g.name === "Kundenberater");
  const who = from?.people.find((p) => p.member && !p.fns.length) ?? from?.people.find((p) => p.member);
  if (!from || !to || !who) return;
  S.zuordnungen = {
    ...(S.zuordnungen ?? {}),
    [who.name]: [
      { id: `z-${from.id}`, gruppe: from.id, member: true, fns: who.fns, von: "01.05.2012", bis: "30.04.2027" },
      { id: "z-plan-demo", gruppe: to.id, member: true, fns: [], von: "01.05.2027", bis: "" },
    ],
  };
})();

/** Everyone with a planned (not yet started) Zuordnung in this group: shown dashed, "ab …, derzeit: …". */
export function plannedIn(groupId: string): { name: string; z: Zuordnung; current: string; currentId: string }[] {
  const out: { name: string; z: Zuordnung; current: string; currentId: string }[] = [];
  for (const [name, list] of Object.entries(S.zuordnungen ?? {})) {
    const z = list.find((x) => x.gruppe === groupId && zStatus(x) === "geplant");
    if (!z) continue;
    const now = list.find((x) => x.member && zStatus(x) === "aktiv");
    out.push({ name, z, current: S.groups.find((g) => g.id === now?.gruppe)?.name ?? "", currentId: now?.gruppe ?? "" });
  }
  return out;
}

/** A planned move of a person out of their current group: the Mitgliedschaft that starts later elsewhere. */
export function plannedMoveOf(name: string, fromGroup: string): { von: string; target: string; targetId: string } | null {
  const z = (S.zuordnungen?.[name] ?? []).find((x) => x.member && x.gruppe !== fromGroup && zStatus(x) === "geplant");
  if (!z) return null;
  return { von: z.von, target: S.groups.find((g) => g.id === z.gruppe)?.name ?? "", targetId: z.gruppe };
}

function set(next: OrgGroup[]) {
  S.groups = next;
  notify();
}

function useStore<T>(read: () => T): T {
  const [, setTick] = useState(0);
  useEffect(() => {
    const listener = () => setTick((n) => n + 1);
    S.listeners.add(listener);
    return () => {
      S.listeners.delete(listener);
    };
  }, []);
  return read();
}

export const useOrganigramm = () => useStore(() => S.groups);
export const useLevelPerms = () => useStore(() => S.levels);
export const useTypePerms = () => useStore(() => S.types);
export const useDmsAccess = () => useStore(() => S.dms);

/** dd.mm.yyyy → yyyy-mm-dd (comparable), empty when incomplete. */
export const isoDate = (date: string) => {
  const [d, m, y] = date.split(".");
  return y && m && d && y.length === 4 ? `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}` : "";
};
const todayIso = () => new Date().toISOString().slice(0, 10);
/** Valid today: started (or no start) and not ended yet. */
export const isActive = (z: Zuordnung, day = todayIso()) => (!isoDate(z.von) || isoDate(z.von) <= day) && (!isoDate(z.bis) || isoDate(z.bis) >= day);
export const zStatus = (z: Zuordnung, day = todayIso()): "aktiv" | "geplant" | "beendet" =>
  isoDate(z.von) && isoDate(z.von) > day ? "geplant" : isoDate(z.bis) && isoDate(z.bis) < day ? "beendet" : "aktiv";

/** The person's Zuordnungen: as saved, else today's places in H1 / H2 starting at their Eintritt. */
export function zuordnungenOf(name: string, eintritt: string): Zuordnung[] {
  const saved = S.zuordnungen?.[name];
  if (saved) return saved;
  return S.groups
    .filter((g) => g.level !== 3)
    .flatMap((g) => g.people.filter((p) => p.name === name).map((p) => ({ id: `z-${g.id}`, gruppe: g.id, member: p.member, fns: p.fns, von: eintritt, bis: "" })));
}
export const useZuordnungen = (name: string, eintritt: string) => useStore(() => zuordnungenOf(name, eintritt));

/**
 * Saves the person's Zuordnungen and puts what is valid today into the Organigramm (H1 / H2; H3 is untouched).
 * Several Zuordnungen in the same group merge (Mitglied plus functions).
 */
export function saveZuordnungen(name: string, list: Zuordnung[]) {
  S.zuordnungen = { ...(S.zuordnungen ?? {}), [name]: list };
  const active = list.filter((z) => isActive(z));
  const next = S.groups.map((g) => {
    if (g.level === 3) return g;
    const mine = active.filter((z) => z.gruppe === g.id);
    const others = g.people.filter((p) => p.name !== name);
    if (!mine.length) return { ...g, people: others };
    const old = g.people.find((p) => p.name === name);
    const person: OrgPerson = {
      ...(old ?? { name }),
      name,
      member: mine.some((z) => z.member),
      fns: FNS.filter((fn) => mine.some((z) => z.fns.includes(fn))),
    };
    return { ...g, people: old ? g.people.map((p) => (p.name === name ? person : p)) : [...others, person] };
  });
  set(next);
}

/**
 * Each employee is Mitglied of exactly one group: becoming Mitglied in one group ends the membership everywhere
 * else (they keep their functions there; without a function they leave that group). H3 (Extern, Bewerber) has no
 * status at all, so it is never touched.
 */
function claimMember(next: OrgGroup[], id: string, name: string): OrgGroup[] {
  return next.map((g) =>
    g.id === id || g.level === 3
      ? g
      : { ...g, people: g.people.map((p) => (p.name === name ? { ...p, member: false } : p)).filter((p) => p.member || p.fns.length) },
  );
}
/** The group where someone is Mitglied (other than the given one). */
export const memberOf = (name: string, except?: string) => S.groups.find((g) => g.level !== 3 && g.id !== except && g.people.some((p) => p.name === name && p.member)) ?? null;

/**
 * HRM Settings edits reach the rest of Wino: an Abteilung (H2) renamed / added / deleted here is renamed / added /
 * removed in `ABTEILUNGEN` and on its people (`TEAM[].abteilung`), which the HRM side nav, filters, Mitarbeiter cards
 * and lists read. The Organigramm views (Wissen, Profil, Beschäftigung, Admin) read this store directly.
 */
function syncAbteilung(oldName: string, newName: string | null) {
  const at = ABTEILUNGEN.findIndex((d) => d.name === oldName && isAbteilung(d));
  if (newName === null) {
    if (at >= 0) {
      // Its people stay visible under "Ohne Abteilung" until they get a new one.
      const [gone] = ABTEILUNGEN.splice(at, 1);
      ABTEILUNGEN.find((d) => d.ohne)?.people.push(...gone.people);
    }
    for (const m of TEAM) if (m.abteilung === oldName) m.abteilung = "";
    return;
  }
  if (at >= 0) ABTEILUNGEN[at].name = newName;
  else if (!ABTEILUNGEN.some((d) => d.name === newName)) {
    const bewerber = ABTEILUNGEN.findIndex((d) => !isAbteilung(d));
    ABTEILUNGEN.splice(bewerber < 0 ? ABTEILUNGEN.length : bewerber, 0, { name: newName, lead: [], people: [] });
  }
  for (const m of TEAM) if (m.abteilung === oldName) m.abteilung = newName;
}

const patch = (id: string, change: (group: OrgGroup) => OrgGroup) => set(S.groups.map((group) => (group.id === id ? change(group) : group)));

export const org = {
  rename: (id: string, name: string) => {
    const g = S.groups.find((x) => x.id === id);
    if (g?.level === 2 && name.trim()) syncAbteilung(g.name, name);
    patch(id, (x) => ({ ...x, name }));
  },
  setDienst: (id: string, dienst: Dienst | "ohne") => patch(id, (g) => ({ ...g, dienst })),
  /**
   * Drag & drop in HRM Settings: moves an Abteilung into an Einsatzbereich ("ohne" = none), before `before` (another
   * Abteilung) or at the end of that Einsatzbereich.
   */
  moveUnit: (id: string, dienst: Dienst | "ohne", before?: string, bereich?: string) => {
    const moving = S.groups.find((g) => g.id === id);
    if (!moving || id === before) return;
    const rest = S.groups.filter((g) => g.id !== id);
    const moved = { ...moving, dienst: bereich ? ("ohne" as const) : dienst, parent: bereich };
    let at = before ? rest.findIndex((g) => g.id === before) : -1;
    if (at < 0) {
      const same = rest
        .map((g, i) => [g, i] as const)
        .filter(([g]) => g.level === 2 && !parentAbteilung(g) && (bereich ? directBereichOf(g) === bereich : !directBereichOf(g) && (dienstOf(g) ?? "ohne") === dienst));
      const last = same.length ? same[same.length - 1][1] : rest.map((g) => g.level).lastIndexOf(2);
      at = last + 1;
    }
    set([...rest.slice(0, at), moved, ...rest.slice(at)]);
  },
  renameDienst: (d: Dienst, name: string) => {
    S.dienstNames = { ...(S.dienstNames ?? {}), [d]: name };
    notify();
  },
  /** Removes an Einsatzbereich: its Abteilungen move to "Ohne Einsatzbereich". */
  removeDienst: (d: Dienst) => set(S.groups.map((g) => (g.level === 2 && !parentAbteilung(g) && dienstOf(g) === d ? { ...g, dienst: "ohne" } : g))),
  /** Organisationseinheit bearbeiten: name, Unternehmensbereich / Abteilung (parent) and Einsatzbereich in one go. */
  updateUnit: (id: string, next: { name: string; parent?: string; dienst?: Dienst | "ohne" }) =>
    patch(id, (g) => ({ ...g, name: next.name, ...(g.level === 2 ? { parent: next.parent, ...(next.dienst ? { dienst: next.dienst } : {}) } : {}) })),
  addGroup: (level: 2 | 3) => {
    const group: OrgGroup = { id: newId(), level, name: level === 2 ? "Neue Abteilung" : "Neue Gruppe", people: [], extras: [] };
    set([...S.groups, group]);
    return group.id;
  },
  /** Organisationseinheit anlegen (HRM Settings): Unternehmensbereich (H1), Abteilung or Unterabteilung (H2). */
  addUnit: (unit: { art: "bereich" | "abteilung" | "unterabteilung"; name: string; parent?: string; dienst?: Dienst | "ohne" }) => {
    const group: OrgGroup =
      unit.art === "bereich"
        ? { id: newId(), level: 1, name: unit.name, people: [], extras: [] }
        : unit.art === "abteilung"
          ? { id: newId(), level: 2, name: unit.name, people: [], extras: [], parent: unit.parent, dienst: unit.dienst ?? "ohne" }
          : { id: newId(), level: 2, name: unit.name, people: [], extras: [], parent: unit.parent };
    if (group.level === 2) syncAbteilung(group.name, group.name);
    // An Unterabteilung goes right after its Abteilung (and its other Unterabteilungen); everything else at the end.
    const at = unit.art === "unterabteilung" ? S.groups.reduce((last, g, i) => (g.id === unit.parent || g.parent === unit.parent ? i : last), -1) : -1;
    set(at < 0 ? [...S.groups, group] : [...S.groups.slice(0, at + 1), group, ...S.groups.slice(at + 1)]);
    return group.id;
  },
  /** Deleting an Abteilung takes its Unterabteilungen with it; a Unternehmensbereich keeps its Abteilungen (they fall back to the first one). */
  removeGroup: (id: string) => {
    const gone = S.groups.find((g) => g.id === id);
    if (gone?.level === 2) syncAbteilung(gone.name, null);
    org.removeGroupRaw(id);
  },
  removeGroupRaw: (id: string) => set(S.groups.filter((g) => (g.id !== id && !(g.level === 2 && g.parent === id && S.groups.find((x) => x.id === id)?.level === 2)) || g.fixed)),
  addPerson: (id: string, person: OrgPerson) => {
    const g = S.groups.find((x) => x.id === id);
    if (!g || g.people.some((p) => p.name === person.name)) return;
    const added = S.groups.map((x) => (x.id === id ? { ...x, people: [...x.people, person] } : x));
    set(person.member ? claimMember(added, id, person.name) : added);
  },
  /** Swap a person in place (keeps the functions). */
  replacePerson: (id: string, name: string, next: OrgPerson) => {
    const g = S.groups.find((x) => x.id === id);
    const old = g?.people.find((p) => p.name === name);
    if (!g || !old || g.people.some((p) => p.name === next.name)) return;
    const swapped = S.groups.map((x) => (x.id === id ? { ...x, people: x.people.map((p) => (p.name === name ? { ...next, fns: p.fns, member: p.member } : p)) } : x));
    set(old.member ? claimMember(swapped, id, next.name) : swapped);
  },
  removePerson: (id: string, name: string) => patch(id, (g) => ({ ...g, people: g.people.filter((p) => p.name !== name) })),
  /** Someone who is not Mitglied and loses the last function leaves the group (they held nothing else there). */
  setFns: (id: string, name: string, fns: OrgFn[]) =>
    patch(id, (g) => ({
      ...g,
      people: g.people
        .map((p) => (p.name === name ? { ...p, fns: FNS.filter((fn) => fns.includes(fn)) } : p))
        .filter((p) => p.member || p.fns.length),
    })),
  setMember: (id: string, name: string, member: boolean) => {
    const next = S.groups.map((g) => (g.id === id ? { ...g, people: g.people.map((p) => (p.name === name ? { ...p, member: member || !p.fns.length } : p)) } : g));
    set(member ? claimMember(next, id, name) : next);
  },
  /** Fill a function slot: the person gets it (added to the group if not in it yet). */
  assign: (id: string, person: OrgPerson, fn: OrgFn) =>
    patch(id, (g) =>
      g.people.some((p) => p.name === person.name)
        ? { ...g, people: g.people.map((p) => (p.name === person.name ? { ...p, fns: FNS.filter((f) => f === fn || p.fns.includes(f)) } : p)) }
        : { ...g, people: [{ ...person, fns: [fn], member: false }, ...g.people] },
    ),
  addGroupPerm: (id: string, perm: string) => patch(id, (g) => (g.extras.includes(perm) ? g : { ...g, extras: [...g.extras, perm] })),
  removeGroupPerm: (id: string, perm: string) => patch(id, (g) => ({ ...g, extras: g.extras.filter((e) => e !== perm) })),
  /** Added to the Ebene: every group there inherits it, so it leaves the groups' own list. */
  addLevelPerm: (level: OrgLevel, perm: string) => {
    if (S.levels[level].includes(perm)) return;
    S.levels = { ...S.levels, [level]: [...S.levels[level], perm] };
    set(S.groups.map((g) => (g.level === level ? { ...g, extras: g.extras.filter((e) => e !== perm) } : g)));
  },
  removeLevelPerm: (level: OrgLevel, perm: string) => {
    S.levels = { ...S.levels, [level]: S.levels[level].filter((p) => p !== perm) };
    notify();
  },
  addTypePerm: (role: OrgRole, perm: string) => {
    if (S.types[role].includes(perm)) return;
    S.types = { ...S.types, [role]: [...S.types[role], perm] };
    notify();
  },
  removeTypePerm: (role: OrgRole, perm: string) => {
    S.types = { ...S.types, [role]: S.types[role].filter((p) => p !== perm) };
    notify();
  },
  setDms: (scope: PermScope, access: DmsAccess) => {
    S.dms = { ...S.dms, [scope]: access };
    notify();
  },
};

/**
 * Who may handle the Urlaub of a group: people with a Führung function in that group whose Typ has
 * "Urlaub genehmigen" (Leiter Stv. always). Ebene / Gruppe Berechtigungen do not grant it for other groups.
 */
export function urlaubApprovers(group: OrgGroup) {
  return group.people.filter((p) => p.fns.some((fn) => S.types[fn].includes("urlaub") || AUTO_TYPE_PERMS[fn]?.includes("urlaub")));
}

/** The Führung of a group (Vorgesetzter, Leiter, Leiter Stv.). */
export const leadsOf = (group: OrgGroup) => group.people.filter(isLead);
/** Function slots of an H1 / H2 group nobody holds yet. */
export const missingFns = (group: OrgGroup) => (group.level === 3 ? [] : REQUIRED_FNS.filter((fn) => !group.people.some((p) => p.fns.includes(fn))));
