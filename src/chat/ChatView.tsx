import { usePendingAction } from "../search/commands";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as a from "../assets/index";
import { ContextMenu, Icon, Snackbar, useClickOutside, type ContextItem } from "../ui";
import { PersonPopFor } from "../home/WissenOrganigramm";
import { ABTEILUNGEN } from "../manager/hrmTeam";
import { displayText, linksOf, parseText, rememberTag, suggest, tagToken, tagsOf, winoTarget, type TagEntry, type TagRef } from "./chatTags";
import { TagPreview, useOpenTag } from "./TagPreview";
import { AttachMenu, EmojiPicker, FileCard, FileChip, MAX_BYTES, SpacesPicker, UploadWizard, sizeText } from "./ChatFiles";
import {
  STATUS_LABEL,
  awayReason,
  editMessage,
  renameGroup,
  setDeleted,
  setPinned,
  byLatest,
  clearPendingChat,
  ME,
  pendingChatContact,
  chatPhoto,
  contactsOf,
  lastOf,
  markRead,
  otherOf,
  sendMessage,
  singleWith,
  startChat,
  startIncoming,
  statusOf,
  titleOf,
  toggleFavorite,
  unreadOf,
  useChat,
  type ChatConv,
  type ChatFile,
  type ChatMsg,
} from "./chatStore";

/**
 * Chat (Figma Wino 5936:100325): side nav (viewer, search, "Neue Nachricht...", Favoriten / Gruppen / Alle) and the
 * chat block (header, messages with day separators, seen state, message box). The same view is used wherever a chat
 * is shown; `viewer` is whose chat it is.
 */
