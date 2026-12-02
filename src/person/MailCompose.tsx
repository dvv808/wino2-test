import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import * as a from "../assets/index";
import mArchive from "../assets/mail/archive.svg";
import mArchiveSent from "../assets/mail/archive-sent.svg";
import mAttachment from "../assets/mail/attachment.svg";
import mChipX from "../assets/mail/chip-x.svg";
import mDelete from "../assets/mail/delete.svg";
import mForward from "../assets/mail/forward.svg";
import mKi from "../assets/mail/ki.svg";
import mMailClosed from "../assets/mail/mail-closed.svg";
import mMailRead from "../assets/mail/mail-read.svg";
import mMic from "../assets/mail/mic.svg";
import mPlus from "../assets/mail/plus.svg";
import mPlusSmall from "../assets/mail/plus-small.svg";
import mReply from "../assets/mail/reply.svg";
import mReplyAll from "../assets/mail/reply-all.svg";
import mSendNow from "../assets/mail/send-now.svg";
import mSendPlan from "../assets/mail/send-plan.svg";
import tbAlignCenter from "../assets/mail/tb-align-center.svg";
import tbAlignLeft from "../assets/mail/tb-align-left.svg";
import tbAlignRight from "../assets/mail/tb-align-right.svg";
import tbBorder from "../assets/mail/tb-border.svg";
import tbColor from "../assets/mail/tb-color.svg";
import tbFill from "../assets/mail/tb-fill.svg";
import tbFormat from "../assets/mail/tb-format.svg";
import tbIndentLess from "../assets/mail/tb-indent-less.svg";
import tbIndentMore from "../assets/mail/tb-indent-more.svg";
import { AttachMenu, EmojiPicker, FileChip, MAIL_UPLOAD, MAX_BYTES, SpacesPicker, UploadWizard } from "../chat/ChatFiles";
import type { ChatFile } from "../chat/chatStore";
import { rememberTag, suggest, type TagEntry } from "../chat/chatTags";
import mFolder from "../assets/mail/folder.svg";
import mUpload from "../assets/mail/upload.svg";
import { Icon, useClickOutside } from "../ui";

/**
 * E-Mail logic (Figma Wino 23190:151304), phase 1: the right-click menu on a mail ("Kontext Menu" 6398:20811), the
 * reply box ("Reply Box Breakdown" 6400:4027: text edit functions, An / CC (+ Bcc), Tags with KI Vorschläge,
 * Diktieren, Emoji, Signatur) and "Senden verwalten" (Jetzt senden / Senden planen with the date and time dialog).
 */

export type MailPerson = { name: string; mail: string; photo?: string };
export type ComposeMode = "reply" | "replyAll" | "forward" | "new";
/** A file attached in the reply box (DMS upload or Aus Spaces), or carried over (Weiterleiten / Datei teilen). */
export type MailFile = ChatFile;
export type Draft = { to: MailPerson[]; cc: MailPerson[]; bcc: MailPerson[]; tags: string[]; subject: string; html: string; text: string; files: MailFile[] };
/** Shown attachments in the reply box before "Alle anzeigen" (Figma "Max viewable Anzahl"). */
const MAX_FILES = 6;

// ---------------------------------------------------------------- right-click menu

export type MailMenuAction = "read" | "unread" | "reply" | "replyAll" | "forward" | "delete" | "archive" | "archiveSent" | "attachments";
const MENU: { id: MailMenuAction; label: string; icon: string; danger?: boolean }[][] = [
  [
    { id: "read", label: "Als gelesen markieren", icon: mMailClosed },
    { id: "unread", label: "Als ungelesen markieren", icon: mMailRead },
  ],
  [
    { id: "reply", label: "Antworten", icon: mReply },
    { id: "replyAll", label: "Allen antworten", icon: mReplyAll },
    { id: "forward", label: "Weiterleiten", icon: mForward },
  ],
  [
    { id: "delete", label: "Löschen", icon: mDelete, danger: true },
    { id: "archive", label: "Archivieren", icon: mArchive },
    { id: "archiveSent", label: "Archivieren Gesendete", icon: mArchiveSent },
  ],
  [{ id: "attachments", label: "Alle Anhänge herunterladen", icon: mAttachment }],
];

