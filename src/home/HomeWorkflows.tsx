import { Fragment, useEffect, useMemo, useState } from "react";
import { mePhoto } from "../photos";
import * as a from "../assets/index";
import { WORKFLOW_STEPS, invoiceNumberOf, workflowStepIndex } from "../honorar/invoiceCells";
import { useHonorar } from "../honorar/store";
import { formatDay } from "../lib/honorar/format";
import { partnerOf } from "../lib/honorar/queries";
import { StatusPill } from "../manager/FreigabenPanel";
import {
  ADVISOR_REQUESTS,
  DEMO_REQUESTS,
  STAMMDATEN_REQUESTS,
  groupRequestRows,
  liveMaklerRows,
  statusOfGroup,
  stepOf,
  STEP_LABEL,
  type RequestRow,
  type RequestStatus,
} from "../manager/requests";
import { ROLE_USER } from "../mocks/honorar/seed";
import { Icon, useClickOutside } from "../ui";
import { useWorkflow } from "../workflow";
import { demoKundenFiles } from "./kundenData";
import { bewerbungOf, flowsOf, onTermine, termineVersion } from "../manager/bewerber";
import { member, slugOf } from "../manager/hrmTeam";
import { offboardings, toggleOffboardingTodo, useAufloesungVersion, type Aufloesung } from "../manager/aufloesung";
import type { PartnerId } from "../person/partners";
import { caseFlowsOf } from "../person/partnerFlows";
import { ScopeBar, scopeMatches, type AppScope } from "../person/ScopeBar";
import { hhmm } from "./calendar/calendarData";
import { dokuStatus, openTerminTab, termineOfPartner, TYP as TERMIN_TYP, useTermine as useTermineStore } from "../termine/termine";

/** The signed-in Honorarverwalter: "Meine Workflows" are the ones she started, "Mit mir" the ones waiting on her. */
const ME = ROLE_USER.backoffice;

type Person = { name: string; photo?: string };
type StepState = RequestStatus | "wartet";

/** Under a workflow row only its To-Dos and the workflows linked to it - never the workflow's own steps. */
type Linked = {
  id: string;
  kind: "To-Do" | "Termin" | "Workflow";
  /** To-Do / Termin: its own day (Fälligkeit), else the workflow's. */
  due?: string;
  title: string;
  detail?: string;
  state: StepState;
  owner?: Person;
  open: () => void;
};

type Flow = {
  id: string;
  title: string;
  due?: string;
  overdue: boolean;
  category: { label: string; icon: string };
  step: string;
  partner: { name: string; company: boolean };
  tag: string;
  owner: Person;
  ownerRole: string;
  /** Firmenkanal the workflow runs in (Maklervereinbarung / Stammdaten requests). */
  channel?: string;
  status: RequestStatus;
  mine: boolean;
  withMe: boolean;
  linked: Linked[];
  open: () => void;
};

type SideFilter = "Alle" | "Workflows" | "To-Dos" | "Termine" | "Projekte";
type Scope = { kind: "me" } | { kind: "channel"; name: string } | { kind: "person"; name: string };

const CHANNELS = [
  // Figma icons: Icon_Damage, Icon_Expand, Icon_Cyber.
  { name: "Schadenabteilung", icon: a.iconDamage },
  { name: "Geschäftsführung", icon: a.channelGeschaeftsfuehrung },
  { name: "Innendienst", icon: a.channelInnendienst },
];
type Chip = "Meine Workflows" | "Mit mir" | "In Beobachtung";
type StatusFilter = "Alle" | RequestStatus;

const COLUMNS = ["Titel", "Fälligkeit", "Kategorie", "Schritt", "Partner & Tags", "Bearb.", "Status"] as const;
type Column = (typeof COLUMNS)[number];

const STATUS_LABEL: Record<StatusFilter, string> = {
  Alle: "Status (Alle)",
  offen: "Status (Offen)",
  abgelehnt: "Status (Zurückgesetzt)",
  abgeschlossen: "Status (Fertig)",
};

/** "Julia Atkinson" -> "DALU": two letters of the last name, two of the first, as in Figma's Bearb. column. */
function personCode(name: string) {
  const parts = name.split(" ").filter(Boolean);
  const first = parts[0] ?? "";
  const last = parts[parts.length - 1] ?? first;
  return `${last.slice(0, 2)}${first.slice(0, 2)}`.toUpperCase();
}

function PersonBadge({ person }: { person: Person }) {
  return (
    <span className="hw-person" title={person.name}>
      {person.photo ? (
        <img src={person.photo} alt="" width={24} height={24} />
      ) : (
        <span className="hw-initials" aria-hidden>
          {person.name.slice(0, 1)}
        </span>
      )}
      {personCode(person.name)}
    </span>
  );
}