export function ChatView({ viewer }: { viewer: string }) {
  const convs = useChat(viewer);
  const [query, setQuery] = useState("");
  // Selected: a conversation id, or a contact without a chat yet (first-time chat).
  const [selected, setSelected] = useState<{ conv?: string; contact?: string }>(() => {
    const pending = pendingChatContact();
    if (pending && pending !== viewer) {
      const existing = singleWith(convs, viewer, pending);
      return existing ? { conv: existing.id } : { contact: pending };
    }
    const first = [...convs].sort(byLatest)[0];
    return first ? { conv: first.id } : {};
  });
  useEffect(() => clearPendingChat(), []);
  const [picking, setPicking] = useState(false);
  const [open, setOpen] = useState({ fav: true, groups: true, all: true });
  const [filter, setFilter] = useState<SideFilter>(NO_FILTER);
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useClickOutside<HTMLDivElement>(filterOpen, () => setFilterOpen(false));
  const [toast, setToast] = useState<Toast | null>(null);

  const current = selected.conv ? convs.find((c) => c.id === selected.conv) : undefined;
  const draftWith = !current && selected.contact ? selected.contact : undefined;

  // Colleagues keep writing in while the chat is open (simulated, Figma "New Message").
  useEffect(() => startIncoming(viewer), [viewer]);

  // Opening a chat marks its messages as read (also new ones arriving while it is open).
  useEffect(() => {
    if (current) markRead(current.id, viewer);
  }, [current, viewer]);

  const q = query.trim().toLowerCase();
  const match = (text: string) => !q || text.toLowerCase().includes(q);
  const ownDept = ABTEILUNGEN.find((d) => d.people.includes(viewer))?.name;
  // Side filter (Figma "Filter Open"): Zeige an (status, Innendienst / Außendienst, own Abteilung) and Sortiere nach.
  const passes = (name: string) => [...filter.show].every((key) => SHOW_TEST[key]?.(name, ownDept) ?? true);
  // Rows come latest first; the alphabet sorts re-order them by name.
  const sortRows = <T,>(rows: T[], nameOf: (row: T) => string) =>
    filter.sort === "neueste" ? rows : [...rows].sort((x, y) => (filter.sort === "az" ? 1 : -1) * nameOf(x).localeCompare(nameOf(y), "de"));
  const favorites = sortRows(
    convs.filter((c) => c.favoriteBy.includes(viewer) && match(titleOf(c, viewer)) && (c.kind === "group" || passes(otherOf(c, viewer)))).sort(byLatest),
    (c) => titleOf(c, viewer),
  );
  const groups = sortRows(
    convs.filter((c) => c.kind === "group" && match(`${titleOf(c, viewer)} ${c.members.join(" ")}`)).sort(byLatest),
    (c) => titleOf(c, viewer),
  );
  // Alle: every colleague; the ones with a chat first (latest on top), then the rest by name.
  const all = sortRows(
    useMemo(() => {
      const withChat = convs.filter((c) => c.kind === "single").sort(byLatest).map((c) => ({ name: otherOf(c, viewer), conv: c }));
      const talked = new Set(withChat.map((x) => x.name));
      const rest = contactsOf(viewer)
        .filter((n) => !talked.has(n))
        .sort((x, y) => x.localeCompare(y, "de"))
        .map((name) => ({ name, conv: undefined as ChatConv | undefined }));
      return [...withChat, ...rest];
    }, [convs, viewer]).filter((x) => match(x.name) && passes(x.name)),
    (x) => x.name,
  );
  const showOptions = showOptionsFor(ownDept);
  const active = [...filter.show].map((key) => showOptions.find((o) => o.key === key)).filter((o): o is ShowOption => Boolean(o));

  const openContact = (name: string) => {
    const found = singleWith(convs, viewer, name);
    setSelected(found ? { conv: found.id } : { contact: name });
  };
  // Schnellsuche "chat philip" / "nachricht an philip …": open that chat, the text waits in the message box (not sent).
  const [prefillN, setPrefillN] = useState(0);
  usePendingAction(
    "chat",
    (action) => {
      if (action.name === viewer) return;
      chatPrefill = action.text ?? null;
      openContact(action.name);
      setPrefillN((n) => n + 1);
    },
    viewer === ME,
  );

  return (
    <div className="content-shell ch-page">
      <aside className="ch-side">
        <header className="ch-side-head">
          <span className="ch-me">
            <span className="ch-me-photo">
              <img src={chatPhoto(viewer) || a.clientBlank} alt="" />
              <i className={`ch-dot ${statusOf(viewer)}`} />
            </span>
            <span className="ch-me-copy">
              <strong>{viewer}</strong>
              <span className={`ch-status-chip ${statusOf(viewer)}`}>{STATUS_LABEL[statusOf(viewer)]}</span>
            </span>
          </span>
          <div className="ch-search-wrap" ref={filterRef}>
            <label className="ch-search">
              <Icon src={a.searchDark} size={16} />
              <input value={query} placeholder="Suchen..." aria-label="Chats durchsuchen" onChange={(event) => setQuery(event.target.value)} />
              {query ? (
                <button type="button" className="ch-search-x" aria-label="Suche leeren" onClick={() => setQuery("")}>
                  <Icon src={a.iconCloseDark} size={12} />
                </button>
              ) : null}
              <button type="button" className={filterOpen || active.length ? "ch-filter-btn on" : "ch-filter-btn"} aria-expanded={filterOpen} onClick={() => setFilterOpen(!filterOpen)}>
                <Icon src={a.filterLines} size={16} />
                Filter
              </button>
            </label>
            {filterOpen ? (
              <FilterPop
                show={showOptions.map((o) => ({ key: o.key, label: o.label }))}
                sort={SIDE_SORT}
                value={filter}
                onChange={setFilter}
                onReset={() => setFilter(NO_FILTER)}
              />
            ) : null}
          </div>
          {active.length || filter.sort !== "neueste" ? (
            <div className="ch-bubbles">
              {active.map((o) => (
                <button type="button" key={o.key} className="ch-bubble-chip" onClick={() => setFilter({ ...filter, show: without(filter.show, o.key) })}>
                  {o.label}
                  <Icon src={a.iconCloseDark} size={10} />
                </button>
              ))}
              {filter.sort !== "neueste" ? (
                <button type="button" className="ch-bubble-chip" onClick={() => setFilter({ ...filter, sort: "neueste" })}>
                  {SIDE_SORT.find((x) => x.key === filter.sort)?.label}
                  <Icon src={a.iconCloseDark} size={10} />
                </button>
              ) : null}
            </div>
          ) : null}
        </header>
        <div className="ch-side-body">
          <div className="ch-new-wrap">
            <button type="button" className="ch-new" onClick={() => setPicking(!picking)} aria-expanded={picking}>
              <Icon src={a.navNotes} size={24} />
              Neue Nachricht...
            </button>
            {picking ? (
              <NewChatPicker
                viewer={viewer}
                onClose={() => setPicking(false)}
                onStart={(people) => {
                  setPicking(false);
                  if (people.length === 1) openContact(people[0]);
                  else setSelected({ conv: startChat(viewer, people) });
                }}
              />
            ) : null}
          </div>

          {favorites.length ? (
            <Section title="Favoriten" open={open.fav} onToggle={() => setOpen({ ...open, fav: !open.fav })}>
              {favorites.map((c) => (
                <ConvRow key={c.id} conv={c} viewer={viewer} active={c.id === current?.id} onClick={() => setSelected({ conv: c.id })} />
              ))}
            </Section>
          ) : null}
          {groups.length ? (
            <Section title="Gruppen" open={open.groups} onToggle={() => setOpen({ ...open, groups: !open.groups })}>
              {groups.map((c) => (
                <ConvRow key={c.id} conv={c} viewer={viewer} active={c.id === current?.id} onClick={() => setSelected({ conv: c.id })} />
              ))}
            </Section>
          ) : null}
          <Section title="Alle" open={open.all} onToggle={() => setOpen({ ...open, all: !open.all })}>
            {all.map((x) =>
              x.conv ? (
                <ConvRow key={x.conv.id} conv={x.conv} viewer={viewer} active={x.conv.id === current?.id} onClick={() => setSelected({ conv: x.conv!.id })} />
              ) : (
                <PersonRow key={x.name} name={x.name} active={draftWith === x.name} onClick={() => openContact(x.name)} />
              ),
            )}
            {!all.length ? <p className="ch-empty">Keine Treffer</p> : null}
          </Section>
        </div>
      </aside>

      <section className="ch-main">
        {current ? (
          <ChatBlock key={`${current.id}-${prefillN}`} conv={current} viewer={viewer} onToast={setToast} />
        ) : draftWith ? (
          <ChatBlock
            key={`draft-${draftWith}-${prefillN}`}
            draft={draftWith}
            viewer={viewer}
            onToast={setToast}
            onCreated={(convId) => setSelected({ conv: convId })}
          />
        ) : (
          <div className="ch-none">Wähle links einen Chat oder starte eine neue Nachricht.</div>
        )}
      </section>
      {toast ? <Snackbar key={toast.id} message={toast.message} onUndo={toast.undo ? () => (toast.undo?.(), setToast(null)) : undefined} onClose={() => setToast(null)} /> : null}
    </div>
  );
}

// ---------------------------------------------------------------- filters, toasts

type Toast = { id: number; message: string; undo?: () => void };
let toastSeq = 0;
const toastOf = (message: string, undo?: () => void): Toast => ({ id: ++toastSeq, message, undo });

type SideFilter = { show: Set<string>; sort: string };
const NO_FILTER: SideFilter = { show: new Set(), sort: "neueste" };
const without = (set: Set<string>, key: string) => {
  const next = new Set(set);
  next.delete(key);
  return next;
};
type ShowOption = { key: string; label: string };
const AUSSENDIENST = new Set(["Kundenberater"]);
const deptOf = (name: string) => ABTEILUNGEN.find((d) => d.people.includes(name))?.name;
const SHOW_TEST: Record<string, (name: string, ownDept?: string) => boolean> = {
  abwesend: (n) => statusOf(n) === "abwesend",
  anwesend: (n) => statusOf(n) === "verfuegbar",
  krank: (n) => awayReason(n) === "krank",
  termin: (n) => awayReason(n) === "termin",
  innendienst: (n) => Boolean(deptOf(n)) && !AUSSENDIENST.has(deptOf(n)!),
  aussendienst: (n) => AUSSENDIENST.has(deptOf(n) ?? ""),
  abteilung: (n, own) => Boolean(own) && deptOf(n) === own,
};
function showOptionsFor(ownDept?: string): ShowOption[] {
  return [
    { key: "abwesend", label: "Alle abwesend" },
    { key: "anwesend", label: "Alle anwesend" },
    { key: "krank", label: "Alle krank" },
    { key: "termin", label: "Alle Termin" },
    { key: "innendienst", label: "Innendienst" },
    { key: "aussendienst", label: "Außendienst" },
    ...(ownDept ? [{ key: "abteilung", label: ownDept }] : []),
  ];
}
const SIDE_SORT = [
  { key: "neueste", label: "Neueste zuerst" },
  { key: "az", label: "Alphabet aufsteigend" },
  { key: "za", label: "Alphabet absteigend" },
];