/** Right-click on a mail in the list: the Figma Kontext Menu at the cursor. */
export function MailContextMenu({
  at,
  hasAttachments,
  onPick,
  onClose,
}: {
  at: { x: number; y: number };
  hasAttachments: boolean;
  onPick: (action: MailMenuAction) => void;
  onClose: () => void;
}) {
  const ref = useClickOutside<HTMLDivElement>(true, onClose);
  useEffect(() => {
    const key = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    const scroll = () => onClose();
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", scroll, true);
    return () => {
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", scroll, true);
    };
  }, [onClose]);
  const top = Math.min(at.y, window.innerHeight - 500);
  const left = Math.min(at.x, window.innerWidth - 280);
  return createPortal(
    <div className="km-ctx" ref={ref} role="menu" style={{ top: Math.max(8, top), left }}>
      {MENU.map((group, i) => (
        <div className="km-ctx-group" key={i}>
          {group.map((item) => {
            const disabled = item.id === "attachments" && !hasAttachments;
            return (
              <button
                type="button"
                role="menuitem"
                key={item.id}
                className={item.danger ? "km-ctx-item danger" : "km-ctx-item"}
                disabled={disabled}
                title={disabled ? "Diese E-Mail hat keine Anhänge" : undefined}
                onClick={() => {
                  onClose();
                  onPick(item.id);
                }}
              >
                <img src={item.icon} alt="" width={26} height={26} />
                {item.label}
              </button>
            );
          })}
        </div>
      ))}
    </div>,
    document.body,
  );
}

// ---------------------------------------------------------------- reply box

const FONTS = ["Calibri", "Arial", "Fira Sans", "Georgia", "Times New Roman"];
const SIZES: { pt: number; cmd: string }[] = [
  { pt: 10, cmd: "1" },
  { pt: 12, cmd: "2" },
  { pt: 14, cmd: "3" },
  { pt: 16, cmd: "4" },
  { pt: 20, cmd: "5" },
  { pt: 24, cmd: "6" },
  { pt: 28, cmd: "7" },
];
const DICTATION = "Vielen Dank für Ihre Nachricht. Ich sehe mir die Unterlagen an und melde mich bis Freitag bei Ihnen.";

/** A row of address chips (An, CC, Bcc) with the round "+" that opens an inline field. */
function AddressRow({
  label,
  people,
  options,
  onChange,
  extra,
}: {
  label: string;
  people: MailPerson[];
  options: MailPerson[];
  onChange: (next: MailPerson[]) => void;
  extra?: ReactNode;
}) {
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState("");
  const listId = `km-rcpt-${label}`;
  const commit = () => {
    const v = value.trim();
    if (v) {
      const known = options.find((o) => o.mail.toLowerCase() === v.toLowerCase() || o.name.toLowerCase() === v.toLowerCase());
      const person = known ?? (v.includes("@") ? { name: v, mail: v } : null);
      if (person && !people.some((p) => p.mail === person.mail)) onChange([...people, person]);
    }
    setValue("");
    setAdding(false);
  };
  return (
    <div className="km-rb-row">
      <span className="km-rb-label">{label}:</span>
      <span className="km-rb-chips">
        {people.map((p) => (
          <span className="km-rb-chip mail" key={p.mail} title={p.name}>
            {p.mail}
            <button type="button" aria-label={`${p.mail} entfernen`} onClick={() => onChange(people.filter((x) => x.mail !== p.mail))}>
              <img src={mChipX} alt="" width={7} height={7} />
            </button>
          </span>
        ))}
        {adding ? (
          <>
            <input
              className="km-rb-input"
              autoFocus
              list={listId}
              value={value}
              placeholder="Name oder E-Mail"
              onChange={(event) => setValue(event.target.value)}
              onBlur={commit}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  commit();
                }
                if (event.key === "Escape") setAdding(false);
              }}
            />
            <datalist id={listId}>
              {options.map((o) => (
                <option key={o.mail} value={o.mail}>
                  {o.name}
                </option>
              ))}
            </datalist>
          </>
        ) : null}
      </span>
      {extra}
      <button type="button" className="km-rb-plus" aria-label={`${label} hinzufügen`} onClick={() => setAdding(true)}>
        <img src={mPlus} alt="" width={19} height={19} />
      </button>
    </div>
  );
}