/** Photo, channel icon, or initials in the round avatar of the dropdown and its header. */
function ScopeAvatar({ name, photo, icon, size = 38 }: { name: string; photo?: string; icon?: string; size?: number }) {
  return (
    <span className="hw-drop-avatar" style={{ width: size, height: size }}>
      {photo ? (
        <img src={photo} alt="" width={size} height={size} />
      ) : icon ? (
        <Icon src={icon} size={Math.round(size * 0.55)} />
      ) : (
        <span className="hw-drop-initials">
          {name
            .split(" ")
            .map((part) => part[0])
            .slice(0, 2)
            .join("")}
        </span>
      )}
    </span>
  );
}

function StatePill({ state, overdue = false }: { state: StepState; overdue?: boolean }) {
  if (state === "wartet") return <span className="status-pill hw-waiting">wartet</span>;
  if (state === "offen" && overdue) {
    return (
      <span className="status-pill hw-overdue">
        <Icon src={a.hnAttention} size={14} />
        offen
      </span>
    );
  }
  return <StatusPill status={state} short />;
}

/** Real photos only; people without one show their initials (Sandra's seed photo belongs to Julia Heigl). */
const PHOTOS: Record<string, string> = { get [ME]() { return mePhoto(a.empLucy); }, [ROLE_USER.advisor]: a.reqMike };

/**
 * Planner › Workflows & To-Dos (Figma "Workflows"): every workflow as a row; To-Dos and linked workflows fold out under it.
 * Covers every invoice workflow of Einzelfaktura plus the Maklervereinbarung and Stammdaten requests.
 */
/** Made-up workflows of a colleague (Mitarbeiter tab → Planner), seeded by name, on the demo customers' files. */
const SEED_FLOWS = [
  { title: "Stammdaten aktualisieren", category: { label: "Stammdaten", icon: a.stammdaten }, step: "Prüfung offen", todo: "Ausweiskopie anfordern" },
  { title: "Maklervereinbarung erstellen", category: { label: "Maklervereinbarung", icon: a.iconBrokerContract }, step: "Signaturen offen", todo: "Unterschrift einholen" },
  { title: "Schadenmeldung bearbeiten", category: { label: "Schaden", icon: a.iconDamage }, step: "Unterlagen offen", todo: "Fotos vom Schaden anfordern" },
  { title: "Angebot KFZ-Versicherung", category: { label: "Angebot", icon: a.docList }, step: "Angebot senden", todo: "Vergleich erstellen" },
  { title: "Jahresberatung vorbereiten", category: { label: "Beratung", icon: a.moduleWorkflow }, step: "Termin offen", todo: "Polizzen prüfen" },
  { title: "Kündigung Haushaltsversicherung", category: { label: "Vertrag", icon: a.docList }, step: "Bestätigung offen", todo: "Kündigungsfrist prüfen" },
] as const;

function seededFlows(name: string, photo: string | undefined, openPartner: (id: PartnerId) => void, today: string): Flow[] {
  let s = 0;
  for (const ch of name) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const files = demoKundenFiles().map((x) => x.file);
  const count = 3 + Math.floor(r() * 4);
  const owner = { name, photo };
  // Each kind at most once per person.
  const kinds = SEED_FLOWS.map((kind) => [r(), kind] as const).sort((x, y) => x[0] - y[0]).map(([, kind]) => kind);
  return Array.from({ length: count }, (_, i) => {
    const kind = kinds[i];
    const file = files[Math.floor(r() * files.length)];
    const roll = r();
    const status: RequestStatus = roll < 0.6 ? "offen" : roll < 0.85 ? "abgeschlossen" : "abgelehnt";
    const due = new Date(today);
    due.setDate(due.getDate() + Math.floor(r() * 30) - 8);
    const dueIso = due.toISOString().slice(0, 10);
    const open = () => openPartner(file.id);
    return {
      id: `seed-${name}-${i}`,
      title: kind.title,
      due: dueIso,
      overdue: status === "offen" && dueIso < today,
      category: kind.category,
      step: status === "abgeschlossen" ? "Fertig" : status === "abgelehnt" ? "Zurückgesetzt" : kind.step,
      partner: { name: file.name, company: file.fileKind === "company" },
      tag: `WF: ${kind.title}`,
      owner,
      ownerRole: "Mitarbeiter",
      status,
      mine: true,
      withMe: false,
      linked:
        status === "offen"
          ? [{ id: `seed-${name}-${i}-todo`, kind: "To-Do" as const, title: kind.todo, state: "offen" as const, owner, open }]
          : [],
      open,
    };
  });
}

/**
 * A Bewerber's workflows (Mitarbeiter tab → Workflows of a Bewerber): the Bewerbungsprozess (and what follows from
 * it) run by HR on that person, with its To-Dos (Termin ausmachen zum Gespräch …), data in bewerber.ts.
 */
