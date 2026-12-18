import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as a from "../assets/index";
import { Snackbar } from "../ui";
import {
  addComment,
  getWho,
  type Kommentar,
  pageName,
  refresh,
  remote,
  removeComment,
  replyTo,
  restoreComment,
  setStatus,
  setWho,
  useComments,
} from "./commentStore";

/**
 * Kommentar-Modus (like Figma's comment mode), on every page: the button bottom left or the key C switches it on;
 * hovering outlines the element under the mouse, a click places a comment there. Pins show where comments sit;
 * a pin opens its thread (replies, Erledigt, Löschen). The app underneath does not react to clicks while it is on.
 * Deep link `?kommentar=<id>#/route` (Admin → Kommentare) opens the page with that thread.
 */

type Spot = { element: string; fx: number; fy: number; x: number; y: number; kontext: string };

/** A stable-ish CSS path: ids where there are any, otherwise tag:nth-of-type up to the body. */
function selectorOf(el: Element): string {
  const parts: string[] = [];
  let e: Element | null = el;
  while (e && e !== document.body && e !== document.documentElement) {
    if (e.id && /^[A-Za-z][\w-]*$/.test(e.id)) {
      parts.unshift(`#${e.id}`);
      return parts.join(" > ");
    }
    const parent: Element | null = e.parentElement;
    if (!parent) break;
    const tag = e.tagName.toLowerCase();
    const same = Array.from(parent.children).filter((c) => c.tagName === e!.tagName);
    parts.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(e) + 1})` : tag);
    e = parent;
  }
  return `body > ${parts.join(" > ")}`;
}

function contextOf(el: Element) {
  const label = el.getAttribute("aria-label") || el.getAttribute("title") || (el as HTMLElement).innerText || el.getAttribute("alt") || "";
  const text = label.replace(/\s+/g, " ").trim();
  return text.length > 70 ? `${text.slice(0, 68)}…` : text;
}

function find(selector: string): Element | null {
  if (!selector) return null;
  try {
    return document.querySelector(selector);
  } catch {
    return null;
  }
}

/** Where a comment sits on screen now; null = its element is hidden (e.g. another tab of the page). */
function pointOf(s: Spot): { x: number; y: number } | null {
  const el = find(s.element);
  if (el) {
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) return null;
    return { x: r.left + s.fx * r.width, y: r.top + s.fy * r.height };
  }
  return { x: s.x * window.innerWidth, y: s.y };
}

const inLayer = (t: EventTarget | null) => t instanceof Element && !!t.closest(".cm-root");
const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";

export function when(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}, ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Places a card next to a point, inside the window. */
function place(card: HTMLElement, x: number, y: number) {
  const w = card.offsetWidth;
  const h = card.offsetHeight;
  let left = x + 22;
  if (left + w > window.innerWidth - 12) left = x - 22 - w;
  const top = Math.max(12, Math.min(y - 18, window.innerHeight - h - 12));
  card.style.transform = `translate(${Math.max(12, left)}px, ${top}px)`;
}

export function CommentLayer() {
  const { comments, sync, unsent } = useComments();
  const [on, setOn] = useState(false);
  const [route, setRoute] = useState(() => window.location.hash || "#/");
  const [askWho, setAskWho] = useState(false);
  const [draft, setDraft] = useState<Spot | null>(null);
  const [draftText, setDraftText] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [snack, setSnack] = useState<{ message: string; undo?: () => void } | null>(null);
  const hoverRef = useRef<Element | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const pinRefs = useRef(new Map<string, HTMLButtonElement>());
  const cardRef = useRef<HTMLDivElement>(null);
  const syncRef = useRef(sync);
  syncRef.current = sync;
  const state = useRef({ draft, draftText, openId });
  state.current = { draft, draftText, openId };

  const here = comments.filter((c) => c.seite === route && c.status === "offen");
  const open = comments.find((c) => c.id === openId) ?? null;

  const start = () => {
    const w = getWho();
    // Connected: a missing or wrong Zugangscode asks again.
    if (!w || (remote && (!w.code || syncRef.current === "code"))) setAskWho(true);
    setOn(true);
  };
  const stop = () => {
    setOn(false);
    setDraft(null);
    setDraftText("");
    setOpenId(null);
  };

  useEffect(() => {
    const onHash = () => {
      setRoute(window.location.hash || "#/");
      setDraft(null);
      setDraftText("");
      setOpenId((id) => (pendingRef.current === id ? id : null));
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // Deep link from Admin → Kommentare.
  const pendingRef = useRef<string | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("kommentar");
    if (!id) return;
    params.delete("kommentar");
    const rest = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${rest ? `?${rest}` : ""}${window.location.hash}`);
    pendingRef.current = id;
    setPending(id);
    start();
  }, []);

  useEffect(() => {
    if (!pending) return;
    const k = comments.find((c) => c.id === pending);
    if (!k) {
      // Only once the list is really loaded (connected or local); without a valid code the dialog asks first.
      if (sync === "verbunden" || sync === "lokal") {
        setSnack({ message: "Dieser Kommentar wurde inzwischen gelöscht." });
        setPending(null);
      }
      return;
    }
    if (window.location.hash !== k.seite) window.location.hash = k.seite;
    setOpenId(k.id);
    setPending(null);
    // Let the page render, then bring the spot into view.
    window.setTimeout(() => {
      pendingRef.current = null;
      find(k.element)?.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 700);
  }, [pending, comments, sync]);

  // C switches the mode, Esc closes the card or ends the mode.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) {
        if (e.key === "Escape" && inLayer(e.target)) {
          setDraft(null);
          setDraftText("");
          setOpenId(null);
        }
        return;
      }
      if (e.key === "c" || e.key === "C") {
        e.preventDefault();
        if (on) stop();
        else start();
      } else if (e.key === "Escape" && on) {
        if (state.current.draft || state.current.openId) {
          setDraft(null);
          setDraftText("");
          setOpenId(null);
        } else stop();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [on]);

  // While on: the app does not get pointer events; a click places a comment.
  useEffect(() => {
    if (!on) return;
    document.documentElement.classList.add("cm-on");
    const block = (e: Event) => {
      if (inLayer(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    const move = (e: MouseEvent) => {
      hoverRef.current = inLayer(e.target) ? null : document.elementFromPoint(e.clientX, e.clientY);
    };
    const click = (e: MouseEvent) => {
      if (inLayer(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      if (askWhoRef.current) return;
      const { draftText: text, openId: id } = state.current;
      if (id) {
        setOpenId(null);
        return;
      }
      if (text.trim()) return;
      const el = document.elementFromPoint(e.clientX, e.clientY);
      if (!el || inLayer(el)) return;
      const r = el.getBoundingClientRect();
      setDraft({
        element: selectorOf(el),
        fx: r.width ? (e.clientX - r.left) / r.width : 0,
        fy: r.height ? (e.clientY - r.top) / r.height : 0,
        x: e.clientX / window.innerWidth,
        y: e.clientY,
        kontext: contextOf(el),
      });
    };
    const types = ["mousedown", "mouseup", "pointerdown", "pointerup", "dblclick", "contextmenu", "auxclick"];
    types.forEach((t) => document.addEventListener(t, block, true));
    document.addEventListener("click", click, true);
    document.addEventListener("mousemove", move, true);
    return () => {
      document.documentElement.classList.remove("cm-on");
      types.forEach((t) => document.removeEventListener(t, block, true));
      document.removeEventListener("click", click, true);
      document.removeEventListener("mousemove", move, true);
      hoverRef.current = null;
    };
  }, [on]);

  const askWhoRef = useRef(askWho);
  askWhoRef.current = askWho;

  // Pins, hover outline and the card follow the page (scrolling, layout changes) every frame.
  useLayoutEffect(() => {
    if (!on) return;
    let frame = 0;
    const tick = () => {
      const box = boxRef.current;
      const el = hoverRef.current;
      if (box) {
        if (el && !state.current.draft && !state.current.openId) {
          const r = el.getBoundingClientRect();
          box.style.display = "block";
          box.style.transform = `translate(${r.left}px, ${r.top}px)`;
          box.style.width = `${r.width}px`;
          box.style.height = `${r.height}px`;
        } else box.style.display = "none";
      }
      for (const k of here) {
        const pin = pinRefs.current.get(k.id);
        if (!pin) continue;
        const p = pointOf(k);
        const inside = p && p.x > -20 && p.y > -20 && p.x < window.innerWidth + 20 && p.y < window.innerHeight + 20;
        pin.style.display = inside ? "flex" : "none";
        if (p) pin.style.transform = `translate(${p.x}px, ${p.y - 32}px)`;
      }
      const card = cardRef.current;
      const spot = state.current.draft ?? (open ? open : null);
      if (card && spot) {
        const p = pointOf(spot);
        if (p) place(card, p.x, p.y);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  });

  const send = () => {
    if (!draft || !draftText.trim()) return;
    const k = addComment({ ...draft, seite: route, text: draftText.trim() });
    setDraft(null);
    setDraftText("");
    setOpenId(k.id);
  };

  const remove = (k: Kommentar) => {
    removeComment(k.id);
    setOpenId(null);
    setSnack({ message: "Kommentar wurde gelöscht.", undo: () => restoreComment(k) });
  };

  const resolve = (k: Kommentar) => {
    setStatus(k.id, "erledigt");
    setOpenId(null);
    setSnack({ message: "Kommentar als erledigt markiert.", undo: () => setStatus(k.id, "offen") });
  };

  const who = getWho();

  return createPortal(
    <div className="cm-root">
      <button
        type="button"
        className={on ? "cm-toggle on" : "cm-toggle"}
        onClick={() => (on ? stop() : start())}
        title={on ? "Kommentar-Modus beenden (C oder Esc)" : "Kommentar-Modus (C)"}
        aria-pressed={on}
        aria-label={on ? "Kommentar-Modus beenden" : "Kommentar-Modus"}
      >
        <img src={a.comment} alt="" width={18} height={18} />
        {here.length ? <span className="cm-count">{here.length}</span> : null}
      </button>

      {on ? (
        <>
          <div className="cm-hint" role="status">
            Klicke auf eine Stelle, um einen Kommentar zu setzen · <kbd>Esc</kbd> beendet
            {remote ? (
              <span className={`cm-sync ${sync}`}>
                {sync === "verbunden" ? "Verbunden" : sync === "laden" ? "Lädt…" : sync === "code" ? "Zugangscode falsch" : "Keine Verbindung"}
              </span>
            ) : (
              <span className="cm-sync lokal">Nur in diesem Browser</span>
            )}
            {remote && unsent ? (
              <span className="cm-sync fehler" title="Wird automatisch gesendet, sobald die Verbindung wieder steht.">
                {unsent === 1 ? "1 Änderung nicht gesendet" : `${unsent} Änderungen nicht gesendet`}
              </span>
            ) : null}
            {who ? (
              <button type="button" className="cm-who" onClick={() => setAskWho(true)}>
                {who.name}
              </button>
            ) : null}
          </div>
          <div className="cm-hover" ref={boxRef} />
          {here.map((k) => (
            <button
              type="button"
              key={k.id}
              ref={(el) => {
                if (el) pinRefs.current.set(k.id, el);
                else pinRefs.current.delete(k.id);
              }}
              className={k.id === openId ? "cm-pin open" : "cm-pin"}
              aria-label={`Kommentar von ${k.autor}`}
              title={`${k.autor}: ${k.text}`}
              onClick={() => {
                setDraft(null);
                setOpenId(k.id === openId ? null : k.id);
              }}
            >
              {initials(k.autor)}
              {k.antworten.length ? <span className="cm-pin-n">{k.antworten.length + 1}</span> : null}
            </button>
          ))}
          {draft ? (
            <div className="cm-card" ref={cardRef} role="dialog" aria-label="Neuer Kommentar">
              <Composer
                value={draftText}
                onChange={setDraftText}
                placeholder="Kommentar schreiben…"
                label="Kommentieren"
                onSend={send}
                onCancel={() => {
                  setDraft(null);
                  setDraftText("");
                }}
              />
              {draft.kontext ? <p className="cm-ctx">Bei: {draft.kontext}</p> : null}
            </div>
          ) : open ? (
            <div className="cm-card" ref={cardRef} role="dialog" aria-label={`Kommentar von ${open.autor}`}>
              <Thread k={open} onResolve={resolve} onRemove={remove} onClose={() => setOpenId(null)} />
            </div>
          ) : null}
        </>
      ) : null}

      {askWho ? (
        <WhoDialog
          error={sync === "code" && !!getWho()?.code}
          onCancel={() => {
            setAskWho(false);
            if (!getWho()) stop();
          }}
          onSave={(w) => {
            setWho(w);
            setAskWho(false);
          }}
        />
      ) : null}

      {snack ? <Snackbar message={snack.message} onUndo={snack.undo ? () => { snack.undo!(); setSnack(null); } : undefined} onClose={() => setSnack(null)} /> : null}
    </div>,
    document.body,
  );
}

function Composer({
  value,
  onChange,
  onSend,
  onCancel,
  placeholder,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  onCancel?: () => void;
  placeholder: string;
  label: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div className="cm-compose">
      <textarea
        ref={ref}
        className="text-field cm-text"
        rows={3}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            onSend();
          }
        }}
      />
      <div className="cm-actions">
        {onCancel ? (
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Abbrechen
          </button>
        ) : null}
        <button type="button" className="btn-primary" disabled={!value.trim()} onClick={onSend}>
          {label}
        </button>
      </div>
    </div>
  );
}

function Entry({ autor, erstellt, text }: { autor: string; erstellt: string; text: string }) {
  return (
    <div className="cm-entry">
      <span className="cm-avatar">{initials(autor)}</span>
      <div>
        <p className="cm-meta">
          <strong>{autor}</strong> <span>{when(erstellt)}</span>
        </p>
        <p className="cm-body">{text}</p>
      </div>
    </div>
  );
}

function Thread({ k, onResolve, onRemove, onClose }: { k: Kommentar; onResolve: (k: Kommentar) => void; onRemove: (k: Kommentar) => void; onClose: () => void }) {
  const [reply, setReply] = useState("");
  return (
    <>
      <div className="cm-card-head">
        <span>{pageName(k.seite)}</span>
        <button type="button" className="cm-icon-btn" title="Erledigt" aria-label="Als erledigt markieren" onClick={() => onResolve(k)}>
          <img src={a.checkGreen} alt="" width={18} height={18} />
        </button>
        <button type="button" className="cm-icon-btn" title="Löschen" aria-label="Kommentar löschen" onClick={() => onRemove(k)}>
          <img src={a.trash} alt="" width={18} height={18} />
        </button>
        <button type="button" className="cm-icon-btn" title="Schließen" aria-label="Schließen" onClick={onClose}>
          <img src={a.iconCloseDark} alt="" width={12} height={12} />
        </button>
      </div>
      <div className="cm-thread">
        <Entry autor={k.autor} erstellt={k.erstellt} text={k.text} />
        {k.antworten.map((r) => (
          <Entry key={r.id} autor={r.autor} erstellt={r.erstellt} text={r.text} />
        ))}
      </div>
      <Composer
        value={reply}
        onChange={setReply}
        placeholder="Antworten…"
        label="Antworten"
        onSend={() => {
          if (!reply.trim()) return;
          replyTo(k.id, reply.trim());
          setReply("");
        }}
      />
    </>
  );
}

export function WhoDialog({ error, onCancel, onSave }: { error: boolean; onCancel: () => void; onSave: (w: { name: string; code: string }) => void }) {
  const prev = getWho();
  const [name, setName] = useState(prev?.name ?? "");
  const [code, setCode] = useState(prev?.code ?? "");
  const ok = name.trim() && (!remote || code.trim());
  const save = () => ok && onSave({ name: name.trim(), code: code.trim() });
  return (
    <div className="wmodal" role="dialog" aria-label="Kommentar-Modus">
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onCancel} />
      <div className="wmodal-body cm-who-body">
        <button type="button" className="wmodal-close" aria-label="Schließen" onClick={onCancel}>
          <img src={a.iconCloseDark} alt="" width={16} height={16} />
        </button>
        <h2>Kommentar-Modus</h2>
        <p>Dein Name steht bei jedem Kommentar, den du setzt.{remote ? " Den Zugangscode bekommst du von Studio Valentino." : ""}</p>
        <label className="cm-field">
          <span>Name</span>
          <input className="text-field" value={name} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
        </label>
        {remote ? (
          <label className="cm-field">
            <span>Zugangscode</span>
            <input className="text-field" type="password" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
            {error ? <small className="cm-err">Der Zugangscode stimmt nicht.</small> : null}
          </label>
        ) : null}
        <div className="cm-actions">
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Abbrechen
          </button>
          <button type="button" className="btn-primary" disabled={!ok} onClick={save}>
            Los geht's
          </button>
        </div>
      </div>
    </div>
  );
}

export { refresh };
