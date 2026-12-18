import { useSyncExternalStore } from "react";

/**
 * Kommentar-Modus (Dave, Dec 2026): comments pinned onto any spot of the prototype, shared between machines through
 * a Google Sheet (Apps Script web app, `Kommentare.gs`, setup in SETUP.md). Without a web-app URL the comments stay
 * in this browser (localStorage), so the mode also works locally.
 */

/** The Apps Script web-app URL ("…/exec"). Empty = local mode. */
export const COMMENTS_URL = "https://script.google.com/macros/s/AKfycbyRKF2h-tQrYu2IfE1Qxx2J1NlcM5UsAo34Zq7_oFX7h6Iz0n_DzZ4MrpnGvbfsklfp/exec";

export type Reply = { id: string; autor: string; erstellt: string; text: string };
export type Kommentar = {
  id: string;
  erstellt: string;
  autor: string;
  /** Hash route the comment sits on, e.g. "#/person/julia-atkinson/stammdaten". */
  seite: string;
  text: string;
  status: "offen" | "erledigt";
  antworten: Reply[];
  /** CSS path of the element it was placed on, and the spot inside it (0–1). */
  element: string;
  fx: number;
  fy: number;
  /** Fallback when the element is gone: x as a share of the window width, y in px. */
  x: number;
  y: number;
  /** Short text of the element, for the list. */
  kontext: string;
  geaendert: string;
};

export type Who = { name: string; code: string };
export type SyncState = "lokal" | "laden" | "verbunden" | "code" | "fehler";

const LOCAL_KEY = "wino.comments.local.v1";
const WHO_KEY = "wino.comments.who.v1";
export const remote = (COMMENTS_URL as string) !== "";

let comments: Kommentar[] = [];
let sync = (remote ? "laden" : "lokal") as SyncState;
let snapshot: { comments: Kommentar[]; sync: SyncState; unsent: number } = { comments, sync, unsent: 0 };
const listeners = new Set<() => void>();

/**
 * Remote writes wait in an outbox (kept in localStorage, so nothing is lost on a reload or a dropped connection)
 * and are sent one after another; the list shown is always the sheet's last answer with the unsent writes on top.
 */
type Op = Record<string, unknown> & { action: string };
const OUTBOX_KEY = "wino.comments.outbox.v1";
let outbox: Op[] = readOutbox();
/** The sheet's last accepted answer (without the unsent writes). */
let server: Kommentar[] = [];

function readOutbox(): Op[] {
  try {
    const list = JSON.parse(localStorage.getItem(OUTBOX_KEY) ?? "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function saveOutbox() {
  localStorage.setItem(OUTBOX_KEY, JSON.stringify(outbox));
}

function emit() {
  snapshot = { comments, sync, unsent: remote ? outbox.length : 0 };
  listeners.forEach((l) => l());
}

/** Applies one write to a list (idempotent, so replaying a write the sheet already has changes nothing). */
function applyOp(list: Kommentar[], op: Op): Kommentar[] {
  const id = String(op.id ?? (op.comment as Kommentar | undefined)?.id ?? "");
  if (op.action === "add") {
    const k = op.comment as Kommentar;
    return list.some((c) => c.id === k.id) ? list : [...list, k];
  }
  if (op.action === "reply") {
    const r = op.reply as Reply;
    return list.map((c) => (c.id === id && !c.antworten.some((x) => x.id === r.id) ? { ...c, antworten: [...c.antworten, r] } : c));
  }
  if (op.action === "status") return list.map((c) => (c.id === id ? { ...c, status: op.status === "erledigt" ? "erledigt" : "offen" } : c));
  if (op.action === "delete") return list.filter((c) => c.id !== id);
  return list;
}

function recompute() {
  comments = outbox.reduce(applyOp, server);
}

function normalize(raw: Record<string, unknown>): Kommentar {
  const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const str = (v: unknown) => (v == null ? "" : String(v));
  return {
    id: str(raw.id),
    erstellt: str(raw.erstellt),
    autor: str(raw.autor),
    seite: str(raw.seite),
    text: str(raw.text),
    status: raw.status === "erledigt" ? "erledigt" : "offen",
    antworten: Array.isArray(raw.antworten) ? (raw.antworten as Reply[]) : [],
    element: str(raw.element),
    fx: num(raw.fx),
    fy: num(raw.fy),
    x: num(raw.x),
    y: num(raw.y),
    kontext: str(raw.kontext),
    geaendert: str(raw.geaendert),
  };
}

function readLocal(): Kommentar[] {
  try {
    const list = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? "[]");
    return Array.isArray(list) ? list.map(normalize) : [];
  } catch {
    return [];
  }
}

function writeLocal() {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(comments));
}

export function getWho(): Who | null {
  try {
    const w = JSON.parse(localStorage.getItem(WHO_KEY) ?? "null");
    return w && typeof w.name === "string" && w.name.trim() ? { name: w.name, code: String(w.code ?? "") } : null;
  } catch {
    return null;
  }
}

export function setWho(who: Who) {
  localStorage.setItem(WHO_KEY, JSON.stringify(who));
  if (remote) void refresh();
  emit();
}