/** Filter card (Figma "Filter Open"): Zeige an (checkboxes), Sortiere nach (radios), Filter zurücksetzen. */
function FilterPop({ show, sort, value, onChange, onReset }: { show: ShowOption[]; sort: ShowOption[]; value: SideFilter; onChange: (next: SideFilter) => void; onReset: () => void }) {
  return (
    <div className="ch-filter-pop" role="dialog" aria-label="Filter">
      <div className="ch-filter-cols">
        <div>
          <strong>Zeige an:</strong>
          {show.map((o) => (
            <label key={o.key} className="ch-filter-opt">
              <input
                type="checkbox"
                checked={value.show.has(o.key)}
                onChange={() => onChange({ ...value, show: value.show.has(o.key) ? without(value.show, o.key) : new Set([...value.show, o.key]) })}
              />
              <span className="ch-box" />
              {o.label}
            </label>
          ))}
        </div>
        <div>
          <strong>Sortiere nach:</strong>
          {sort.map((o) => (
            <label key={o.key} className="ch-filter-opt">
              <input type="radio" checked={value.sort === o.key} onChange={() => onChange({ ...value, sort: o.key })} />
              <span className="ch-radio" />
              {o.label}
            </label>
          ))}
        </div>
      </div>
      <button type="button" className="ch-filter-reset" onClick={onReset}>
        Filter zurücksetzen
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- side nav

function Section({ title, open, onToggle, children }: { title: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <div className="ch-section">
      <button type="button" className={open ? "ch-section-head open" : "ch-section-head"} aria-expanded={open} onClick={onToggle}>
        <Icon src={a.chevronDown} size={16} />
        {title}
      </button>
      {open ? <div className="ch-rows">{children}</div> : null}
    </div>
  );
}

/** 36px square photo with the status dot (Figma: rounded 4px, #D3E7F1 outline). Groups: dark square with initials. */
export function ChatAvatar({ name, group, size = 36 }: { name: string; group?: string; size?: number }) {
  if (group)
    return (
      <span className="ch-avatar group" style={{ width: size, height: size }}>
        {initials(group)}
      </span>
    );
  const photo = chatPhoto(name);
  return (
    <span className="ch-avatar" style={{ width: size, height: size }}>
      <img src={photo || a.clientBlank} alt="" className={photo ? undefined : "blank"} />
      <i className={`ch-dot ${statusOf(name)}`} />
    </span>
  );
}

const initials = (text: string) => {
  if (/^Workflow/i.test(text)) return "WF";
  if (/^Gruppen-Chat/i.test(text)) return "GC";
  const words = text.split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : text.slice(0, 2)).toUpperCase();
};

function preview(conv: ChatConv, viewer: string) {
  const last = lastOf(conv);
  if (!last) return conv.kind === "group" ? groupMembers(conv, viewer) : STATUS_LABEL[statusOf(otherOf(conv, viewer))];
  const who = last.from === viewer ? "Du: " : conv.kind === "group" ? `${last.from.split(" ")[0]}: ` : "";
  if (last.deleted) return `${who}Nachricht wurde gelöscht`;
  const body = displayText(last.text).split("\n")[0] || (last.files?.length ? `📎 ${last.files[0].name}` : "");
  return `${who}${body}`;
}

const groupMembers = (conv: ChatConv, viewer: string) => {
  const others = conv.members.filter((m) => m !== viewer);
  return others.length > 3 ? `${others.slice(0, 3).join(", ")}, +${others.length - 3} weitere` : others.join(", ");
};

function ConvRow({ conv, viewer, active, onClick }: { conv: ChatConv; viewer: string; active: boolean; onClick: () => void }) {
  const unread = unreadOf(conv, viewer);
  const title = titleOf(conv, viewer);
  return (
    <button type="button" className={`ch-row${active ? " active" : ""}${unread ? " unread" : ""}`} onClick={onClick}>
      <ChatAvatar name={title} group={conv.kind === "group" ? title : undefined} />
      <span className="ch-row-copy">
        <strong>{title}</strong>
        {/* Figma 6170:136702: a group row lists its members (underlined, up to two lines), not the last message. */}
        {conv.kind === "group" ? <small className="members wrap">{groupMembers(conv, viewer)}</small> : <small>{preview(conv, viewer)}</small>}
      </span>
      {unread ? <span className="ch-badge">{unread}</span> : null}
    </button>
  );
}

function PersonRow({ name, active, onClick }: { name: string; active: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`ch-row${active ? " active" : ""}`} onClick={onClick}>
      <ChatAvatar name={name} />
      <span className="ch-row-copy">
        <strong>{name}</strong>
        <small>{STATUS_LABEL[statusOf(name)]}</small>
      </span>
    </button>
  );
}