function ToolButton({ icon, label, cmd, value, active, onRun, w = 26 }: { icon: string; label: string; cmd: string; value?: string; active?: boolean; onRun: (cmd: string, value?: string) => void; w?: number }) {
  return (
    <button type="button" className={active ? "km-tb-btn active" : "km-tb-btn"} title={label} aria-label={label} onMouseDown={(event) => event.preventDefault()} onClick={() => onRun(cmd, value)}>
      <img src={icon} alt="" width={w} height={24} />
    </button>
  );
}

/**
 * The reply box: toolbar, An / CC / (Bcc), Tags with KI Vorschläge, the message (rich text), Signatur, Diktieren,
 * Emoji and the Senden split button (Jetzt senden / Senden planen).
 */
export function ReplyBox({
  mode,
  me,
  initial,
  options,
  suggestions,
  signature,
  onSend,
  onCancel,
}: {
  mode: ComposeMode;
  me: MailPerson;
  initial: Omit<Draft, "html" | "text" | "files"> & { files?: MailFile[] };
  options: MailPerson[];
  suggestions: string[];
  signature: string[];
  onSend: (draft: Draft, scheduled?: { label: string }) => void;
  onCancel: () => void;
}) {
  const [to, setTo] = useState(initial.to);
  const [cc, setCc] = useState(initial.cc);
  const [bcc, setBcc] = useState(initial.bcc);
  const [showBcc, setShowBcc] = useState(initial.bcc.length > 0);
  const [tags, setTags] = useState(initial.tags);
  const [subject, setSubject] = useState(initial.subject);
  const [addingTag, setAddingTag] = useState(false);
  const [tagValue, setTagValue] = useState("");
  const [font, setFont] = useState("Calibri");
  const [size, setSize] = useState(20);
  const [states, setStates] = useState<Record<string, boolean>>({});
  const [emoji, setEmoji] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [sendMenu, setSendMenu] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [empty, setEmpty] = useState(true);
  const [files, setFiles] = useState<(MailFile & { error?: string })[]>(initial.files ?? []);
  const [attachMenu, setAttachMenu] = useState(false);
  const [queue, setQueue] = useState<File[]>([]);
  const [spaces, setSpaces] = useState(false);
  const [allFiles, setAllFiles] = useState(false);
  const [renaming, setRenaming] = useState<number | null>(null);
  const [tagging, setTagging] = useState(false);
  const editor = useRef<HTMLDivElement>(null);
  const range = useRef<Range | null>(null);
  const sendRef = useClickOutside<HTMLDivElement>(sendMenu, () => setSendMenu(false));

  useEffect(() => {
    editor.current?.focus();
  }, []);
  // Toolbar states follow the cursor (B / I / U / S, alignment).
  useEffect(() => {
    const update = () => {
      const sel = document.getSelection();
      if (!sel || !editor.current || !sel.anchorNode || !editor.current.contains(sel.anchorNode)) return;
      range.current = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
      const q = (c: string) => {
        try {
          return document.queryCommandState(c);
        } catch {
          return false;
        }
      };
      setStates({ bold: q("bold"), italic: q("italic"), underline: q("underline"), strikeThrough: q("strikeThrough"), justifyLeft: q("justifyLeft"), justifyCenter: q("justifyCenter"), justifyRight: q("justifyRight") });
    };
    document.addEventListener("selectionchange", update);
    return () => document.removeEventListener("selectionchange", update);
  }, []);
  // Diktieren (prototype): listens for a moment, then the text appears.
  useEffect(() => {
    if (!dictating) return;
    const timer = window.setTimeout(() => {
      insert(DICTATION + " ");
      setDictating(false);
    }, 2600);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dictating]);

  const restore = () => {
    const el = editor.current;
    if (!el) return;
    el.focus();
    const sel = document.getSelection();
    if (range.current && sel) {
      sel.removeAllRanges();
      sel.addRange(range.current);
    }
  };
  const run = (cmd: string, value?: string) => {
    restore();
    document.execCommand("styleWithCSS", false, "true");
    document.execCommand(cmd, false, value);
    setEmpty(!editor.current?.innerText.trim());
  };
  const insert = (text: string) => {
    restore();
    document.execCommand("insertText", false, text);
    setEmpty(!editor.current?.innerText.trim());
  };
  const addSignature = () => {
    const el = editor.current;
    if (!el || el.querySelector(".km-sig")) return;
    const sig = document.createElement("div");
    sig.className = "km-sig";
    sig.contentEditable = "false";
    sig.innerHTML = `<p>${signature.map((l, i) => (i === 1 ? `<strong>${l}</strong>` : l)).join("<br>")}</p>`;
    el.appendChild(document.createElement("br"));
    el.appendChild(sig);
    setEmpty(false);
  };
  const draft = (): Draft => ({ to, cc, bcc: showBcc ? bcc : [], tags, subject, html: editor.current?.innerHTML ?? "", text: editor.current?.innerText ?? "", files: files.filter((f) => !f.error) });
  /** Picked files: too big ones fail at once, the rest go one by one through the DMS upload (name + Ablageort). */
  const addFiles = (picked: File[]) => {
    setAttachMenu(false);
    const tooBig = picked.filter((f) => f.size > MAX_BYTES);
    if (tooBig.length) setFiles((list) => [...list, ...tooBig.map((f) => ({ name: f.name, mime: f.type, size: f.size, error: "Upload fehlgeschlagen: zu groß" }))]);
    setQueue((q) => [...q, ...picked.filter((f) => f.size <= MAX_BYTES)]);
  };
  /** @ Tagging (chat logic): the pick becomes a Tag and an underlined mention in the text. */
  const pickTag = (t: TagEntry) => {
    rememberTag(me.name, t);
    addTag(t.kind === "mitarbeiter" ? `MA: ${t.label}` : t.label);
    restore();
    document.execCommand("insertHTML", false, `<u class="km-mention" data-kind="${t.kind}">@${t.label.replace(/[<>&"]/g, "")}</u>&nbsp;`);
    setEmpty(false);
    setTagging(false);
  };
  const canSend = to.length > 0 && !empty;
  const addTag = (tag: string) => {
    const t = tag.trim();
    if (t && !tags.includes(t)) setTags([...tags, t]);
  };
  const kiOpen = suggestions.filter((s) => !tags.includes(s)).slice(0, 2);
  const title = mode === "reply" ? "Antworten" : mode === "replyAll" ? "Allen antworten" : mode === "forward" ? "Weiterleiten" : "Neue E-Mail";

  return (
    <section className="km-rb" aria-label={title}>
      <div className="km-rb-tools" role="toolbar" aria-label="Textformat">
        <button type="button" className="km-tb-btn format" title="Formatierung entfernen" onMouseDown={(e) => e.preventDefault()} onClick={() => run("removeFormat")}>
          <img src={tbFormat} alt="" width={57} height={18} />
        </button>
        <select
          className="km-tb-select font"
          aria-label="Schriftart"
          value={font}
          onChange={(event) => {
            setFont(event.target.value);
            run("fontName", event.target.value);
          }}
        >
          {FONTS.map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
        <select
          className="km-tb-select size"
          aria-label="Schriftgröße"
          value={size}
          onChange={(event) => {
            const pt = Number(event.target.value);
            setSize(pt);
            run("fontSize", SIZES.find((s) => s.pt === pt)?.cmd);
          }}
        >
          {SIZES.map((s) => (
            <option key={s.pt} value={s.pt}>
              {s.pt}
            </option>
          ))}
        </select>
        {(
          [
            ["bold", "B", "Fett"],
            ["italic", "I", "Kursiv"],
            ["underline", "U", "Unterstrichen"],
            ["strikeThrough", "S", "Durchgestrichen"],
          ] as const
        ).map(([cmd, letter, label]) => (
          <button type="button" key={cmd} className={`km-tb-letter ${cmd}${states[cmd] ? " active" : ""}`} title={label} aria-label={label} onMouseDown={(e) => e.preventDefault()} onClick={() => run(cmd)}>
            {letter}
          </button>
        ))}
        <i className="km-tb-sep" />
        <ToolButton icon={tbBorder} label="Trennlinie einfügen" cmd="insertHorizontalRule" onRun={run} w={19} />
        <i className="km-tb-sep" />
        <ToolButton icon={tbFill} label="Hervorheben" cmd="hiliteColor" value="#d9f2d4" onRun={run} w={22} />
        <ToolButton icon={tbColor} label="Schriftfarbe" cmd="foreColor" value="#8e44ad" onRun={run} w={22} />
        <i className="km-tb-sep" />
        <ToolButton icon={tbAlignLeft} label="Linksbündig" cmd="justifyLeft" active={states.justifyLeft} onRun={run} />
        <ToolButton icon={tbAlignCenter} label="Zentriert" cmd="justifyCenter" active={states.justifyCenter} onRun={run} />
        <ToolButton icon={tbAlignRight} label="Rechtsbündig" cmd="justifyRight" active={states.justifyRight} onRun={run} />
        <i className="km-tb-sep" />
        <ToolButton icon={tbIndentLess} label="Einzug verkleinern" cmd="outdent" onRun={run} w={22} />
        <ToolButton icon={tbIndentMore} label="Einzug vergrößern" cmd="indent" onRun={run} w={22} />
        <span className="km-rb-mode">{title}</span>
        <button type="button" className="km-rb-close" aria-label="Verwerfen" title="Verwerfen" onClick={onCancel}>
          <Icon src={a.iconCloseDark} size={12} />
        </button>
      </div>

      <div className="km-rb-head">
        {mode === "new" || mode === "forward" ? (
          <div className="km-rb-row">
            <span className="km-rb-label">Betreff:</span>
            <input className="km-rb-subject" value={subject} placeholder="Betreff eingeben" onChange={(event) => setSubject(event.target.value)} />
          </div>
        ) : null}
        <AddressRow label="An" people={to} options={options} onChange={setTo} />
        <AddressRow label="CC" people={cc} options={options} onChange={setCc} />
        {showBcc ? <AddressRow label="Bcc" people={bcc} options={options} onChange={setBcc} /> : null}
        <div className="km-rb-row tags">
          <span className="km-rb-label">Tags:</span>
          <span className="km-rb-tagcol">
            <span className="km-rb-chips">
              {tags.map((t) => (
                <span className="km-rb-chip tag" key={t}>
                  {t}
                  <button type="button" aria-label={`Tag ${t} entfernen`} onClick={() => setTags(tags.filter((x) => x !== t))}>
                    <img src={mChipX} alt="" width={7} height={7} />
                  </button>
                </span>
              ))}
              {addingTag ? (
                <input
                  className="km-rb-input"
                  autoFocus
                  value={tagValue}
                  placeholder="Tag eingeben"
                  onChange={(event) => setTagValue(event.target.value)}
                  onBlur={() => {
                    addTag(tagValue);
                    setTagValue("");
                    setAddingTag(false);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addTag(tagValue);
                      setTagValue("");
                      setAddingTag(false);
                    }
                    if (event.key === "Escape") setAddingTag(false);
                  }}
                />
              ) : null}
            </span>
            {kiOpen.length ? (
              <span className="km-rb-ki">
                <img src={mKi} alt="" width={12} height={11} />
                KI Vorschläge:
                {kiOpen.map((s) => (
                  <button type="button" key={s} onClick={() => addTag(s)}>
                    <img src={mPlusSmall} alt="" width={13} height={13} />
                    <u>{s}</u>
                  </button>
                ))}
              </span>
            ) : null}
          </span>
          <span className="km-rb-tag-side">
            <button type="button" className="km-rb-plus" aria-label="Tag hinzufügen" onClick={() => setAddingTag(true)}>
              <img src={mPlus} alt="" width={19} height={19} />
            </button>
            {showBcc ? null : (
              <button type="button" className="km-rb-bcc" onClick={() => setShowBcc(true)}>
                <img src={mPlusSmall} alt="" width={10} height={10} />
                Bcc
              </button>
            )}
          </span>
        </div>
        {files.length ? (
          <div className="km-rb-files">
            <div className="km-rb-filegrid">
              {(allFiles ? files : files.slice(0, MAX_FILES)).map((f, i) => (
                <span className="km-rb-file" key={`${f.name}-${i}`}>
                  <FileChip file={f} error={f.error} onRemove={() => setFiles(files.filter((_, j) => j !== i))} />
                  {f.error ? null : (
                    <button type="button" className="km-rb-rename" title="Umbenennen" aria-label={`${f.name} umbenennen`} onClick={() => setRenaming(i)}>
                      <Icon src={a.menuEdit} size={14} />
                    </button>
                  )}
                </span>
              ))}
            </div>
            {files.length > MAX_FILES ? (
              <button type="button" className="km-rb-more" onClick={() => setAllFiles(!allFiles)}>
                {allFiles ? (
                  <u>Weniger anzeigen</u>
                ) : (
                  <>
                    +{files.length - MAX_FILES} weitere Anhänge <u>Alle anzeigen</u>
                  </>
                )}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div
        ref={editor}
        className={empty ? "km-rb-editor empty" : "km-rb-editor"}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label="Nachricht"
        data-placeholder="Nachricht verfassen …"
        style={{ fontFamily: font }}
        onInput={() => setEmpty(!editor.current?.innerText.trim())}
        onKeyDown={(event) => {
          if (event.key === "@") {
            event.preventDefault();
            setTagging(true);
          }
        }}
      />

      <footer className="km-rb-foot">
        <div className="km-rb-send" ref={sendRef}>
          <button type="button" className="km-rb-send-main" disabled={!canSend} title={canSend ? undefined : "Empfänger und Nachricht fehlen"} onClick={() => onSend(draft())}>
            <img src={mSendNow} alt="" width={20} height={20} />
            Senden
          </button>
          <button type="button" className="km-rb-send-more" aria-label="Senden verwalten" aria-expanded={sendMenu} disabled={!canSend} onClick={() => setSendMenu(!sendMenu)}>
            <Icon src={a.chevronDown} size={14} />
          </button>
          {sendMenu ? (
            <div className="km-ctx km-send-menu" role="menu">
              <div className="km-ctx-group">
                <button
                  type="button"
                  role="menuitem"
                  className="km-ctx-item"
                  onClick={() => {
                    setSendMenu(false);
                    onSend(draft());
                  }}
                >
                  <img src={mSendNow} alt="" width={26} height={26} />
                  Jetzt senden
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="km-ctx-item"
                  onClick={() => {
                    setSendMenu(false);
                    setPlanning(true);
                  }}
                >
                  <img src={mSendPlan} alt="" width={26} height={26} />
                  Senden planen
                </button>
              </div>
            </div>
          ) : null}
        </div>
        <button type="button" className="btn-secondary km-rb-cancel" onClick={onCancel}>
          Verwerfen
        </button>
        <span className="km-rb-extra">
          <button type="button" className="km-rb-sigbtn" onClick={addSignature} title="Signatur hinzufügen">
            <Icon src={a.menuEdit} size={16} />
            Signatur
          </button>
          <button type="button" className={dictating ? "km-rb-dictate on" : "km-rb-dictate"} onClick={() => setDictating(!dictating)} aria-pressed={dictating}>
            <img src={mMic} alt="" width={16} height={16} />
            {dictating ? "Diktat läuft …" : "Nachricht diktieren"}
          </button>
          <span className="km-rb-emoji">
            <button type="button" className="km-rb-icon" aria-label="Emoji einfügen" onMouseDown={(e) => e.preventDefault()} onClick={() => setEmoji(!emoji)}>
              <img src={a.chatEmoji} alt="" width={26} height={26} />
            </button>
            {emoji ? (
              <EmojiPicker
                onPick={(e) => {
                  insert(e);
                  setEmoji(false);
                }}
                onClose={() => setEmoji(false)}
              />
            ) : null}
          </span>
          <span className="km-rb-emoji">
            <button type="button" className="km-rb-icon" aria-label="Taggen" title="Taggen (@)" onMouseDown={(e) => e.preventDefault()} onClick={() => setTagging(!tagging)}>
              <img src={a.chatMention} alt="" width={26} height={26} />
            </button>
            {tagging ? <MailTagPicker viewer={me.name} onPick={pickTag} onClose={() => setTagging(false)} /> : null}
          </span>
          <span className="km-rb-emoji">
            <button type="button" className="km-rb-icon" aria-label="Datei anfügen" title="Datei anfügen" onClick={() => setAttachMenu(!attachMenu)}>
              <img src={a.chatAttachment} alt="" width={26} height={26} />
            </button>
            {attachMenu ? (
              <AttachMenu
                context={MAIL_UPLOAD}
                onFiles={addFiles}
                onSpaces={() => {
                  setAttachMenu(false);
                  setSpaces(true);
                }}
                onClose={() => setAttachMenu(false)}
              />
            ) : null}
          </span>
        </span>
      </footer>
      {queue[0] ? (
        <UploadWizard
          key={`${queue[0].name}-${queue.length}`}
          context={MAIL_UPLOAD}
          file={queue[0]}
          onDone={(f) => {
            setFiles((list) => [...list, f]);
            setQueue((q) => q.slice(1));
          }}
          onClose={() => setQueue((q) => q.slice(1))}
        />
      ) : null}
      {spaces ? (
        <SpacesPicker
          onClose={() => setSpaces(false)}
          onPick={(f) => {
            setFiles((list) => [...list, f]);
            setSpaces(false);
          }}
        />
      ) : null}
      {renaming !== null && files[renaming] ? (
        <RenameDialog
          name={files[renaming].name}
          onClose={() => setRenaming(null)}
          onSave={(name) => {
            setFiles(files.map((f, i) => (i === renaming ? { ...f, name } : f)));
            setRenaming(null);
          }}
        />
      ) : null}
      {planning ? (
        <ScheduleDialog
          me={me}
          onClose={() => setPlanning(false)}
          onConfirm={(label) => {
            setPlanning(false);
            onSend(draft(), { label });
          }}
        />
      ) : null}
    </section>
  );
}

// ---------------------------------------------------------------- Senden planen

const WEEKDAY = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const pad = (n: number) => String(n).padStart(2, "0");

/** "Wähle einen Zeitpunkt und Datum zum Versenden aus." (Figma 6399:7111): Datum (T / M / J), Uhrzeit, summary, confirm. */
function ScheduleDialog({ me, onClose, onConfirm }: { me: MailPerson; onClose: () => void; onConfirm: (label: string) => void }) {
  const start = new Date();
  start.setDate(start.getDate() + 1);
  const [day, setDay] = useState(start.getDate());
  const [month, setMonth] = useState(start.getMonth() + 1);
  const [year, setYear] = useState(start.getFullYear());
  const [time, setTime] = useState("08:00");
  const daysIn = new Date(year, month, 0).getDate();
  const d = Math.min(day, daysIn);
  const date = new Date(year, month - 1, d);
  const [hh, mm] = time.split(":").map(Number);
  const when = new Date(year, month - 1, d, hh || 0, mm || 0);
  const past = when.getTime() <= Date.now();
  const label = `${WEEKDAY[date.getDay()]}, ${pad(d)}.${pad(month)}.${year} um ${time}`;
  useEffect(() => {
    const key = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [onClose]);
  return createPortal(
    <div className="wmodal" role="dialog" aria-label="Senden planen">
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="wmodal-body km-plan">
        <button type="button" className="wmodal-close" aria-label="Schließen" onClick={onClose}>
          <img src={a.iconCloseDark} alt="" width={14} height={14} />
        </button>
        <h2>Wähle einen Zeitpunkt und Datum zum Versenden aus.</h2>
        <label className="km-plan-field">
          <span>Datum (d/m/J)</span>
          <span className="km-plan-date">
            <select value={d} onChange={(e) => setDay(Number(e.target.value))} aria-label="Tag">
              {Array.from({ length: daysIn }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {pad(n)}
                </option>
              ))}
            </select>
            <select value={month} onChange={(e) => setMonth(Number(e.target.value))} aria-label="Monat">
              {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {pad(n)}
                </option>
              ))}
            </select>
            <select value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Jahr">
              {[start.getFullYear(), start.getFullYear() + 1].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
            <span className="km-plan-icon">
              <img src={a.calendar} alt="" width={15} height={14} />
            </span>
          </span>
        </label>
        <label className="km-plan-field">
          <span>Uhrzeit</span>
          <span className="km-plan-date">
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Uhrzeit" />
            <span className="km-plan-icon">
              <img src={a.aktClock} alt="" width={15} height={15} />
            </span>
          </span>
        </label>
        <p className={past ? "km-plan-sum warn" : "km-plan-sum"}>{past ? "Der Zeitpunkt liegt in der Vergangenheit." : `Wird am ${label} versendet.`}</p>
        <button type="button" className="btn-primary" disabled={past} onClick={() => onConfirm(label)}>
          Senden planen bestätigen
        </button>
        <small className="km-plan-from">Absender: {me.mail}</small>
      </div>
    </div>,
    document.body,
  );
}

// ---------------------------------------------------------------- @ Tagging

/** "Taggen:" (chat logic, Figma 6400:15292): no query = the last used, typing narrows it; ↑ ↓ Enter, Esc. */
function MailTagPicker({ viewer, onPick, onClose }: { viewer: string; onPick: (t: TagEntry) => void; onClose: () => void }) {
  const ref = useClickOutside<HTMLDivElement>(true, onClose);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const hits = suggest(viewer, query);
  return (
    <div className="ch-suggest km-tagpick" ref={ref} role="listbox" aria-label="Taggen">
      <small>Taggen:</small>
      <input
        autoFocus
        value={query}
        placeholder="Partner, Mitarbeiter, Workflow …"
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((i) => i + 1);
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((i) => Math.max(0, i - 1));
          } else if ((event.key === "Enter" || event.key === "Tab") && hits.length) {
            event.preventDefault();
            onPick(hits[active % hits.length]);
          } else if (event.key === "Escape") onClose();
        }}
      />
      {hits.map((h, i) => (
        <button type="button" role="option" aria-selected={i === active % hits.length} key={`${h.kind}-${h.id}`} className={i === active % hits.length ? "on" : undefined} onMouseDown={(event) => event.preventDefault()} onClick={() => onPick(h)}>
          <span className={h.photo ? "ch-suggest-ico photo" : "ch-suggest-ico"}>
            <img src={h.photo || h.icon || a.clientBlank} alt="" />
          </span>
          <span className="ch-suggest-copy">
            <em>{h.label}</em>
            <span>{h.sub}</span>
          </span>
        </button>
      ))}
      {hits.length ? null : <p className="km-tagpick-none">Keine Treffer</p>}
    </div>
  );
}