function bewerberFlows(name: string, open: () => void, today: string, onTermin?: (id: string) => void): Flow[] {
  const b = bewerbungOf(name);
  const hr = b?.hr ?? "Julia Heigl";
  const owner = { name: hr, photo: member(hr)?.photo };
  return flowsOf(name).map((f) => ({
    id: f.id,
    title: b?.position ? `${f.title}: ${b.position}` : f.title,
    due: f.due,
    overdue: f.status === "offen" && Boolean(f.due && f.due < today),
    category: { label: "Bewerbung", icon: a.mmApplicant },
    step: f.step,
    partner: { name, company: false },
    tag: `WF: ${f.title}`,
    owner,
    ownerRole: "HRM Zuständigkeit",
    status: f.status,
    mine: hr === ME,
    withMe: false,
    linked: [
      ...f.termine.map((t, i) => ({
        id: t.id ?? `${f.id}-t${i}`,
        kind: "Termin" as const,
        title: t.title,
        detail: `${t.am.split("-").reverse().join(".")}, ${t.zeit} · ${t.ort}`,
        due: t.am,
        state: t.state,
        owner: { name: t.mit, photo: member(t.mit)?.photo },
        open: () => onTermin?.(t.id ?? `${f.id}-t${i}`),
      })),
      ...f.todos.map((t, i) => ({
        id: `${f.id}-todo-${i}`,
        kind: "To-Do" as const,
        title: t.title,
        detail: t.due ? `fällig ${t.due.split("-").reverse().join(".")}` : undefined,
        due: t.due,
        state: t.state,
        owner,
        open,
      })),
    ],
    open,
  }));
}

/**
 * Offboarding (Profil header ⋮ → Mitarbeiter entfernen): one workflow per person, run by HRM (Julia Heigl), its
 * To-Dos are the ticked checklist items. A click on a To-Do ticks it off (or on again).
 */
function offboardingFlow(name: string, r: Aufloesung, today: string, openPerson: () => void): Flow {
  const todos = r.todos ?? [];
  const hr = r.erstelltVon || "Julia Heigl";
  const owner = { name: hr, photo: member(hr)?.photo };
  const open = todos.filter((t) => !t.done);
  const next = open.slice().sort((x, y) => x.due.localeCompare(y.due))[0];
  return {
    id: `offboarding-${name}`,
    title: `Offboarding: ${name}`,
    due: next?.due ?? todos[todos.length - 1]?.due,
    overdue: Boolean(next && next.due < today),
    category: { label: "Offboarding", icon: a.moduleWorkflow },
    step: open.length ? `${todos.length - open.length} / ${todos.length} erledigt` : "Fertig",
    partner: { name, company: false },
    tag: `WF: Offboarding · bis ${r.ende}`,
    owner,
    ownerRole: "HRM",
    status: open.length ? "offen" : "abgeschlossen",
    mine: false,
    withMe: false,
    linked: todos.map((t) => ({
      id: `offboarding-${name}-${t.id}`,
      kind: "To-Do" as const,
      title: t.title,
      detail: `${t.detail} · fällig ${t.due.split("-").reverse().join(".")}`,
      due: t.due,
      state: t.done ? ("abgeschlossen" as const) : ("offen" as const),
      owner,
      open: () => toggleOffboardingTodo(name, t.id),
    })),
    open: openPerson,
  };
}

/**
 * `person`: the Mitarbeiter tab → Planner shows that colleague's workflows (scope "person"), not mine.
 * `bewerber`: that person is a Bewerber: only the workflows about them (Bewerbungsprozess), whoever runs them.
 */