/** "Neue Nachricht...": pick one colleague (single chat) or several (Gruppen-Chat). */
function NewChatPicker({ viewer, onClose, onStart }: { viewer: string; onClose: () => void; onStart: (people: string[]) => void }) {
  const ref = useClickOutside<HTMLDivElement>(true, onClose);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const q = query.trim().toLowerCase();
  const hits = contactsOf(viewer)
    .filter((n) => !q || n.toLowerCase().includes(q))
    .sort((x, y) => x.localeCompare(y, "de"))
    .slice(0, 40);
  const toggle = (name: string) => setPicked((list) => (list.includes(name) ? list.filter((n) => n !== name) : [...list, name]));
  return (
    <div className="ch-picker" ref={ref} role="dialog" aria-label="Neue Nachricht">
      <label className="ch-search">
        <Icon src={a.searchDark} size={16} />
        <input autoFocus value={query} placeholder="Person suchen..." onChange={(event) => setQuery(event.target.value)} />
      </label>
      <ul>
        {hits.map((name) => (
          <li key={name}>
            <button type="button" className={picked.includes(name) ? "on" : undefined} onClick={() => toggle(name)}>
              <span className={picked.includes(name) ? "ch-check on" : "ch-check"}>{picked.includes(name) ? <Icon src={a.tick} size={10} /> : null}</span>
              <ChatAvatar name={name} size={28} />
              <span>{name}</span>
            </button>
          </li>
        ))}
        {!hits.length ? <li className="ch-empty">Keine Treffer</li> : null}
      </ul>
      <footer>
        <small>{picked.length > 1 ? `${picked.length} Personen: Gruppen-Chat` : picked.length ? "Einzel-Chat" : "Person wählen"}</small>
        <button type="button" className="btn-primary" disabled={!picked.length} onClick={() => onStart(picked)}>
          Chat starten
        </button>
      </footer>
    </div>
  );
}

// ---------------------------------------------------------------- chat block

const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
/** Day separator (Figma "Timestamp"): Heute, Gestern, else the date. */
function dayLabel(iso: string) {
  const key = dayKey(iso);
  const today = new Date();
  const yesterday = new Date(today.getTime() - 24 * 3600 * 1000);
  if (key === dayKey(today.toISOString())) return "Heute";
  if (key === dayKey(yesterday.toISOString())) return "Gestern";
  const d = new Date(iso);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}
const stamp = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} - ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Message filter in the chat header (Figma "Search Behaviour"): content types and order of the hits. */
const MSG_SHOW = [
  { key: "dateien", label: "Mit Dateien" },
  { key: "workflow", label: "Workflow Links" },
  { key: "partner", label: "Partner Links" },
];
const MSG_SORT = [
  { key: "neueste", label: "Neueste zuerst" },
  { key: "aelteste", label: "Älteste" },
];
/** Content types: tags and Wino links first (phase 3), the wording as a fallback. */
const linkedKinds = (t: string) => [...tagsOf(t).map((r) => r.kind), ...linksOf(t).map((u) => winoTarget(u)?.kind).filter(Boolean)];
const MSG_TEST: Record<string, (text: string) => boolean> = {
  dateien: (t) => /\.(pdf|jpe?g|png|docx?|xlsx?)\b/i.test(t),
  workflow: (t) => linkedKinds(t).includes("workflow") || /workflow|\bWF\b|#\d{5,}/i.test(displayText(t)),
  partner: (t) => linkedKinds(t).some((k) => k === "partner" || k === "vertrag") || /\b(Familie|Kunde|Kundin|Herr|Frau|Partner)\s+[A-ZÄÖÜ]/.test(displayText(t)),
};

