import { useEffect, useState } from "react";
import { mePhoto } from "../photos";
import * as a from "../assets/index";
import { ABTEILUNGEN, TEAM, isEmployee, photoOf } from "../manager/hrmTeam";

/**
 * Chat (Figma Wino 5936:100325, "Chat Interface"): one store for every place a chat is shown (Home → Kommunikation →
 * Chat, Mitarbeiter tab → Kommunikation → Chat). Conversations live in localStorage and follow other tabs (storage
 * event). The viewer is whoever the chat is shown for: Julia Atkinson at Home, the Mitarbeiter in their tab.
 * There is no backend: after a message the other side "reads" it and answers with a short made-up reply.
 */

export const ME = "Julia Atkinson";

export type ChatMsg = {
  id: string;
  from: string;
  text: string;
  at: string;
  readBy: string[];
  /** Edited after sending ("bearbeitet"). */
  edited?: boolean;
  /** Deleted: shows "Nachricht wurde gelöscht"; the text stays for Rückgängig. */
  deleted?: boolean;
  /** Pinned in this chat (shared by everyone in it). */
  pinned?: boolean;
  /** Attachments (phase 4): uploaded through the DMS or picked from Spaces. */
  files?: ChatFile[];
};

/** A file in a message. `preview` is a small data URL for images (kept in the browser); `path` = DMS Ablageort. */
export type ChatFile = { name: string; mime: string; size: number; path?: string[]; preview?: string; fromSpaces?: boolean };
export type ChatConv = {
  id: string;
  kind: "single" | "group";
  /** Groups only. */
  title?: string;
  members: string[];
  messages: ChatMsg[];
  favoriteBy: string[];
  createdAt: string;
};
type State = { version: 1; convs: ChatConv[]; seeded: string[] };

const KEY = "wino.chat.v1";
const listeners = new Set<() => void>();
let state: State = load();

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as State;
      if (parsed.version === 1) return parsed;
    }
  } catch {
    // fall through to the seed
  }
  return { version: 1, convs: [], seeded: [] };
}

function save(next: State) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // not saved: holds until reload
  }
  listeners.forEach((fn) => fn());
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== KEY) return;
    state = load();
    listeners.forEach((fn) => fn());
  });
}

/** Re-renders whenever the chat changes (here or in another tab). */
export function useChat(viewer: string) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const fn = () => setTick((n) => n + 1);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  ensureSeed(viewer);
  return state.convs.filter((c) => c.members.includes(viewer));
}

// ---------------------------------------------------------------- people

export type Status = "verfuegbar" | "abwesend";

function hash(text: string) {
  let s = 0;
  for (const ch of text) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return s;
}

/** Verfügbar / Abwesend (made up, stable per person; people in Karenz are away). */
export function statusOf(name: string): Status {
  if (name === ME) return "verfuegbar";
  if (/Stocker-Baier/.test(name)) return "abwesend";
  return hash(name) % 5 === 0 ? "abwesend" : "verfuegbar";
}
export const STATUS_LABEL: Record<Status, string> = { verfuegbar: "Verfügbar", abwesend: "Abwesend" };

/** Why someone is away (made up, stable): krank, im Termin, Urlaub or Karenz. Used by the side-nav filter. */
export type AwayReason = "krank" | "termin" | "urlaub" | "karenz";
export function awayReason(name: string): AwayReason | null {
  if (statusOf(name) !== "abwesend") return null;
  if (/Stocker-Baier/.test(name)) return "karenz";
  return (["krank", "termin", "urlaub"] as const)[hash(name) % 3];
}

export function chatPhoto(name: string) {
  return name === ME ? mePhoto(a.empLucy) : photoOf(name);
}

/** Everyone you can chat with: the Mitarbeiter (no Bewerber) plus Lucy, without the viewer. */
export function contactsOf(viewer: string) {
  const names = [ME, ...TEAM.filter(isEmployee).map((m) => m.name)];
  return [...new Set(names)].filter((n) => n !== viewer);
}

// ---------------------------------------------------------------- dates

const DAY = 24 * 3600 * 1000;
const at = (daysAgo: number, hh: number, mm: number) => {
  const d = new Date();
  d.setHours(hh, mm, 0, 0);
  return new Date(d.getTime() - daysAgo * DAY).toISOString();
};

// ---------------------------------------------------------------- seed