export function HomeWorkflows({
  person,
  photo,
  bewerber = false,
  onTermin,
  hrm = false,
  partner,
  appScope,
}: {
  person?: string;
  photo?: string;
  bewerber?: boolean;
  onTermin?: (id: string) => void;
  /** HRM → Workflows: the HR workflows (Offboarding). */
  hrm?: boolean;
  /** Partner file → Workflows: every workflow about this partner, plus their Termine (same page as HRM / Home). */
  partner?: { id: PartnerId; name: string; company: boolean };
  /** Partner file opened from an app (Verträge …): only that app's workflows while the bubble is on. */
  appScope?: AppScope;
} = {}) {
  const terminStoreVersion = useTermineStore();
  const offVersion = useAufloesungVersion();
  // Bewerber Termine change in their own tab (abgeschlossen, new To-Dos): follow them.
  const [termVersion, setTermVersion] = useState(termineVersion);
  useEffect(() => onTermine(() => setTermVersion(termineVersion())), []);
  const { state } = useHonorar();
  const {
    openRechnungWorkflow,
    openFreigabe,
    approvalOf,
    docSigner,
    requestedAt,
    requestNote,
    decisionNote,
    comments,
    openPartner,
    openMitarbeiter,
  } = useWorkflow();
  const [side, setSide] = useState<SideFilter>("Workflows");
  // Whose workflows the page shows: mine (default), a Firmenkanal's, or a colleague's (dropdown on the side card).
  const [scope, setScope] = useState<Scope>(person ? { kind: "person", name: person } : { kind: "me" });
  const [scopeOpen, setScopeOpen] = useState(false);
  const scopeRef = useClickOutside(scopeOpen, () => setScopeOpen(false));
  const [scopeQuery, setScopeQuery] = useState("");
  const [chip, setChip] = useState<Chip | null>(partner ? null : "Meine Workflows");
  const [status, setStatus] = useState<StatusFilter>("Alle");
  const [filters, setFilters] = useState<Partial<Record<Column, string>>>({});
  const [expanded, setExpanded] = useState<string[]>([]);

  const flows = useMemo<Flow[]>(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    if (hrm) return offboardings().map(({ name, r }) => offboardingFlow(name, r, todayIso, () => openMitarbeiter(slugOf(name))));
    if (bewerber && person) return bewerberFlows(person, () => undefined, new Date().toISOString().slice(0, 10), onTermin);
    const list: Flow[] = [];

    // Invoice workflows: Antrag (Kundenberater), Freigabe (Bestandsmanager), Verbuchung (Honorarverwalter).
    for (const fee of state.fees) {
      const correction = fee.correction;
      if (!correction) continue;
      const partner = partnerOf(state, fee.partnerId);
      const index = workflowStepIndex(correction);
      const booked = correction.status === "verbucht";
      const rejected = correction.status === "abgelehnt";
      const holders = [partner?.advisor ?? ROLE_USER.advisor, ROLE_USER.head, ROLE_USER.backoffice];
      const current = booked ? 2 : Math.min(index, 2);
      const owner = { name: booked ? correction.bookedBy ?? ME : holders[current], photo: PHOTOS[holders[current]] };
      const number = invoiceNumberOf(fee) ?? "";
      const open = () => openRechnungWorkflow(fee.id);
      list.push({
        id: `rechnung-${fee.id}`,
        title: `${correction.workflow} ${number.replace("RE", "")}`,
        due: fee.dueDate,
        overdue: !booked && fee.dueDate < state.today,
        category: { label: "Rechnung", icon: a.docList },
        step: booked ? "Verbucht" : rejected ? "Antrag abgelehnt" : `${WORKFLOW_STEPS[current].label} offen`,
        partner: { name: partner?.name ?? "Partner", company: partner?.type === "company" },
        tag: `WF: ${correction.workflow} · ${number}`,
        owner,
        ownerRole: booked ? "Honorarverwalter" : WORKFLOW_STEPS[current].role,
        status: booked ? "abgeschlossen" : rejected ? "abgelehnt" : "offen",
        mine: correction.startedBy === ME,
        withMe: !booked && !rejected && holders[current] === ME,
        linked: [],
        open,
      });
    }

    // Maklervereinbarung and Stammdaten: one row per workflow.
    const rows: RequestRow[] = [
      ...liveMaklerRows({ approvalOf, docSigner, requestedAt, requestNote, decisionNote, comments }),
      ...DEMO_REQUESTS,
      ...ADVISOR_REQUESTS,
      ...STAMMDATEN_REQUESTS,
    ];
    for (const group of groupRequestRows(rows)) {
      const lead = group[0];
      // Not yet requested (every step pending): only the partner's own file lists it.
      if (group.every((row) => row.pending) && !partner) continue;
      const stammdaten = lead.kind === "stammdaten";
      const waiting = group.find((row) => !row.pending && row.status === "offen") ?? group.find((row) => !row.pending) ?? lead;
      const reviewer = lead.reviewer ?? { name: ROLE_USER.head, role: "Bestandsmanager", photo: undefined };
      list.push({
        id: `request-${lead.group}`,
        title: lead.art,
        overdue: false,
        category: stammdaten
          ? { label: "Stammdaten", icon: a.stammdaten }
          : { label: "Maklervereinbarung", icon: a.iconBrokerContract },
        step: waiting.stepLabel ?? (stammdaten ? waiting.schritt : STEP_LABEL[stepOf(waiting)]),
        partner: { name: lead.partner.name, company: lead.partner.kind === "company" },
        tag: `WF: ${lead.art}`,
        owner: { name: reviewer.name, photo: reviewer.photo },
        ownerRole: reviewer.role ?? "Bestandsmanager",
        channel: lead.requester.role === "Geschäftsleitung" ? "Geschäftsführung" : "Innendienst",
        status: statusOfGroup(group),
        mine: lead.requester.name === ME,
        withMe: false,
        linked: [],
        open: () => openFreigabe(waiting.id),
      });
    }
    // Partner file: only what is about this partner, plus their Termine (Kalender) as one Kundenbetreuung workflow.
    if (partner) {
      const own = list.filter((flow) => flow.partner.name === partner.name);
      // The partner's running cases (same as the Dashboard card), each with its open To-Do.
      const me = { name: ME, photo: PHOTOS[ME] };
      for (const c of caseFlowsOf(partner.id, partner.company, todayIso)) {
        own.push({
          id: c.id,
          title: c.title,
          due: c.due,
          overdue: c.due < todayIso,
          category: { label: c.kind, icon: c.icon },
          step: c.step,
          partner: { name: partner.name, company: partner.company },
          tag: c.phase,
          owner: me,
          ownerRole: "Kundenberater",
          status: "offen",
          mine: true,
          withMe: true,
          linked: [{ id: `${c.id}-todo`, kind: "To-Do", due: c.due, title: c.todo, state: "offen", owner: me, open: () => undefined }],
          open: () => undefined,
        });
      }
      const termine = termineOfPartner(partner.id, todayIso);
      if (termine.length) {
        const next = termine.find((t) => t.entry.day >= todayIso);
        own.unshift({
          id: `termine-${partner.id}`,
          title: `Kundenbetreuung ${partner.name}`,
          due: next?.entry.day,
          overdue: false,
          category: { label: "Termin", icon: a.calendar },
          step: next ? `Nächster Termin ${next.entry.day.split("-").reverse().join(".")}` : "Alle Termine vorbei",
          partner: { name: partner.name, company: partner.company },
          tag: `${termine.length} Termine`,
          owner: { name: ME, photo: PHOTOS[ME] },
          ownerRole: "Kundenberater",
          status: next ? "offen" : "abgeschlossen",
          mine: true,
          withMe: true,
          linked: termine.map((t) => {
            const doku = dokuStatus(t, todayIso);
            return {
              id: `termin-${t.id}`,
              kind: "Termin" as const,
              due: t.entry.day,
              title: `${TERMIN_TYP[t.typ].short} · ${t.entry.day < todayIso ? "war" : "am"} ${t.entry.day.split("-").reverse().join(".")}`,
              detail: `${hhmm(t.entry.start)} – ${hhmm(t.entry.end)}${t.online ? " · Teams" : t.ort ? ` · ${t.ort}` : ""}`,
              state: doku === "abgeschlossen" || (t.entry.day < todayIso && !doku) ? ("abgeschlossen" as const) : ("offen" as const),
              owner: { name: ME, photo: PHOTOS[ME] },
              open: () => openTerminTab(partner.id, t.id),
            };
          }),
          open: () => openTerminTab(partner.id, (next ?? termine[termine.length - 1]).id),
        });
      }
      return own.filter((flow) => scopeMatches(appScope, `${flow.title} ${flow.category.label} ${flow.step} ${flow.tag}`));
    }
    // A colleague's tab: their own (seeded) workflows next to the ones they hold above.
    if (person) list.push(...seededFlows(person, photo, openPartner, new Date().toISOString().slice(0, 10)));
    // The person's own Offboarding (run by HRM) sits on top.
    const off = person ? offboardings().find((o) => o.name === person) : undefined;
    if (person && off) list.unshift(offboardingFlow(person, off.r, todayIso, () => undefined));
    return list;
  }, [state, approvalOf, docSigner, requestedAt, requestNote, decisionNote, comments, openRechnungWorkflow, openFreigabe, person, photo, openPartner, bewerber, onTermin, termVersion, hrm, offVersion, openMitarbeiter, partner, terminStoreVersion, appScope?.on, appScope?.label]);

  const textOf = (flow: Flow): Record<Column, string> => ({
    Titel: `${flow.title} ${flow.linked.map((entry) => entry.title).join(" ")}`,
    Fälligkeit: flow.due ? formatDay(flow.due) : "",
    Kategorie: flow.category.label,
    Schritt: flow.step,
    "Partner & Tags": `${flow.partner.name} ${flow.tag}`,
    "Bearb.": `${flow.owner.name} ${personCode(flow.owner.name)}`,
    Status: flow.status,
  });

  const inScope = (flow: Flow) =>
    // Offboarding is about the person (run by HRM): shown in their tab and in HRM → Workflows.
    bewerber || hrm || partner || flow.id.startsWith("offboarding-") || scope.kind === "me" ? true : scope.kind === "channel" ? flow.channel === scope.name : flow.owner.name === scope.name;
  // The chips are relative to me; looking at a channel or a colleague shows all of theirs.
  const visible = flows.filter((flow) => {
    if (!inScope(flow)) return false;
    if (!hrm && scope.kind === "me" && chip === "Meine Workflows" && !flow.mine) return false;
    if (scope.kind === "me" && chip === "Mit mir" && !flow.withMe) return false;
    if (scope.kind === "me" && chip === "In Beobachtung" && (flow.mine || flow.withMe)) return false;
    if (status !== "Alle" && flow.status !== status) return false;
    const text = textOf(flow);
    return COLUMNS.every((column) => !filters[column] || text[column].toLowerCase().includes(filters[column]!.toLowerCase()));
  });
  const todos = visible.flatMap((flow) =>
    flow.linked.filter((entry) => entry.kind === "To-Do").map((step) => ({ flow, step })),
  );
  // Termine (Gespräche, Schnuppertage …) of the workflows, by day.
  const termine = visible
    .flatMap((flow) => flow.linked.filter((entry) => entry.kind === "Termin").map((step) => ({ flow, step })))
    .sort((x, y) => (x.step.due ?? "").localeCompare(y.step.due ?? ""));
  const counts: Record<SideFilter, number> = {
    Alle: visible.length + todos.length + termine.length,
    Workflows: visible.length,
    "To-Dos": todos.length,
    Termine: termine.length,
    Projekte: 0,
  };
  const sideIcons: Record<SideFilter, string> = {
    Alle: a.dashboard,
    Workflows: a.moduleWorkflow,
    "To-Dos": a.tickList,
    Termine: a.calendar,
    Projekte: a.folder,
  };

  // Dropdown: me, the Firmenkanäle and the colleagues who hold a workflow, each with how many they have.
  const colleagues = new Map<string, { photo?: string; role: string; count: number }>();
  for (const flow of flows) {
    if (flow.owner.name === ME) continue;
    const entry = colleagues.get(flow.owner.name) ?? { photo: flow.owner.photo, role: flow.ownerRole, count: 0 };
    entry.count += 1;
    colleagues.set(flow.owner.name, entry);
  }
  const scopeSections: {
    title: string;
    items: { name: string; role?: string; photo?: string; icon?: string; count: number; scope: Scope }[];
  }[] = [
    {
      title: `Ich (${ME})`,
      items: [{ name: ME, photo: mePhoto(a.empLucy), count: flows.filter((flow) => flow.mine || flow.withMe).length, scope: { kind: "me" } }],
    },
    {
      title: `Firmenkanäle (${CHANNELS.length})`,
      items: CHANNELS.map((channel) => ({
        name: channel.name,
        icon: channel.icon,
        count: flows.filter((flow) => flow.channel === channel.name).length,
        scope: { kind: "channel" as const, name: channel.name },
      })),
    },
    {
      title: `Mitarbeitende (${colleagues.size})`,
      items: [...colleagues.entries()].map(([name, entry]) => ({
        name,
        role: entry.role,
        photo: entry.photo,
        count: entry.count,
        scope: { kind: "person" as const, name },
      })),
    },
  ];

  const selectedItem = scopeSections
    .flatMap((section) => section.items)
    .find((item) => (scope.kind === "me" ? item.scope.kind === "me" : item.scope.kind === scope.kind && item.name === scope.name));

  function toggle(id: string) {
    setExpanded((current) => (current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]));
  }

  const flowRow = (flow: Flow) => {
    const open = expanded.includes(flow.id);
    return (
      <Fragment key={flow.id}>
        <div className="req-row hw-row" role="row" onClick={flow.open}>
          <div className="cell hw-title">
            <Icon src={a.moduleWorkflow} size={20} />
            <span className="hw-title-copy">
              <strong>{flow.title}</strong>
              {flow.linked.length > 0 ? (
                <button
                  type="button"
                  className="hw-more"
                  onClick={(event) => {
                    event.stopPropagation();
                    toggle(flow.id);
                  }}
                >
                  +{flow.linked.length} {flow.linked.length === 1 ? "weiteres" : "weitere"}
                </button>
              ) : null}
            </span>
            {flow.linked.length > 0 ? (
              <button
                type="button"
                className={open ? "hw-chevron open" : "hw-chevron"}
                aria-expanded={open}
                aria-label={open ? "Zuklappen" : "Aufklappen"}
                onClick={(event) => {
                  event.stopPropagation();
                  toggle(flow.id);
                }}
              >
                <Icon src={a.chevronDark} size={14} />
              </button>
            ) : null}
          </div>
          <div className="cell">
            {flow.due ? (
              <span className="hw-due">
                <Icon src={a.calendar} size={16} />
                {formatDay(flow.due)}
              </span>
            ) : null}
          </div>
          <div className="cell hw-category">
            <Icon src={flow.category.icon} size={16} />
            {flow.category.label}
          </div>
          <div className="cell hw-step">{flow.step}</div>
          <div className="cell hw-partner">
            <span>
              <img src={flow.partner.company ? a.companyBlank : a.clientBlank} alt="" width={18} height={18} />
              {flow.partner.name}
            </span>
            <span className="hw-tag">
              <Icon src={a.moduleWorkflow} size={14} />
              {flow.tag}
            </span>
          </div>
          <div className="cell">
            <PersonBadge person={flow.owner} />
          </div>
          <div className="cell hw-status">
            <StatePill state={flow.status} overdue={flow.overdue} />
          </div>
        </div>
        {open
          ? flow.linked.map((step, index) => (
              <div
                className={index === flow.linked.length - 1 ? "req-row hw-row hw-child last" : "req-row hw-row hw-child"}
                role="row"
                key={step.id}
                onClick={step.open}
              >
                <div className="cell hw-title">
                  <span className="hw-elbow" aria-hidden />
                  <Icon src={step.kind === "To-Do" ? a.tickList : step.kind === "Termin" ? a.calendar : a.moduleWorkflow} size={18} />
                  <span className="hw-title-copy">
                    <span>{step.title}</span>
                    {step.detail ? <small>{step.detail}</small> : null}
                  </span>
                </div>
                <div className="cell" />
                <div className="cell hw-category">
                  <Icon src={flow.category.icon} size={16} />
                  {flow.category.label}
                </div>
                <div className="cell hw-step">{step.kind}</div>
                <div className="cell hw-partner">
                  <span>
                    <img src={flow.partner.company ? a.companyBlank : a.clientBlank} alt="" width={18} height={18} />
                    {flow.partner.name}
                  </span>
                </div>
                <div className="cell">{step.owner ? <PersonBadge person={step.owner} /> : null}</div>
                <div className="cell hw-status">
                  <StatePill state={step.state} />
                </div>
              </div>
            ))
          : null}
      </Fragment>
    );
  };

  const todoRow = ({ flow, step }: (typeof todos)[number]) => (
    <div className="req-row hw-row" role="row" key={step.id} onClick={step.open}>
      <div className="cell hw-title">
        <Icon src={step.kind === "Termin" ? a.calendar : a.tickList} size={18} />
        <span className="hw-title-copy">
          <strong>{step.title}</strong>
          <small>{flow.title}</small>
        </span>
      </div>
      <div className="cell">
        {(step.due ?? flow.due) ? (
          <span className="hw-due">
            <Icon src={a.calendar} size={16} />
            {formatDay((step.due ?? flow.due)!)}
          </span>
        ) : null}
      </div>
      <div className="cell hw-category">
        <Icon src={flow.category.icon} size={16} />
        {flow.category.label}
      </div>
      <div className="cell hw-step">{step.detail ?? ""}</div>
      <div className="cell hw-partner">
        <span>
          <img src={flow.partner.company ? a.companyBlank : a.clientBlank} alt="" width={18} height={18} />
          {flow.partner.name}
        </span>
        <span className="hw-tag">
          <Icon src={a.moduleWorkflow} size={14} />
          {flow.tag}
        </span>
      </div>
      <div className="cell">{step.owner ? <PersonBadge person={step.owner} /> : null}</div>
      <div className="cell hw-status">
        <StatePill state={step.state} overdue={step.kind === "To-Do" && flow.overdue} />
      </div>
    </div>
  );

  const heading =
    side === "To-Dos" ? `${todos.length} To-Dos` : side === "Termine" ? `${termine.length} Termine` : side === "Projekte" ? "0 Projekte" : `${visible.length} Workflows`;

  return (
    <div className="hw-layout">
      <aside className="hw-side">
        <div className="hw-scope" ref={scopeRef}>
        {partner ? (
          <div className="hw-side-head static">
            <ScopeAvatar name={partner.name} icon={partner.company ? a.bestandFiles : a.clientBlank} size={40} />
            <span>
              <strong>Workflows</strong>
              <small>{partner.name}</small>
            </span>
          </div>
        ) : (
        <button
          type="button"
          className={scopeOpen ? "hw-side-head open" : "hw-side-head"}
          aria-expanded={scopeOpen}
          onClick={() => setScopeOpen((current) => !current)}
        >
          <ScopeAvatar
            name={selectedItem?.name ?? (scope.kind === "person" ? scope.name : ME)}
            photo={selectedItem?.photo ?? (scope.kind === "person" && scope.name === person ? photo : undefined)}
            icon={selectedItem?.icon}
            size={40}
          />
          <span>
            <strong>Workflows</strong>
            <small>{scope.kind === "me" ? `Meine (${ME})` : scope.name}</small>
          </span>
          <Icon src={a.chevronDark} size={16} />
        </button>
        )}
        {scopeOpen && !partner ? (
          <div className="hw-drop">
            <label className="hw-drop-search">
              <Icon src={a.searchDark} size={18} />
              <input
                placeholder="Suchen..."
                value={scopeQuery}
                onChange={(event) => setScopeQuery(event.target.value)}
                aria-label="Kanal oder Person suchen"
              />
            </label>
            {scopeSections
              .map((section) => ({ ...section, items: section.items.filter((item) => item.name.toLowerCase().includes(scopeQuery.toLowerCase())) }))
              .filter((section) => section.items.length > 0)
              .map((section) => (
                <div className="hw-drop-section" key={section.title}>
                  <small>{section.title}</small>
                  {section.items.map((item) => {
                    const selected =
                      (item.scope.kind === "me" && scope.kind === "me") ||
                      (item.scope.kind !== "me" && scope.kind === item.scope.kind && scope.name === item.name);
                    return (
                      <button
                        type="button"
                        key={item.name}
                        className={selected ? "hw-drop-item selected" : "hw-drop-item"}
                        onClick={() => {
                          setScope(item.scope);
                          setScopeOpen(false);
                          setScopeQuery("");
                        }}
                      >
                        <ScopeAvatar name={item.name} photo={item.photo} icon={item.icon} />
                        <span className="hw-drop-copy">
                          <strong>
                            {selected ? <span className="hw-drop-check" aria-hidden /> : null}
                            {item.name}
                          </strong>
                          {item.role ? <small>{item.role}</small> : null}
                        </span>
                        <span className="hw-count">{item.count}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
          </div>
        ) : null}
        </div>
        <div className="hw-side-list">
          {(Object.keys(counts) as SideFilter[]).map((item) => (
            <button
              type="button"
              key={item}
              className={side === item ? "hw-side-item active" : "hw-side-item"}
              onClick={() => setSide(item)}
            >
              <Icon src={sideIcons[item]} size={18} />
              {item}
              <span className="hw-count">{counts[item]}</span>
            </button>
          ))}
        </div>
      </aside>

      <section className="hw-main">
        <header className="hw-head">
          <div>
            <strong>Workflows</strong>
            <small>Übersicht</small>
          </div>
          <div className="hw-head-actions">
            <button type="button" className="hw-add">
              <Icon src={a.moduleWorkflow} size={22} />
              Workflow
              <br />
              Hinzufügen
            </button>
            <button type="button" className="hw-search" aria-label="Suchen">
              <Icon src={a.searchDark} size={20} />
            </button>
          </div>
        </header>

        <div className="hw-body">
          <div className="hw-toolbar">
            <h2>{heading}</h2>
            <div className="hw-chips">
              {(["Meine Workflows", "Mit mir", "In Beobachtung"] as Chip[]).map((item) => (
                <button
                  type="button"
                  key={item}
                  aria-pressed={chip === item}
                  className={chip === item ? "hw-chip active" : "hw-chip"}
                  onClick={() => setChip(chip === item ? null : item)}
                >
                  {chip === item ? "✓ " : ""}
                  {item}
                </button>
              ))}
              <label className="hw-chip hw-select">
                <select
                  aria-label="Status"
                  value={status}
                  onChange={(event) => setStatus(event.target.value as StatusFilter)}
                >
                  {(Object.keys(STATUS_LABEL) as StatusFilter[]).map((item) => (
                    <option value={item} key={item}>
                      {STATUS_LABEL[item]}
                    </option>
                  ))}
                </select>
                <Icon src={a.chevronDark} size={14} />
              </label>
            </div>
          </div>

          <ScopeBar scope={appScope} className="hw-appscope" />

          <div className="hw-scroll">
            <div className="req-table hw-table" role="table" aria-label="Workflows">
              <div className="req-head" role="row">
                {COLUMNS.map((column) => (
                  <div className="req-th" role="columnheader" key={column}>
                    <span className="req-th-top">
                      {column}
                      <img className="col-filter" src={a.colFilter} alt="" width={34} height={34} />
                    </span>
                    <input
                      className="col-input"
                      aria-label={`${column} filtern`}
                      value={filters[column] ?? ""}
                      onChange={(event) => setFilters((current) => ({ ...current, [column]: event.target.value }))}
                    />
                  </div>
                ))}
              </div>

              {side === "Projekte" ? (
                <p className="atab-empty center">Noch keine Projekte.</p>
              ) : side === "To-Dos" ? (
                todos.map(todoRow)
              ) : side === "Termine" ? (
                termine.map(todoRow)
              ) : (
                visible.map(flowRow)
              )}
              {side !== "Projekte" && (side === "To-Dos" ? todos.length === 0 : side === "Termine" ? termine.length === 0 : visible.length === 0) ? (
                <p className="atab-empty center">Keine Einträge für diesen Filter.</p>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