function ChatBlock({ conv, draft, viewer, onCreated, onToast }: { conv?: ChatConv; draft?: string; viewer: string; onCreated?: (id: string) => void; onToast: (t: Toast) => void }) {
  const title = conv ? titleOf(conv, viewer) : draft!;
  const group = conv?.kind === "group";
  const other = conv ? (group ? undefined : otherOf(conv, viewer)) : draft;
  const messages = conv?.messages ?? [];
  const favorite = conv?.favoriteBy.includes(viewer) ?? false;
  const scroller = useRef<HTMLDivElement>(null);
  const [profile, setProfile] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [query, setQuery] = useState("");
  const [msgFilter, setMsgFilter] = useState<SideFilter>(NO_FILTER);
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useClickOutside<HTMLDivElement>(filterOpen, () => setFilterOpen(false));
  const [hit, setHit] = useState(0);
  const [pinIndex, setPinIndex] = useState(-1);
  const [flash, setFlash] = useState<string | null>(null);

  // New messages scroll into view.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const send = (text: string, files: ChatFile[] = []) => {
    if (conv) sendMessage(conv.id, viewer, text, files);
    else if (draft) {
      const id = startChat(viewer, [draft]);
      sendMessage(id, viewer, text, files);
      onCreated?.(id);
    }
  };
  // Drag & drop (Figma "Drags & Drops Datei vom System"): files dropped on the chat start the upload flow.
  const [dragOver, setDragOver] = useState(false);
  const [dropped, setDropped] = useState<File[] | null>(null);

  // Search: hits among the (not deleted) messages, narrowed by the filter, in the chosen order.
  const q = query.trim().toLowerCase();
  const searching = Boolean(q) || msgFilter.show.size > 0;
  const hits = useMemo(() => {
    if (!searching) return [] as string[];
    const list = messages.filter((m) => !m.deleted && (!q || displayText(m.text).toLowerCase().includes(q)) && [...msgFilter.show].every((key) => MSG_TEST[key](m.text)));
    const ordered = msgFilter.sort === "aelteste" ? list : [...list].reverse();
    return ordered.map((m) => m.id);
  }, [messages, q, msgFilter, searching]);
  const current = hits.length ? hits[Math.min(hit, hits.length - 1)] : null;
  const pinned = messages.filter((m) => m.pinned && !m.deleted);

  const jumpTo = (id: string | null) => {
    if (!id) return;
    scroller.current?.querySelector(`[data-msg="${id}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    setFlash(id);
    window.setTimeout(() => setFlash((x) => (x === id ? null : x)), 1600);
  };
  useEffect(() => {
    if (current) jumpTo(current);
  }, [current]);

  const toggleFav = () => {
    if (!conv) return;
    toggleFavorite(conv.id, viewer);
    onToast(toastOf(favorite ? `${title} erfolgreich aus den Favoriten entfernt.` : `${title} erfolgreich zu den Favoriten hinzugefügt.`, () => toggleFavorite(conv.id, viewer)));
  };
  const actions = (m: ChatMsg): ContextItem[] => {
    if (!conv) return [];
    const list: ContextItem[] = [];
    if (m.from === viewer) list.push({ label: "Nachricht editieren", icon: a.menuEdit, onSelect: () => setEditing(m.id) });
    list.push(
      m.pinned
        ? { label: "Nicht mehr anheften", icon: a.chatPin, onSelect: () => (setPinned(conv.id, m.id, false), onToast(toastOf("Nachricht erfolgreich gelöst.", () => setPinned(conv.id, m.id, true)))) }
        : { label: "Nachricht Anheften", icon: a.chatPin, onSelect: () => (setPinned(conv.id, m.id, true), onToast(toastOf("Nachricht erfolgreich angeheftet.", () => setPinned(conv.id, m.id, false)))) },
    );
    if (m.from === viewer)
      list.push({
        label: "Löschen",
        icon: a.trash,
        danger: true,
        onSelect: () => {
          const wasPinned = Boolean(m.pinned);
          setDeleted(conv.id, m.id, true);
          // Rückgängig brings the message back as it was, pin included.
          onToast(toastOf("Nachricht erfolgreich gelöscht.", () => (setDeleted(conv.id, m.id, false), wasPinned && setPinned(conv.id, m.id, true))));
        },
      });
    return list;
  };
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <div
      className={dragOver ? "ch-block drag-over" : "ch-block"}
      onDragOver={(event) => {
        if (![...event.dataTransfer.types].includes("Files")) return;
        event.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragOver(false);
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.files.length) return;
        event.preventDefault();
        setDragOver(false);
        setDropped([...event.dataTransfer.files]);
      }}
    >
      {dragOver ? (
        <div className="ch-drop">
          <Icon src={a.upload} size={32} />
          Ziehe deine Datein hier rein
        </div>
      ) : null}
      <header className="ch-head">
        <button type="button" className="ch-head-who" onClick={() => (group ? setRenaming(true) : setProfile(true))} title={group ? "Gruppen-Name ändern" : "Profil ansehen"}>
          <ChatAvatar name={title} group={group ? title : undefined} />
          <span className="ch-head-copy">
            <strong>
              {title}
              {group ? <img className="ch-head-edit" src={a.edit} alt="" width={18} height={18} /> : null}
            </strong>
            {group ? <small className="members">{groupMembers(conv!, viewer)}</small> : <small>{STATUS_LABEL[statusOf(other!)]}</small>}
          </span>
        </button>
        {conv && messages.length ? (
          <div className="ch-search-wrap ch-head-search" ref={filterRef}>
            <label className="ch-search">
              <Icon src={a.searchDark} size={16} />
              <input
                value={query}
                placeholder="Suchen..."
                aria-label="Im Chat suchen"
                onChange={(event) => {
                  setQuery(event.target.value);
                  setHit(0);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && hits.length) setHit((h) => (h + 1) % hits.length);
                  if (event.key === "Escape") setQuery("");
                }}
              />
              {searching ? (
                <span className="ch-hits">
                  {hits.length ? `${Math.min(hit, hits.length - 1) + 1}/${hits.length}` : "Keine Treffer"}
                  <button type="button" aria-label="Vorheriger Treffer" disabled={hits.length < 2} onClick={() => setHit((h) => (h - 1 + hits.length) % hits.length)}>
                    <Icon src={a.chevronDown} size={12} className="up" />
                  </button>
                  <button type="button" aria-label="Nächster Treffer" disabled={hits.length < 2} onClick={() => setHit((h) => (h + 1) % hits.length)}>
                    <Icon src={a.chevronDown} size={12} />
                  </button>
                </span>
              ) : null}
              <button type="button" className={filterOpen || msgFilter.show.size ? "ch-filter-btn on" : "ch-filter-btn"} aria-expanded={filterOpen} onClick={() => setFilterOpen(!filterOpen)}>
                <Icon src={a.filterLines} size={16} />
                Filter
              </button>
            </label>
            {filterOpen ? (
              <FilterPop
                show={MSG_SHOW}
                sort={MSG_SORT}
                value={msgFilter}
                onChange={(next) => {
                  setMsgFilter(next);
                  setHit(0);
                }}
                onReset={() => setMsgFilter(NO_FILTER)}
              />
            ) : null}
          </div>
        ) : null}
        <span className="ch-head-tools">
          <button type="button" className={favorite ? "ch-tool on" : "ch-tool"} disabled={!conv} aria-pressed={favorite} onClick={toggleFav}>
            <img className="fav" src={a.chatFavourite} alt="" width={20} height={19} />
            Favoriten
          </button>
          {pinned.length ? (
            <button
              type="button"
              className="ch-tool"
              title="Zur nächsten angehefteten Nachricht"
              onClick={() => {
                const next = (pinIndex + 1) % pinned.length;
                setPinIndex(next);
                jumpTo(pinned[pinned.length - 1 - next].id);
              }}
            >
              <img src={a.chatPin} alt="" width={22} height={22} />
              {pinned.length} {pinned.length === 1 ? "Angeheftete Nachricht" : "Angeheftete Nachrichten"}
            </button>
          ) : null}
          {group ? null : (
            <button type="button" className="ch-tool" title="Telefonie folgt">
              <img src={a.chatPhone} alt="" width={19} height={18} />
              Anruf starten
            </button>
          )}
        </span>
      </header>

      <div className="ch-messages" ref={scroller}>
        {messages.length ? null : (
          <p className="ch-first">
            {group ? "Dies ist der Beginn dieses Gruppen-Chats mit:" : "Dies ist der Beginn eures Chats mit:"}
            <strong>{group ? groupMembers(conv!, viewer) : title}</strong>
          </p>
        )}
        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const newDay = i === 0 || dayKey(prev.at) !== dayKey(m.at);
          // Figma: a follow-up within a few minutes hangs under the first bubble, without photo and name.
          const followUp = !newDay && prev.from === m.from && !prev.deleted && new Date(m.at).getTime() - new Date(prev.at).getTime() < 5 * 60 * 1000;
          return (
            <Fragment key={m.id}>
              {newDay ? <span className="ch-day">{dayLabel(m.at)}</span> : null}
              <Bubble
                msg={m}
                mine={m.from === viewer}
                members={conv?.members ?? []}
                followUp={followUp}
                query={q}
                current={current === m.id}
                flash={flash === m.id}
                actions={actions(m)}
                editing={editing === m.id}
                onEdit={(text) => {
                  if (conv) editMessage(conv.id, m.id, withTokens(text, tagsOf(m.text)));
                  setEditing(null);
                }}
                onCancelEdit={() => setEditing(null)}
              />
            </Fragment>
          );
        })}
      </div>

      <Composer key={conv?.id ?? draft} viewer={viewer} onSend={send} dropped={dropped} onDroppedTaken={() => setDropped(null)} placeholder="Hier Nachricht verfassen..." />

      {/* Header click: the Organigramm person card overlay (Wissen → Organigramm). */}
      {profile && other ? <PersonPopFor name={other} onClose={() => setProfile(false)} /> : null}
      {renaming && conv ? (
        <RenameGroup
          name={title}
          onClose={() => setRenaming(false)}
          onSave={(name) => {
            const before = title;
            renameGroup(conv.id, name);
            setRenaming(false);
            onToast(toastOf("Gruppen-Name erfolgreich geändert.", () => renameGroup(conv.id, before)));
          }}
        />
      ) : null}
    </div>
  );
}

/** Figma "Gruppen-Chat Name ändern": one field, Abbrechen / Speichern. */
function RenameGroup({ name, onClose, onSave }: { name: string; onClose: () => void; onSave: (name: string) => void }) {
  const [value, setValue] = useState(name);
  return (
    <div className="wmodal" role="dialog" aria-label="Gruppen-Name ändern">
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="wmodal-body ch-rename">
        <button type="button" className="wmodal-close" aria-label="Schließen" onClick={onClose}>
          <img src={a.iconCloseDark} alt="" width={16} height={16} />
        </button>
        <label className="ch-rename-field">
          Gruppen-Name
          <input
            autoFocus
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => event.key === "Enter" && value.trim() && onSave(value)}
          />
        </label>
        <footer className="wmodal-foot centered">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn-primary" disabled={!value.trim() || value.trim() === name} onClick={() => onSave(value)}>
            Speichern
          </button>
        </footer>
      </div>
    </div>
  );
}

/** The text with the search term marked (Figma: white on #3835CD). */
function Marked({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>;
  const parts: React.ReactNode[] = [];
  const lower = text.toLowerCase();
  let from = 0;
  let at = lower.indexOf(query);
  while (at >= 0) {
    parts.push(text.slice(from, at), <mark key={at} className="ch-hit">{text.slice(at, at + query.length)}</mark>);
    from = at + query.length;
    at = lower.indexOf(query, from);
  }
  parts.push(text.slice(from));
  return <>{parts}</>;
}

/**
 * One message (Figma "Chat Bubbles"): my messages on the left (grey-blue), the others' on the right (green-grey),
 * each with photo, tail, name and the timestamp below. Mine show seen (eye) once all others read it, else the tick.
 * ⋮ (hover): Nachricht editieren, Anheften, Löschen; pinned text is blue with a pin; deleted shows a grey placeholder.
 */
function Bubble({
  msg,
  mine,
  members,
  followUp,
  query,
  current,
  flash,
  actions,
  editing,
  onEdit,
  onCancelEdit,
}: {
  msg: ChatMsg;
  mine: boolean;
  members: string[];
  followUp: boolean;
  query: string;
  current: boolean;
  flash: boolean;
  actions: ContextItem[];
  editing: boolean;
  onEdit: (text: string) => void;
  onCancelEdit: () => void;
}) {
  const seen = mine && members.filter((m) => m !== msg.from).every((m) => msg.readBy.includes(m));
  // Editing works on the readable text; tags in it stay linked when their label is kept.
  const [draft, setDraft] = useState(() => displayText(msg.text));
  const cls = ["ch-msg", mine ? "mine" : "", followUp ? "follow" : "", msg.deleted ? "deleted" : "", msg.pinned ? "pinned" : "", editing ? "editing" : "", current ? "current" : "", flash ? "flash" : ""].filter(Boolean).join(" ");
  return (
    <div className={cls} data-msg={msg.id}>
      <span className="ch-msg-photo">{followUp ? null : <ChatAvatar name={msg.from} size={48} />}</span>
      <div className="ch-msg-col">
        <div className="ch-bubble">
          {followUp || msg.deleted ? null : <img className="ch-tail" src={mine ? a.chatTailMe : a.chatTailOther} alt="" />}
          {msg.deleted ? (
            <p className="ch-deleted">Nachricht wurde gelöscht</p>
          ) : (
            <>
              <span className="ch-bubble-head">
                {followUp ? <span /> : <strong>{msg.from}</strong>}
                <span className="ch-bubble-tools">
                  {msg.pinned ? <img className="ch-pin" src={a.chatPinFilled} alt="Angeheftet" title="Angeheftet" /> : null}
                  {actions.length && !editing ? (
                    <span className="ch-menu">
                      <ContextMenu label="Nachricht bearbeiten" items={actions} />
                    </span>
                  ) : null}
                </span>
              </span>
              {editing ? (
                <span className="ch-edit">
                  <textarea
                    autoFocus
                    value={draft}
                    rows={Math.min(6, draft.split("\n").length + 1)}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        onEdit(draft);
                      }
                      if (event.key === "Escape") onCancelEdit();
                    }}
                  />
                  <span className="ch-edit-actions">
                    <button type="button" className="btn-secondary small" onClick={onCancelEdit}>
                      Abbrechen
                    </button>
                    <button type="button" className="btn-primary small" disabled={!draft.trim()} onClick={() => onEdit(draft)}>
                      Speichern
                    </button>
                  </span>
                </span>
              ) : (
                <>
                  {msg.text ? (
                    <p>
                      <MessageText text={msg.text} query={query} />
                    </p>
                  ) : null}
                  {msg.files?.length ? (
                    <span className="ch-files">
                      {msg.files.map((f, i) => (
                        <FileCard key={`${f.name}-${i}`} file={f} />
                      ))}
                    </span>
                  ) : null}
                  <MessagePreview text={msg.text} />
                </>
              )}
            </>
          )}
        </div>
        <small className="ch-stamp">
          {mine ? <img src={seen ? a.chatSeen : a.chatDelivered} alt="" title={seen ? "Gesehen" : "Zugestellt, noch nicht gesehen"} /> : null}
          {stamp(msg.at)}
          {msg.edited && !msg.deleted ? <em> · bearbeitet</em> : null}
        </small>
      </div>
    </div>
  );
}

/** Turns the tagged labels in a text back into tag tokens (first unconverted occurrence of each, in order). */
function withTokens(text: string, refs: TagRef[]) {
  let out = text;
  let from = 0;
  for (const ref of refs) {
    const at = out.indexOf(ref.label, from);
    if (at < 0) continue;
    const token = tagToken(ref);
    out = out.slice(0, at) + token + out.slice(at + ref.label.length);
    from = at + token.length;
  }
  return out;
}

/** The message: text with the search marked, tags as underlined links (open their file), links clickable. */
function MessageText({ text, query }: { text: string; query: string }) {
  const openTag = useOpenTag();
  return (
    <>
      {parseText(text).map((seg, i) =>
        seg.type === "text" ? (
          <Marked key={i} text={seg.text} query={query} />
        ) : seg.type === "tag" ? (
          <button key={i} type="button" className="ch-tag" onClick={() => openTag(seg.ref)} title={`${seg.ref.label} öffnen`}>
            <Marked text={seg.ref.label} query={query} />
          </button>
        ) : (
          <a key={i} className="ch-link" href={/^https?:/i.test(seg.url) ? seg.url : `https://${seg.url}`} target="_blank" rel="noreferrer noopener" onClick={(event) => {
            const target = winoTarget(seg.url);
            if (target) {
              event.preventDefault();
              openTag(target);
            }
          }}>
            <Marked text={seg.url} query={query} />
          </a>
        ),
      )}
    </>
  );
}

