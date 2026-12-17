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
let snapshot: { comments: Kommentar[]; sync: SyncState } = { comments, sync };
const listeners = new Set<() => void>();

function emit() {
  snapshot = { comments, sync };
  listeners.forEach((l) => l());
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

async function call(body: Record<string, unknown>): Promise<boolean> {
  const who = getWho();
  if (!remote || !who) return false;
  try {
    // text/plain keeps it a "simple" request (no CORS preflight, which Apps Script does not answer).
    const res = await fetch(COMMENTS_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ ...body, code: who.code }) });
    const data = await res.json();
    if (!data.ok) {
      sync = data.error === "code" ? "code" : "fehler";
      emit();
      return false;
    }
    comments = (data.comments as Record<string, unknown>[]).map(normalize);
    sync = "verbunden";
    emit();
    return true;
  } catch {
    sync = "fehler";
    emit();
    return false;
  }
}

/** Fetches the latest comments from the sheet (remote) or this browser (local). */
export async function refresh() {
  if (!remote) {
    comments = readLocal();
    emit();
    return;
  }
  if (!getWho()) return;
  await call({ action: "list" });
}

/** Changes the list at once (optimistic), then writes it; remote answers replace it with the sheet's state. */
function change(next: Kommentar[], body: Record<string, unknown>) {
  comments = next;
  emit();
  if (remote) void call(body);
  else writeLocal();
}

const newId = () => `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function addComment(c: Omit<Kommentar, "id" | "erstellt" | "autor" | "status" | "antworten" | "geaendert">) {
  const now = new Date().toISOString();
  const k: Kommentar = { ...c, id: newId(), erstellt: now, geaendert: now, autor: getWho()?.name ?? "Unbekannt", status: "offen", antworten: [] };
  change([...comments, k], { action: "add", comment: k });
  return k;
}

export function replyTo(id: string, text: string) {
  const r: Reply = { id: newId(), autor: getWho()?.name ?? "Unbekannt", erstellt: new Date().toISOString(), text };
  change(
    comments.map((c) => (c.id === id ? { ...c, antworten: [...c.antworten, r] } : c)),
    { action: "reply", id, reply: r },
  );
}

export function setStatus(id: string, status: Kommentar["status"]) {
  change(
    comments.map((c) => (c.id === id ? { ...c, status } : c)),
    { action: "status", id, status },
  );
}

export function removeComment(id: string) {
  change(
    comments.filter((c) => c.id !== id),
    { action: "delete", id },
  );
}

/** Puts a deleted comment back (Rückgängig). */
export function restoreComment(k: Kommentar) {
  change([...comments, k], { action: "add", comment: k });
  // The sheet re-adds it as "offen" without replies; replay them.
  if (remote) {
    k.antworten.forEach((r) => void call({ action: "reply", id: k.id, reply: r }));
    if (k.status === "erledigt") void call({ action: "status", id: k.id, status: "erledigt" });
  }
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
  void refresh();
  if (polling) return;
  // Remote: every 20 s while the window is visible; local: other tabs via the storage event.
  if (remote) {
    polling = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 20000);
    document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && void refresh());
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