type Answer = { ok: boolean; error?: string; comments?: Record<string, unknown>[] } | null;

async function post(body: Record<string, unknown>): Promise<Answer> {
  const who = getWho();
  if (!remote || !who) return null;
  try {
    // text/plain keeps it a "simple" request (no CORS preflight, which Apps Script does not answer).
    const res = await fetch(COMMENTS_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ ...body, code: who.code }) });
    return (await res.json()) as Answer;
  } catch {
    return null;
  }
}

/** Every request gets a number; an answer is used only if no newer write has been answered since it was sent. */
let seq = 0;
let lastWrite = 0;

function accept(n: number, data: Answer) {
  if (n < lastWrite || !data?.comments) return;
  server = data.comments.map(normalize);
  sync = "verbunden";
  recompute();
  emit();
}

let flushing: Promise<void> | null = null;

/** Sends the outbox one write at a time; stops (and keeps the rest) when the sheet cannot be reached. */
function flush(): Promise<void> {
  if (!remote || !getWho()) return Promise.resolve();
  flushing ??= (async () => {
    while (outbox.length) {
      const op = outbox[0]!;
      const n = ++seq;
      const data = await post(op);
      // No answer (offline, timeout) or a wrong code: keep the write and try again later. Any other refusal
      // ("nicht gefunden", "leer") is final, so the write is dropped instead of blocking the ones behind it.
      if (!data || (!data.ok && data.error === "code")) {
        sync = data?.error === "code" ? "code" : "fehler";
        emit();
        break;
      }
      // Done (or refused for good): take it off the outbox.
      outbox = outbox.slice(1);
      saveOutbox();
      lastWrite = n;
      if (data.ok) accept(n, data);
      else {
        recompute();
        emit();
      }
    }
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

/** Fetches the latest comments from the sheet (remote) or this browser (local). */
export async function refresh() {
  if (!remote) {
    comments = readLocal();
    emit();
    return;
  }
  if (!getWho()) return;
  await flush();
  if (outbox.length) return;
  const n = ++seq;
  const data = await post({ action: "list" });
  if (!data || !data.ok) {
    sync = data?.error === "code" ? "code" : "fehler";
    emit();
    return;
  }
  accept(n, data);
}

/** Local: writes the list. Remote: queues the write, shows it at once and sends it. */
function change(op: Op) {
  if (remote) {
    outbox = [...outbox, op];
    saveOutbox();
    recompute();
    emit();
    void flush();
  } else {
    comments = applyOp(comments, op);
    emit();
    writeLocal();
  }
}

const newId = () => `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function addComment(c: Omit<Kommentar, "id" | "erstellt" | "autor" | "status" | "antworten" | "geaendert">) {
  const now = new Date().toISOString();
  const k: Kommentar = { ...c, id: newId(), erstellt: now, geaendert: now, autor: getWho()?.name ?? "Unbekannt", status: "offen", antworten: [] };
  change({ action: "add", comment: k });
  return k;
}

export function replyTo(id: string, text: string) {
  const r: Reply = { id: newId(), autor: getWho()?.name ?? "Unbekannt", erstellt: new Date().toISOString(), text };
  change({ action: "reply", id, reply: r });
}

export function setStatus(id: string, status: Kommentar["status"]) {
  change({ action: "status", id, status });
}

export function removeComment(id: string) {
  change({ action: "delete", id });
}

/** Puts a deleted comment back (Rückgängig): the add, then its replies and status, in this order. */
export function restoreComment(k: Kommentar) {
  change({ action: "add", comment: { ...k, status: "offen", antworten: [] } });
  k.antworten.forEach((r) => change({ action: "reply", id: k.id, reply: r }));
  if (k.status === "erledigt") change({ action: "status", id: k.id, status: "erledigt" });
}

/** Deep link to a comment: opens the page with the comment mode on and the thread open. */
export function linkOf(k: Kommentar) {
  return `${window.location.origin}${window.location.pathname}?kommentar=${encodeURIComponent(k.id)}${k.seite}`;
}

/** Readable page name from the route: "#/person/julia-atkinson/stammdaten" → "Person › Julia Atkinson › Stammdaten". */
export function pageName(seite: string) {
  const parts = seite.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (!parts.length) return "Startseite";
  return parts
    .map((p) =>
      decodeURIComponent(p)
        .replace(/-\d{3,}$/, "")
        .replace(/-/g, " ")
        .replace(/\b\p{L}/gu, (ch) => ch.toUpperCase()),
    )
    .join(" › ");
}

let polling = 0;
function startPolling() {
  if (remote && !polling) {
    recompute();
    emit();
  }
  void refresh();
  if (polling) return;
  // Remote: every 20 s while the window is visible; local: other tabs via the storage event.
  if (remote) {
    polling = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 20000);
    document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && void refresh());
    window.addEventListener("online", () => void refresh());
  } else {
    polling = 1;
    window.addEventListener("storage", (e) => e.key === LOCAL_KEY && void refresh());
  }
}

function subscribe(l: () => void) {
  listeners.add(l);
  startPolling();
  return () => void listeners.delete(l);
}

export function useComments() {
  return useSyncExternalStore(subscribe, () => snapshot);
}