let seq = 0;
const id = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(seq++).toString(36)}`;

type Line = [from: string, text: string, daysAgo: number, hh: number, mm: number, read?: boolean];

function conv(kind: "single" | "group", members: string[], lines: Line[], opts: { title?: string; favoriteBy?: string[] } = {}): ChatConv {
  return {
    id: id("c"),
    kind,
    title: opts.title,
    members,
    favoriteBy: opts.favoriteBy ?? [],
    createdAt: lines.length ? at(lines[0][2], lines[0][3], lines[0][4]) : new Date().toISOString(),
    messages: lines.map(([from, text, d, hh, mm, read = true]) => ({
      id: id("m"),
      from,
      text,
      at: at(d, hh, mm),
      // Read by everyone, unless marked unread for the others.
      readBy: read ? [...members] : [from],
    })),
  };
}

/** Lucy's chats (Figma: Bauer Anna and Weber Charlotte as Favoriten, a Workflow group, the rest under Alle). */
function lucySeed(): ChatConv[] {
  const gertrud = "Gertrud Badura";
  const julia = "Julia Heigl";
  const janine = "Janine Gungl";
  const michael = "Michael Pitzer";
  const christian = "Christian Huber";
  const silvia = "Silvia Fischbacher";
  return [
    conv(
      "single",
      [ME, gertrud],
      [
        [ME, "Guten Morgen, Gertrud!\nIch hoffe, du bist gut in den neuen Tag gestartet :) - Hast du schon die neuen Schadensfotos von Familie Binder gesehen?", 1, 9, 41],
        [gertrud, "Hi Julia, danke 🙂 - ich hoffe du auch! Nein, habe ich noch nicht. Kannst du sie mir vielleicht schicken?", 1, 11, 41],
        [ME, "Klar, ich lege sie dir in den Ordner Schäden. Sag mir Bescheid, wenn etwas fehlt.", 0, 8, 12],
        [gertrud, "Super, danke! Ich schaue sie mir gleich nach dem Termin an.", 0, 9, 5, false],
      ],
      { favoriteBy: [ME] },
    ),
    conv(
      "single",
      [ME, julia],
      [
        [julia, "Hallo Julia, dein Urlaubsantrag für die Weihnachtswoche ist genehmigt.", 2, 14, 20],
        [ME, "Danke dir, Julia!", 2, 14, 31],
        [julia, "Wie oft hat Herr Stoviak eigentlich schon wegen der Vertragsänderung angerufen?", 0, 10, 2, false],
        [julia, "Er ist gerade wieder in der Leitung.", 0, 10, 3, false],
      ],
      { favoriteBy: [ME] },
    ),
    conv(
      "group",
      [ME, gertrud, julia, janine, michael, christian],
      [
        [michael, "Ich habe den Workflow #01040423 angelegt, bitte alle einmal drüberschauen.", 3, 8, 30],
        [janine, "Erledigt, von meiner Seite passt alles.", 3, 9, 12],
        [christian, "Die Unterlagen für die Freigabe liegen im DMS.", 1, 16, 45],
        [ME, "Danke euch, ich gebe ihn heute noch frei.", 0, 7, 58],
      ],
      { title: "Workflow #01040423" },
    ),
    conv(
      "single",
      [ME, janine],
      [
        [janine, "Kannst du dich erinnern, wann der Kunde Grünwald seine Polizze geschickt hat?", 4, 13, 10],
        [ME, "Das war Anfang November, ich schaue im Verlauf nach.", 4, 13, 22],
        [janine, "Haha, nein ich weiss leider auch nicht mehr genau 😅", 4, 13, 25],
      ],
    ),
    conv("single", [ME, michael], [[michael, "Ich habe dir die Präsentation für Freitag geschickt.", 6, 15, 0], [ME, "Danke dir :)", 6, 15, 12]]),
    conv("single", [ME, silvia], [[silvia, "Der Schaden 301032 ist jetzt abgeschlossen.", 9, 11, 40], [ME, "Perfekt, danke für die schnelle Bearbeitung!", 9, 11, 55]]),
  ];
}

const OPENERS = [
  "Hast du kurz Zeit für eine Frage zu einem Kunden?",
  "Ich habe die Unterlagen in den Ordner gelegt.",
  "Kannst du mir bitte die Polizze von gestern weiterleiten?",
  "Danke für deine Hilfe heute!",
  "Der Termin morgen um 10 Uhr passt für mich.",
  "Kannst du meine Rückrufe übernehmen, ich bin im Termin?",
];

/** A Mitarbeiter's chats: a few colleagues from their Abteilung (seeded by name). */
function personSeed(viewer: string): ChatConv[] {
  const dept = ABTEILUNGEN.find((d) => d.people.includes(viewer));
  const mates = (dept?.people ?? []).filter((n) => n !== viewer).slice(0, 4);
  const h = hash(viewer);
  return mates.slice(0, 3).map((mate, i) =>
    conv("single", [viewer, mate], [
      [mate, OPENERS[(h + i) % OPENERS.length], i + 1, 9 + i, 15],
      [viewer, "Ja, mache ich gleich.", i + 1, 9 + i, 32],
      ...(i === 0 ? ([[mate, "Danke dir!", 0, 8, 47, false]] as Line[]) : []),
    ]),
  );
}

function ensureSeed(viewer: string) {
  if (state.seeded.includes(viewer)) return;
  const fresh = viewer === ME ? lucySeed() : personSeed(viewer);
  // A conversation with the same people may already exist (seeded from the other side).
  const has = (c: ChatConv) => state.convs.some((x) => x.kind === c.kind && x.title === c.title && x.members.length === c.members.length && c.members.every((m) => x.members.includes(m)));
  state = { ...state, convs: [...state.convs, ...fresh.filter((c) => !has(c))], seeded: [...state.seeded, viewer] };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // not saved
  }
}

// ---------------------------------------------------------------- queries

export const lastOf = (c: ChatConv) => c.messages[c.messages.length - 1];
export const lastAt = (c: ChatConv) => lastOf(c)?.at ?? c.createdAt;
export const unreadOf = (c: ChatConv, viewer: string) => c.messages.filter((m) => m.from !== viewer && !m.readBy.includes(viewer)).length;
/** The other person of a single chat. */
export const otherOf = (c: ChatConv, viewer: string) => c.members.find((m) => m !== viewer) ?? viewer;
export const titleOf = (c: ChatConv, viewer: string) => (c.kind === "group" ? c.title ?? "Gruppen-Chat" : otherOf(c, viewer));
/** Latest activity first (Figma "Ordering": a new message moves the chat to the top). */
export const byLatest = (x: ChatConv, y: ChatConv) => lastAt(y).localeCompare(lastAt(x));
export const singleWith = (convs: ChatConv[], viewer: string, other: string) => convs.find((c) => c.kind === "single" && c.members.includes(viewer) && c.members.includes(other));

// ---------------------------------------------------------------- actions

function update(convId: string, fn: (c: ChatConv) => ChatConv) {
  save({ ...state, convs: state.convs.map((c) => (c.id === convId ? fn(c) : c)) });
}

export function markRead(convId: string, viewer: string) {
  const c = state.convs.find((x) => x.id === convId);
  if (!c || !unreadOf(c, viewer)) return;
  update(convId, (x) => ({ ...x, messages: x.messages.map((m) => (m.readBy.includes(viewer) ? m : { ...m, readBy: [...m.readBy, viewer] })) }));
}

export function toggleFavorite(convId: string, viewer: string) {
  update(convId, (c) => ({ ...c, favoriteBy: c.favoriteBy.includes(viewer) ? c.favoriteBy.filter((n) => n !== viewer) : [...c.favoriteBy, viewer] }));
}

/** Starts (or finds) a chat. One person → single chat; two or more → a new group. */
/** Opens the next ChatView on a chat with this person (e.g. the chat button of a Wissen Organigramm card). */
let pendingContact: string | null = null;
export const openChatWith = (name: string) => {
  pendingContact = name;
};
export const pendingChatContact = () => pendingContact;
export const clearPendingChat = () => {
  pendingContact = null;
};

export function startChat(viewer: string, people: string[]): string {
  if (people.length === 1) {
    const found = singleWith(state.convs, viewer, people[0]);
    if (found) return found.id;
  }
  const c: ChatConv = {
    id: id("c"),
    kind: people.length === 1 ? "single" : "group",
    title: people.length === 1 ? undefined : "Gruppen-Chat",
    members: [viewer, ...people],
    messages: [],
    favoriteBy: [],
    createdAt: new Date().toISOString(),
  };
  save({ ...state, convs: [...state.convs, c] });
  return c.id;
}

const REPLIES = ["Danke dir, schaue ich mir gleich an!", "Alles klar 👍", "Super, danke für die Info.", "Mache ich, melde mich später.", "Passt, bis gleich!", "Danke, das hilft mir sehr."];

export function sendMessage(convId: string, viewer: string, text: string, files: ChatFile[] = []) {
  const body = text.trim();
  if (!body && !files.length) return;
  const msg: ChatMsg = { id: id("m"), from: viewer, text: body, at: new Date().toISOString(), readBy: [viewer], ...(files.length ? { files } : {}) };
  update(convId, (c) => ({ ...c, messages: [...c.messages, msg] }));
  const c = state.convs.find((x) => x.id === convId);
  if (!c) return;
  const others = c.members.filter((m) => m !== viewer);
  const reader = others.find((m) => statusOf(m) === "verfuegbar");
  if (!reader) return; // everyone away: stays unseen
  // The other side reads it (eye icon) and, in a single chat, answers.
  window.setTimeout(() => update(convId, (x) => ({ ...x, messages: x.messages.map((m) => (m.id === msg.id ? { ...m, readBy: [...new Set([...m.readBy, ...others.filter((o) => statusOf(o) === "verfuegbar")])] } : m)) })), 1500);
  if (c.kind !== "single") return;
  window.setTimeout(() => {
    const reply: ChatMsg = { id: id("m"), from: reader, text: files.length && !body ? "Danke, habe die Datei bekommen!" : REPLIES[hash(body) % REPLIES.length], at: new Date().toISOString(), readBy: [reader] };
    update(convId, (x) => ({ ...x, messages: [...x.messages, reply] }));
  }, 3200);
}

// ---------------------------------------------------------------- message actions (phase 2)

function updateMsg(convId: string, msgId: string, fn: (m: ChatMsg) => ChatMsg) {
  update(convId, (c) => ({ ...c, messages: c.messages.map((m) => (m.id === msgId ? fn(m) : m)) }));
}

export function editMessage(convId: string, msgId: string, text: string) {
  const body = text.trim();
  if (!body) return;
  updateMsg(convId, msgId, (m) => (m.text === body ? m : { ...m, text: body, edited: true }));
}

export function setDeleted(convId: string, msgId: string, deleted: boolean) {
  updateMsg(convId, msgId, (m) => ({ ...m, deleted, pinned: deleted ? false : m.pinned }));
}

export function setPinned(convId: string, msgId: string, pinned: boolean) {
  updateMsg(convId, msgId, (m) => ({ ...m, pinned }));
}

export function renameGroup(convId: string, title: string) {
  const name = title.trim();
  if (!name) return;
  update(convId, (c) => ({ ...c, title: name }));
}

// ---------------------------------------------------------------- incoming messages (simulation)

const INCOMING = [
  "Hast du kurz Zeit? Ich hätte eine Frage zu einem Kunden.",
  "Kannst du mir bitte die Polizze weiterleiten?",
  "Der Termin morgen passt, danke!",
  "Ich habe die Unterlagen in den Ordner gelegt.",
  "Kannst du heute noch den Rückruf übernehmen?",
  "Danke für deine Hilfe vorhin! 🙂",
  "Ist der Workflow schon freigegeben?",
  "Kurze Info: Ich bin ab 14 Uhr im Außentermin.",
  "Hast du die neuen Schadensfotos gesehen?",
  "Könntest du dir das Angebot noch einmal ansehen?",
];

/**
 * Figma "Ordering" / "New Message": while a chat is open, colleagues keep writing in. Every 25–50 s an available
 * colleague of the viewer sends a message (in their chat, or a new one); the chat moves to the top with its badge.
 */
export function startIncoming(viewer: string) {
  let timer = 0;
  const tick = () => {
    const mine = state.convs.filter((c) => c.kind === "single" && c.members.includes(viewer));
    const known = mine.map((c) => otherOf(c, viewer)).filter((n) => statusOf(n) === "verfuegbar");
    const pool = known.length && Math.random() < 0.75 ? known : contactsOf(viewer).filter((n) => statusOf(n) === "verfuegbar");
    const from = pool[Math.floor(Math.random() * pool.length)];
    if (from) {
      const convId = singleWith(state.convs, viewer, from)?.id ?? startChat(viewer, [from]);
      const msg: ChatMsg = { id: id("m"), from, text: INCOMING[Math.floor(Math.random() * INCOMING.length)], at: new Date().toISOString(), readBy: [from] };
      update(convId, (c) => ({ ...c, messages: [...c.messages, msg] }));
    }
    timer = window.setTimeout(tick, 25000 + Math.random() * 25000);
  };
  timer = window.setTimeout(tick, 15000 + Math.random() * 10000);
  return () => window.clearTimeout(timer);
}
