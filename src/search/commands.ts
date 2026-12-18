import { useEffect, useRef } from "react";
import { TEAM, isEmployee, slugOf, todayIso, type TeamMember } from "../manager/hrmTeam";
import { firmenMail } from "../manager/infrastruktur";
import { ME } from "../chat/chatStore";

/**
 * Befehle in der Schnellsuche (header search): "chat philip winter", "nachricht an philip: bin gleich da",
 * "mail an gertrud betreff Termin", "kalender morgen", "arbeitszeit montag", "homeoffice 22.12.", "mitarbeiter lena",
 * "mitarbeiter anlegen", "organigramm" … Names may be typed loosely ("philip witner"). Nothing is ever sent: a
 * message or mail is only prepared in its box, the user sends it.
 */

/** What a command hands to the page it opens (read once there: Chat, E-Mail, Kalender, HRM). */
export type PendingAction =
  | { kind: "chat"; name: string; text?: string }
  | { kind: "mail"; to?: { name: string; mail: string }; subject?: string }
  | { kind: "kalender"; day?: string; open?: "arbeitszeit" | "homeoffice" | "weiterbildung" }
  | { kind: "mitarbeiterAnlegen" };

let pending: PendingAction | null = null;
export function setPendingAction(action: PendingAction) {
  pending = action;
  window.dispatchEvent(new Event("wino:command"));
}
/** Takes the waiting action of this kind (once). */
export function takePendingAction<K extends PendingAction["kind"]>(kind: K): Extract<PendingAction, { kind: K }> | null {
  if (pending?.kind !== kind) return null;
  const action = pending as Extract<PendingAction, { kind: K }>;
  pending = null;
  return action;
}

/** Runs `handler` with the waiting action of this kind: when the page opens, and when a command arrives while it is open. */
export function usePendingAction<K extends PendingAction["kind"]>(kind: K, handler: (action: Extract<PendingAction, { kind: K }>) => void, enabled = true) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!enabled) return;
    const run = () => {
      const action = takePendingAction(kind);
      if (action) ref.current(action);
    };
    run();
    window.addEventListener("wino:command", run);
    return () => window.removeEventListener("wino:command", run);
  }, [kind, enabled]);
}

export type CommandIcon = "chat" | "mail" | "kalender" | "arbeitszeit" | "homeoffice" | "person" | "add" | "page";
export type Command = {
  id: string;
  icon: CommandIcon;
  title: string;
  hint?: string;
  /** Where it goes (a hash route) and what it hands over. */
  hash: string;
  action?: PendingAction;
  /** Instead of a route: something the app does itself (Partner anlegen). */
  special?: "partnerAnlegen";
};

/* ---------- reading the query ---------- */

const norm = (s: string) =>
  s
    .toLocaleLowerCase("de-AT")
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .trim();