/**
 * Preview under a message (Figma "PREVIEWS: TAGGING oder LINK"): the first tag or Wino link gets its system preview
 * (Partner, Mitarbeiter, Workflow, Vertrag). External links have no preview here (no server to read the page): they
 * stay a plain link, which is the Figma "Fallback".
 */
function MessagePreview({ text }: { text: string }) {
  const ref = tagsOf(text)[0] ?? linksOf(text).map((u) => winoTarget(u)).find(Boolean) ?? null;
  return ref ? <TagPreview tagRef={ref} /> : null;
}

/**
 * Message box (Figma "Message Box"): grows with the text; Enter sends, Shift+Enter adds a line. "@" (typed or the @
 * button) opens "Taggen:" – no query: the last 3 used; typing narrows it. A picked tag goes in without the "@",
 * underlined (a mirror layer behind the transparent textarea draws the underline).
 */
/** Text from a Schnellsuche command ("nachricht an … <text>"), taken by the next message box that opens. */
let chatPrefill: string | null = null;

function Composer({
  viewer,
  onSend,
  placeholder,
  dropped,
  onDroppedTaken,
}: {
  viewer: string;
  onSend: (text: string, files: ChatFile[]) => void;
  placeholder: string;
  dropped: File[] | null;
  onDroppedTaken: () => void;
}) {
  const [text, setText] = useState(() => {
    const t = chatPrefill ?? "";
    chatPrefill = null;
    return t;
  });
  // Attachments: picked (Hochladen / drop) → wizard per file → ready chips; failed ones stay with their error.
  const [files, setFiles] = useState<ChatFile[]>([]);
  const [failed, setFailed] = useState<{ name: string; mime: string; size: number; error: string }[]>([]);
  const [queue, setQueue] = useState<File[]>([]);
  const [menu, setMenu] = useState<"attach" | "emoji" | null>(null);
  const [spaces, setSpaces] = useState(false);
  const take = (list: File[]) => {
    const ok = list.filter((f) => f.size <= MAX_BYTES);
    const bad = list.filter((f) => f.size > MAX_BYTES);
    setFailed((prev) => [...prev, ...bad.map((f) => ({ name: f.name, mime: f.type, size: f.size, error: `Upload fehlgeschlagen: zu groß (${sizeText(f.size)}, max. 20 MB)` }))]);
    setQueue((prev) => [...prev, ...ok]);
    setMenu(null);
  };
  useEffect(() => {
    if (!dropped) return;
    take(dropped);
    onDroppedTaken();
  }, [dropped]);
  const insertAtCaret = (piece: string) => {
    const el = area.current;
    const at = el ? el.selectionStart : text.length;
    const next = text.slice(0, at) + piece + text.slice(at);
    setText(next);
    const pos = at + piece.length;
    setCaret(pos);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(pos, pos);
    });
  };
  const [refs, setRefs] = useState<TagRef[]>([]);
  const [caret, setCaret] = useState(0);
  const [active, setActive] = useState(0);
  const [dismissed, setDismissed] = useState<number | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  // "@query" right before the caret.
  const before = text.slice(0, caret);
  const trigger = /(^|\s)@([^\s@]*)$/.exec(before);
  const atPos = trigger ? caret - trigger[2].length - 1 : -1;
  const open = Boolean(trigger) && dismissed !== atPos;
  const hits = open ? suggest(viewer, trigger![2]) : [];

  // Tags whose label was edited away are no longer tags.
  const liveRefs = refs.filter((r) => text.includes(r.label));

  const pick = (entry: TagEntry) => {
    const ref: TagRef = { kind: entry.kind, id: entry.id, label: entry.label };
    const next = `${text.slice(0, atPos)}${entry.label} ${text.slice(caret)}`;
    setText(next);
    setRefs([...liveRefs, ref]);
    rememberTag(viewer, ref);
    const pos = atPos + entry.label.length + 1;
    setCaret(pos);
    requestAnimationFrame(() => {
      area.current?.focus();
      area.current?.setSelectionRange(pos, pos);
    });
  };
  const canSend = Boolean(text.trim()) || files.length > 0;
  const send = () => {
    if (!canSend) return;
    // Refs in the order their labels appear.
    const ordered = [...liveRefs].sort((x, y) => text.indexOf(x.label) - text.indexOf(y.label));
    onSend(withTokens(text, ordered), files);
    setText("");
    setFiles([]);
    setFailed([]);
    setRefs([]);
    setCaret(0);
    area.current?.focus();
  };
  const mention = () => {
    const el = area.current;
    const at = el ? el.selectionStart : text.length;
    const lead = at > 0 && !/\s/.test(text[at - 1]) ? " @" : "@";
    const next = text.slice(0, at) + lead + text.slice(at);
    setText(next);
    setDismissed(null);
    const pos = at + lead.length;
    setCaret(pos);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(pos, pos);
    });
  };

  // Mirror: the same text, tags and links underlined.
  const marks = useMemo(() => {
    const spans: { from: number; to: number }[] = [];
    for (const r of liveRefs) {
      let at = text.indexOf(r.label);
      while (at >= 0) {
        spans.push({ from: at, to: at + r.label.length });
        at = text.indexOf(r.label, at + r.label.length);
      }
    }
    for (const seg of parseText(text)) if (seg.type === "link") {
      const at = text.indexOf(seg.url);
      if (at >= 0) spans.push({ from: at, to: at + seg.url.length });
    }
    spans.sort((x, y) => x.from - y.from);
    const out: React.ReactNode[] = [];
    let from = 0;
    spans.forEach((sp, i) => {
      if (sp.from < from) return;
      out.push(text.slice(from, sp.from), <u key={i}>{text.slice(sp.from, sp.to)}</u>);
      from = sp.to;
    });
    out.push(text.slice(from), "\u200b");
    return out;
  }, [text, liveRefs]);

  return (
    <div className="ch-compose">
      {files.length || failed.length ? (
        <div className="ch-compose-files">
          {files.map((f, i) => (
            <FileChip key={`${f.name}-${i}`} file={f} onRemove={() => setFiles(files.filter((_, j) => j !== i))} />
          ))}
          {failed.map((f, i) => (
            <FileChip key={`x-${f.name}-${i}`} file={f} error={f.error} onRemove={() => setFailed(failed.filter((_, j) => j !== i))} />
          ))}
        </div>
      ) : null}
      {menu === "attach" ? <AttachMenu onFiles={take} onSpaces={() => (setMenu(null), setSpaces(true))} onClose={() => setMenu(null)} /> : null}
      {menu === "emoji" ? <EmojiPicker onPick={(e) => insertAtCaret(e)} onClose={() => setMenu(null)} /> : null}
      {queue.length ? (
        <UploadWizard
          key={`${queue[0].name}-${queue.length}`}
          file={queue[0]}
          onClose={() => setQueue(queue.slice(1))}
          onDone={(f) => {
            setFiles((prev) => [...prev, f]);
            setQueue((prev) => prev.slice(1));
          }}
        />
      ) : null}
      {spaces ? (
        <SpacesPicker
          onClose={() => setSpaces(false)}
          onPick={(f) => {
            setFiles((prev) => [...prev, f]);
            setSpaces(false);
          }}
        />
      ) : null}
      {open && hits.length ? (
        <div className="ch-suggest" role="listbox" aria-label="Taggen">
          <small>Taggen:</small>
          {hits.map((h, i) => (
            <button
              type="button"
              role="option"
              aria-selected={i === active % hits.length}
              key={`${h.kind}-${h.id}`}
              className={i === active % hits.length ? "on" : undefined}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(h)}
            >
              <span className={h.photo ? "ch-suggest-ico photo" : "ch-suggest-ico"}>
                <img src={h.photo || h.icon || a.clientBlank} alt="" />
              </span>
              <span className="ch-suggest-copy">
                <em>{h.label}</em>
                <span>{h.sub}</span>
              </span>
            </button>
          ))}
        </div>
      ) : null}
      <div className="ch-input">
        <div className="ch-mirror" ref={mirror} aria-hidden>
          {marks}
        </div>
        <textarea
          ref={area}
          rows={1}
          value={text}
          placeholder={placeholder}
          aria-label="Nachricht"
          onScroll={(event) => mirror.current && (mirror.current.scrollTop = event.currentTarget.scrollTop)}
          onChange={(event) => {
            setText(event.target.value);
            setCaret(event.target.selectionStart);
            setActive(0);
          }}
          onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
          onKeyDown={(event) => {
            if (open && hits.length) {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                setActive((x) => (x + (event.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length);
                return;
              }
              if (event.key === "Enter" || event.key === "Tab") {
                event.preventDefault();
                pick(hits[active % hits.length]);
                return;
              }
              if (event.key === "Escape") {
                event.preventDefault();
                setDismissed(atPos);
                return;
              }
            }
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              send();
            }
          }}
        />
      </div>
      <span className="ch-compose-tools">
        <button type="button" className={menu === "emoji" ? "ch-compose-btn on" : "ch-compose-btn"} title="Emoji" aria-label="Emoji" aria-expanded={menu === "emoji"} onClick={() => setMenu(menu === "emoji" ? null : "emoji")}>
          <img src={a.chatEmoji} alt="" />
        </button>
        <button type="button" className="ch-compose-btn" title="Taggen (@)" aria-label="Taggen" onClick={mention}>
          <img src={a.chatMention} alt="" />
        </button>
        <button type="button" className={menu === "attach" ? "ch-compose-btn on" : "ch-compose-btn"} title="Datei hochladen" aria-label="Datei hochladen" aria-expanded={menu === "attach"} onClick={() => setMenu(menu === "attach" ? null : "attach")}>
          <img src={a.chatAttachment} alt="" />
        </button>
      </span>
      <button type="button" className="ch-send" aria-label="Senden" disabled={!canSend} onClick={send}>
        <img src={a.chatSend} alt="" />
      </button>
    </div>
  );
}