// ---------------------------------------------------------------- Umbenennen

/** "Datei umbenennen" (Figma 6404:17173): only this attachment in this mail; Spaces and the original stay as they are. */
export function RenameDialog({ name, onSave, onClose }: { name: string; onSave: (name: string) => void; onClose: () => void }) {
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 ? name.slice(dot) : "";
  const [base, setBase] = useState(dot > 0 ? name.slice(0, dot) : name);
  const ok = base.trim().length > 0;
  useEffect(() => {
    const key = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [onClose]);
  return createPortal(
    <div className="wmodal" role="dialog" aria-label="Datei umbenennen">
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="wmodal-body km-rename">
        <button type="button" className="wmodal-close" aria-label="Schließen" onClick={onClose}>
          <img src={a.iconCloseDark} alt="" width={14} height={14} />
        </button>
        <h2>Datei umbenennen</h2>
        <label className="km-rename-field">
          <span>Dateiname</span>
          <span className="km-rename-input">
            <input autoFocus value={base} onChange={(event) => setBase(event.target.value)} onKeyDown={(event) => event.key === "Enter" && ok && onSave(base.trim() + ext)} />
            {ext ? <em>{ext}</em> : null}
          </span>
        </label>
        <p className="km-rename-note">Achtung: Die Umbenennung gilt nur für diesen Anhang in dieser E-Mail. Die Datei in Spaces und das Original bleiben unverändert.</p>
        <footer className="km-rename-foot">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn-primary" disabled={!ok} onClick={() => onSave(base.trim() + ext)}>
            Umbenennen
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

// ---------------------------------------------------------------- attachment menus

export type AttachmentAction = "ansehen" | "download" | "ablegen" | "rename" | "link" | "share" | "spaces";
/**
 * ⋮ of an attachment in a received mail (Figma "Anhang"): from an external mail Herunterladen / Ablegen
 * (= into the DMS); from an internal mail (Winter) Umbenennen, Link zur Datei kopieren, Datei teilen, Herunterladen,
 * In Spaces anzeigen.
 */
export function attachmentItems(internal: boolean): { id: AttachmentAction; label: string; icon: string }[] {
  const view = { id: "ansehen" as const, label: "Ansehen", icon: a.eye };
  if (!internal)
    return [view, { id: "download", label: "Herunterladen", icon: mUpload }, { id: "ablegen", label: "Ablegen", icon: mFolder }];
  return [
    view,
    { id: "rename", label: "Umbenennen", icon: a.menuEdit },
    { id: "link", label: "Link zur Datei kopieren", icon: a.hnCopy },
    { id: "share", label: "Datei teilen", icon: mForward },
    { id: "download", label: "Herunterladen", icon: mUpload },
    { id: "spaces", label: "In Spaces anzeigen", icon: mFolder },
  ];
}