/** Edit distance where swapping two neighbouring letters ("witner" → "winter") counts as one typo. */
function distance(a: string, b: string) {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** A typed word fits a name word: same start, or at most one typo (two for long words). */
function wordFits(typed: string, word: string) {
  if (typed.length < 2) return false;
  if (word.startsWith(typed)) return true;
  if (typed.length < 4) return false;
  const cut = word.slice(0, Math.max(typed.length, Math.min(word.length, typed.length + 1)));
  return distance(typed, cut) <= (typed.length >= 7 ? 2 : 1) || distance(typed, word) <= (typed.length >= 7 ? 2 : 1);
}

type PersonHit = { member: TeamMember; used: number; score: number };

/**
 * The people the words at the start of `words` name, best first, and how many words that took. "philip witner" →
 * Philip Winter (2 words); "philip" → every Philip (1 word).
 */
function peopleAt(words: string[]): PersonHit[] {
  const hits: PersonHit[] = [];
  for (const member of TEAM) {
    const parts = norm(member.name).split(/[\s-]+/);
    let used = 0;
    let score = 0;
    for (const typed of words.slice(0, 3)) {
      const idx = parts.findIndex((p) => wordFits(typed, p));
      if (idx < 0) break;
      used++;
      score += parts[idx] === typed ? 3 : parts[idx].startsWith(typed) ? 2 : 1;
    }
    if (used) hits.push({ member, used, score });
  }
  const best = Math.max(0, ...hits.map((h) => h.used));
  return hits
    .filter((h) => h.used === best)
    .sort((x, y) => y.score - x.score || Number(isEmployee(y.member)) - Number(isEmployee(x.member)) || x.member.name.localeCompare(y.member.name, "de"))
    .slice(0, 4);
}

const WEEKDAYS = ["sonntag", "montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag"];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parseIso = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const dayLabel = (day: string) => {
  const today = todayIso();
  const diff = Math.round((parseIso(day).getTime() - parseIso(today).getTime()) / 86400000);
  const date = parseIso(day).toLocaleDateString("de-AT", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
  return diff === 0 ? `heute (${date})` : diff === 1 ? `morgen (${date})` : date;
};

/** A day in the query ("heute", "morgen", "übermorgen", "montag", "22.12.", "22.12.2026"), and the words it used. */
function dayIn(words: string[]): { day: string; at: number } | null {
  const today = parseIso(todayIso());
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w === "heute") return { day: iso(today), at: i };
    if (w === "morgen") return { day: iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)), at: i };
    if (w === "uebermorgen") return { day: iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 2)), at: i };
    const wd = WEEKDAYS.findIndex((d) => w.length >= 2 && d.startsWith(w) && (w.length >= 3 || w === "mo" || w === "di" || w === "mi" || w === "do" || w === "fr"));
    if (wd >= 0) {
      const ahead = (wd - today.getDay() + 7) % 7 || 7;
      return { day: iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() + ahead)), at: i };
    }
    const m = /^(\d{1,2})\.(\d{1,2})\.?(\d{2,4})?$/.exec(w);
    if (m) {
      const year = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : today.getFullYear();
      const date = new Date(year, Number(m[2]) - 1, Number(m[1]));
      if (date.getDate() === Number(m[1]) && date.getMonth() === Number(m[2]) - 1) return { day: iso(date), at: i };
    }
  }
  return null;
}

/* ---------- the commands ---------- */

const CHAT = ["chat", "chatten", "nachricht", "nachrichten", "schreib", "schreibe", "message", "msg"];
const MAIL = ["mail", "email", "e-mail", "mails", "postfach", "inbox"];
const KALENDER = ["kalender", "termin", "termine", "kal"];
const AZ = ["arbeitszeit", "arbeitszeiten", "zeiterfassung", "zeit"];
const HO = ["homeoffice", "home-office", "ho"];
const MA = ["mitarbeiter", "mitarbeiterin", "ma", "profil", "kollege", "kollegin"];
const FILLER = new Set(["an", "mit", "fuer", "zu", "am", "bei", "von", "oeffnen", "starten", "neue", "neuer", "neu", "eine", "einen", "ein", "den", "die", "der"]);

/** Pages you can jump to by name. */
const PAGES: { words: string[]; title: string; hash: string }[] = [
  { words: ["organigramm"], title: "Organigramm (Wissen)", hash: "#/home/wissen/organigramm" },
  { words: ["notiz", "notizen", "notizblock", "notizbuch"], title: "Notizblock", hash: "#/home/planner/notizblock" },
  { words: ["workflows", "todo", "todos", "to-dos", "aufgaben"], title: "Workflows & To-Dos", hash: "#/home/planner/workflows" },
  { words: ["kunden", "bestand"], title: "Bestand → Kunden", hash: "#/home/bestand/kunden" },
  { words: ["wissen", "weiterbildungen", "bildungsangebote"], title: "Wissen → Weiterbildungen", hash: "#/home/wissen/weiterbildung" },
  { words: ["hrm", "personal"], title: "HRM Dashboard", hash: "#/management/hrm/dashboard" },
  { words: ["zeituebersicht", "zeituebersichten", "resturlaub", "urlaub"], title: "HRM → Zeitübersichten", hash: "#/management/hrm/zeit" },
  { words: ["reisen", "reiseliste", "reiselisten", "kilometer"], title: "HRM → Reiselisten", hash: "#/management/hrm/reisen" },
  { words: ["antraege", "antrag", "beantragungen"], title: "HRM → Beantragungen", hash: "#/management/hrm/antraege" },
  { words: ["gespraeche", "ma-gespraeche", "mitarbeitergespraeche"], title: "HRM → MA Gespräche", hash: "#/management/hrm/gespraeche" },
  { words: ["bewerber", "bewerbungen"], title: "HRM → Bewerber", hash: "#/management/hrm/bewerber" },
  { words: ["weiterbildungs-manager", "wb-manager"], title: "HRM → Weiterbildungs-Manager", hash: "#/management/hrm/weiterbildungs-manager" },
  { words: ["einstellungen", "settings"], title: "HRM → Settings (Organigramm)", hash: "#/management/hrm/organigramm" },
  { words: ["organisation", "telefonie", "durchwahl"], title: "Management → Organisation", hash: "#/management/organisation/mail" },
  { words: ["finanzen", "honorar", "honorare", "sammelfaktura"], title: "Management → Finanzen", hash: "#/management/finanzen/sammelfaktura" },
  { words: ["mein", "meinbereich", "mein-bereich"], title: "Mein Bereich", hash: "#/mein-bereich/mein-bereich/dashboard" },
  { words: ["weiterbildung"], title: "Mein Bereich → Weiterbildung", hash: "#/mein-bereich/mein-bereich/weiterbildung" },
  { words: ["release", "releasenotes", "neuerungen"], title: "Admin → Release Notes", hash: "#/home/admin/release-notes" },
  { words: ["kommentare", "feedback"], title: "Admin → Kommentare", hash: "#/home/admin/kommentare" },
];

const contactOfMember = (m: TeamMember) => ({ name: m.name, mail: firmenMail(m) ?? "" });

/** The commands a query stands for (empty when it is not a command; the partner search then works as before). */
export function commandsFor(query: string): Command[] {
  const raw = query.trim();
  if (!raw) return [];
  const words = norm(raw).split(/\s+/).filter(Boolean);
  const [first, ...rest] = words;
  const out: Command[] = [];
  const restText = (n: number) => raw.split(/\s+/).slice(n).join(" ").replace(/^[:,-]\s*/, "").trim();

  // People after a keyword: skip filler ("an", "mit") and find them.
  const after = (from: number) => {
    let i = from;
    while (i < words.length && FILLER.has(words[i])) i++;
    const people = peopleAt(words.slice(i)).filter((h) => h.member.name !== ME);
    return { people, start: i };
  };

  if (CHAT.includes(first)) {
    const { people, start } = after(1);
    if (!people.length) out.push({ id: "chat", icon: "chat", title: "Chat öffnen", hash: "#/home/kommunikation/chat" });
    for (const hit of people) {
      const text = restText(start + hit.used);
      out.push({
        id: `chat-${hit.member.name}`,
        icon: "chat",
        title: text ? `Nachricht an ${hit.member.name}` : `Chat mit ${hit.member.name} öffnen`,
        hint: text ? `„${text}“ – wird im Chat vorbereitet, senden mit Enter` : hit.member.role,
        hash: "#/home/kommunikation/chat",
        action: { kind: "chat", name: hit.member.name, text: text || undefined },
      });
    }
  }

  if (MAIL.includes(first)) {
    const { people, start } = after(1);
    if (!people.length) {
      out.push({ id: "mail", icon: "mail", title: "E-Mail öffnen", hash: "#/home/kommunikation/e-mail" });
      out.push({ id: "mail-new", icon: "mail", title: "Neue E-Mail schreiben", hash: "#/home/kommunikation/e-mail", action: { kind: "mail" } });
    }
    for (const hit of people) {
      let subject = restText(start + hit.used);
      subject = subject.replace(/^betreff[:\s]*/i, "");
      out.push({
        id: `mail-${hit.member.name}`,
        icon: "mail",
        title: `Neue E-Mail an ${hit.member.name}`,
        hint: subject ? `Betreff: ${subject}` : firmenMail(hit.member) || hit.member.role,
        hash: "#/home/kommunikation/e-mail",
        action: { kind: "mail", to: contactOfMember(hit.member), subject: subject || undefined },
      });
    }
  }

  const when = dayIn(rest);
  const dayHint = when ? dayLabel(when.day) : undefined;
  if (KALENDER.includes(first)) {
    out.push({
      id: "kalender",
      icon: "kalender",
      title: when ? `Kalender am ${dayLabel(when.day)}` : "Kalender öffnen",
      hash: "#/home/planner/kalender",
      action: { kind: "kalender", day: when?.day },
    });
    if (first.startsWith("termin") || rest.includes("weiterbildung")) {
      out.push({
        id: "kalender-wb",
        icon: "kalender",
        title: "Weiterbildungstermin eintragen",
        hint: dayHint ?? "Andere Termine folgen",
        hash: "#/home/planner/kalender",
        action: { kind: "kalender", day: when?.day, open: "weiterbildung" },
      });
    }
  }
  if (AZ.includes(first) && !(first === "zeit" && rest[0]?.startsWith("ueber"))) {
    out.push({
      id: "az",
      icon: "arbeitszeit",
      title: "Arbeitszeit erfassen",
      hint: dayHint ?? "Für heute",
      hash: "#/home/planner/kalender",
      action: { kind: "kalender", day: when?.day, open: "arbeitszeit" },
    });
  }
  if (HO.includes(first) || (first === "home" && rest[0] === "office")) {
    out.push({
      id: "ho",
      icon: "homeoffice",
      title: "Homeoffice beantragen",
      hint: dayHint ?? "Für heute",
      hash: "#/home/planner/kalender",
      action: { kind: "kalender", day: when?.day, open: "homeoffice" },
    });
  }

  if (MA.includes(first) || first === "neuer" || first === "neue") {
    if (rest.some((w) => w.startsWith("anleg")) || ((first === "neuer" || first === "neue") && rest[0]?.startsWith("mitarbeiter"))) {
      out.push({ id: "ma-new", icon: "add", title: "Mitarbeiter anlegen", hash: "#/management/hrm/dashboard", action: { kind: "mitarbeiterAnlegen" } });
    } else if (MA.includes(first)) {
      for (const hit of after(1).people) {
        out.push({ id: `ma-${hit.member.name}`, icon: "person", title: `${hit.member.name} öffnen`, hint: `Mitarbeiter · ${hit.member.role}`, hash: `#/mitarbeiter/${slugOf(hit.member.name)}` });
      }
    }
  }
  if ((first === "partner" || first === "kunde" || first === "kunden") && rest.some((w) => w.startsWith("anleg"))) {
    out.push({ id: "partner-new", icon: "add", title: "Partner anlegen", hash: "", special: "partnerAnlegen" });
  }

  // Page shortcuts.
  if (!out.length || words.length === 1) {
    const typed = words.join("-");
    for (const page of PAGES) {
      if (page.words.some((w) => w === typed || (typed.length >= 3 && w.startsWith(typed)) || (words.length === 1 && w === first))) {
        out.push({ id: `page-${page.hash}`, icon: "page", title: page.title, hint: "Seite öffnen", hash: page.hash });
      }
    }
  }

  // Just a colleague's name: offer what you can do with them.
  if (!out.length && words.length <= 3 && raw.length >= 3) {
    for (const hit of peopleAt(words).filter((h) => h.used === words.length && h.member.name !== ME).slice(0, 2)) {
      const m = hit.member;
      out.push({ id: `p-chat-${m.name}`, icon: "chat", title: `Chat mit ${m.name}`, hint: m.role, hash: "#/home/kommunikation/chat", action: { kind: "chat", name: m.name } });
      out.push({ id: `p-mail-${m.name}`, icon: "mail", title: `E-Mail an ${m.name}`, hint: firmenMail(m) || undefined, hash: "#/home/kommunikation/e-mail", action: { kind: "mail", to: contactOfMember(m) } });
      out.push({ id: `p-ma-${m.name}`, icon: "person", title: `${m.name} öffnen`, hint: "Mitarbeiter", hash: `#/mitarbeiter/${slugOf(m.name)}` });
    }
  }
  return out.slice(0, 8);
}

/** Example commands shown before anything is typed. */
export const COMMAND_EXAMPLES = ["chat philip winter", "mail an gertrud", "kalender morgen", "arbeitszeit montag", "homeoffice freitag", "mitarbeiter anlegen"];
